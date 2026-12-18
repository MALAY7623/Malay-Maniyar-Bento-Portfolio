import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  ExternalLink,
  FileAudio,
  Film,
  HardDrive,
  Image as ImageIcon,
  Instagram,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  connectGoogleDriveAccess,
  getAdminIdToken,
  getDriveAccessToken,
} from '../../lib/firebase';
import { createMediaItem } from '../../services/portfolioStore';
import type {
  MediaAvailabilityStatus,
  MediaItem,
  MediaKind,
  MediaSourceType,
  MediaUploadLimits,
} from '../../types/portfolio';
import {
  DEFAULT_MEDIA_LIMITS,
  detectDuplicateMedia,
  formatBytes,
  parseGoogleDriveLink,
  parseInstagramReelUrl,
  validateClientMediaFile,
} from '../../utils/mediaValidation';
import { ResilientImage } from '../BentoPrimitives';

interface AddMediaPanelProps {
  mediaItems: MediaItem[];
  categories: string[];
  onSaved: (mediaId: string, sourceType: MediaSourceType) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

interface DeviceQueueEntry {
  localId: string;
  file: File;
  previewUrl: string;
  mediaKind: MediaKind;
  mimeType: string;
  title: string;
  description: string;
  categories: string[];
  tagsText: string;
  status: 'pending' | 'uploading' | 'saving' | 'done' | 'error' | 'cancelled';
  progress: number;
  error?: string;
  validationError?: string;
  duplicateWarning?: string;
  storageKey?: string;
  xhr?: XMLHttpRequest;
}

function parseTagsText(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean),
    ),
  ).slice(0, 16);
}

async function compressImageForOptionalUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const srcUrl = URL.createObjectURL(file);
    img.onerror = () => {
      URL.revokeObjectURL(srcUrl);
      resolve(file);
    };
    img.onload = () => {
      try {
        const maxDim = 2400;
        const scale =
          Math.max(img.naturalWidth, img.naturalHeight) > maxDim
            ? maxDim / Math.max(img.naturalWidth, img.naturalHeight)
            : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(srcUrl);
          resolve(file);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(srcUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const nextName = file.name.replace(/\.[^.]+$/, '') + '.webp';
            resolve(new File([blob], nextName, { type: 'image/webp' }));
          },
          'image/webp',
          0.86,
        );
      } catch {
        URL.revokeObjectURL(srcUrl);
        resolve(file);
      }
    };
    img.src = srcUrl;
  });
}

