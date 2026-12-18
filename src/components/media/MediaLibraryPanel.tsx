import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Film,
  HardDrive,
  Image as ImageIcon,
  Instagram,
  Loader2,
  Music,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getAdminIdToken, getDriveAccessToken } from '../../lib/firebase';
import { deleteMediaItem, updateMediaItem } from '../../services/portfolioStore';
import type {
  MediaAvailabilityStatus,
  MediaItem,
  MediaKind,
  MediaSourceType,
} from '../../types/portfolio';
import {
  DEFAULT_MEDIA_LIMITS,
  filterAndSortMediaItems,
  formatBytes,
  validateClientMediaFile,
  type MediaLibraryFilterState,
} from '../../utils/mediaValidation';
import { ResilientImage } from '../BentoPrimitives';
import { ConfirmActionModal } from '../admin/AdminSharedControls';

interface MediaLibraryPanelProps {
  mediaItems: MediaItem[];
  categories: string[];
  onNotify: (text: string, isError?: boolean) => void;
}

const SOURCE_LABELS: Record<MediaSourceType, { label: string; icon: React.ElementType }> = {
  instagram_reel: { label: 'Instagram', icon: Instagram },
  google_drive: { label: 'Google Drive', icon: Cloud },
  device_upload: { label: 'Device Upload', icon: HardDrive },
};

const STATUS_BADGES: Record<MediaAvailabilityStatus, string> = {
  ready: 'bg-[#82D1AA]/25 text-[#115E3B] dark:text-[#82D1AA]',
  embed_only: 'bg-[#8A85E8]/20 text-[#4943A8] dark:text-[#B9B6FF]',
  restricted: 'bg-[#FFC966]/30 text-[#7A4D00] dark:text-[#FFC966]',
  unavailable: 'bg-[#E5484D]/20 text-[#A31B1F] dark:text-[#FF9A9E]',
  processing: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]',
};

