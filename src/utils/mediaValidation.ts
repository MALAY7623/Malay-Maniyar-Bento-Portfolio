export type MediaKind = 'image' | 'video';

export interface MediaUploadLimits {
  maxImageBytes: number;
  maxVideoBytes: number;
}

export const DEFAULT_MEDIA_UPLOAD_LIMITS: MediaUploadLimits = {
  maxImageBytes: 25 * 1024 * 1024, // 25 MB
  maxVideoBytes: 150 * 1024 * 1024, // 150 MB
};

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'] as const;
export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm'] as const;

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_VIDEO_MIMES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
] as const;

export const DANGEROUS_MEDIA_EXTENSIONS = [
  '.svg',
  '.svgz',
  '.html',
  '.htm',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.php',
  '.py',
  '.sh',
  '.bash',
  '.exe',
  '.bat',
  '.cmd',
  '.msi',
  '.dll',
  '.so',
  '.jar',
  '.pdf',
] as const;

export const MEDIA_STORAGE_KEY_RE =
  /^[a-zA-Z0-9_-]{8,96}\.(jpg|jpeg|png|webp|gif|mp4|mov|webm)$/;

export const DEVICE_MEDIA_ACCEPT_ALL =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.webm';

export const DEVICE_IMAGE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif';

export const DEVICE_VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm';

export interface MediaFileCandidate {
  name: string;
  type: string;
  size: number;
}

export interface ValidatedMediaFileResult {
  ok: boolean;
  kind?: MediaKind;
  mimeType?: string;
  extension?: string;
  reason?: string;
}

export function extractFileExtension(fileName: string): string {
  const clean = (fileName || '').trim().toLowerCase();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return '';
  return clean.slice(dotIdx);
}

export function normalizeCanonicalMime(mimeType: string, extension: string): string {
  const rawMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (rawMime === 'image/jpg' || rawMime === 'image/pjpeg') return 'image/jpeg';
  if (rawMime === 'video/x-m4v') return 'video/mp4';
  if (rawMime && rawMime !== 'application/octet-stream') return rawMime;

  switch (extension) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.mp4':
      return 'video/mp4';
    case '.mov':
      return 'video/quicktime';
    case '.webm':
      return 'video/webm';
    default:
      return '';
  }
}