export function AddMediaPanel({
  mediaItems,
  categories,
  onSaved,
  onNotify,
}: AddMediaPanelProps) {
  const [selectedSource, setSelectedSource] = useState<MediaSourceType>('instagram_reel');
  const [limits, setLimits] = useState<MediaUploadLimits>(DEFAULT_MEDIA_LIMITS);

  const allCategoryChoices = useMemo(
    () => Array.from(new Set([...categories, 'UGC Reels', 'Showreel / Motion'])),
    [categories],
  );

  // Fetch active server upload limits & oEmbed capability
  useEffect(() => {
    let active = true;
    fetch('/api/media/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.limits) {
          setLimits(data.limits);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // ============================================================================
  // SOURCE A: Instagram Reels Link State
  // ============================================================================
  const igInputId = useId();
  const [igUrl, setIgUrl] = useState('');
  const [igLoading, setIgLoading] = useState(false);
  const [igSaving, setIgSaving] = useState(false);
  const [igError, setIgError] = useState('');
  const [igTitle, setIgTitle] = useState('');
  const [igDescription, setIgDescription] = useState('');
  const [igCategories, setIgCategories] = useState<string[]>(['UGC Reels']);
  const [igTagsText, setIgTagsText] = useState('reels, instagram');
  const [igResult, setIgResult] = useState<{
    originalUrl: string;
    playbackUrl: string;
    embedUrl: string;
    thumbnailUrl: string;
    externalId: string;
    fileName: string;
    mimeType: string;
    availabilityStatus: MediaAvailabilityStatus;
    statusNote?: string;
    width?: number;
    height?: number;
  } | null>(null);

  const igDuplicate = useMemo(() => {
    if (!igResult) return { isDuplicate: false };
    return detectDuplicateMedia(
      {
        sourceType: 'instagram_reel',
        originalUrl: igResult.originalUrl,
        externalId: igResult.externalId,
      },
      mediaItems,
    );
  }, [igResult, mediaItems]);

  const handlePasteClipboard = async (setter: (val: string) => void) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) {
        setter(text.trim());
      } else {
        onNotify('Clipboard does not contain text.', true);
      }
    } catch {
      onNotify('Browser clipboard permission blocked. Paste with Ctrl/Cmd + V.', true);
    }
  };

  const handleInspectInstagram = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? igUrl).trim();
    setIgError('');
    const localParse = parseInstagramReelUrl(targetUrl);
    if (!localParse.isValid) {
      setIgResult(null);
      setIgError(localParse.error || 'Please paste a valid Instagram Reel link.');
      return;
    }

    setIgLoading(true);
    try {
      const token = await getAdminIdToken(false);
      if (!token) {
        setIgError('Admin sign-in session required to inspect Instagram links.');
        return;
      }
      const res = await fetch('/api/media/inspect-instagram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIgResult(null);
        setIgError(data.error || 'Could not inspect this Instagram Reel link.');
        return;
      }
      setIgResult(data);
      setIgTitle(data.title || `Instagram Reel (${data.externalId || ''})`);
      setIgDescription(data.description || '');
    } catch {
      setIgError('Network error while inspecting Instagram link.');
    } finally {
      setIgLoading(false);
    }
  };

  const handleSaveInstagram = async () => {
    if (!igResult) return;
    if (igDuplicate.isDuplicate) {
      onNotify(igDuplicate.matchReason || 'Duplicate Instagram Reel already in library.', true);
      return;
    }
    setIgSaving(true);
    try {
      const id = await createMediaItem({
        title: igTitle.trim() || `Instagram Reel (${igResult.externalId})`,
        description: igDescription.trim(),
        sourceType: 'instagram_reel',
        mediaKind: 'video',
        originalUrl: igResult.originalUrl,
        playbackUrl: igResult.playbackUrl,
        embedUrl: igResult.embedUrl,
        thumbnailUrl: igResult.thumbnailUrl || '',
        fileName: igResult.fileName,
        mimeType: igResult.mimeType || 'text/html',
        fileSizeBytes: 0,
        width: igResult.width,
        height: igResult.height,
        categories: igCategories,
        tags: parseTagsText(igTagsText),
        availabilityStatus: igResult.availabilityStatus,
        statusNote: igResult.statusNote,
        qualityPreserved: true,
        externalId: igResult.externalId,
        lastCheckedAtMs: Date.now(),
      });
      onNotify('Instagram Reel saved to Media Library.');
      setIgUrl('');
      setIgResult(null);
      setIgTitle('');
      setIgDescription('');
      onSaved(id, 'instagram_reel');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save Instagram Reel.', true);
    } finally {
      setIgSaving(false);
    }
  };

  // ============================================================================
  // SOURCE B: Google Drive Link State
  // ============================================================================
  const driveInputId = useId();
  const [driveUrl, setDriveUrl] = useState('');
  const [driveConnected, setDriveConnected] = useState(() => Boolean(getDriveAccessToken()));
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [driveTitle, setDriveTitle] = useState('');
  const [driveDescription, setDriveDescription] = useState('');
  const [driveCategories, setDriveCategories] = useState<string[]>([]);
  const [driveTagsText, setDriveTagsText] = useState('google-drive');
  const [drivePrivatePreviewUrl, setDrivePrivatePreviewUrl] = useState('');
  const [driveResult, setDriveResult] = useState<{
    externalId: string;
    originalUrl: string;
    playbackUrl: string;
    embedUrl: string;
    thumbnailUrl: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    mediaKind: MediaKind;
    width?: number;
    height?: number;
    durationSeconds?: number;
    availabilityStatus: MediaAvailabilityStatus;
    requiresDriveAuthPreview?: boolean;
    statusNote?: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (drivePrivatePreviewUrl) {
        URL.revokeObjectURL(drivePrivatePreviewUrl);
      }
    };
  }, [drivePrivatePreviewUrl]);

  const driveDuplicate = useMemo(() => {
    if (!driveResult) return { isDuplicate: false };
    return detectDuplicateMedia(
      {
        sourceType: 'google_drive',
        originalUrl: driveResult.originalUrl,
        externalId: driveResult.externalId,
      },
      mediaItems,
    );
  }, [driveResult, mediaItems]);

  const handleConnectDrive = async () => {
    setDriveConnecting(true);
    try {
      const result = await connectGoogleDriveAccess();
      if (!result.ok) {
        onNotify(result.reason || 'Could not authorize Google Drive.', true);
        return;
      }
      setDriveConnected(true);
      onNotify('Google Drive read-only access connected for private file inspection.');
      if (driveUrl.trim()) {
        void handleInspectDrive(driveUrl.trim());
      }
    } finally {
      setDriveConnecting(false);
    }
  };

  const handleInspectDrive = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? driveUrl).trim();
    setDriveError('');
    if (drivePrivatePreviewUrl) {
      URL.revokeObjectURL(drivePrivatePreviewUrl);
      setDrivePrivatePreviewUrl('');
    }

    const parsed = parseGoogleDriveLink(targetUrl);
    if (!parsed.isValid) {
      setDriveResult(null);
      setDriveError(parsed.error || 'Please paste a valid Google Drive file-sharing URL.');
      return;
    }

    setDriveLoading(true);
    try {
      const idToken = await getAdminIdToken(false);
      if (!idToken) {
        setDriveError('Admin authentication required to inspect Google Drive links.');
        return;
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      };
      const driveToken = getDriveAccessToken();
      if (driveToken) {
        headers['X-Drive-Access-Token'] = driveToken;
      }

      const res = await fetch('/api/media/inspect-drive', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.driveAuthExpired) {
          setDriveConnected(false);
        }
        setDriveResult(null);
        setDriveError(data.error || 'Unable to inspect Google Drive link.');
        return;
      }

      setDriveResult(data);
      const baseName = String(data.fileName || '').replace(/\.[^.]+$/, '');
      setDriveTitle(baseName || `Drive Asset (${String(data.externalId).slice(0, 8)})`);
      setDriveDescription('');

      // If private authorized file, stream preview securely via Blob object URL
      if (data.requiresDriveAuthPreview && driveToken && data.externalId) {
        try {
          const streamRes = await fetch(`/api/media/drive-proxy/${encodeURIComponent(data.externalId)}`, {
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Drive-Access-Token': driveToken,
            },
          });
          if (streamRes.ok) {
            const blob = await streamRes.blob();
            setDrivePrivatePreviewUrl(URL.createObjectURL(blob));
          }
        } catch {
          // Non-fatal fallback
        }
      }
    } catch {
      setDriveError('Network error while checking Google Drive permissions.');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleSaveDrive = async () => {
    if (!driveResult) return;
    if (driveDuplicate.isDuplicate) {
      onNotify(driveDuplicate.matchReason || 'This Google Drive file is already saved.', true);
      return;
    }
    setDriveSaving(true);
    try {
      const id = await createMediaItem({
        title: driveTitle.trim() || driveResult.fileName,
        description: driveDescription.trim(),
        sourceType: 'google_drive',
        mediaKind: driveResult.mediaKind,
        originalUrl: driveResult.originalUrl,
        playbackUrl: driveResult.playbackUrl,
        embedUrl: driveResult.embedUrl,
        thumbnailUrl: driveResult.thumbnailUrl || '',
        fileName: driveResult.fileName,
        mimeType: driveResult.mimeType || 'application/octet-stream',
        fileSizeBytes: Number(driveResult.fileSizeBytes) || 0,
        width: driveResult.width,
        height: driveResult.height,
        durationSeconds: driveResult.durationSeconds,
        categories: driveCategories,
        tags: parseTagsText(driveTagsText),
        availabilityStatus: driveResult.availabilityStatus,
        statusNote: driveResult.statusNote,
        qualityPreserved: true,
        externalId: driveResult.externalId,
        lastCheckedAtMs: Date.now(),
      });
      onNotify('Google Drive media saved to Media Library.');
      setDriveUrl('');
      setDriveResult(null);
      setDriveTitle('');
      setDriveDescription('');
      if (drivePrivatePreviewUrl) {
        URL.revokeObjectURL(drivePrivatePreviewUrl);
        setDrivePrivatePreviewUrl('');
      }
      onSaved(id, 'google_drive');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save Google Drive file.', true);
    } finally {
      setDriveSaving(false);
    }
  };

  // ============================================================================
  // SOURCE C: Device Upload Queue State
  // ============================================================================
  const deviceInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preserveOriginalQuality, setPreserveOriginalQuality] = useState(true);
  const [queue, setQueue] = useState<DeviceQueueEntry[]>([]);

  useEffect(() => {
    return () => {
      queue.forEach((entry) => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      });
    };
    // Cleanup only on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFilesToQueue = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    const availableSlots = Math.max(0, limits.maxBatchFiles - queue.length);
    const slice = incoming.slice(0, availableSlots);
    if (incoming.length > availableSlots) {
      onNotify(
        `Maximum batch size is ${limits.maxBatchFiles} queued files at once. Extra files were skipped.`,
        true,
      );
    }

    const added: DeviceQueueEntry[] = slice.map((file) => {
      const check = validateClientMediaFile(
        { name: file.name, type: file.type, size: file.size },
        limits,
      );
      const dup = detectDuplicateMedia(
        {
          sourceType: 'device_upload',
          fileName: file.name,
          fileSizeBytes: file.size,
        },
        mediaItems,
      );
      return {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: check.isValid ? URL.createObjectURL(file) : '',
        mediaKind: check.mediaKind || 'image',
        mimeType: check.canonicalMime || file.type || 'application/octet-stream',
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        description: '',
        categories: [],
        tagsText: '',
        status: check.isValid ? 'pending' : 'error',
        progress: 0,
        validationError: check.isValid ? undefined : check.error,
        duplicateWarning: dup.isDuplicate ? dup.matchReason : undefined,
      };
    });

    setQueue((prev) => [...prev, ...added]);
  };

  const updateQueueEntry = (localId: string, patch: Partial<DeviceQueueEntry>) => {
    setQueue((prev) => prev.map((e) => (e.localId === localId ? { ...e, ...patch } : e)));
  };

  const removeQueueEntry = (localId: string) => {
    setQueue((prev) => {
      const target = prev.find((e) => e.localId === localId);
      if (target) {
        target.xhr?.abort();
        if (target.previewUrl) URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((e) => e.localId !== localId);
    });
  };

  const replaceQueueFile = (localId: string, nextFile: File) => {
    const check = validateClientMediaFile(
      { name: nextFile.name, type: nextFile.type, size: nextFile.size },
      limits,
    );
    const dup = detectDuplicateMedia(
      {
        sourceType: 'device_upload',
        fileName: nextFile.name,
        fileSizeBytes: nextFile.size,
      },
      mediaItems,
    );
    setQueue((prev) =>
      prev.map((e) => {
        if (e.localId !== localId) return e;
        e.xhr?.abort();
        if (e.previewUrl) URL.revokeObjectURL(e.previewUrl);
        return {
          ...e,
          file: nextFile,
          previewUrl: check.isValid ? URL.createObjectURL(nextFile) : '',
          mediaKind: check.mediaKind || 'image',
          mimeType: check.canonicalMime || nextFile.type || 'application/octet-stream',
          title: nextFile.name.replace(/\.[^.]+$/, '') || nextFile.name,
          status: check.isValid ? 'pending' : 'error',
          progress: 0,
          error: undefined,
          validationError: check.isValid ? undefined : check.error,
          duplicateWarning: dup.isDuplicate ? dup.matchReason : undefined,
          xhr: undefined,
        };
      }),
    );
  };

  const uploadSingleEntry = async (entry: DeviceQueueEntry) => {
    if (entry.validationError) return;
    const token = await getAdminIdToken(false);
    if (!token) {
      updateQueueEntry(entry.localId, {
        status: 'error',
        error: 'Admin sign-in expired. Please refresh sign-in.',
      });
      return;
    }

    let fileToUpload = entry.file;
    if (!preserveOriginalQuality && entry.mediaKind === 'image') {
      fileToUpload = await compressImageForOptionalUpload(entry.file);
    }

    updateQueueEntry(entry.localId, { status: 'uploading', progress: 2, error: undefined });

    const xhr = new XMLHttpRequest();
    updateQueueEntry(entry.localId, { xhr });

    const uploadResp = await new Promise<{
      ok: boolean;
      storageKey?: string;
      storageUrl?: string;
      fileName?: string;
      mimeType?: string;
      mediaKind?: MediaKind;
      fileSizeBytes?: number;
      sha256?: string;
      error?: string;
      cancelled?: boolean;
    }>((resolve) => {
      xhr.open('POST', '/api/media/upload');
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          const pct = Math.min(96, Math.round((evt.loaded / Math.max(1, evt.total)) * 100));
          updateQueueEntry(entry.localId, { progress: pct });
        }
      };

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && json.ok) {
            resolve(json);
          } else {
            resolve({ ok: false, error: json.error || `Upload failed (${xhr.status})` });
          }
        } catch {
          resolve({ ok: false, error: 'Unexpected upload response from server.' });
        }
      };

      xhr.onerror = () => resolve({ ok: false, error: 'Network error during file upload.' });
      xhr.onabort = () => resolve({ ok: false, cancelled: true, error: 'Upload cancelled.' });

      const formData = new FormData();
      formData.append('file', fileToUpload);
      xhr.send(formData);
    });

    if (uploadResp.cancelled) {
      updateQueueEntry(entry.localId, { status: 'cancelled', progress: 0, xhr: undefined });
      return;
    }

    if (!uploadResp.ok || !uploadResp.storageUrl || !uploadResp.storageKey) {
      updateQueueEntry(entry.localId, {
        status: 'error',
        progress: 0,
        error: uploadResp.error || 'Upload failed.',
        xhr: undefined,
      });
      return;
    }

    // Check SHA-256 content deduplication before writing metadata
    const hashDup = detectDuplicateMedia(
      {
        sourceType: 'device_upload',
        sha256: uploadResp.sha256,
        originalUrl: uploadResp.storageUrl,
        fileName: uploadResp.fileName,
        fileSizeBytes: uploadResp.fileSizeBytes,
      },
      mediaItems,
    );
    if (hashDup.isDuplicate) {
      await fetch(`/api/media/file/${encodeURIComponent(uploadResp.storageKey)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
      updateQueueEntry(entry.localId, {
        status: 'error',
        progress: 0,
        error: hashDup.matchReason || 'Duplicate file already exists in Media Library.',
        duplicateWarning: hashDup.matchReason,
        xhr: undefined,
      });
      return;
    }

    updateQueueEntry(entry.localId, { status: 'saving', progress: 98, xhr: undefined });

    try {
      const savedId = await createMediaItem({
        title: entry.title.trim() || uploadResp.fileName || entry.file.name,
        description: entry.description.trim(),
        sourceType: 'device_upload',
        mediaKind: uploadResp.mediaKind || entry.mediaKind,
        originalUrl: uploadResp.storageUrl,
        playbackUrl: uploadResp.storageUrl,
        thumbnailUrl: (uploadResp.mediaKind || entry.mediaKind) === 'image' ? uploadResp.storageUrl : '',
        fileName: uploadResp.fileName || entry.file.name,
        mimeType: uploadResp.mimeType || entry.mimeType,
        fileSizeBytes: uploadResp.fileSizeBytes ?? fileToUpload.size,
        categories: entry.categories,
        tags: parseTagsText(entry.tagsText),
        availabilityStatus: 'ready',
        statusNote: preserveOriginalQuality
          ? 'Uploaded at original quality.'
          : 'Uploaded with optional WebP optimization.',
        qualityPreserved: preserveOriginalQuality,
        storageKey: uploadResp.storageKey,
        sha256: uploadResp.sha256,
        lastCheckedAtMs: Date.now(),
      });

      updateQueueEntry(entry.localId, { status: 'done', progress: 100 });
      onNotify(`"${entry.title || entry.file.name}" saved to Media Library.`);
      onSaved(savedId, 'device_upload');
    } catch (err) {
      // Clean up orphaned binary when Firestore metadata save fails
      await fetch(`/api/media/file/${encodeURIComponent(uploadResp.storageKey)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
      updateQueueEntry(entry.localId, {
        status: 'error',
        progress: 0,
        error: err instanceof Error ? err.message : 'Failed to save media record to library.',
      });
    }
  };

  const handleUploadAll = async () => {
    const readyEntries = queue.filter(
      (e) => (e.status === 'pending' || e.status === 'error' || e.status === 'cancelled') && !e.validationError,
    );
    for (const entry of readyEntries) {
      await uploadSingleEntry(entry);
    }
  };

  const toggleCategoryChip = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    category: string,
  ) => {
    setter(list.includes(category) ? list.filter((c) => c !== category) : [...list, category]);
  };

  const sourceTabs: {
    id: MediaSourceType;
    label: string;
    subtitle: string;
    icon: React.ElementType;
  }[] = [
    {
      id: 'instagram_reel',
      label: 'Instagram Reels Link',
      subtitle: 'Paste URL & embedded preview',
      icon: Instagram,
    },
    {
      id: 'google_drive',
      label: 'Google Drive Link',
      subtitle: 'Public or OAuth private files',
      icon: Cloud,
    },
    {
      id: 'device_upload',
      label: 'Upload from Device',
      subtitle: 'Images, video & audio files',
      icon: HardDrive,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Three Selectable Media Source Options */}
      <div
        role="tablist"
        aria-label="Choose media upload source"
        className="grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        {sourceTabs.map((tab) => {
          const Icon = tab.icon;
          const active = selectedSource === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedSource(tab.id)}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3.5 ${
                active
                  ? 'bg-[var(--periwinkle)]/14 border-[var(--periwinkle)] shadow-xs'
                  : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-[var(--periwinkle)] text-white'
                    : 'bg-[var(--surface-elevated)] text-[var(--ink-secondary)]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[var(--ink)]">{tab.label}</div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate">{tab.subtitle}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* SOURCE A: INSTAGRAM REELS LINK */}
      {selectedSource === 'instagram_reel' && (
        <section
          aria-label="Add Instagram Reel link"
          className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold tracking-tight">Import Instagram Reel</h3>
              <p className="text-xs text-[var(--ink-secondary)]">
                Supports standard and shared Instagram Reel links using official embedding and Meta oEmbed.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                limits.instagramOEmbedConfigured
                  ? 'bg-[var(--mint)]/20 border-[var(--mint)]/50 text-[var(--ink)]'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
              }`}
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>
                {limits.instagramOEmbedConfigured
                  ? 'Meta oEmbed Metadata Active'
                  : 'Official Embed Player Mode'}
              </span>
            </span>
          </div>

          <div className="space-y-2">
            <label htmlFor={igInputId} className="text-xs font-bold text-[var(--ink)] block">
              Instagram Reel URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={igInputId}
                type="url"
                value={igUrl}
                onChange={(e) => setIgUrl(e.target.value)}
                placeholder="https://www.instagram.com/reel/Cx123AbCdEf/"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] focus:border-[var(--periwinkle)] text-xs text-[var(--ink)] outline-none"
              />
              <button
                type="button"
                onClick={() => handlePasteClipboard(setIgUrl)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Paste Link</span>
              </button>
              <button
                type="button"
                onClick={() => handleInspectInstagram()}
                disabled={igLoading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--periwinkle)' }}
              >
                {igLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{igLoading ? 'Checking…' : 'Fetch Preview'}</span>
              </button>
            </div>
          </div>

          {igError && (
            <div
              role="alert"
              className="rounded-2xl p-3.5 bg-[#FFF2F2] dark:bg-[#3A171B] border border-[#E5484D]/40 text-xs font-semibold text-[#A31B1F] dark:text-[#FF9A9E] flex items-start gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{igError}</span>
            </div>
          )}

          {igResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-[var(--border-subtle)]">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Embedded Player Preview</span>
                  <a
                    href={igResult.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--periwinkle)] hover:underline text-[11px]"
                  >
                    <span>Open Original</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
                <div className="aspect-[9/16] max-w-[290px] w-full rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-black shadow-md">
                  <iframe
                    src={igResult.embedUrl}
                    title={igTitle || 'Instagram Reel preview'}
                    className="w-full h-full border-0"
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
                {igResult.statusNote && (
                  <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                    {igResult.statusNote}
                  </p>
                )}
              </div>

              <div className="lg:col-span-7 space-y-4">
                {igDuplicate.isDuplicate && (
                  <div
                    role="alert"
                    className="rounded-xl p-3 bg-[var(--apricot)]/20 border border-[var(--apricot)]/55 text-xs font-bold flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{igDuplicate.matchReason}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="ig-title" className="text-xs font-bold block">
                    Title
                  </label>
                  <input
                    id="ig-title"
                    type="text"
                    value={igTitle}
                    onChange={(e) => setIgTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ig-desc" className="text-xs font-bold block">
                    Description / Caption Notes
                  </label>
                  <textarea
                    id="ig-desc"
                    rows={3}
                    value={igDescription}
                    onChange={(e) => setIgDescription(e.target.value)}
                    placeholder="Add campaign notes or caption details…"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold block">Categories</span>
                  <div className="flex flex-wrap gap-1.5">
                    {allCategoryChoices.map((cat) => {
                      const picked = igCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategoryChip(igCategories, setIgCategories, cat)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            picked
                              ? 'bg-[var(--periwinkle)] text-white border-transparent'
                              : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ig-tags" className="text-xs font-bold block">
                    Tags (comma separated)
                  </label>
                  <input
                    id="ig-tags"
                    type="text"
                    value={igTagsText}
                    onChange={(e) => setIgTagsText(e.target.value)}
                    placeholder="ugc, beauty, launch"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={igSaving || igDuplicate.isDuplicate}
                    onClick={handleSaveInstagram}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--obsidian)' }}
                  >
                    {igSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>{igSaving ? 'Saving…' : 'Save Reel to Media Library'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SOURCE B: GOOGLE DRIVE LINK */}
      {selectedSource === 'google_drive' && (
        <section
          aria-label="Add Google Drive file link"
          className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold tracking-tight">Import from Google Drive</h3>
              <p className="text-xs text-[var(--ink-secondary)]">
                Supports public Drive sharing links directly, or authorize Google Drive read-only access for private files.
              </p>
            </div>
            <button
              type="button"
              onClick={handleConnectDrive}
              disabled={driveConnecting}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer disabled:opacity-60 ${
                driveConnected
                  ? 'bg-[var(--mint)]/22 border-[var(--mint)]/55 text-[var(--ink)]'
                  : 'bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--ink)]'
              }`}
            >
              {driveConnecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{driveConnected ? 'Google Drive Connected' : 'Connect Google Drive'}</span>
            </button>
          </div>

          <div className="space-y-2">
            <label htmlFor={driveInputId} className="text-xs font-bold block">
              Google Drive Sharing Link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={driveInputId}
                type="url"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/<FILE_ID>/view?usp=sharing"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] focus:border-[var(--periwinkle)] text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => handlePasteClipboard(setDriveUrl)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Paste Link</span>
              </button>
              <button
                type="button"
                onClick={() => handleInspectDrive()}
                disabled={driveLoading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--periwinkle)' }}
              >
                {driveLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{driveLoading ? 'Inspecting…' : 'Inspect File'}</span>
              </button>
            </div>
          </div>

          {driveError && (
            <div
              role="alert"
              className="rounded-2xl p-3.5 bg-[#FFF2F2] dark:bg-[#3A171B] border border-[#E5484D]/40 text-xs font-semibold text-[#A31B1F] dark:text-[#FF9A9E] flex items-start gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{driveError}</span>
            </div>
          )}

          {driveResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-[var(--border-subtle)]">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Drive Media Preview</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      driveResult.availabilityStatus === 'ready'
                        ? 'bg-[var(--mint)]/25 text-[var(--ink)]'
                        : 'bg-[var(--apricot)]/30 text-[var(--ink)]'
                    }`}
                  >
                    {driveResult.availabilityStatus}
                  </span>
                </div>

                {driveResult.availabilityStatus === 'restricted' && !drivePrivatePreviewUrl ? (
                  <div className="rounded-2xl border border-[var(--apricot)]/55 bg-[var(--apricot)]/15 p-4 space-y-2 text-xs">
                    <p className="font-extrabold">Permission Required</p>
                    <p className="text-[var(--ink-secondary)] leading-relaxed">
                      {driveResult.statusNote ||
                        'Open Share in Google Drive and choose "Anyone with the link — Viewer", or click Connect Google Drive above.'}
                    </p>
                  </div>
                ) : drivePrivatePreviewUrl ? (
                  driveResult.mediaKind === 'video' ? (
                    <video
                      src={drivePrivatePreviewUrl}
                      controls
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-black max-h-80"
                    />
                  ) : driveResult.mediaKind === 'audio' ? (
                    <audio src={drivePrivatePreviewUrl} controls className="w-full" />
                  ) : (
                    <img
                      src={drivePrivatePreviewUrl}
                      alt={driveTitle || driveResult.fileName}
                      className="w-full rounded-2xl border border-[var(--border-subtle)] object-contain max-h-80 bg-[var(--surface-subtle)]"
                    />
                  )
                ) : driveResult.mediaKind === 'image' && driveResult.playbackUrl ? (
                  <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                    <ResilientImage
                      src={driveResult.playbackUrl}
                      alt={driveTitle || driveResult.fileName}
                      className="w-full max-h-80 object-contain"
                      fallbackTitle={driveResult.fileName}
                    />
                  </div>
                ) : (
                  <div className="aspect-video w-full rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-black">
                    <iframe
                      src={driveResult.embedUrl}
                      title={driveTitle || driveResult.fileName}
                      className="w-full h-full border-0"
                      allow="autoplay; fullscreen"
                    />
                  </div>
                )}

                <div className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] p-3 text-[11px] space-y-1">
                  <div className="font-bold truncate">{driveResult.fileName}</div>
                  <div className="text-[var(--ink-secondary)]">
                    {driveResult.mimeType} ·{' '}
                    {driveResult.fileSizeBytes > 0 ? formatBytes(driveResult.fileSizeBytes) : 'Size via Drive'}
                    {driveResult.width && driveResult.height
                      ? ` · ${driveResult.width}×${driveResult.height}`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                {driveDuplicate.isDuplicate && (
                  <div
                    role="alert"
                    className="rounded-xl p-3 bg-[var(--apricot)]/20 border border-[var(--apricot)]/55 text-xs font-bold flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{driveDuplicate.matchReason}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="drive-title" className="text-xs font-bold block">
                    Title
                  </label>
                  <input
                    id="drive-title"
                    type="text"
                    value={driveTitle}
                    onChange={(e) => setDriveTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="drive-desc" className="text-xs font-bold block">
                    Description
                  </label>
                  <textarea
                    id="drive-desc"
                    rows={3}
                    value={driveDescription}
                    onChange={(e) => setDriveDescription(e.target.value)}
                    placeholder="Notes about this Drive asset…"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold block">Categories</span>
                  <div className="flex flex-wrap gap-1.5">
                    {allCategoryChoices.map((cat) => {
                      const picked = driveCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategoryChip(driveCategories, setDriveCategories, cat)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            picked
                              ? 'bg-[var(--periwinkle)] text-white border-transparent'
                              : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="drive-tags" className="text-xs font-bold block">
                    Tags (comma separated)
                  </label>
                  <input
                    id="drive-tags"
                    type="text"
                    value={driveTagsText}
                    onChange={(e) => setDriveTagsText(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={driveSaving || driveDuplicate.isDuplicate}
                    onClick={handleSaveDrive}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--obsidian)' }}
                  >
                    {driveSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>{driveSaving ? 'Saving…' : 'Save Drive Media to Library'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SOURCE C: DEVICE FILE UPLOAD */}
      {selectedSource === 'device_upload' && (
        <section
          aria-label="Upload media from device"
          className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold tracking-tight">Upload from Device</h3>
              <p className="text-xs text-[var(--ink-secondary)]">
                Images (JPG, PNG, WebP, GIF up to {limits.maxImageMb} MB), Video (MP4, MOV, WebM up to{' '}
                {limits.maxVideoMb} MB), Audio (MP3, WAV, M4A up to {limits.maxAudioMb} MB).
              </p>
            </div>

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={preserveOriginalQuality}
                onChange={(e) => setPreserveOriginalQuality(e.target.checked)}
                className="accent-[#8A85E8] w-4 h-4"
              />
              <span>Preserve original quality</span>
            </label>
          </div>

          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                addFilesToQueue(e.dataTransfer.files);
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
              isDragging
                ? 'border-[var(--periwinkle)] bg-[var(--periwinkle)]/10'
                : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60'
            }`}
          >
            <Upload className="w-8 h-8 mx-auto text-[var(--periwinkle)] mb-2" aria-hidden="true" />
            <p className="text-sm font-extrabold">Drag &amp; drop media files here</p>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">
              Single or batch up to {limits.maxBatchFiles} files per queue
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => deviceInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
                style={{ backgroundColor: 'var(--periwinkle)' }}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Browse Files</span>
              </button>
              <input
                ref={deviceInputRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.webm,.mp3,.wav,.m4a"
                onChange={(e) => {
                  if (e.target.files) addFilesToQueue(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </div>
          </div>

          {/* Active Upload Queue */}
          {queue.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Upload Queue ({queue.length})</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      queue.forEach((e) => {
                        e.xhr?.abort();
                        if (e.previewUrl) URL.revokeObjectURL(e.previewUrl);
                      });
                      setQueue([]);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] text-xs font-bold cursor-pointer"
                  >
                    Clear Queue
                  </button>
                  <button
                    type="button"
                    onClick={handleUploadAll}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
                    style={{ backgroundColor: 'var(--obsidian)' }}
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload &amp; Save Valid Files</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {queue.map((entry) => (
                  <div
                    key={entry.localId}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
                  >
                    <div className="md:col-span-3">
                      <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[var(--surface-subtle)] border border-[var(--border-subtle)] flex items-center justify-center">
                        {entry.previewUrl && entry.mediaKind === 'image' ? (
                          <img
                            src={entry.previewUrl}
                            alt={entry.title}
                            className="w-full h-full object-cover"
                          />
                        ) : entry.previewUrl && entry.mediaKind === 'video' ? (
                          <video src={entry.previewUrl} controls className="w-full h-full object-cover" />
                        ) : entry.previewUrl && entry.mediaKind === 'audio' ? (
                          <div className="p-2 w-full space-y-2 text-center">
                            <FileAudio className="w-6 h-6 mx-auto text-[var(--periwinkle)]" aria-hidden="true" />
                            <audio src={entry.previewUrl} controls className="w-full" />
                          </div>
                        ) : (
                          <ImageIcon className="w-6 h-6 text-[var(--ink-muted)]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="mt-1.5 text-[11px] text-[var(--ink-muted)] truncate">
                        {entry.file.name} · {formatBytes(entry.file.size)}
                      </div>
                    </div>

                    <div className="md:col-span-9 space-y-3">
                      {entry.validationError && (
                        <div className="p-2.5 rounded-xl bg-[#E5484D]/15 text-[#A31B1F] dark:text-[#FF9A9E] text-xs font-bold">
                          {entry.validationError}
                        </div>
                      )}
                      {entry.duplicateWarning && (
                        <div className="p-2.5 rounded-xl bg-[var(--apricot)]/20 border border-[var(--apricot)]/50 text-xs font-bold">
                          {entry.duplicateWarning}
                        </div>
                      )}
                      {entry.error && !entry.validationError && (
                        <div className="p-2.5 rounded-xl bg-[#E5484D]/15 text-[#A31B1F] dark:text-[#FF9A9E] text-xs font-bold">
                          {entry.error}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold block mb-1">Title</label>
                          <input
                            type="text"
                            value={entry.title}
                            onChange={(e) => updateQueueEntry(entry.localId, { title: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold block mb-1">Tags</label>
                          <input
                            type="text"
                            value={entry.tagsText}
                            onChange={(e) =>
                              updateQueueEntry(entry.localId, { tagsText: e.target.value })
                            }
                            placeholder="branding, portrait, raw"
                            className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold block mb-1">Description</label>
                        <input
                          type="text"
                          value={entry.description}
                          onChange={(e) =>
                            updateQueueEntry(entry.localId, { description: e.target.value })
                          }
                          placeholder="Optional notes…"
                          className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {allCategoryChoices.map((cat) => {
                          const picked = entry.categories.includes(cat);
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() =>
                                updateQueueEntry(entry.localId, {
                                  categories: picked
                                    ? entry.categories.filter((c) => c !== cat)
                                    : [...entry.categories, cat],
                                })
                              }
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                picked
                                  ? 'bg-[var(--periwinkle)] text-white border-transparent'
                                  : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                              }`}
                            >
                              {cat}
                            </button>
                          );
                        })}
                      </div>

                      {/* Progress Bar */}
                      {(entry.status === 'uploading' ||
                        entry.status === 'saving' ||
                        entry.status === 'done') && (
                        <div className="space-y-1">
                          <div className="h-2 rounded-full bg-[var(--surface-card)] overflow-hidden">
                            <div
                              className="h-full transition-all duration-200 rounded-full"
                              style={{
                                width: `${entry.progress}%`,
                                backgroundColor:
                                  entry.status === 'done' ? '#24A16B' : 'var(--periwinkle)',
                              }}
                            />
                          </div>
                          <div className="text-[11px] font-mono text-[var(--ink-secondary)]">
                            {entry.status === 'saving'
                              ? 'Saving to library…'
                              : entry.status === 'done'
                                ? 'Uploaded & Saved'
                                : `Uploading ${entry.progress}%`}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {(entry.status === 'pending' ||
                          entry.status === 'error' ||
                          entry.status === 'cancelled') &&
                          !entry.validationError && (
                            <button
                              type="button"
                              onClick={() => uploadSingleEntry(entry)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--periwinkle)] text-white text-[11px] font-bold cursor-pointer"
                            >
                              {entry.status === 'error' || entry.status === 'cancelled' ? (
                                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <Upload className="w-3 h-3" aria-hidden="true" />
                              )}
                              <span>
                                {entry.status === 'error' || entry.status === 'cancelled'
                                  ? 'Retry Upload'
                                  : 'Upload & Save'}
                              </span>
                            </button>
                          )}

                        {(entry.status === 'uploading' || entry.status === 'saving') && (
                          <button
                            type="button"
                            onClick={() => entry.xhr?.abort()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E5484D]/15 text-[#E5484D] text-[11px] font-bold cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        )}

                        <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer">
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Replace</span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.webm,.mp3,.wav,.m4a"
                            onChange={(e) => {
                              const nextFile = e.target.files?.[0];
                              e.target.value = '';
                              if (nextFile) replaceQueueFile(entry.localId, nextFile);
                            }}
                            className="sr-only"
                          />
                        </label>

                        {entry.status === 'done' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E8254] dark:text-[#82D1AA]">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Saved</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => removeQueueEntry(entry.localId)}
                          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-[#E5484D] hover:bg-[#E5484D]/12 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
