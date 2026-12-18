import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Film,
  Image as ImageIcon,
  Loader2,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MediaItem } from '../../types/portfolio';
import {
  deleteMediaItem,
  updateMediaItemMetadata,
  uploadDeviceMediaFileToServer,
} from '../../services/portfolioStore';
import {
  DEVICE_MEDIA_ACCEPT_ALL,
  filterAndSortMediaItems,
  formatMediaFileSize,
  validateDeviceMediaFile,
} from '../../utils/mediaValidation';
import { formatDuration } from '../../utils/portfolioLogic';
import { ResilientImage } from '../BentoPrimitives';
import { ConfirmActionModal } from './ConfirmActionModal';

interface MediaLibraryTabProps {
  mediaItems: MediaItem[];
  onNotify: (msg: string, isError?: boolean) => void;
}

interface UploadQueueRow {
  localId: string;
  fileName: string;
  sizeBytes: number;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

export function MediaLibraryTab({ mediaItems, onNotify }: MediaLibraryTabProps) {
  const [filterKind, setFilterKind] = useState<'all' | 'image' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueRow[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTags, setEditTags] = useState('');
  const [savingMetaId, setSavingMetaId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeAbortRef = useRef<Map<string, AbortController>>(new Map());

  const imageCount = useMemo(
    () => mediaItems.filter((item) => item.kind === 'image').length,
    [mediaItems],
  );
  const videoCount = useMemo(
    () => mediaItems.filter((item) => item.kind === 'video').length,
    [mediaItems],
  );

  const visibleItems = useMemo(
    () => filterAndSortMediaItems(mediaItems, filterKind, searchQuery),
    [mediaItems, filterKind, searchQuery],
  );

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    let successCount = 0;
    for (const file of files) {
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const validation = validateDeviceMediaFile(file, { expectedKind: 'any' });
      if (!validation.ok) {
        setUploadQueue((prev) => [
          {
            localId,
            fileName: file.name,
            sizeBytes: file.size,
            progress: 0,
            status: 'error',
            error: validation.reason || 'Unsupported media file.',
          },
          ...prev,
        ]);
        onNotify(validation.reason || `${file.name} rejected.`, true);
        continue;
      }

      const controller = new AbortController();
      activeAbortRef.current.set(localId, controller);
      setUploadQueue((prev) => [
        {
          localId,
          fileName: file.name,
          sizeBytes: file.size,
          progress: 2,
          status: 'uploading',
        },
        ...prev,
      ]);

      try {
        await uploadDeviceMediaFileToServer(file, {
          expectedKind: 'any',
          usedIn: ['Media Library'],
          signal: controller.signal,
          onProgress: (pct) => {
            setUploadQueue((prev) =>
              prev.map((row) => (row.localId === localId ? { ...row, progress: pct } : row)),
            );
          },
        });
        successCount += 1;
        setUploadQueue((prev) =>
          prev.map((row) =>
            row.localId === localId ? { ...row, progress: 100, status: 'done' } : row,
          ),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        setUploadQueue((prev) =>
          prev.map((row) =>
            row.localId === localId ? { ...row, status: 'error', error: msg } : row,
          ),
        );
        if (msg !== 'Upload cancelled.') {
          onNotify(`${file.name}: ${msg}`, true);
        }
      } finally {
        activeAbortRef.current.delete(localId);
      }
    }

    if (successCount > 0) {
      onNotify(
        `Uploaded ${successCount} ${successCount === 1 ? 'file' : 'files'} from your device.`,
      );
    }
  };

  const handleCancelRow = (localId: string) => {
    activeAbortRef.current.get(localId)?.abort();
  };

  const startEditingItem = (item: MediaItem) => {
    setEditingItemId(item.id);
    setEditTitle(item.title);
    setEditTags((item.tags || []).join(', '));
  };

  const handleSaveMeta = async (item: MediaItem) => {
    setSavingMetaId(item.id);
    try {
      await updateMediaItemMetadata(item.id, {
        title: editTitle,
        description: item.description,
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setEditingItemId(null);
      onNotify('Media metadata saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update media details.', true);
    } finally {
      setSavingMetaId(null);
    }
  };

  const handleCopyUrl = async (item: MediaItem) => {
    const fullUrl =
      typeof window !== 'undefined' && item.url.startsWith('/')
        ? `${window.location.origin}${item.url}`
        : item.url;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(item.url);
      }
      setCopiedId(item.id);
      onNotify(`Copied media path: ${fullUrl}`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('Could not copy URL to clipboard.', true);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMediaItem(deleteTarget);
      onNotify(`Deleted "${deleteTarget.title}" from Media Library.`);
      if (previewItem?.id === deleteTarget.id) setPreviewItem(null);
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete media file.', true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Device Dropzone Card */}
      <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#111111]">
              Media &amp; Device Uploads
            </h2>
            <p className="text-xs sm:text-sm text-[#55555B] mt-1">
              Upload original-resolution images and videos directly from your computer or phone, then
              reuse them across reels, projects, and sections.
            </p>
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-extrabold cursor-pointer shrink-0 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Select Images or Videos from Device</span>
            <input
              type="file"
              multiple
              accept={DEVICE_MEDIA_ACCEPT_ALL}
              onChange={(e) => {
                if (e.target.files) void processFiles(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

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
              void processFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            isDragging
              ? 'border-[#8A85E8] bg-[#F4F3FE]'
              : 'border-black/15 bg-[#F7F7F8] hover:border-black/30'
          }`}
        >
          <div className="max-w-md mx-auto space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-white border border-black/10 mx-auto flex items-center justify-center text-[#111111]">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[#111111]">
              Drag &amp; drop images or videos here, or browse from your device
            </p>
            <p className="text-[11px] text-[#66666D] leading-relaxed">
              Images: JPG, JPEG, PNG, WebP, GIF (up to 25 MB) · Videos: MP4, MOV, WebM (up to 150 MB)
            </p>
          </div>
        </div>

        {/* Upload Queue Progress */}
        {uploadQueue.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#111111]">Upload Activity</p>
              <button
                type="button"
                onClick={() =>
                  setUploadQueue((prev) => prev.filter((row) => row.status === 'uploading'))
                }
                className="text-[11px] font-semibold text-[#5E58CE] hover:underline cursor-pointer"
              >
                Clear Completed
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {uploadQueue.map((row) => (
                <div
                  key={row.localId}
                  className="rounded-xl bg-[#F7F7F8] border border-black/10 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#111111] truncate">{row.fileName}</p>
                    {row.status === 'uploading' ? (
                      <button
                        type="button"
                        onClick={() => handleCancelRow(row.localId)}
                        className="text-[10px] font-bold text-[#C52929] hover:underline cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    ) : row.status === 'done' ? (
                      <span className="text-[10px] font-bold text-[#1D7A46] shrink-0">Saved</span>
                    ) : (
                      <span className="text-[10px] font-bold text-[#C52929] shrink-0">Failed</span>
                    )}
                  </div>
                  {row.status === 'uploading' && (
                    <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                      <div
                        className="h-full bg-[#8A85E8] transition-all"
                        style={{ width: `${row.progress}%` }}
                      />
                    </div>
                  )}
                  <p className="text-[10px] font-mono text-[#66666D]">
                    {row.status === 'error'
                      ? row.error
                      : `${formatMediaFileSize(row.sizeBytes)} · ${row.progress}%`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Library Filter, Search & Asset Grid */}
      <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-[#ECECEE] p-1 rounded-xl self-start">
            {(
              [
                { id: 'all', label: `All (${mediaItems.length})` },
                { id: 'image', label: `Images (${imageCount})` },
                { id: 'video', label: `Videos (${videoCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterKind(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  filterKind === opt.id
                    ? 'bg-[#111111] text-white'
                    : 'text-[#4A4A50] hover:text-[#111111]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-3.5 h-3.5 text-[#66666D] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, filename, or tags..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs text-[#111111]"
            />
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <div className="rounded-2xl bg-[#F7F7F8] border border-dashed border-black/15 p-10 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#111111]">No media files yet</p>
            <p className="text-xs text-[#66666D]">
              Upload images or videos above, or directly from any project, reel, hero portrait, or
              custom section field.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleItems.map((item) => {
              const isEditing = editingItemId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#F7F7F8] border border-black/[0.08] overflow-hidden flex flex-col justify-between"
                >
                  <div className="relative h-44 bg-[#121214] flex items-center justify-center overflow-hidden">
                    {item.kind === 'video' ? (
                      <video
                        src={item.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <ResilientImage
                        src={item.url}
                        alt={item.title}
                        className="w-full h-full object-contain"
                        fallbackTitle={item.title}
                      />
                    )}
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/75 text-white font-mono text-[10px] font-bold inline-flex items-center gap-1 pointer-events-none">
                      {item.kind === 'video' ? (
                        <Film className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{item.kind.toUpperCase()}</span>
                    </span>
                  </div>

                  <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Media title"
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-black/12 text-xs font-bold"
                        />
                        <input
                          type="text"
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="Tags (comma-separated)"
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-black/12 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingMetaId === item.id}
                            onClick={() => void handleSaveMeta(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111111] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {savingMetaId === item.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Save className="w-3 h-3" />
                            )}
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingItemId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-black/10 text-[11px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#111111] truncate">
                            {item.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => startEditingItem(item)}
                            className="text-[11px] font-bold text-[#5E58CE] hover:underline shrink-0 cursor-pointer"
                          >
                            Edit Info
                          </button>
                        </div>
                        <p className="text-[10px] font-mono text-[#66666D] truncate">
                          {formatMediaFileSize(item.sizeBytes)}
                          {item.width && item.height ? ` · ${item.width}×${item.height}px` : ''}
                          {typeof item.durationSeconds === 'number' && item.durationSeconds > 0
                            ? ` · ${formatDuration(item.durationSeconds)}`
                            : ''}
                        </p>
                        {item.tags.length > 0 && (
                          <p className="text-[10px] text-[#5E58CE] truncate">
                            Tags: {item.tags.join(', ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/[0.06]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white text-[11px] font-bold cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3 h-3 text-[#1D7A46]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{copiedId === item.id ? 'Copied' : 'Copy URL'}</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 rounded-lg bg-white border border-black/10 text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Media Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-preview-dialog-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-[26px] bg-[#141417] border border-white/12 text-white overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 id="media-preview-dialog-title" className="text-sm font-bold truncate">
                  {previewItem.title}
                </h3>
                <p className="text-[11px] font-mono text-white/60 truncate">
                  {previewItem.originalName} · {formatMediaFileSize(previewItem.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close media preview"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-black p-4 flex items-center justify-center max-h-[75vh]">
              {previewItem.kind === 'video' ? (
                <video
                  src={previewItem.url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[68vh] w-full object-contain"
                />
              ) : (
                <ResilientImage
                  src={previewItem.url}
                  alt={previewItem.title}
                  className="max-h-[68vh] w-auto object-contain"
                  fallbackTitle={previewItem.title}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Uploaded Media"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" from both the Media Library and server storage? Any project or reel still linking to this URL should be updated afterward.`
            : ''
        }
        confirmLabel="Delete Media"
        variant="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