export function validateDeviceMediaFile(
  file: MediaFileCandidate,
  options?: {
    expectedKind?: MediaKind | 'any';
    limits?: MediaUploadLimits;
  },
): ValidatedMediaFileResult {
  const limits = options?.limits ?? DEFAULT_MEDIA_UPLOAD_LIMITS;
  const expectedKind = options?.expectedKind ?? 'any';

  if (!file || typeof file.name !== 'string' || !file.name.trim()) {
    return { ok: false, reason: 'Please choose a valid image or video file.' };
  }

  const ext = extractFileExtension(file.name);
  if ((DANGEROUS_MEDIA_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      ok: false,
      reason: `File type "${ext}" is blocked for security reasons. Upload JPG, PNG, WebP, GIF, MP4, MOV, or WebM.`,
    };
  }

  const rawMime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (rawMime === 'image/svg+xml' || rawMime === 'text/html' || rawMime.includes('javascript')) {
    return {
      ok: false,
      reason: 'Active script or HTML/SVG files cannot be uploaded as media.',
    };
  }

  const canonicalMime = normalizeCanonicalMime(rawMime, ext);
  const isAllowedImageExt = (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext);
  const isAllowedVideoExt = (ALLOWED_VIDEO_EXTENSIONS as readonly string[]).includes(ext);
  const isAllowedImageMime = (ALLOWED_IMAGE_MIMES as readonly string[]).includes(canonicalMime);
  const isAllowedVideoMime = (ALLOWED_VIDEO_MIMES as readonly string[]).includes(canonicalMime);

  let detectedKind: MediaKind | null = null;
  if (isAllowedImageMime && (isAllowedImageExt || !ext)) {
    detectedKind = 'image';
  } else if (isAllowedVideoMime && (isAllowedVideoExt || !ext)) {
    detectedKind = 'video';
  }

  if (!detectedKind) {
    return {
      ok: false,
      reason:
        expectedKind === 'image'
          ? 'Unsupported image format. Please upload JPG, JPEG, PNG, WebP, or GIF.'
          : expectedKind === 'video'
            ? 'Unsupported video format. Please upload MP4, MOV, or WebM.'
            : 'Unsupported file format. Allowed formats: JPG, PNG, WebP, GIF, MP4, MOV, and WebM.',
    };
  }

  if (expectedKind !== 'any' && detectedKind !== expectedKind) {
    return {
      ok: false,
      reason:
        expectedKind === 'image'
          ? 'This slot requires an image file (JPG, PNG, WebP, or GIF).'
          : 'This slot requires a video file (MP4, MOV, or WebM).',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, reason: 'The selected file is empty (0 bytes).' };
  }

  const maxBytes = detectedKind === 'image' ? limits.maxImageBytes : limits.maxVideoBytes;
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      reason: `${detectedKind === 'image' ? 'Image' : 'Video'} exceeds the ${maxMb} MB server upload limit.`,
    };
  }

  const resolvedExt =
    ext ||
    (canonicalMime === 'image/png'
      ? '.png'
      : canonicalMime === 'image/webp'
        ? '.webp'
        : canonicalMime === 'image/gif'
          ? '.gif'
          : canonicalMime === 'video/webm'
            ? '.webm'
            : canonicalMime === 'video/quicktime'
              ? '.mov'
              : canonicalMime === 'video/mp4'
                ? '.mp4'
                : '.jpg');

  return {
    ok: true,
    kind: detectedKind,
    mimeType: canonicalMime,
    extension: resolvedExt,
  };
}

/**
 * Inspects leading file bytes on the backend to confirm the binary matches its declared format
 * and prevent renamed scripts, executables, or SVG payloads.
 */
export function verifyMediaMagicBytes(
  bytes: Uint8Array,
  kind: MediaKind,
  mimeType: string,
): boolean {
  if (!bytes || bytes.length < 12) return false;

  if (kind === 'image') {
    if (mimeType === 'image/jpeg') {
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    }
    if (mimeType === 'image/gif') {
      const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5]);
      return sig === 'GIF87a' || sig === 'GIF89a';
    }
    if (mimeType === 'image/webp') {
      const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
      const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
      return riff === 'RIFF' && webp === 'WEBP';
    }
    return false;
  }

  if (mimeType === 'video/webm') {
    return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  }

  if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
    // ISO Base Media File Format: bytes 4..7 == 'ftyp'
    const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    return ftyp === 'ftyp';
  }

  return false;
}

export function isValidMediaStorageKey(storageKey: string): boolean {
  return typeof storageKey === 'string' && MEDIA_STORAGE_KEY_RE.test(storageKey.trim());
}

export function isSafeMediaPlaybackUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:image/svg')
  ) {
    return false;
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  if (lower.startsWith('data:image/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatMediaFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface FilterableMediaItem {
  id: string;
  kind: MediaKind;
  title: string;
  originalName: string;
  url: string;
  createdAtMs: number;
  tags?: string[];
}

export function filterAndSortMediaItems<T extends FilterableMediaItem>(
  items: T[],
  filterKind: 'all' | MediaKind,
  searchQuery = '',
): T[] {
  const needle = searchQuery.trim().toLowerCase();
  return items
    .filter((item) => {
      if (filterKind !== 'all' && item.kind !== filterKind) return false;
      if (!needle) return true;
      const inTitle = item.title.toLowerCase().includes(needle);
      const inFile = item.originalName.toLowerCase().includes(needle);
      const inTags = (item.tags || []).some((t) => t.toLowerCase().includes(needle));
      return inTitle || inFile || inTags;
    })
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}
