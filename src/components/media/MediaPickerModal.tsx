import React, { useMemo, useState } from 'react';
import { Check, Film, Image as ImageIcon, Music, Search, X } from 'lucide-react';
import type { MediaItem, MediaKind } from '../../types/portfolio';
import { filterAndSortMediaItems, formatBytes } from '../../utils/mediaValidation';
import { ResilientImage } from '../BentoPrimitives';

interface MediaPickerModalProps {
  isOpen: boolean;
  mediaItems: MediaItem[];
  allowedKinds?: MediaKind[];
  title?: string;
  onSelect: (item: MediaItem) => void;
  onClose: () => void;
}

export function MediaPickerModal({
  isOpen,
  mediaItems,
  allowedKinds,
  title = 'Choose from Media Library',
  onSelect,
  onClose,
}: MediaPickerModalProps) {
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | MediaKind>('all');

  const items = useMemo(() => {
    const base = allowedKinds?.length
      ? mediaItems.filter((m) => allowedKinds.includes(m.mediaKind))
      : mediaItems;
    return filterAndSortMediaItems(base, {
      search,
      sourceType: 'all',
      mediaKind: kindFilter,
      category: 'all',
      status: 'all',
      sortBy: 'newest',
    });
  }, [mediaItems, allowedKinds, search, kindFilter]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-picker-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[85vh] rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden text-[var(--ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div>
            <h3 id="media-picker-title" className="text-base font-extrabold tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Select any ready image, video, or linked reel from your unified library.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media picker"
            className="w-9 h-9 rounded-full bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, filename, tags…"
              aria-label="Search media library"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--periwinkle)]"
            />
          </div>

          {!allowedKinds && (
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'all' | MediaKind)}
              aria-label="Filter media type"
              className="px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold outline-none"
            >
              <option value="all">All Types</option>
              <option value="image">Images</option>
              <option value="video">Videos &amp; Reels</option>
              <option value="audio">Audio</option>
            </select>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-xs text-[var(--ink-muted)]">
              <p className="font-bold text-[var(--ink-secondary)]">No matching media items found.</p>
              <p>Add media via the Media Studio tab first, then select it from anywhere here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="group text-left rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] bg-[var(--surface-elevated)] overflow-hidden transition-all cursor-pointer flex flex-col"
                >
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
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[var(--ink-muted)]">
                        {item.mediaKind === 'audio' ? (
                          <Music className="w-6 h-6" aria-hidden="true" />
                        ) : item.mediaKind === 'video' ? (
                          <Film className="w-6 h-6" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="w-6 h-6" aria-hidden="true" />
                        )}
                        <span className="text-[11px] font-semibold uppercase tracking-wide">
                          {item.sourceType.replace('_', ' ')}
                        </span>
                      </div>
                    )}

                    <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[var(--periwinkle)] text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center shadow-md">
                      <Check className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </div>

                  <div className="p-3 space-y-1">
                    <div className="text-xs font-extrabold truncate">{item.title}</div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                      <span>{item.mediaKind.toUpperCase()}</span>
                      <span>{item.fileSizeBytes > 0 ? formatBytes(item.fileSizeBytes) : item.sourceType.replace('_', ' ')}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
