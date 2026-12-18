import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  deleteCustomSection,
  saveCustomSection,
} from '../../services/portfolioStore';
import type {
  CustomSection,
  CustomSectionAccent,
  CustomSectionLayout,
  CustomSectionPlacement,
  MediaItem,
  NavSectionId,
  SiteConfig,
} from '../../types/portfolio';
import { MediaPickerModal } from '../media/MediaPickerModal';
import { ConfirmActionModal, ThemeAwareImageField } from './AdminSharedControls';

interface AdminSectionsTabProps {
  draftConfig: SiteConfig;
  customSections: CustomSection[];
  mediaItems: MediaItem[];
  saving: boolean;
  setSaving: (val: boolean) => void;
  onUpdateConfig: (updater: (prev: SiteConfig) => SiteConfig) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

const CORE_SECTION_META: { id: NavSectionId; label: string; locked?: boolean }[] = [
  { id: 'about', label: 'Hero Bento & Identity', locked: true },
  { id: 'ugc-reels', label: '01 · UGC Reels Showcase' },
  { id: 'design-work', label: '02 · Design Work Gallery' },
  { id: 'clients', label: '03 · Clients & Capabilities' },
  { id: 'contact', label: '04 · About & Contact Footer' },
];

const EMPTY_CUSTOM_SECTION: Omit<CustomSection, 'id'> = {
  layout: 'feature-banner',
  placement: 'after-hero',
  accentTheme: 'white',
  eyebrow: '',
  heading: '',
  body: '',
  imageUrl: '',
  ctaLabel: '',
  ctaUrl: '',
  items: [],
  isVisible: true,
  sortOrder: 0,
};

export function AdminSectionsTab({
  draftConfig,
  customSections,
  mediaItems,
  saving,
  setSaving,
  onUpdateConfig,
  onNotify,
}: AdminSectionsTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<CustomSection, 'id'>>(EMPTY_CUSTOM_SECTION);
  const [aiLoading, setAiLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomSection | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const visibleSet = new Set(draftConfig.visibleSections);

  const toggleCoreSection = (id: NavSectionId) => {
    if (id === 'about') return;
    onUpdateConfig((prev) => {
      const current = prev.visibleSections.filter((s) => s !== 'about');
      const next = current.includes(id)
        ? current.filter((s) => s !== id)
        : [...current, id];
      return { ...prev, visibleSections: ['about', ...next] };
    });
  };

  const moveCoreSection = (id: NavSectionId, dir: -1 | 1) => {
    if (id === 'about') return;
    onUpdateConfig((prev) => {
      const orderable = prev.visibleSections.filter((s) => s !== 'about');
      const idx = orderable.indexOf(id);
      if (idx === -1) return prev;
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= orderable.length) return prev;
      const copy = [...orderable];
      [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
      return { ...prev, visibleSections: ['about', ...copy] };
    });
  };

  const handleEditSection = (sec: CustomSection) => {
    setEditingId(sec.id);
    setDraft({
      layout: sec.layout,
      placement: sec.placement,
      accentTheme: sec.accentTheme,
      eyebrow: sec.eyebrow,
      heading: sec.heading,
      body: sec.body,
      imageUrl: sec.imageUrl,
      ctaLabel: sec.ctaLabel,
      ctaUrl: sec.ctaUrl,
      items: sec.items.map((item) => ({ ...item })),
      isVisible: sec.isVisible,
      sortOrder: sec.sortOrder,
    });
  };

  const handleNewSection = () => {
    setEditingId(null);
    setDraft({ ...EMPTY_CUSTOM_SECTION, sortOrder: customSections.length });
  };

  const handleAiFill = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/project-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'section',
          imageUrl: draft.imageUrl,
          title: draft.heading,
          subtitle: draft.eyebrow,
          notes: draft.body,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.details) {
        throw new Error(data.error || 'AI section generation failed.');
      }
      const d = data.details;
      setDraft((prev) => ({
        ...prev,
        eyebrow: d.eyebrow || prev.eyebrow,
        heading: d.heading || prev.heading,
        body: d.body || prev.body,
        ctaLabel: d.ctaLabel || prev.ctaLabel,
        items: Array.isArray(d.items)
          ? d.items.map((it: { badge?: string; title?: string; description?: string }) => ({
              badge: it.badge || '01',
              title: it.title || '',
              description: it.description || '',
              imageUrl: '',
            }))
          : prev.items,
      }));
      onNotify('AI generated section copy and highlight cards.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI section helper failed.', true);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveCustom = async () => {
    if (!draft.heading.trim()) {
      onNotify('Please enter a heading for this section.', true);
      return;
    }
    setSaving(true);
    try {
      await saveCustomSection(
        { ...draft, id: editingId || undefined },
        draft.sortOrder ?? customSections.length,
      );
      onNotify(`Saved custom section "${draft.heading.trim()}".`);
      handleNewSection();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save section.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustom = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteCustomSection(deleteTarget.id);
      onNotify(`Deleted custom section "${deleteTarget.heading}".`);
      if (editingId === deleteTarget.id) handleNewSection();
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete section.', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Core Sections Order & Visibility */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Core Sections Order &amp; Visibility</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Toggle core sections on or off and reorder how they flow below the Hero Bento. (Use the Save banner above to publish changes.)
          </p>
        </div>

        <div className="space-y-2">
          {CORE_SECTION_META.map((meta) => {
            const visible = visibleSet.has(meta.id);
            return (
              <div
                key={meta.id}
                className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="text-xs font-extrabold">{meta.label}</div>
                <div className="flex items-center gap-1.5">
                  {!meta.locked && (
                    <>
                      <button
                        type="button"
                        onClick={() => moveCoreSection(meta.id, -1)}
                        aria-label={`Move ${meta.label} up`}
                        className="p-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveCoreSection(meta.id, 1)}
                        aria-label={`Move ${meta.label} down`}
                        className="p-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCoreSection(meta.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                          visible
                            ? 'bg-[#82D1AA]/25 text-[#115E3B] dark:text-[#82D1AA]'
                            : 'bg-[var(--surface-card)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {visible ? (
                          <Eye className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{visible ? 'Visible' : 'Hidden'}</span>
                      </button>
                    </>
                  )}
                  {meta.locked && (
                    <span className="text-[11px] font-bold text-[var(--ink-muted)]">Always First</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Modular Sections CRUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold">Custom Sections ({customSections.length})</h3>
            <button
              type="button"
              onClick={handleNewSection}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-white text-xs font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--periwinkle)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Section</span>
            </button>
          </div>

          {customSections.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface-card)] border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--ink-muted)]">
              No custom sections created yet.
            </div>
          ) : (
            customSections.map((sec) => (
              <div
                key={sec.id}
                className={`rounded-2xl p-4 border flex items-start justify-between gap-3 ${
                  editingId === sec.id
                    ? 'bg-[var(--periwinkle)]/12 border-[var(--periwinkle)]'
                    : 'bg-[var(--surface-card)] border-[var(--border-subtle)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleEditSection(sec)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                    <span>{sec.placement}</span>
                    <span>·</span>
                    <span>{sec.isVisible ? 'Live' : 'Hidden'}</span>
                  </div>
                  <div className="text-xs font-extrabold truncate mt-0.5">{sec.heading}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(sec)}
                  aria-label={`Delete section ${sec.heading}`}
                  className="p-2 rounded-xl text-[#E5484D] hover:bg-[#E5484D]/12 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-7 rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold">
              {editingId ? 'Edit Custom Section' : 'Create Custom Section'}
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
              <span>{aiLoading ? 'Generating…' : 'AI Auto-Fill Copy'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Layout</label>
              <select
                value={draft.layout}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, layout: e.target.value as CustomSectionLayout }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="feature-banner">Feature Banner</option>
                <option value="bento-cards">Bento Cards Grid</option>
                <option value="media-spotlight">Media Spotlight</option>
                <option value="editorial-quote">Editorial Quote</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Placement</label>
              <select
                value={draft.placement}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, placement: e.target.value as CustomSectionPlacement }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="after-hero">After Hero</option>
                <option value="after-ugc">After UGC Reels</option>
                <option value="after-design">After Design Work</option>
                <option value="after-capabilities">After Capabilities</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Accent Surface</label>
              <select
                value={draft.accentTheme}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, accentTheme: e.target.value as CustomSectionAccent }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="white">Surface White</option>
                <option value="periwinkle">Periwinkle</option>
                <option value="mint">Mint</option>
                <option value="apricot">Apricot</option>
                <option value="charcoal">Obsidian Charcoal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Eyebrow</label>
              <input
                type="text"
                value={draft.eyebrow}
                onChange={(e) => setDraft((d) => ({ ...d, eyebrow: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Heading</label>
              <input
                type="text"
                value={draft.heading}
                onChange={(e) => setDraft((d) => ({ ...d, heading: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">Body Copy</label>
            <textarea
              rows={3}
              value={draft.body}
              onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <ThemeAwareImageField
            label="Section Feature Image (optional)"
            value={draft.imageUrl}
            onChange={(url) => setDraft((d) => ({ ...d, imageUrl: url }))}
            onOpenMediaPicker={() => setPickerOpen(true)}
            onError={(msg) => onNotify(msg, true)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">CTA Label</label>
              <input
                type="text"
                value={draft.ctaLabel}
                onChange={(e) => setDraft((d) => ({ ...d, ctaLabel: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">CTA URL (optional)</label>
              <input
                type="text"
                value={draft.ctaUrl}
                onChange={(e) => setDraft((d) => ({ ...d, ctaUrl: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isVisible}
                onChange={(e) => setDraft((d) => ({ ...d, isVisible: e.target.checked }))}
                className="accent-[#8A85E8] w-4 h-4"
              />
              <span>Visible on Public Site</span>
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveCustom}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--obsidian)' }}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving…' : 'Save Section'}</span>
            </button>
          </div>
        </div>
      </div>

      <MediaPickerModal
        isOpen={pickerOpen}
        mediaItems={mediaItems}
        allowedKinds={['image']}
        onSelect={(item) => {
          setDraft((d) => ({ ...d, imageUrl: item.playbackUrl || item.thumbnailUrl }));
          onNotify(`Inserted "${item.title}" into section.`);
        }}
        onClose={() => setPickerOpen(false)}
      />

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete section "${deleteTarget?.heading || ''}"?`}
        description="This permanently removes this custom portfolio section."
        busy={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteCustom}
      />
    </div>
  );
}
