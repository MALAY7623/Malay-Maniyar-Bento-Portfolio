import React, { useState } from 'react';
import { FolderOpen, PlusCircle } from 'lucide-react';
import type { MediaItem } from '../../types/portfolio';
import { AddMediaPanel } from './AddMediaPanel';
import { MediaLibraryPanel } from './MediaLibraryPanel';

interface AdminMediaTabProps {
  mediaItems: MediaItem[];
  categories: string[];
  onNotify: (text: string, isError?: boolean) => void;
}

export function AdminMediaTab({ mediaItems, categories, onNotify }: AdminMediaTabProps) {
  const [subView, setSubView] = useState<'add' | 'library'>('add');

  return (
    <div className="space-y-6">
      {/* Studio Sub-Navigation */}
      <div className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Add Media &amp; Library</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Import Instagram Reels, connect Google Drive files, or upload original-resolution images, video, and audio.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubView('add')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
              subView === 'add'
                ? 'bg-[var(--periwinkle)] text-white'
                : 'bg-[var(--surface-elevated)] text-[var(--ink)]'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Media</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('library')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
              subView === 'library'
                ? 'bg-[var(--periwinkle)] text-white'
                : 'bg-[var(--surface-elevated)] text-[var(--ink)]'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Media Library ({mediaItems.length})</span>
          </button>
        </div>
      </div>

      {subView === 'add' ? (
        <AddMediaPanel
          mediaItems={mediaItems}
          categories={categories}
          onNotify={onNotify}
          onSaved={() => setSubView('library')}
        />
      ) : (
        <MediaLibraryPanel
          mediaItems={mediaItems}
          categories={categories}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
