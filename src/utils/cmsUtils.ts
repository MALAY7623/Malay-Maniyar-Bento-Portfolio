import {
  DEFAULT_DESIGN_CATEGORIES,
  DEFAULT_SITE_CONFIG,
  DEFAULT_THEME_PALETTE,
  DEFAULT_VISIBLE_SECTIONS,
} from '../data/portfolioData';
import type {
  CapabilityItem,
  CustomSection,
  CustomSectionAccent,
  CustomSectionLayout,
  CustomSectionPlacement,
  DesignAspectClass,
  DesignProject,
  MediaItem,
  NavSectionId,
  SiteConfig,
  ThemePalette,
  UgcPlatform,
  UgcReel,
} from '../types/portfolio';
import { normalizeImageUrl } from './imageUrl';
import { isSafeMediaPlaybackUrl, isValidMediaStorageKey } from './mediaValidation';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value: string): boolean {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = (value || '').trim();
  return isValidHexColor(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function truncateString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/**
 * Guarantees a trimmed string satisfies both Firestore minLen and maxLen bounds,
 * falling back cleanly when shorter than minLen.
 */
export function boundedStringWithFallback(
  value: unknown,
  minLen: number,
  maxLen: number,
  fallback: string,
): string {
  const cleaned = truncateString(value, maxLen);
  return cleaned.length >= minLen ? cleaned : fallback;
}

/**
 * Generates a Firestore-safe document ID matching ^[a-zA-Z0-9_\-]+$ (<= 128 chars).
 */
export function createSlugId(prefix: string, label: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'item';
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${safePrefix}-${slug || 'entry'}-${suffix}`.slice(0, 120);
}

const LEGACY_FOUR_CATEGORIES = [
  'brand identity',
  'posters & campaigns',
  'digital e-books',
  'ai visuals & portraits',
];

export function sanitizeDesignCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_DESIGN_CATEGORIES];
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    const label = truncateString(item, 60);
    if (!label || label.toLowerCase() === 'all projects') continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(label);
    }
    if (cleaned.length >= 16) break;
  }

  if (cleaned.length === 0) {
    return [...DEFAULT_DESIGN_CATEGORIES];
  }

  // Transparently upgrade any pre-existing Firestore site_config/main document that still holds
  // the original 4 default categories so 'Editorial & retouch' appears immediately after 'AI Visuals & Portraits'
  if (
    cleaned.length === LEGACY_FOUR_CATEGORIES.length &&
    cleaned.every((cat, idx) => cat.toLowerCase() === LEGACY_FOUR_CATEGORIES[idx])
  ) {
    return [...cleaned, 'Editorial & retouch'];
  }

  return cleaned;
}

export function sanitizeVisibleSections(raw: unknown): NavSectionId[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_VISIBLE_SECTIONS];
  }
  const validSet = new Set<NavSectionId>(DEFAULT_VISIBLE_SECTIONS);
  const result: NavSectionId[] = ['about'];

  for (const item of raw) {
    if (typeof item === 'string' && validSet.has(item as NavSectionId) && item !== 'about') {
      if (!result.includes(item as NavSectionId)) {
        result.push(item as NavSectionId);
      }
    }
  }

  return result;
}

export function sanitizeThemePalette(raw: Partial<ThemePalette> | undefined): ThemePalette {
  const src = raw || {};
  return {
    canvasBg: normalizeHexColor(src.canvasBg || '', DEFAULT_THEME_PALETTE.canvasBg),
    workspaceBg: normalizeHexColor(src.workspaceBg || '', DEFAULT_THEME_PALETTE.workspaceBg),
    primaryAccent: normalizeHexColor(src.primaryAccent || '', DEFAULT_THEME_PALETTE.primaryAccent),
    secondaryAccent: normalizeHexColor(
      src.secondaryAccent || '',
      DEFAULT_THEME_PALETTE.secondaryAccent,
    ),
    highlightAccent: normalizeHexColor(
      src.highlightAccent || '',
      DEFAULT_THEME_PALETTE.highlightAccent,
    ),
    darkSurface: normalizeHexColor(src.darkSurface || '', DEFAULT_THEME_PALETTE.darkSurface),
    obsidianSurface: normalizeHexColor(
      src.obsidianSurface || '',
      DEFAULT_THEME_PALETTE.obsidianSurface,
    ),
    lilacBackdrop: normalizeHexColor(src.lilacBackdrop || '', DEFAULT_THEME_PALETTE.lilacBackdrop),
  };
}

export function sanitizeSiteConfig(raw: Partial<SiteConfig>): SiteConfig {
  const d = DEFAULT_SITE_CONFIG;
  const p = raw.profile || d.profile;
  const h = raw.hero || d.hero;
  const s = raw.showreel || d.showreel;
  const sec = raw.sections || d.sections;
  const r = raw.retouching || d.retouching;

  const duration = Number(s.durationSeconds);
  const safeDuration = Number.isFinite(duration)
    ? Math.min(600, Math.max(1, Math.round(duration)))
    : d.showreel.durationSeconds;

  return {
    theme: sanitizeThemePalette(raw.theme),
    profile: {
      name: boundedStringWithFallback(p.name, 1, 100, d.profile.name),
      role: boundedStringWithFallback(p.role, 1, 140, d.profile.role),
      email: boundedStringWithFallback(p.email, 5, 180, d.profile.email),
      phoneDisplay: boundedStringWithFallback(p.phoneDisplay, 3, 40, d.profile.phoneDisplay),
      whatsappUrl: truncateString(p.whatsappUrl, 300),
      location: truncateString(p.location, 120),
      availability: truncateString(p.availability, 160),
      portraitUrl:
        normalizeImageUrl(truncateString(p.portraitUrl, 260000)) || d.profile.portraitUrl,
      instagramUrl: truncateString(p.instagramUrl, 300),
      behanceUrl: truncateString(p.behanceUrl, 300),
      gumroadUrl: truncateString(p.gumroadUrl, 300),
    },
    hero: {
      greetingPrefix: truncateString(h.greetingPrefix, 40) || d.hero.greetingPrefix,
      displayTitle: truncateString(h.displayTitle, 60) || d.hero.displayTitle,
      worksLabel: truncateString(h.worksLabel, 80),
      worksSublabel: truncateString(h.worksSublabel, 120),
      showreelLabel: truncateString(h.showreelLabel, 80) || d.hero.showreelLabel,
      ugcTileEyebrow: truncateString(h.ugcTileEyebrow, 60),
      ugcTileTitle: truncateString(h.ugcTileTitle, 80) || d.hero.ugcTileTitle,
      ugcTileSubtitle: truncateString(h.ugcTileSubtitle, 120),
      brandTileEyebrow: truncateString(h.brandTileEyebrow, 60),
      brandTileTitle: truncateString(h.brandTileTitle, 80) || d.hero.brandTileTitle,
      brandTileSubtitle: truncateString(h.brandTileSubtitle, 120),
      clientsTileTitle: truncateString(h.clientsTileTitle, 80) || d.hero.clientsTileTitle,
      clientsTileSubtitle: truncateString(h.clientsTileSubtitle, 120),
      aiTileEyebrow: truncateString(h.aiTileEyebrow, 60),
      aiTileTitle: truncateString(h.aiTileTitle, 80) || d.hero.aiTileTitle,
      aiTileSubtitle: truncateString(h.aiTileSubtitle, 120),
    },
    showreel: {
      title: truncateString(s.title, 140) || d.showreel.title,
      client: truncateString(s.client, 100) || d.showreel.client,
      durationSeconds: safeDuration,
      thumbnailUrl: normalizeImageUrl(truncateString(s.thumbnailUrl, 260000)),
      videoUrl: truncateString(s.videoUrl, 2000),
      hookLine: truncateString(s.hookLine, 240),
      campaignBrief: truncateString(s.campaignBrief, 1200),
      hookStrategy: truncateString(s.hookStrategy, 1200),
      editingBreakdown: (Array.isArray(s.editingBreakdown) ? s.editingBreakdown : [])
        .map((step) => truncateString(step, 300))
        .filter(Boolean)
        .slice(0, 10),
      deliverables: truncateString(s.deliverables, 300),
    },
    sections: {
      ugcEyebrow: truncateString(sec.ugcEyebrow, 100),
      ugcHeading: truncateString(sec.ugcHeading, 120) || d.sections.ugcHeading,
      ugcDescription: truncateString(sec.ugcDescription, 500),
      designEyebrow: truncateString(sec.designEyebrow, 100),
      designHeading: truncateString(sec.designHeading, 120) || d.sections.designHeading,
      designDescription: truncateString(sec.designDescription, 500),
      footerAboutEyebrow: truncateString(sec.footerAboutEyebrow, 100),
      footerAboutHeading:
        truncateString(sec.footerAboutHeading, 160) || d.sections.footerAboutHeading,
      footerAboutBio: truncateString(sec.footerAboutBio, 1200),
      footerContactEyebrow: truncateString(sec.footerContactEyebrow, 100),
      footerContactHeading:
        truncateString(sec.footerContactHeading, 160) || d.sections.footerContactHeading,
      copyrightText: truncateString(sec.copyrightText, 180),
      footerTagline: truncateString(sec.footerTagline, 180),
    },
    retouching: {
      title: truncateString(r.title, 140) || d.retouching.title,
      subtitle: truncateString(r.subtitle, 400),
      imageUrl: normalizeImageUrl(truncateString(r.imageUrl, 260000)),
      beforeImageUrl: normalizeImageUrl(truncateString(r.beforeImageUrl || '', 260000)),
      workflowSummary: truncateString(r.workflowSummary, 240),
      toolsSummary: truncateString(r.toolsSummary, 180),
    },
    designCategories: sanitizeDesignCategories(raw.designCategories),
    visibleSections: sanitizeVisibleSections(raw.visibleSections),
    deletedDefaultDesignIds: (Array.isArray(raw.deletedDefaultDesignIds)
      ? raw.deletedDefaultDesignIds
      : []
    )
      .map((id) => truncateString(id, 128))
      .filter((id) => /^[a-zA-Z0-9_-]+$/.test(id))
      .slice(0, 50),
  };
}

export function sanitizeUgcReelPayload(reel: Omit<UgcReel, 'id'>, sortOrder = 0) {
  const validPlatforms: UgcPlatform[] = ['Instagram Reels', 'YouTube Shorts', 'Ad Creative'];
  const platform = validPlatforms.includes(reel.platform) ? reel.platform : 'Instagram Reels';
  const duration = Number(reel.durationSeconds);
  const rawVideoUrl = truncateString(reel.videoUrl || '', 2000);
  const safeVideoUrl = rawVideoUrl && isSafeMediaPlaybackUrl(rawVideoUrl) ? rawVideoUrl : '';

  return {
    title: truncateString(reel.title, 140) || 'Untitled Reel',
    client: truncateString(reel.client, 100) || 'Brand Client',
    platform,
    durationSeconds: Number.isFinite(duration) ? Math.min(600, Math.max(1, Math.round(duration))) : 15,
    aspectRatio: reel.aspectRatio === '16:9' ? ('16:9' as const) : ('9:16' as const),
    thumbnailUrl:
      normalizeImageUrl(truncateString(reel.thumbnailUrl, 260000)) ||
      '/src/assets/images/ugc_app_hook_1795169920625.jpg',
    videoUrl: safeVideoUrl,
    accentColor: normalizeHexColor(reel.accentColor, '#8A85E8'),
    hookLine: truncateString(reel.hookLine, 240),
    campaignBrief: truncateString(reel.campaignBrief, 1200),
    hookStrategy: truncateString(reel.hookStrategy, 1200),
    editingBreakdown: (Array.isArray(reel.editingBreakdown) ? reel.editingBreakdown : [])
      .map((line) => truncateString(line, 300))
      .filter(Boolean)
      .slice(0, 10),
    deliverables: truncateString(reel.deliverables, 300),
    sortOrder: Math.min(1000, Math.max(0, Math.round(Number(reel.sortOrder ?? sortOrder) || 0))),
  };
}

export function sanitizeDesignProjectPayload(project: Omit<DesignProject, 'id'>, sortOrder = 0) {
  const cleanedCategory = truncateString(project.category, 60);
  const category =
    cleanedCategory && cleanedCategory.toLowerCase() !== 'all projects'
      ? cleanedCategory
      : 'Brand Identity';

  const validAspects: DesignAspectClass[] = [
    'aspect-[4/3]',
    'aspect-[3/4]',
    'aspect-[16/10]',
    'aspect-square',
  ];
  const aspectClass = validAspects.includes(project.aspectClass)
    ? project.aspectClass
    : 'aspect-[4/3]';

  const galleryImages = (Array.isArray(project.galleryImages) ? project.galleryImages : [])
    .map((url) => normalizeImageUrl(truncateString(url, 260000)))
    .filter(Boolean)
    .slice(0, 6);

  const status: 'published' | 'draft' = project.status === 'draft' ? 'draft' : 'published';

  return {
    title: truncateString(project.title, 140) || 'Untitled Project',
    subtitle: truncateString(project.subtitle, 240),
    category,
    year: boundedStringWithFallback(project.year, 4, 12, '2026'),
    client: truncateString(project.client, 100),
    imageUrl:
      normalizeImageUrl(truncateString(project.imageUrl, 260000)) ||
      '/src/assets/images/design_brand_identity_1795169924996.jpg',
    beforeImageUrl: normalizeImageUrl(truncateString(project.beforeImageUrl || '', 260000)),
    galleryImages,
    status,
    aspectClass,
    palette: (Array.isArray(project.palette) ? project.palette : [])
      .slice(0, 6)
      .map((swatch) => ({
        name: truncateString(swatch.name, 40) || 'Swatch',
        hex: normalizeHexColor(swatch.hex, '#8A85E8'),
      })),
    tools: (Array.isArray(project.tools) ? project.tools : [])
      .map((tool) => truncateString(tool, 40))
      .filter(Boolean)
      .slice(0, 8),
    rationale: truncateString(project.rationale, 1400),
    deliverables: truncateString(project.deliverables, 300),
    sortOrder: Math.min(1000, Math.max(0, Math.round(Number(project.sortOrder ?? sortOrder) || 0))),
  };
}

/**
 * Merges cloud design projects with newly added default 'Editorial & retouch' projects
 * if the Firestore collection was seeded prior to the 'Editorial & retouch' enhancement,
 * while respecting any project deletions tracked by the administrator.
 */
export function mergeCloudAndDefaultDesignProjects(
  cloudProjects: DesignProject[] | null,
  defaultProjects: DesignProject[],
  deletedIds: ReadonlySet<string> = new Set(),
): DesignProject[] {
  if (!cloudProjects || cloudProjects.length === 0) {
    return defaultProjects.filter((p) => !deletedIds.has(p.id));
  }

  const existingIds = new Set(cloudProjects.map((p) => p.id));
  const hasAnyEditorialRetouch = cloudProjects.some(
    (p) => p.category.trim().toLowerCase() === 'editorial & retouch',
  );

  if (hasAnyEditorialRetouch) {
    return cloudProjects;
  }

  const missingEditorialDefaults = defaultProjects.filter(
    (p) =>
      p.category.trim().toLowerCase() === 'editorial & retouch' &&
      !existingIds.has(p.id) &&
      !deletedIds.has(p.id),
  );

  if (missingEditorialDefaults.length === 0) {
    return cloudProjects;
  }

  const maxSortOrder = cloudProjects.reduce(
    (max, item, idx) => Math.max(max, item.sortOrder ?? idx),
    0,
  );

  return [
    ...cloudProjects,
    ...missingEditorialDefaults.map((item, offset) => ({
      ...item,
      sortOrder: maxSortOrder + offset + 1,
    })),
  ];
}

export function sanitizeCapabilityPayload(cap: Omit<CapabilityItem, 'id'>, sortOrder = 0) {
  return {
    number: truncateString(cap.number, 6) || '01',
    title: truncateString(cap.title, 120) || 'Creative Capability',
    summary: truncateString(cap.summary, 600),
    deliverables: (Array.isArray(cap.deliverables) ? cap.deliverables : [])
      .map((d) => truncateString(d, 160))
      .filter(Boolean)
      .slice(0, 8),
    accentBg: normalizeHexColor(cap.accentBg, '#8A85E8'),
    accentText: normalizeHexColor(cap.accentText, '#FFFFFF'),
    sortOrder: Math.min(1000, Math.max(0, Math.round(Number(cap.sortOrder ?? sortOrder) || 0))),
  };
}

export function sanitizeCustomSectionPayload(
  section: Omit<CustomSection, 'id'>,
  sortOrder = 0,
) {
  const validLayouts: CustomSectionLayout[] = [
    'feature-banner',
    'bento-cards',
    'media-spotlight',
    'editorial-quote',
  ];
  const validPlacements: CustomSectionPlacement[] = [
    'after-hero',
    'after-ugc',
    'after-design',
    'after-capabilities',
  ];
  const validAccents: CustomSectionAccent[] = [
    'white',
    'periwinkle',
    'mint',
    'apricot',
    'charcoal',
  ];

  return {
    layout: validLayouts.includes(section.layout) ? section.layout : 'feature-banner',
    placement: validPlacements.includes(section.placement) ? section.placement : 'after-hero',
    accentTheme: validAccents.includes(section.accentTheme) ? section.accentTheme : 'white',
    eyebrow: truncateString(section.eyebrow, 100),
    heading: truncateString(section.heading, 160) || 'New Highlight Section',
    body: truncateString(section.body, 2000),
    imageUrl: normalizeImageUrl(truncateString(section.imageUrl, 260000)),
    ctaLabel: truncateString(section.ctaLabel, 60),
    ctaUrl: truncateString(section.ctaUrl, 500),
    items: (Array.isArray(section.items) ? section.items : [])
      .slice(0, 6)
      .map((item) => ({
        title: truncateString(item.title, 100),
        description: truncateString(item.description, 400),
        imageUrl: normalizeImageUrl(truncateString(item.imageUrl, 120000)),
        badge: truncateString(item.badge, 40),
      }))
      .filter((item) => item.title.length > 0 || item.description.length > 0),
    isVisible: Boolean(section.isVisible),
    sortOrder: Math.min(
      1000,
      Math.max(0, Math.round(Number(section.sortOrder ?? sortOrder) || 0)),
    ),
  };
}

/**
 * Filter and order custom sections for a specific placement slot.
 */
export function filterAndSortCustomSections(
  sections: CustomSection[],
  placement: CustomSectionPlacement,
  includeHidden = false,
): CustomSection[] {
  return sections
    .filter((section) => section.placement === placement && (includeHidden || section.isVisible))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/**
 * Encodes an uploaded browser image File into a high-resolution web data URL safe for Firestore (< 240KB).
 * Preserves the exact original file bytes if already under the limit, otherwise tries native original
 * resolution first before stepping down gently only if required.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxWidth = 3840,
  quality = 0.92,
): Promise<string> {
  const MAX_FIRESTORE_DATA_URL_LEN = 240000;

  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, or WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result);
      // Preserve exact original resolution untouched when the file already fits within Firestore limits
      if (rawDataUrl.length <= MAX_FIRESTORE_DATA_URL_LEN) {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or unsupported image file.'));
      img.onload = () => {
        const prefersAlpha = file.type === 'image/png' || file.type === 'image/webp';
        const nativeWidth = Math.max(1, img.naturalWidth || img.width);
        const widthSteps = Array.from(
          new Set([
            nativeWidth,
            Math.min(nativeWidth, maxWidth),
            Math.min(nativeWidth, 2400),
            Math.min(nativeWidth, 1600),
            Math.min(nativeWidth, 1200),
            Math.min(nativeWidth, 860),
            540,
          ]),
        );
        const qualitySteps = [quality, 0.86, 0.78, 0.68, 0.56];

        const encodeAt = (limitWidth: number, q: number, mime: 'image/webp' | 'image/jpeg') => {
          const scale = nativeWidth > limitWidth ? limitWidth / nativeWidth : 1;
          const targetW = Math.max(1, Math.round(nativeWidth * scale));
          const targetH = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, targetW, targetH);
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const encoded = canvas.toDataURL(mime, q);
          if (mime === 'image/webp' && !encoded.startsWith('data:image/webp')) {
            return null;
          }
          return encoded;
        };

        const mimeOrder: ('image/webp' | 'image/jpeg')[] = prefersAlpha
          ? ['image/webp', 'image/jpeg']
          : ['image/webp', 'image/jpeg'];

        for (const mime of mimeOrder) {
          for (const limitW of widthSteps) {
            for (const q of qualitySteps) {
              const candidate = encodeAt(limitW, q, mime);
              if (candidate && candidate.length <= MAX_FIRESTORE_DATA_URL_LEN) {
                resolve(candidate);
                return;
              }
            }
          }
        }

        reject(
          new Error(
            'Image is still too large after optimization. Please try a smaller photo or upload directly via Device Upload.',
          ),
        );
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizeMediaItemPayload(
  item: Omit<MediaItem, 'id' | 'createdAtMs'>,
) {
  const cleanUrl = truncateString(item.url, 500);
  const safeUrl =
    cleanUrl && !cleanUrl.toLowerCase().startsWith('data:') && isSafeMediaPlaybackUrl(cleanUrl)
      ? cleanUrl
      : '/api/media/file/invalid.jpg';

  const cleanKey = truncateString(item.storageKey, 104);
  const safeKey = isValidMediaStorageKey(cleanKey) ? cleanKey : 'media-item-unknown.jpg';

  const extRaw = truncateString(item.extension, 8).toLowerCase();
  const safeExt = /^\.(jpg|jpeg|png|webp|gif|mp4|mov|webm)$/.test(extRaw) ? extRaw : '.jpg';

  const payload: {
    kind: 'image' | 'video';
    title: string;
    description: string;
    tags: string[];
    url: string;
    storageKey: string;
    mimeType: string;
    extension: string;
    sizeBytes: number;
    width?: number;
    height?: number;
    durationSeconds?: number;
    originalName: string;
    usedIn: string[];
    uploadedByUid: string;
    uploadedByEmail: string;
  } = {
    kind: item.kind === 'video' ? 'video' : 'image',
    title: truncateString(item.title, 140) || 'Uploaded Media',
    description: truncateString(item.description, 600),
    tags: (Array.isArray(item.tags) ? item.tags : [])
      .map((t) => truncateString(t, 40))
      .filter(Boolean)
      .slice(0, 12),
    url: safeUrl,
    storageKey: safeKey,
    mimeType: truncateString(item.mimeType, 64) || 'application/octet-stream',
    extension: safeExt,
    sizeBytes: Math.max(1, Math.min(157286400, Math.round(Number(item.sizeBytes) || 1))),
    originalName: truncateString(item.originalName, 200) || safeKey,
    usedIn: (Array.isArray(item.usedIn) ? item.usedIn : [])
      .map((u) => truncateString(u, 80))
      .filter(Boolean)
      .slice(0, 20),
    uploadedByUid: truncateString(item.uploadedByUid, 128),
    uploadedByEmail: truncateString(item.uploadedByEmail, 180),
  };

  if (typeof item.width === 'number' && Number.isFinite(item.width) && item.width > 0) {
    payload.width = Math.round(item.width);
  }
  if (typeof item.height === 'number' && Number.isFinite(item.height) && item.height > 0) {
    payload.height = Math.round(item.height);
  }
  if (
    typeof item.durationSeconds === 'number' &&
    Number.isFinite(item.durationSeconds) &&
    item.durationSeconds > 0
  ) {
    payload.durationSeconds = Number(item.durationSeconds.toFixed(2));
  }

  return payload;
}

