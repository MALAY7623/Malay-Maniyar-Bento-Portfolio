import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Film, FolderOpen, Image as ImageIcon, Search, Upload, X } from 'lucide-react';
import type { MediaItem } from '../../types/portfolio';
import { uploadDeviceMediaFileToServer } from '../../services/portfolioStore';
import { normalizeImageUrl } from '../../utils/imageUrl';
import {
  DEVICE_IMAGE_ACCEPT,
  DEVICE_MEDIA_ACCEPT_ALL,
  DEVICE_VIDEO_ACCEPT,
  filterAndSortMediaItems,
  formatMediaFileSize,
  isSafeMediaPlaybackUrl,
  type MediaKind,
  validateDeviceMediaFile,
} from '../../utils/mediaValidation';
import { ResilientImage } from '../BentoPrimitives';

export interface DeviceMediaUploadFieldProps {
  label: string;
  value: string;
  mode: MediaKind | 'any';
  mediaItems: MediaItem[];
  onChange: (nextUrl: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  onMediaUploaded?: (url: string, item: MediaItem) => void;
  usedInTag?: string;
  circular?: boolean;
  fallbackSrc?: string;
  allowClear?: boolean;
  placeholder?: string;
  compact?: boolean;
}

function isVideoUrlOrMime(url: string, mediaItems: MediaItem[], mode: MediaKind | 'any'): boolean {
  if (mode === 'video') return true;
  const trimmed = (url || '').trim().toLowerCase();
  if (!trimmed) return false;
  if (/\.(mp4|mov|webm)(\?.*)?$/i.test(trimmed)) return true;
  const matched = mediaItems.find((m) => m.url === url);
  return matched?.kind === 'video';
}

export function DeviceMediaUploadField({
  label,
  value,
  mode,
  mediaItems,
  onChange,
  onNotify,
  onMediaUploaded,
  usedInTag,
  circular = false,
  fallbackSrc,
  allowClear = false,
  placeholder,
  compact = false,
}: DeviceMediaUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPickerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pickerOpen]);

  const acceptAttr =
    mode === 'image'
      ? DEVICE_IMAGE_ACCEPT
      : mode === 'video'
        ? DEVICE_VIDEO_ACCEPT
        : DEVICE_MEDIA_ACCEPT_ALL;

  const uploadButtonText =
    mode === 'image'
      ? 'Upload Image'
      : mode === 'video'
        ? 'Upload Video'
        : 'Upload Media';

  const defaultPlaceholder =
    mode === 'video'
      ? 'Paste MP4/MOV/WebM URL or upload video from device'
      : mode === 'image'
        ? 'Paste image URL, Google Drive share link, or upload from device'
        : 'Paste media URL or upload image/video from device';

  const filteredLibraryItems = useMemo(
    () =>
      filterAndSortMediaItems(mediaItems, mode === 'any' ? 'all' : mode, pickerQuery),
    [mediaItems, mode, pickerQuery],
  );

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateDeviceMediaFile(file, { expectedKind: mode });
    if (!validation.ok) {
      onNotify(validation.reason || 'Unsupported file.', true);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setUploading(true);
    setUploadPercent(1);

    try {
      const uploaded = await uploadDeviceMediaFileToServer(file, {
        expectedKind: mode,
        usedIn: usedInTag ? [usedInTag] : [],
        onProgress: (pct) => setUploadPercent(pct),
        signal: controller.signal,
      });
      onChange(uploaded.url);
      onNotify(
        uploaded.kind === 'video'
          ? `Video "${uploaded.title}" uploaded (${formatMediaFileSize(uploaded.sizeBytes)}). Click Save to publish.`
          : `Image "${uploaded.title}" uploaded at original resolution. Click Save to publish.`,
      );
      onMediaUploaded?.(uploaded.url, uploaded);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Device upload failed.';
      if (msg !== 'Upload cancelled.') {
        onNotify(msg, true);
      } else {
        onNotify('Upload cancelled.');
      }
    } finally {
      abortControllerRef.current = null;
      setUploading(false);
      setUploadPercent(0);
    }
  };

  const handleUrlBlur = () => {
    if (mode === 'video') return;
    const normalized = normalizeImageUrl(value);
    if (normalized && normalized !== value) {
      onChange(normalized);
      onNotify('Media link normalized for direct display.');
    }
  };

  const showVideoPreview = Boolean(
    value && isVideoUrlOrMime(value, mediaItems, mode) && isSafeMediaPlaybackUrl(value),
  );

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-[#111111]">{label}</label>
        {dimensions && value && !showVideoPreview && (
          <span className="text-[10px] font-mono text-[#66666D]">
            {dimensions.width} × {dimensions.height} px
          </span>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={handleUrlBlur}
          placeholder={placeholder || defaultPlaceholder}
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-black/12 text-xs text-[#111111] focus:outline-none focus:ring-2 focus:ring-[var(--periwinkle)]"
        />

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {uploading ? (
            <button
              type="button"
              onClick={() => abortControllerRef.current?.abort()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#FFF2F2] hover:bg-[#C52929] text-xs font-bold text-[#C52929] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel ({uploadPercent}%)</span>
            </button>
          ) : (
            <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{uploadButtonText}</span>
              <input
                type="file"
                accept={acceptAttr}
                onChange={handleFile}
                className="sr-only"
              />
            </label>
          )}

          {mediaItems.length > 0 && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#ECECEE] hover:bg-[#DFDFE4] text-xs font-bold text-[#111111] transition-colors cursor-pointer whitespace-nowrap"
              title="Choose from uploaded media library"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Library</span>
            </button>
          )}

          {allowClear && value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setDimensions(null);
              }}
              className="px-2.5 py-2.5 rounded-xl bg-[#FFF2F2] hover:bg-[#C52929] text-[#C52929] hover:text-white text-xs font-bold transition-colors cursor-pointer"
              title="Clear media URL"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {uploading && (
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
            <div
              className="h-full bg-[#8A85E8] transition-all duration-150"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
          <p className="text-[10px] font-mono text-[#5E58CE]">
            Uploading original file to server… {uploadPercent}%
          </p>
        </div>
      )}

      {value && !uploading && (
        showVideoPreview ? (
          <div className="max-w-[260px] rounded-xl overflow-hidden border border-black/12 bg-black">
            <video
              src={value}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-40 object-contain block"
            />
          </div>
        ) : (
          <div
            className={
              circular
                ? 'w-20 h-20 rounded-full overflow-hidden border border-black/10 bg-[var(--lilac-backdrop)]'
                : 'max-w-[180px] rounded-xl overflow-hidden border border-black/10 bg-[#121214]'
            }
          >
            <ResilientImage
              src={value}
              fallbackSrc={fallbackSrc}
              alt={label}
              className={
                circular
                  ? 'w-full h-full object-cover object-top'
                  : 'w-full h-auto max-h-28 object-contain block'
              }
              fallbackTitle={label}
              onDimensionsLoaded={setDimensions}
            />
          </div>
        )
      )}

      {/* Media Library Picker Modal */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-picker-modal-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[85vh] rounded-[26px] bg-white border border-black/10 shadow-2xl flex flex-col overflow-hidden text-[#111111]"
          >
            <div className="px-5 py-4 border-b border-black/[0.08] flex items-center justify-between gap-3">
              <div>
                <h3
                  id="media-picker-modal-title"
                  className="text-base font-extrabold text-[#111111]"
                >
                  Choose from Device Media Library
                </h3>
                <p className="text-[11px] text-[#66666D]">
                  Showing uploaded {mode === 'any' ? 'images & videos' : `${mode}s`} (
                  {filteredLibraryItems.length})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close media library picker"
                className="w-8 h-8 rounded-xl bg-[#F7F7F8] hover:bg-[#ECECEE] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-black/[0.06] bg-[#F7F7F8]">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#66666D] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search uploaded files by title, filename, or tag..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white border border-black/10 text-xs text-[#111111]"
                />
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {filteredLibraryItems.length === 0 ? (
                <div className="rounded-2xl bg-[#F7F7F8] border border-dashed border-black/15 p-8 text-center text-xs text-[#66666D]">
                  No matching uploaded media files found. Upload a file from your device first.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredLibraryItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChange(item.url);
                        onMediaUploaded?.(item.url, item);
                        setPickerOpen(false);
                        onNotify(`Selected "${item.title}" from Media Library.`);
                      }}
                      className="text-left rounded-2xl bg-[#F7F7F8] hover:bg-[#EFEFFD] border border-black/10 hover:border-[#8A85E8] overflow-hidden transition-colors cursor-pointer flex flex-col"
                    >
                      <div className="h-28 w-full bg-[#121214] relative flex items-center justify-center overflow-hidden">
                        {item.kind === 'video' ? (
                          <video
                            src={item.url}
                            muted
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ResilientImage
                            src={item.url}
                            alt={item.title}
                            className="w-full h-full object-cover"
                            fallbackTitle={item.title}
                          />
                        )}
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[9px] font-bold inline-flex items-center gap-1">
                          {item.kind === 'video' ? (
                            <Film className="w-2.5 h-2.5" aria-hidden="true" />
                          ) : (
                            <ImageIcon className="w-2.5 h-2.5" aria-hidden="true" />
                          )}
                          <span>{item.kind.toUpperCase()}</span>
                        </span>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <p className="text-xs font-bold text-[#111111] truncate">{item.title}</p>
                        <p className="text-[10px] font-mono text-[#66666D] truncate">
                          {formatMediaFileSize(item.sizeBytes)}
                          {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
