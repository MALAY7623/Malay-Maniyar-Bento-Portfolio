import React, { useMemo, useState } from 'react';
import {
  Check,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DESIGN_PROJECTS } from '../../data/portfolioData';
import {
  batchSaveDesignProjects,
  deleteDesignProject,
  saveDesignProject,
} from '../../services/portfolioStore';
import type {
  DesignAspectClass,
  DesignProject,
  DesignProjectStatus,
  MediaItem,
  SiteConfig,
} from '../../types/portfolio';
import {
  acceptAiFieldSuggestion,
  acceptAllAiSuggestions,
  mergeAiSuggestionsWithDraft,
  rejectAiFieldSuggestion,
  rejectAllAiSuggestions,
  type AiFieldSuggestionMap,
  type DesignAiFieldKey,
} from '../../utils/aiAutoFillLogic';
import { isEditorialRetouchCategory } from '../../utils/portfolioLogic';
import { ResilientImage } from '../BentoPrimitives';
import { MediaPickerModal } from '../media/MediaPickerModal';
import {
  AdminBeforeAfterPreview,
  ConfirmActionModal,
  ThemeAwareImageField,
} from './AdminSharedControls';

interface AdminDesignTabProps {
  draftConfig: SiteConfig;
  designProjects: DesignProject[];
  mediaItems: MediaItem[];
  isUnseeded: boolean;
  saving: boolean;
  setSaving: (val: boolean) => void;
  onUpdateConfig: (updater: (prev: SiteConfig) => SiteConfig) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

const EMPTY_PROJECT: Omit<DesignProject, 'id'> = {
  title: '',
  subtitle: '',
  category: 'Brand Identity',
  year: new Date().getFullYear().toString(),
  client: '',
  imageUrl: '',
  beforeImageUrl: '',
  galleryImages: [],
  status: 'published',
  aspectClass: 'aspect-[4/3]',
  palette: [
    { name: 'Primary', hex: '#8A85E8' },
    { name: 'Secondary', hex: '#B8DCE0' },
  ],
  tools: [],
  rationale: '',
  deliverables: '',
};

export function AdminDesignTab({
  draftConfig,
  designProjects,
  mediaItems,
  isUnseeded,
  saving,
  setSaving,
  onUpdateConfig,
  onNotify,
}: AdminDesignTabProps) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [filterCat, setFilterCat] = useState('All Projects');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<DesignProject, 'id'>>(EMPTY_PROJECT);
  const [toolsText, setToolsText] = useState('');
  const [galleryText, setGalleryText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DesignProject | null>(null);

  // Per-field AI Auto-Fill state
  const [aiLoadingField, setAiLoadingField] = useState<'all' | DesignAiFieldKey | null>(null);
  const [manualFields, setManualFields] = useState<Set<DesignAiFieldKey>>(new Set());
  const [aiSuggestions, setAiSuggestions] = useState<AiFieldSuggestionMap>({});
  const [aiNotes, setAiNotes] = useState<{
    visualEvidenceSummary: string;
    creativeInterpretationNotes: string;
  } | null>(null);

  const [pickerTarget, setPickerTarget] = useState<
    null | 'primary' | 'before' | 'gallery'
  >(null);

  const isEditorial = isEditorialRetouchCategory(draft.category);

  const filteredProjects = useMemo(() => {
    if (filterCat === 'All Projects') return designProjects;
    return designProjects.filter(
      (p) => p.category.toLowerCase() === filterCat.toLowerCase(),
    );
  }, [designProjects, filterCat]);

  const ensureCloudSeeded = async () => {
    if (!isUnseeded) return;
    await batchSaveDesignProjects(DESIGN_PROJECTS);
  };

  const handleAddCategory = () => {
    const clean = newCategoryName.trim();
    if (!clean || clean.toLowerCase() === 'all projects') return;
    if (draftConfig.designCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      onNotify('Category already exists.', true);
      return;
    }
    onUpdateConfig((prev) => ({
      ...prev,
      designCategories: [...prev.designCategories, clean],
    }));
    setNewCategoryName('');
  };

  const handleRemoveCategory = (cat: string) => {
    if (isEditorialRetouchCategory(cat)) {
      onNotify('Editorial & retouch category is preserved for before/after projects.', true);
      return;
    }
    onUpdateConfig((prev) => ({
      ...prev,
      designCategories: prev.designCategories.filter((c) => c !== cat),
    }));
  };

  const handleSelectEdit = (proj: DesignProject) => {
    setEditingId(proj.id);
    setDraft({
      title: proj.title,
      subtitle: proj.subtitle,
      category: proj.category,
      year: proj.year,
      client: proj.client,
      imageUrl: proj.imageUrl,
      beforeImageUrl: proj.beforeImageUrl || '',
      galleryImages: [...(proj.galleryImages || [])],
      status: proj.status || 'published',
      aspectClass: proj.aspectClass,
      palette: proj.palette.map((sw) => ({ ...sw })),
      tools: [...proj.tools],
      rationale: proj.rationale,
      deliverables: proj.deliverables,
      sortOrder: proj.sortOrder,
    });
    setToolsText(proj.tools.join(', '));
    setGalleryText((proj.galleryImages || []).join('\n'));
    setManualFields(new Set());
    setAiSuggestions({});
    setAiNotes(null);
  };

  const handleNew = () => {
    setEditingId(null);
    setDraft({
      ...EMPTY_PROJECT,
      category: draftConfig.designCategories[0] || 'Brand Identity',
      sortOrder: designProjects.length,
    });
    setToolsText('');
    setGalleryText('');
    setManualFields(new Set());
    setAiSuggestions({});
    setAiNotes(null);
  };

  const markManual = (field: DesignAiFieldKey) => {
    setManualFields((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  const runAiAutoFill = async (targetField: 'all' | DesignAiFieldKey = 'all') => {
    if (!draft.imageUrl.trim()) {
      onNotify('Select or upload a primary project image first so AI can inspect it.', true);
      return;
    }
    setAiLoadingField(targetField);
    try {
      const parsedTools = toolsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const parsedGallery = galleryText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean);

      const res = await fetch('/api/ai/project-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'design',
          targetField,
          imageUrl: draft.imageUrl,
          beforeImageUrl: isEditorial ? draft.beforeImageUrl : undefined,
          galleryImages: parsedGallery,
          category: draft.category,
          availableCategories: draftConfig.designCategories,
          title: draft.title,
          subtitle: draft.subtitle,
          client: draft.client,
          year: draft.year,
          tools: parsedTools,
          deliverables: draft.deliverables,
          notes: draft.rationale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.details) {
        throw new Error(data.error || 'AI project analysis failed.');
      }

      const merged = mergeAiSuggestionsWithDraft({
        currentDraft: { ...draft, tools: parsedTools, galleryImages: parsedGallery },
        existingSuggestions: aiSuggestions,
        sanitizedAi: data.details,
        sources: data.details.sources || {},
        manuallyEditedFields: manualFields,
        targetField,
      });

      setDraft(merged.nextDraft);
      setToolsText(merged.nextDraft.tools.join(', '));
      setAiSuggestions(merged.nextSuggestions);
      setAiNotes({
        visualEvidenceSummary: data.details.visualEvidenceSummary || '',
        creativeInterpretationNotes: data.details.creativeInterpretationNotes || '',
      });
      onNotify(
        targetField === 'all'
          ? `AI analyzed ${data.details.analyzedImageCount || 1} image(s) and suggested ${merged.updatedFields.length} fields.`
          : `Regenerated "${targetField}" suggestion.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI Auto-Fill failed.', true);
    } finally {
      setAiLoadingField(null);
    }
  };

  const renderFieldAiControls = (field: DesignAiFieldKey) => {
    const meta = aiSuggestions[field];
    return (
      <div className="inline-flex items-center gap-1">
        {meta && (
          <>
            <span className="px-1.5 py-0.5 rounded bg-[var(--periwinkle)]/15 text-[var(--periwinkle)] text-[10px] font-bold">
              {meta.source === 'visual-evidence' ? 'Visual' : 'AI Draft'}
            </span>
            <button
              type="button"
              onClick={() => setAiSuggestions((prev) => acceptAiFieldSuggestion(prev, field))}
              title="Accept AI suggestion"
              aria-label={`Accept AI ${field}`}
              className="p-0.5 rounded text-[#1E8254] hover:bg-[#82D1AA]/20 cursor-pointer"
            >
              <Check className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const res = rejectAiFieldSuggestion(draft, aiSuggestions, field);
                setDraft(res.nextDraft);
                setAiSuggestions(res.nextSuggestions);
              }}
              title="Revert to previous value"
              aria-label={`Revert ${field}`}
              className="p-0.5 rounded text-[#E5484D] hover:bg-[#E5484D]/15 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          </>
        )}
        <button
          type="button"
          disabled={Boolean(aiLoadingField)}
          onClick={() => runAiAutoFill(field)}
          title={`Regenerate ${field}`}
          aria-label={`Regenerate ${field} with AI`}
          className="p-0.5 rounded text-[var(--ink-muted)] hover:text-[var(--periwinkle)] cursor-pointer disabled:opacity-40"
        >
          <RefreshCw
            className={`w-3 h-3 ${aiLoadingField === field ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>
    );
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      onNotify('Please enter a project title.', true);
      return;
    }
    setSaving(true);
    try {
      await ensureCloudSeeded();
      const tools = toolsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);
      const galleryImages = galleryText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean)
        .slice(0, 6);

      await saveDesignProject(
        {
          ...draft,
          id: editingId || undefined,
          tools,
          galleryImages,
        },
        draft.sortOrder ?? designProjects.length,
      );
      onNotify(`Saved project "${draft.title.trim()}".`);
      handleNew();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save design project.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await ensureCloudSeeded();
      await deleteDesignProject(deleteTarget.id);
      onNotify(`Deleted project "${deleteTarget.title}".`);
      if (editingId === deleteTarget.id) handleNew();
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete project.', true);
    } finally {
      setSaving(false);
    }
  };

  const activeSuggestionCount = Object.keys(aiSuggestions).length;

  return (
    <div className="space-y-6">
      {/* Category Sequence Manager */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Design Categories</h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Add or remove portfolio filter categories. Save changes via the top unsaved banner when edited.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name…"
              className="px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
            <button
              type="button"
              onClick={handleAddCategory}
              className="px-3 py-1.5 rounded-xl bg-[var(--periwinkle)] text-white text-xs font-extrabold cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {draftConfig.designCategories.map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold"
            >
              <span>{cat}</span>
              {!isEditorialRetouchCategory(cat) && (
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(cat)}
                  aria-label={`Remove category ${cat}`}
                  className="text-[var(--ink-muted)] hover:text-[#E5484D] cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
        </div>
      </section>

      {/* Projects List + Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              aria-label="Filter design projects by category"
              className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold outline-none"
            >
              <option value="All Projects">All Projects ({designProjects.length})</option>
              {draftConfig.designCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--periwinkle)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Project</span>
            </button>
          </div>

          <div className="space-y-2.5 max-h-[780px] overflow-y-auto pr-1">
            {filteredProjects.map((proj) => (
              <div
                key={proj.id}
                className={`rounded-2xl p-3 border flex items-center gap-3 ${
                  editingId === proj.id
                    ? 'bg-[var(--periwinkle)]/12 border-[var(--periwinkle)]'
                    : 'bg-[var(--surface-card)] border-[var(--border-subtle)]'
                }`}
              >
                <div className="w-16 h-14 rounded-xl overflow-hidden bg-[var(--surface-subtle)] shrink-0">
                  <ResilientImage
                    src={proj.imageUrl}
                    alt={proj.title}
                    className="w-full h-full object-cover"
                    fallbackTitle={proj.title}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectEdit(proj)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--ink-muted)]">
                    <span>{proj.category}</span>
                    {proj.status === 'draft' && (
                      <span className="px-1.5 py-0.2 rounded bg-[var(--apricot)]/30 text-[var(--ink)] uppercase">
                        Draft
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-extrabold truncate mt-0.5">{proj.title}</div>
                  <div className="text-[11px] text-[var(--ink-secondary)] truncate">
                    {proj.client || proj.year}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(proj)}
                  aria-label={`Delete project ${proj.title}`}
                  className="p-2 rounded-xl text-[#E5484D] hover:bg-[#E5484D]/12 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Project Editor Panel */}
        <div className="lg:col-span-7 rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold">
              {editingId ? 'Edit Design Project' : 'Create Design Project'}
            </h3>
            <button
              type="button"
              disabled={Boolean(aiLoadingField)}
              onClick={() => runAiAutoFill('all')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--periwinkle)]/15 hover:bg-[var(--periwinkle)]/25 text-[var(--periwinkle)] text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {aiLoadingField === 'all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {aiLoadingField === 'all' ? 'Analyzing Artwork…' : 'AI Auto-Fill Details'}
              </span>
            </button>
          </div>

          {activeSuggestionCount > 0 && (
            <div className="rounded-2xl p-3 bg-[var(--periwinkle)]/12 border border-[var(--periwinkle)]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold">
                {activeSuggestionCount} AI suggestion(s) pending review.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiSuggestions(acceptAllAiSuggestions())}
                  className="px-2.5 py-1 rounded-lg bg-[#82D1AA]/25 font-bold cursor-pointer"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = rejectAllAiSuggestions(draft, aiSuggestions);
                    setDraft(res.nextDraft);
                    setAiSuggestions(res.nextSuggestions);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#E5484D]/15 text-[#E5484D] font-bold cursor-pointer"
                >
                  Revert All
                </button>
              </div>
            </div>
          )}

          {aiNotes && (
            <div className="rounded-2xl p-3.5 bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[11px] space-y-1 text-[var(--ink-secondary)]">
              <p>
                <strong className="text-[var(--ink)]">Visual Evidence:</strong>{' '}
                {aiNotes.visualEvidenceSummary}
              </p>
              <p>
                <strong className="text-[var(--ink)]">Creative Notes:</strong>{' '}
                {aiNotes.creativeInterpretationNotes}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ThemeAwareImageField
              label={isEditorial ? 'Retouched (After) Image' : 'Primary Artwork Image'}
              value={draft.imageUrl}
              onChange={(url) => setDraft((d) => ({ ...d, imageUrl: url }))}
              onOpenMediaPicker={() => setPickerTarget('primary')}
              onError={(msg) => onNotify(msg, true)}
            />

            {isEditorial && (
              <ThemeAwareImageField
                label="Original Unretouched (Before) Image"
                value={draft.beforeImageUrl || ''}
                onChange={(url) => setDraft((d) => ({ ...d, beforeImageUrl: url }))}
                onOpenMediaPicker={() => setPickerTarget('before')}
                onError={(msg) => onNotify(msg, true)}
              />
            )}
          </div>

          {isEditorial && draft.imageUrl && (
            <AdminBeforeAfterPreview
              beforeUrl={draft.beforeImageUrl}
              afterUrl={draft.imageUrl}
              title={draft.title || 'Editorial Project'}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold">Title</label>
                {renderFieldAiControls('title')}
              </div>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => {
                  markManual('title');
                  setDraft((d) => ({ ...d, title: e.target.value }));
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold">Category</label>
                {renderFieldAiControls('category')}
              </div>
              <select
                value={draft.category}
                onChange={(e) => {
                  markManual('category');
                  setDraft((d) => ({ ...d, category: e.target.value }));
                }}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                {draftConfig.designCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold">Subtitle</label>
              {renderFieldAiControls('subtitle')}
            </div>
            <input
              type="text"
              value={draft.subtitle}
              onChange={(e) => {
                markManual('subtitle');
                setDraft((d) => ({ ...d, subtitle: e.target.value }));
              }}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold">Client</label>
                {renderFieldAiControls('client')}
              </div>
              <input
                type="text"
                value={draft.client}
                onChange={(e) => {
                  markManual('client');
                  setDraft((d) => ({ ...d, client: e.target.value }));
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Year</label>
              <input
                type="text"
                value={draft.year}
                onChange={(e) => {
                  markManual('year');
                  setDraft((d) => ({ ...d, year: e.target.value }));
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Status</label>
              <select
                value={draft.status || 'published'}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, status: e.target.value as DesignProjectStatus }))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="published">Published (Live)</option>
                <option value="draft">Draft (Hidden)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Aspect Ratio</label>
              <select
                value={draft.aspectClass}
                onChange={(e) => {
                  markManual('aspectClass');
                  setDraft((d) => ({ ...d, aspectClass: e.target.value as DesignAspectClass }));
                }}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              >
                <option value="aspect-[4/3]">Landscape 4:3</option>
                <option value="aspect-[3/4]">Portrait 3:4</option>
                <option value="aspect-[16/10]">Wide 16:10</option>
                <option value="aspect-square">Square 1:1</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Tools (comma separated)</label>
              <input
                type="text"
                value={toolsText}
                onChange={(e) => {
                  markManual('tools');
                  setToolsText(e.target.value);
                }}
                placeholder="Photoshop, Illustrator, Figma"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold">Deliverables</label>
              {renderFieldAiControls('deliverables')}
            </div>
            <input
              type="text"
              value={draft.deliverables}
              onChange={(e) => {
                markManual('deliverables');
                setDraft((d) => ({ ...d, deliverables: e.target.value }));
              }}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold">Design Rationale</label>
              {renderFieldAiControls('rationale')}
            </div>
            <textarea
              rows={3}
              value={draft.rationale}
              onChange={(e) => {
                markManual('rationale');
                setDraft((d) => ({ ...d, rationale: e.target.value }));
              }}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold">Supporting Gallery Image URLs (one per line, max 6)</label>
              <button
                type="button"
                onClick={() => setPickerTarget('gallery')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer"
              >
                <FolderOpen className="w-3 h-3" aria-hidden="true" />
                <span>Add from Library</span>
              </button>
            </div>
            <textarea
              rows={2}
              value={galleryText}
              onChange={(e) => setGalleryText(e.target.value)}
              placeholder="/api/media/file/..."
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
              <span>{saving ? 'Saving…' : 'Save Project'}</span>
            </button>
          </div>
        </div>
      </div>

      <MediaPickerModal
        isOpen={Boolean(pickerTarget)}
        mediaItems={mediaItems}
        allowedKinds={['image']}
        onSelect={(item) => {
          const url = item.playbackUrl || item.thumbnailUrl;
          if (pickerTarget === 'primary') {
            setDraft((d) => ({ ...d, imageUrl: url }));
          } else if (pickerTarget === 'before') {
            setDraft((d) => ({ ...d, beforeImageUrl: url }));
          } else if (pickerTarget === 'gallery') {
            setGalleryText((prev) => (prev.trim() ? `${prev.trim()}\n${url}` : url));
          }
          onNotify(`Inserted "${item.title}" from Media Library.`);
        }}
        onClose={() => setPickerTarget(null)}
      />

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title || ''}"?`}
        description="This permanently deletes the design project from Cloud Firestore."
        busy={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
