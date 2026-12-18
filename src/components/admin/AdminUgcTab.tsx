import React, { useState } from 'react';
import { FolderOpen, Loader2, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { UGC_REELS } from '../../data/portfolioData';
import {
  batchSaveUgcReels,
  deleteUgcReel,
  saveUgcReel,
} from '../../services/portfolioStore';
import type { MediaItem, MediaKind, UgcPlatform, UgcReel } from '../../types/portfolio';
import { ResilientImage } from '../BentoPrimitives';
import { MediaPickerModal } from '../media/MediaPickerModal';
import { ConfirmActionModal, ThemeAwareImageField } from './AdminSharedControls';

interface AdminUgcTabProps {
  ugcReels: UgcReel[];
  mediaItems: MediaItem[];
  isUnseeded: boolean;
  saving: boolean;
  setSaving: (val: boolean) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

const EMPTY_REEL: Omit<UgcReel, 'id'> = {
  title: '',
  client: '',
  platform: 'Instagram Reels',
  durationSeconds: 24,
  aspectRatio: '9:16',
  thumbnailUrl: '',
  videoUrl: '',
  accentColor: '#8A85E8',
  hookLine: '',
  campaignBrief: '',
  hookStrategy: '',
  editingBreakdown: [],
  deliverables: '',
};

export function AdminUgcTab({
  ugcReels,
  mediaItems,
  isUnseeded,
  saving,
  setSaving,
  onNotify,
}: AdminUgcTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<UgcReel, 'id'>>(EMPTY_REEL);
  const [beatsText, setBeatsText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UgcReel | null>(null);
  const [pickerTarget, setPickerTarget] = useState<null | { field: 'thumb' | 'video'; kinds: MediaKind[] }>(null);

  const ensureCloudSeeded = async () => {
    if (!isUnseeded) return;
    await batchSaveUgcReels(UGC_REELS);
  };

  const handleSelectEdit = (reel: UgcReel) => {
    setEditingId(reel.id);
    setDraft({
      title: reel.title,
      client: reel.client,
      platform: reel.platform,
      durationSeconds: reel.durationSeconds,
      aspectRatio: reel.aspectRatio,
      thumbnailUrl: reel.thumbnailUrl,
      videoUrl: reel.videoUrl || '',
      accentColor: reel.accentColor,
      hookLine: reel.hookLine,
      campaignBrief: reel.campaignBrief,
      hookStrategy: reel.hookStrategy,
      editingBreakdown: [...reel.editingBreakdown],
      deliverables: reel.deliverables,
      sortOrder: reel.sortOrder,
    });
    setBeatsText(reel.editingBreakdown.join('\n'));
  };

  const handleNew = () => {
    setEditingId(null);
    setDraft({ ...EMPTY_REEL, sortOrder: ugcReels.length });
    setBeatsText('');
  };

  const handleAiFill = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/project-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'ugc',
          imageUrl: draft.thumbnailUrl,
          title: draft.title,
          client: draft.client,
          notes: draft.campaignBrief,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.details) {
        throw new Error(data.error || 'AI UGC generation failed.');
      }
      const d = data.details;
      const validPlatforms: UgcPlatform[] = ['Instagram Reels', 'YouTube Shorts', 'Ad Creative'];
      const nextPlatform = validPlatforms.includes(d.platform) ? d.platform : draft.platform;
      const beats = Array.isArray(d.editingBreakdown)
        ? d.editingBreakdown.map((b: unknown) => String(b))
        : draft.editingBreakdown;

      setDraft((prev) => ({
        ...prev,
        title: d.title || prev.title,
        client: d.client || prev.client,
        platform: nextPlatform,
        durationSeconds: Number(d.durationSeconds) || prev.durationSeconds,
        accentColor: d.accentColor || prev.accentColor,
        hookLine: d.hookLine || prev.hookLine,
        campaignBrief: d.campaignBrief || prev.campaignBrief,
        hookStrategy: d.hookStrategy || prev.hookStrategy,
        deliverables: d.deliverables || prev.deliverables,
        editingBreakdown: beats,
      }));
      setBeatsText(beats.join('\n'));
      onNotify('AI auto-filled UGC reel details from your thumbnail & notes.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI helper failed.', true);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      onNotify('Please enter a reel title.', true);
      return;
    }
    setSaving(true);
    try {
      await ensureCloudSeeded();
      const editingBreakdown = beatsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      await saveUgcReel(
        {
          ...draft,
          id: editingId || undefined,
          editingBreakdown,
        },
        draft.sortOrder ?? ugcReels.length,
      );
      onNotify(`Saved UGC reel "${draft.title.trim()}".`);
      handleNew();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save UGC reel.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await ensureCloudSeeded();
      await deleteUgcReel(deleteTarget.id);
      onNotify(`Deleted reel "${deleteTarget.title}".`);
      if (editingId === deleteTarget.id) handleNew();
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete reel.', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">UGC Reels Manager</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Add direct video files, Instagram Reel URLs, Google Drive previews, or assets from your Media Library.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
          style={{ backgroundColor: 'var(--periwinkle)' }}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New UGC Reel</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {ugcReels.map((reel) => (
            <div
              key={reel.id}
              className={`rounded-2xl p-3 border flex items-center gap-3 ${
                editingId === reel.id
                  ? 'bg-[var(--periwinkle)]/12 border-[var(--periwinkle)]'
                  : 'bg-[var(--surface-card)] border-[var(--border-subtle)]'
              }`}
            >
              <div className="w-12 h-16 rounded-xl overflow-hidden bg-[var(--surface-subtle)] shrink-0">
                <ResilientImage
                  src={reel.thumbnailUrl}
                  alt={reel.title}
                  className="w-full h-full object-cover"
                  fallbackTitle={reel.title}
                />
              </div>
              <button
                type="button"
                onClick={() => handleSelectEdit(reel)}
                className="text-left flex-1 min-w-0 cursor-pointer"
              >
                <div className="text-[10px] font-bold text-[var(--ink-muted)]">
                  {reel.platform} · {reel.durationSeconds}s
                </div>
                <div className="text-xs font-extrabold truncate mt-0.5">{reel.title}</div>
                <div className="text-[11px] text-[var(--ink-secondary)] truncate">{reel.client}</div>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(reel)}
                aria-label={`Delete reel ${reel.title}`}
                className="p-2 rounded-xl text-[#E5484D] hover:bg-[#E5484D]/12 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold">
              {editingId ? 'Edit UGC Reel' : 'Create UGC Reel'}
            </h3>
            <button
              type="button"
              disabled={aiLoading}
              onClick={handleAiFill}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--periwinkle)]/15 text-[var(--periwinkle)] text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{aiLoading ? 'Analyzing…' : 'AI Auto-Fill Details'}</span>
            </button>
          </div>

          <ThemeAwareImageField
            label="Reel Cover Thumbnail"
            value={draft.thumbnailUrl}
            onChange={(url) => setDraft((d) => ({ ...d, thumbnailUrl: url }))}
            previewAspectClass="aspect-[9/16]"
            onOpenMediaPicker={() => setPickerTarget({ field: 'thumb', kinds: ['image'] })}
            onError={(msg) => onNotify(msg, true)}
          />

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold">
                Video URL (MP4, Instagram Reel URL, Google Drive URL, or Media Library)
              </label>
              <button
                type="button"
                onClick={() => setPickerTarget({ field: 'video', kinds: ['video'] })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" aria-hidden="true" />
                <span>Media Library</span>
              </button>
            </div>
            <input
              type="text"
              value={draft.videoUrl || ''}
              onChange={(e) => setDraft((d) => ({ ...d, videoUrl: e.target.value }))}
              placeholder="https://www.instagram.com/reel/... or /api/media/file/..."
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Reel Title</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Client / Brand</label>
              <input
                type="text"
                value={draft.client}
                onChange={(e) => setDraft((d) => ({ ...d, client: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Platform</label>
              <select
                value={draft.platform}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, platform: e.target.value as UgcPlatform }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="Instagram Reels">Instagram Reels</option>
                <option value="YouTube Shorts">YouTube Shorts</option>
                <option value="Ad Creative">Ad Creative</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Duration (sec)</label>
              <input
                type="number"
                min={1}
                max={600}
                value={draft.durationSeconds}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, durationSeconds: Number(e.target.value) || 15 }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Aspect Ratio</label>
              <select
                value={draft.aspectRatio}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    aspectRatio: e.target.value === '16:9' ? '16:9' : '9:16',
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="9:16">9:16 Vertical</option>
                <option value="16:9">16:9 Widescreen</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">Hook Line</label>
            <input
              type="text"
              value={draft.hookLine}
              onChange={(e) => setDraft((d) => ({ ...d, hookLine: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Campaign Brief</label>
              <textarea
                rows={3}
                value={draft.campaignBrief}
                onChange={(e) => setDraft((d) => ({ ...d, campaignBrief: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Hook Strategy</label>
              <textarea
                rows={3}
                value={draft.hookStrategy}
                onChange={(e) => setDraft((d) => ({ ...d, hookStrategy: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">
              Editing Breakdown Beats (one per line)
            </label>
            <textarea
              rows={3}
              value={beatsText}
              onChange={(e) => setBeatsText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">Deliverables</label>
            <input
              type="text"
              value={draft.deliverables}
              onChange={(e) => setDraft((d) => ({ ...d, deliverables: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--obsidian)' }}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving…' : 'Save UGC Reel'}</span>
            </button>
          </div>
        </div>
      </div>

      <MediaPickerModal
        isOpen={Boolean(pickerTarget)}
        mediaItems={mediaItems}
        allowedKinds={pickerTarget?.kinds}
        onSelect={(item) => {
          if (!pickerTarget) return;
          if (pickerTarget.field === 'thumb') {
            setDraft((d) => ({ ...d, thumbnailUrl: item.thumbnailUrl || item.playbackUrl }));
          } else {
            setDraft((d) => ({
              ...d,
              videoUrl: item.originalUrl || item.playbackUrl,
              thumbnailUrl: d.thumbnailUrl || item.thumbnailUrl || '',
            }));
          }
          onNotify(`Selected "${item.title}" from Media Library.`);
        }}
        onClose={() => setPickerTarget(null)}
      />

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title || ''}"?`}
        description="This permanently removes the UGC reel from Cloud Firestore."
        busy={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