export function MediaLibraryPanel({
  mediaItems,
  categories,
  onNotify,
}: MediaLibraryPanelProps) {
  const [filters, setFilters] = useState<MediaLibraryFilterState>({
    search: '',
    sourceType: 'all',
    mediaKind: 'all',
    category: 'all',
    status: 'all',
    sortBy: 'newest',
  });

  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategories, setEditCategories] = useState<string[]>([]);
  const [editTagsText, setEditTagsText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allCategoryChoices = useMemo(
    () => Array.from(new Set([...categories, 'UGC Reels', 'Showreel / Motion'])),
    [categories],
  );

  const filteredItems = useMemo(
    () => filterAndSortMediaItems(mediaItems, filters),
    [mediaItems, filters],
  );

  const startEdit = (item: MediaItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditDescription(item.description);
    setEditCategories(item.categories || []);
    setEditTagsText((item.tags || []).join(', '));
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      const tags = Array.from(
        new Set(
          editTagsText
            .split(',')
            .map((t) => t.trim().replace(/^#/, ''))
            .filter(Boolean),
        ),
      ).slice(0, 16);

      await updateMediaItem(editingItem.id, editingItem, {
        title: editTitle.trim() || editingItem.title,
        description: editDescription.trim(),
        categories: editCategories,
        tags,
      });
      onNotify(`Updated "${editTitle.trim() || editingItem.title}".`);
      setEditingItem(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update media details.', true);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCopyOriginalUrl = async (item: MediaItem) => {
    const textToCopy = item.originalUrl || item.playbackUrl;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      onNotify('Unable to copy URL in this browser context.', true);
    }
  };

  const handleRecheckAvailability = async (item: MediaItem) => {
    setCheckingId(item.id);
    try {
      const token = await getAdminIdToken(false);
      if (!token) {
        onNotify('Admin authentication required.', true);
        return;
      }

      if (item.sourceType === 'instagram_reel') {
        const res = await fetch('/api/media/inspect-instagram', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ url: item.originalUrl }),
        });
        const data = await res.json().catch(() => ({}));
        const nextStatus: MediaAvailabilityStatus = res.ok
          ? data.availabilityStatus || 'embed_only'
          : data.availabilityStatus || 'unavailable';
        await updateMediaItem(item.id, item, {
          availabilityStatus: nextStatus,
          statusNote: data.statusNote || data.error || 'Checked availability.',
          thumbnailUrl: data.thumbnailUrl || item.thumbnailUrl,
          lastCheckedAtMs: Date.now(),
        });
        onNotify(`Re-checked Instagram Reel (${nextStatus}).`);
      } else if (item.sourceType === 'google_drive') {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };
        const driveToken = getDriveAccessToken();
        if (driveToken) headers['X-Drive-Access-Token'] = driveToken;

        const res = await fetch('/api/media/inspect-drive', {
          method: 'POST',
          headers,
          body: JSON.stringify({ url: item.originalUrl }),
        });
        const data = await res.json().catch(() => ({}));
        const nextStatus: MediaAvailabilityStatus = res.ok
          ? data.availabilityStatus || 'ready'
          : 'unavailable';
        await updateMediaItem(item.id, item, {
          availabilityStatus: nextStatus,
          statusNote: data.statusNote || data.error || 'Checked Google Drive status.',
          fileSizeBytes: typeof data.fileSizeBytes === 'number' ? data.fileSizeBytes : item.fileSizeBytes,
          thumbnailUrl: data.thumbnailUrl || item.thumbnailUrl,
          lastCheckedAtMs: Date.now(),
        });
        onNotify(`Re-checked Google Drive item (${nextStatus}).`);
      } else if (item.playbackUrl) {
        const head = await fetch(item.playbackUrl, { method: 'HEAD' });
        const nextStatus: MediaAvailabilityStatus = head.ok ? 'ready' : 'unavailable';
        await updateMediaItem(item.id, item, {
          availabilityStatus: nextStatus,
          statusNote: head.ok ? 'Stored file verified online.' : 'Stored file missing on server.',
          lastCheckedAtMs: Date.now(),
        });
        onNotify(`Checked uploaded file (${nextStatus}).`, !head.ok);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status check failed.', true);
    } finally {
      setCheckingId(null);
    }
  };

  const handleReplaceDeviceFile = async (item: MediaItem, nextFile: File) => {
    const check = validateClientMediaFile(
      { name: nextFile.name, type: nextFile.type, size: nextFile.size },
      DEFAULT_MEDIA_LIMITS,
    );
    if (!check.isValid) {
      onNotify(check.error || 'Unsupported file.', true);
      return;
    }

    const token = await getAdminIdToken(false);
    if (!token) {
      onNotify('Admin session required to replace files.', true);
      return;
    }

    setReplacingId(item.id);
    try {
      const formData = new FormData();
      formData.append('file', nextFile);
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const uploaded = await res.json().catch(() => ({}));
      if (!res.ok || !uploaded.storageUrl || !uploaded.storageKey) {
        throw new Error(uploaded.error || 'Replacement file upload failed.');
      }

      const oldStorageKey = item.storageKey;
      try {
        await updateMediaItem(item.id, item, {
          originalUrl: uploaded.storageUrl,
          playbackUrl: uploaded.storageUrl,
          thumbnailUrl: uploaded.mediaKind === 'image' ? uploaded.storageUrl : '',
          fileName: uploaded.fileName || nextFile.name,
          mimeType: uploaded.mimeType || item.mimeType,
          mediaKind: uploaded.mediaKind || item.mediaKind,
          fileSizeBytes: uploaded.fileSizeBytes ?? nextFile.size,
          storageKey: uploaded.storageKey,
          sha256: uploaded.sha256,
          availabilityStatus: 'ready',
          statusNote: 'Replaced with new original quality file.',
          lastCheckedAtMs: Date.now(),
        });
      } catch (fsErr) {
        // Roll back newly uploaded binary if Firestore update fails
        await fetch(`/api/media/file/${encodeURIComponent(uploaded.storageKey)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
        throw fsErr;
      }

      // Clean up old replaced binary after Firestore succeeds
      if (oldStorageKey && oldStorageKey !== uploaded.storageKey) {
        await fetch(`/api/media/file/${encodeURIComponent(oldStorageKey)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }

      onNotify(`Replaced media for "${item.title}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to replace media.', true);
    } finally {
      setReplacingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMediaItem(deleteTarget);
      onNotify(`Deleted "${deleteTarget.title}" from Media Library.`);
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete media item.', true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            placeholder="Search by title, tags, filename, or URL…"
            aria-label="Search media library"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
          />
        </div>

        <select
          value={filters.sourceType}
          onChange={(e) =>
            setFilters((f) => ({ ...f, sourceType: e.target.value as 'all' | MediaSourceType }))
          }
          aria-label="Filter by source"
          className="px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold outline-none"
        >
          <option value="all">All Sources</option>
          <option value="instagram_reel">Instagram Reels</option>
          <option value="google_drive">Google Drive</option>
          <option value="device_upload">Device Upload</option>
        </select>

        <select
          value={filters.mediaKind}
          onChange={(e) =>
            setFilters((f) => ({ ...f, mediaKind: e.target.value as 'all' | MediaKind }))
          }
          aria-label="Filter by media type"
          className="px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold outline-none"
        >
          <option value="all">All Types</option>
          <option value="image">Images</option>
          <option value="video">Video &amp; Reels</option>
          <option value="audio">Audio</option>
        </select>

        <select
          value={filters.status}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              status: e.target.value as 'all' | MediaAvailabilityStatus,
            }))
          }
          aria-label="Filter by availability status"
          className="px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="ready">Ready</option>
          <option value="embed_only">Embed Only</option>
          <option value="restricted">Restricted</option>
          <option value="unavailable">Unavailable</option>
        </select>

        <select
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          aria-label="Filter by category"
          className="px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold outline-none"
        >
          <option value="all">All Categories</option>
          {allCategoryChoices.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={filters.sortBy}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              sortBy: e.target.value as MediaLibraryFilterState['sortBy'],
            }))
          }
          aria-label="Sort media items"
          className="px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold outline-none"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="title_asc">Title A–Z</option>
          <option value="size_desc">Largest File Size</option>
        </select>
      </div>

      {/* Media Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-[24px] bg-[var(--surface-card)] border border-dashed border-[var(--border-subtle)] p-12 text-center space-y-2">
          <p className="text-sm font-extrabold">No media items match the current filters</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Add Instagram Reels, Google Drive assets, or direct device uploads using the Add Media panel above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const sourceMeta = SOURCE_LABELS[item.sourceType];
            const SourceIcon = sourceMeta.icon;
            const statusStyle = STATUS_BADGES[item.availabilityStatus] || STATUS_BADGES.ready;

            return (
              <article
                key={item.id}
                className="rounded-[22px] bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* Card Visual Preview */}
                  <div className="relative aspect-[16/10] bg-[var(--surface-subtle)] overflow-hidden">
                    {item.thumbnailUrl ? (
                      <ResilientImage
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        fallbackTitle={item.title}
                      />
                    ) : item.mediaKind === 'image' && item.playbackUrl ? (
                      <ResilientImage
                        src={item.playbackUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        fallbackTitle={item.title}
                      />
                    ) : item.mediaKind === 'video' &&
                      item.sourceType === 'device_upload' &&
                      item.playbackUrl ? (
                      <video
                        src={item.playbackUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[var(--ink-muted)]">
                        {item.mediaKind === 'audio' ? (
                          <Music className="w-7 h-7" aria-hidden="true" />
                        ) : item.mediaKind === 'video' ? (
                          <Film className="w-7 h-7" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="w-7 h-7" aria-hidden="true" />
                        )}
                        <span className="text-[11px] font-bold">{sourceMeta.label}</span>
                      </div>
                    )}

                    {/* Source & Status Overlay Pills */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold">
                        <SourceIcon className="w-3 h-3" aria-hidden="true" />
                        <span>{sourceMeta.label}</span>
                      </span>
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${statusStyle}`}
                      >
                        {item.availabilityStatus.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-extrabold tracking-tight line-clamp-1">
                        {item.title}
                      </h4>
                      <span className="text-[10px] font-mono text-[var(--ink-muted)] shrink-0">
                        {item.mediaKind.toUpperCase()}
                      </span>
                    </div>

                    {item.description && (
                      <p className="text-xs text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}

                    <div className="text-[11px] text-[var(--ink-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate max-w-[160px]">{item.fileName}</span>
                      {item.fileSizeBytes > 0 && (
                        <span>· {formatBytes(item.fileSizeBytes)}</span>
                      )}
                      {item.qualityPreserved && <span>· Original Quality</span>}
                    </div>

                    {(item.categories.length > 0 || item.tags.length > 0) && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {item.categories.map((cat) => (
                          <span
                            key={cat}
                            className="px-2 py-0.5 rounded-md bg-[var(--periwinkle)]/15 text-[var(--periwinkle)] text-[10px] font-bold"
                          >
                            {cat}
                          </span>
                        ))}
                        {item.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] text-[var(--ink-secondary)] text-[10px] font-semibold"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]/55 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-[11px] font-bold cursor-pointer"
                  >
                    <Eye className="w-3 h-3" aria-hidden="true" />
                    <span>Preview</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-[11px] font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  {item.sourceType === 'device_upload' && (
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-[11px] font-bold cursor-pointer">
                      {replacingId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>Replace</span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.webm,.mp3,.wav,.m4a"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void handleReplaceDeviceFile(item, f);
                        }}
                        className="sr-only"
                      />
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopyOriginalUrl(item)}
                    aria-label={`Copy URL for ${item.title}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3 h-3 text-[#24A16B]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{copiedId === item.id ? 'Copied' : 'URL'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={checkingId === item.id}
                    onClick={() => handleRecheckAvailability(item)}
                    aria-label={`Check status for ${item.title}`}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${checkingId === item.id ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete ${item.title}`}
                    className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[#E5484D] hover:bg-[#E5484D]/12 text-[11px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Media Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-preview-heading"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-3xl rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-hidden shadow-2xl text-[var(--ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 id="media-preview-heading" className="text-base font-extrabold truncate">
                  {previewItem.title}
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {SOURCE_LABELS[previewItem.sourceType].label} · {previewItem.mimeType}
                  {previewItem.fileSizeBytes > 0 ? ` · ${formatBytes(previewItem.fileSizeBytes)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewItem.originalUrl && (
                  <a
                    href={previewItem.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] text-xs font-bold"
                  >
                    <span>Open Original</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label="Close media preview"
                  className="w-9 h-9 rounded-full bg-[var(--surface-elevated)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-5 bg-black/90 flex items-center justify-center min-h-[260px] max-h-[70vh] overflow-auto">
              {previewItem.embedUrl &&
              (previewItem.sourceType === 'instagram_reel' ||
                (previewItem.sourceType === 'google_drive' && previewItem.mediaKind !== 'image')) ? (
                <iframe
                  src={previewItem.embedUrl}
                  title={previewItem.title}
                  className={`border-0 rounded-2xl ${
                    previewItem.sourceType === 'instagram_reel'
                      ? 'w-[320px] h-[540px]'
                      : 'w-full aspect-video max-h-[60vh]'
                  }`}
                  allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : previewItem.mediaKind === 'image' ? (
                <ResilientImage
                  src={previewItem.playbackUrl || previewItem.thumbnailUrl}
                  alt={previewItem.title}
                  className="max-h-[64vh] w-auto object-contain rounded-xl"
                  fallbackTitle={previewItem.title}
                />
              ) : previewItem.mediaKind === 'video' ? (
                <video
                  src={previewItem.playbackUrl}
                  controls
                  autoPlay
                  className="max-h-[64vh] w-full rounded-xl"
                />
              ) : (
                <audio src={previewItem.playbackUrl} controls className="w-full max-w-md" />
              )}
            </div>

            {(previewItem.statusNote || previewItem.description) && (
              <div className="px-5 py-3 border-t border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)] space-y-1">
                {previewItem.description && <p>{previewItem.description}</p>}
                {previewItem.statusNote && (
                  <p className="text-[11px] text-[var(--ink-muted)]">{previewItem.statusNote}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-media-heading"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingItem(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-2xl text-[var(--ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-media-heading" className="text-base font-extrabold">
                Edit Media Details
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Close edit dialog"
                className="w-8 h-8 rounded-full bg-[var(--surface-elevated)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="edit-media-title" className="text-xs font-bold block mb-1">
                  Title
                </label>
                <input
                  id="edit-media-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <label htmlFor="edit-media-desc" className="text-xs font-bold block mb-1">
                  Description
                </label>
                <textarea
                  id="edit-media-desc"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <span className="text-xs font-bold block mb-1.5">Categories</span>
                <div className="flex flex-wrap gap-1.5">
                  {allCategoryChoices.map((cat) => {
                    const picked = editCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setEditCategories(
                            picked
                              ? editCategories.filter((c) => c !== cat)
                              : [...editCategories, cat],
                          )
                        }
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
              <div>
                <label htmlFor="edit-media-tags" className="text-xs font-bold block mb-1">
                  Tags (comma separated)
                </label>
                <input
                  id="edit-media-tags"
                  type="text"
                  value={editTagsText}
                  onChange={(e) => setEditTagsText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl bg-[var(--surface-elevated)] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--obsidian)' }}
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>Save Details</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title || 'media item'}"?`}
        description="This permanently removes the media entry from your Media Library and cleans up any uploaded server file."
        confirmLabel="Delete Permanently"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
