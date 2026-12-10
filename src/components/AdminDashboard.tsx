import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CloudUpload,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Inbox,
  LayoutGrid,
  Loader2,
  LogOut,
  Mail,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_DESIGN_CATEGORIES,
  DEFAULT_THEME_PALETTE,
  DEFAULT_VISIBLE_SECTIONS,
  FALLBACK_PORTRAIT_URL,
} from '../data/portfolioData';
import { ResilientImage } from './BentoPrimitives';
import {
  deleteCapability,
  deleteCustomSection,
  deleteDesignProject,
  deleteInquiry,
  deleteUgcReel,
  saveCapability,
  saveCustomSection,
  saveDesignProject,
  saveSiteConfig,
  saveUgcReel,
  seedDefaultPortfolioToCloud,
  updateInquiryStatus,
} from '../services/portfolioStore';
import type {
  CapabilityItem,
  CustomSection,
  CustomSectionAccent,
  CustomSectionItem,
  CustomSectionLayout,
  CustomSectionPlacement,
  DesignAspectClass,
  DesignProject,
  InquiryStatus,
  NavSectionId,
  ProjectInquiryRecord,
  SiteConfig,
  ThemePalette,
  UgcPlatform,
  UgcReel,
} from '../types/portfolio';
import {
  compressImageFileToDataUrl,
  sanitizeDesignCategories,
  sanitizeVisibleSections,
} from '../utils/cmsUtils';
import {
  hasCompleteBeforeAfterPair,
  isEditorialRetouchCategory,
  isProjectPublished,
} from '../utils/portfolioLogic';
import {
  acceptAiFieldSuggestion,
  acceptAllAiSuggestions,
  mergeAiSuggestionsWithDraft,
  rejectAiFieldSuggestion,
  rejectAllAiSuggestions,
  type AiFieldSuggestionMap,
  type AiSuggestionSource,
  type DesignAiFieldKey,
} from '../utils/aiAutoFillLogic';
import { normalizeImageUrl } from '../utils/imageUrl';

type AdminTab =
  | 'palette'
  | 'content'
  | 'new-sections'
  | 'ugc'
  | 'design'
  | 'capabilities'
  | 'inquiries';

interface AdminDashboardProps {
  adminEmail: string;
  isUsingCloudDefaults: boolean;
  siteConfig: SiteConfig;
  ugcReels: UgcReel[];
  designProjects: DesignProject[];
  capabilities: CapabilityItem[];
  customSections: CustomSection[];
  inquiries: ProjectInquiryRecord[];
  onViewLiveSite: () => void;
  onSignOut: () => void;
}

const PALETTE_FIELDS: { key: keyof ThemePalette; label: string; hint: string }[] = [
  { key: 'canvasBg', label: 'Outer Canvas', hint: 'Page backdrop behind rounded workspace' },
  { key: 'workspaceBg', label: 'Workspace Surface', hint: 'Main rounded container background' },
  { key: 'primaryAccent', label: 'Primary Accent', hint: 'Hero card, Brand tile & progress bar' },
  { key: 'secondaryAccent', label: 'Secondary Accent', hint: 'UGC Videos tile & mint highlights' },
  { key: 'highlightAccent', label: 'Highlight Accent', hint: 'AI & Editorial tile & Start CTA' },
  { key: 'darkSurface', label: 'Charcoal Tile', hint: 'Clients bento tile surface' },
  { key: 'obsidianSurface', label: 'Obsidian Surface', hint: 'Showreel frame, sphere & footer' },
  { key: 'lilacBackdrop', label: 'Portrait Backdrop', hint: 'Circular frame behind portrait' },
];

const CORE_SECTION_META: { id: NavSectionId; label: string; description: string; locked?: boolean }[] = [
  {
    id: 'about',
    label: 'About Me / Hero Bento',
    description: 'Primary hero introduction, portrait, and showreel bento grid (always anchored at top).',
    locked: true,
  },
  {
    id: 'ugc-reels',
    label: 'UGC Video Reels',
    description: 'Short-form 9:16 vertical UGC showcase with hook breakdowns and interactive playback.',
  },
  {
    id: 'design-work',
    label: 'Design Work & Retouching',
    description: 'Filterable graphic design gallery, custom category tabs, and before/after retouching slider.',
  },
  {
    id: 'clients',
    label: 'Clients & Capabilities',
    description: 'Core creative capabilities, deliverables breakdown, and brand collaboration metrics.',
  },
  {
    id: 'contact',
    label: 'Contact & About Footer',
    description: 'Editorial bio card, social channels, and direct project inquiry call-to-action.',
  },
];

const EMPTY_CUSTOM_SECTION: Omit<CustomSection, 'id'> = {
  layout: 'feature-banner',
  placement: 'after-hero',
  accentTheme: 'white',
  eyebrow: 'Featured Update',
  heading: '',
  body: '',
  imageUrl: '',
  ctaLabel: '',
  ctaUrl: '',
  items: [],
  isVisible: true,
  sortOrder: 0,
};

const EMPTY_UGC_REEL: Omit<UgcReel, 'id'> = {
  title: '',
  client: '',
  platform: 'Instagram Reels',
  durationSeconds: 20,
  aspectRatio: '9:16',
  thumbnailUrl: '/src/assets/images/ugc_app_hook_1795169920625.jpg',
  videoUrl: '',
  accentColor: '#8A85E8',
  hookLine: '',
  campaignBrief: '',
  hookStrategy: '',
  editingBreakdown: ['0:00–0:03 — Opening hook', '0:03–0:15 — Product demo & B-roll'],
  deliverables: '9:16 Reels Cut · Subtitled Export',
  sortOrder: 0,
};

const EMPTY_DESIGN_PROJECT: Omit<DesignProject, 'id'> = {
  title: '',
  subtitle: '',
  category: 'Brand Identity',
  year: '2026',
  client: '',
  imageUrl: '/src/assets/images/design_brand_identity_1795169924996.jpg',
  beforeImageUrl: '',
  galleryImages: [],
  status: 'published',
  aspectClass: 'aspect-[4/3]',
  palette: [
    { name: 'Primary', hex: '#8A85E8' },
    { name: 'Highlight', hex: '#FFC966' },
    { name: 'Obsidian', hex: '#121214' },
  ],
  tools: [],
  rationale: '',
  deliverables: 'Visual Suite · Print & Social Exports',
  sortOrder: 0,
};

const EMPTY_CAPABILITY: Omit<CapabilityItem, 'id'> = {
  number: '04',
  title: '',
  summary: '',
  deliverables: ['Strategy & Direction', 'Production & Delivery'],
  accentBg: '#8A85E8',
  accentText: '#FFFFFF',
  sortOrder: 0,
};

function ImageField({
  label,
  value,
  onChange,
  onNotify,
  onImageUploaded,
  maxWidth = 3840,
  circular = false,
  fallbackSrc,
  allowClear = false,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  onImageUploaded?: (dataUrl: string) => void;
  maxWidth?: number;
  circular?: boolean;
  fallbackSrc?: string;
  allowClear?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, maxWidth, 0.92);
      onChange(dataUrl);
      onNotify('Original-resolution image processed and ready to save.');
      onImageUploaded?.(dataUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image upload failed.', true);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleUrlBlur = () => {
    const normalized = normalizeImageUrl(value);
    if (normalized && normalized !== value) {
      onChange(normalized);
      onNotify('Google Drive or image link normalized for original-resolution display.');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-[#111111]">{label}</label>
        {dimensions && value && (
          <span className="text-[10px] font-mono text-[#66666D]">
            {dimensions.width} × {dimensions.height} px
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={handleUrlBlur}
          placeholder="Paste image URL, Google Drive share link, or upload original file"
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-black/12 text-xs text-[#111111] focus:outline-none focus:ring-2 focus:ring-[var(--periwinkle)]"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#ECECEE] hover:bg-[#111111] hover:text-white text-xs font-bold text-[#111111] transition-colors cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uploading ? 'Processing...' : 'Upload Image'}</span>
            <input type="file" accept="image/*" onChange={handleFile} className="sr-only" />
          </label>
          {allowClear && value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setDimensions(null);
              }}
              className="px-2.5 py-2.5 rounded-xl bg-[#FFF2F2] hover:bg-[#C52929] text-[#C52929] hover:text-white text-xs font-bold transition-colors cursor-pointer"
              title="Clear image"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      {value && (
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
      )}
    </div>
  );
}

function AdminBeforeAfterPreview({
  afterSrc,
  beforeSrc,
  title,
}: {
  afterSrc: string;
  beforeSrc?: string;
  title: string;
}) {
  const [splitPercent, setSplitPercent] = useState(50);
  const hasDedicatedBefore = Boolean(beforeSrc && beforeSrc.trim().length > 0);
  if (!afterSrc) return null;

  return (
    <div className="rounded-2xl bg-[#121214] border border-black/12 p-4 space-y-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-white">
            Live Before &amp; After Interactive Comparison Preview
          </p>
          <p className="text-[11px] text-white/65">
            {hasDedicatedBefore
              ? 'Comparing uploaded Before image vs After image at original resolution'
              : 'Showing simulated raw flat pass vs After image (upload a Before image for 2-image comparison)'}
          </p>
        </div>
        <span className="font-mono text-xs text-[#FFC966] tabular-nums">
          Split: {splitPercent}%
        </span>
      </div>

      <div className="relative w-full max-h-[320px] rounded-xl overflow-hidden bg-[#0B0B0D] select-none flex items-center justify-center">
        <ResilientImage
          src={afterSrc}
          alt={`${title} after`}
          className="w-full h-auto max-h-[320px] object-contain block"
          fallbackTitle={title || 'After'}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden flex items-center justify-center"
          style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
        >
          {hasDedicatedBefore ? (
            <ResilientImage
              src={beforeSrc!}
              alt={`${title} before`}
              className="w-full h-auto max-h-[320px] object-contain block"
              fallbackTitle={`${title || 'Image'} Before`}
            />
          ) : (
            <div className="w-full h-full grayscale contrast-75 brightness-90 saturate-50 flex items-center justify-center">
              <ResilientImage
                src={afterSrc}
                alt={`${title} raw pass`}
                className="w-full h-auto max-h-[320px] object-contain block"
                fallbackTitle={title || 'Before'}
              />
            </div>
          )}
        </div>
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_10px_rgba(0,0,0,0.6)] pointer-events-none"
          style={{ left: `${splitPercent}%` }}
        />
        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-black/65 text-[10px] font-bold text-white/90 pointer-events-none">
          Before
        </div>
        <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-[#8A85E8]/90 text-[10px] font-bold text-white pointer-events-none">
          After
        </div>
      </div>

      <input
        type="range"
        min={5}
        max={95}
        value={splitPercent}
        onChange={(e) => setSplitPercent(Number(e.target.value))}
        aria-label="Preview before and after split"
        className="w-full accent-[#8A85E8] h-1.5 cursor-pointer"
      />
    </div>
  );
}

function AiFieldHeaderControls({
  label,
  required = false,
  fieldKey,
  suggestion,
  isManuallyEdited,
  isLoading,
  onAccept,
  onReject,
  onRegenerate,
}: {
  label: string;
  required?: boolean;
  fieldKey: DesignAiFieldKey;
  suggestion?: {
    source: AiSuggestionSource;
    accepted: boolean;
  };
  isManuallyEdited: boolean;
  isLoading: boolean;
  onAccept: (field: DesignAiFieldKey) => void;
  onReject: (field: DesignAiFieldKey) => void;
  onRegenerate: (field: DesignAiFieldKey) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="block text-xs font-bold text-[#111111]">
          {label}
          {required ? ' *' : ''}
        </label>
        {suggestion && (
          <span
            data-testid={`ai-badge-${fieldKey}`}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
              suggestion.source === 'visual-evidence'
                ? 'bg-[#1D7A46]/14 text-[#1D7A46]'
                : 'bg-[#8A85E8]/16 text-[#5E58CE]'
            }`}
            title={
              suggestion.source === 'visual-evidence'
                ? 'Identified directly from visual evidence in the uploaded image(s)'
                : 'AI creative interpretation based on visual style and category'
            }
          >
            <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
            <span>
              {suggestion.source === 'visual-evidence'
                ? 'AI · Visually Identified'
                : 'AI · Suggested'}
            </span>
          </span>
        )}
        {!suggestion && isManuallyEdited && (
          <span className="px-1.5 py-0.5 rounded bg-black/[0.06] text-[#55555B] font-mono text-[9.5px] font-semibold">
            Manual Edit Preserved
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        {suggestion && (
          <>
            <button
              type="button"
              data-testid={`ai-accept-${fieldKey}`}
              onClick={() => onAccept(fieldKey)}
              title="Accept AI suggestion"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1D7A46]/15 hover:bg-[#1D7A46] text-[#1D7A46] hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
            >
              <Check className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Accept</span>
            </button>
            <button
              type="button"
              data-testid={`ai-reject-${fieldKey}`}
              onClick={() => onReject(fieldKey)}
              title="Reject suggestion and revert to previous value"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF2F2] hover:bg-[#C52929] text-[#C52929] hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Revert</span>
            </button>
          </>
        )}
        <button
          type="button"
          disabled={isLoading}
          data-testid={`ai-regenerate-${fieldKey}`}
          onClick={() => onRegenerate(fieldKey)}
          title={`Regenerate only ${label} with AI`}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F2F1FD] hover:bg-[#8A85E8] text-[#5E58CE] hover:text-white text-[10px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isLoading ? (
            <Loader2 className="w-2.5 h-2.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
          )}
          <span>{isLoading ? 'Generating...' : 'Regenerate'}</span>
        </button>
      </div>
    </div>
  );
}

export function AdminDashboard({
  adminEmail,
  isUsingCloudDefaults,
  siteConfig,
  ugcReels,
  designProjects,
  capabilities,
  customSections,
  inquiries,
  onViewLiveSite,
  onSignOut,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('palette');
  const [draftConfig, setDraftConfig] = useState<SiteConfig>(siteConfig);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  // AI Auto-Fill State
  const [aiLoadingKind, setAiLoadingKind] = useState<'design' | 'ugc' | 'section' | null>(null);
  const [aiLoadingField, setAiLoadingField] = useState<'all' | DesignAiFieldKey | null>(null);
  const [autoFillOnUpload, setAutoFillOnUpload] = useState<boolean>(true);
  const [aiSuggestions, setAiSuggestions] = useState<AiFieldSuggestionMap>({});
  const [manuallyEditedFields, setManuallyEditedFields] = useState<Set<DesignAiFieldKey>>(
    () => new Set(),
  );
  const [aiAnalysisSummary, setAiAnalysisSummary] = useState<{
    visualEvidenceSummary: string;
    creativeInterpretationNotes: string;
    analyzedImageCount: number;
  } | null>(null);
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);

  // Design Category Manager State
  const [newCategoryInput, setNewCategoryInput] = useState('');

  // Structured New Content Builder State
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionDraft, setSectionDraft] = useState<Omit<CustomSection, 'id'>>(EMPTY_CUSTOM_SECTION);

  // UGC Editor State
  const [editingReelId, setEditingReelId] = useState<string | null>(null);
  const [reelDraft, setReelDraft] = useState<Omit<UgcReel, 'id'>>(EMPTY_UGC_REEL);

  // Design Editor State
  const [editingDesignId, setEditingDesignId] = useState<string | null>(null);
  const [designDraft, setDesignDraft] = useState<Omit<DesignProject, 'id'>>(EMPTY_DESIGN_PROJECT);
  const [adminDesignCategoryFilter, setAdminDesignCategoryFilter] =
    useState<string>('All Categories');
  const [confirmDeleteDesignId, setConfirmDeleteDesignId] = useState<string | null>(null);
  const [confirmRemoveCategory, setConfirmRemoveCategory] = useState<string | null>(null);
  const [showDesignLivePreview, setShowDesignLivePreview] = useState<boolean>(false);
  const [uploadingGalleryIdx, setUploadingGalleryIdx] = useState<number | 'new' | null>(null);

  // Capability Editor State
  const [editingCapId, setEditingCapId] = useState<string | null>(null);
  const [capDraft, setCapDraft] = useState<Omit<CapabilityItem, 'id'>>(EMPTY_CAPABILITY);

  useEffect(() => {
    setDraftConfig(siteConfig);
  }, [siteConfig]);

  const activeCategories = sanitizeDesignCategories(
    draftConfig.designCategories ?? DEFAULT_DESIGN_CATEGORIES,
  );
  const activeVisibleSections = sanitizeVisibleSections(
    draftConfig.visibleSections ?? DEFAULT_VISIBLE_SECTIONS,
  );

  const notify = (text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4200);
  };

  const resetDesignAiState = () => {
    setAiSuggestions({});
    setManuallyEditedFields(new Set());
    setAiAnalysisSummary(null);
    setAiErrorMessage(null);
    setAiLoadingField(null);
  };

  const markFieldManuallyEdited = (field: DesignAiFieldKey) => {
    setManuallyEditedFields((prev) => {
      const next = new Set(prev);
      next.add(field);
      return next;
    });
    setAiSuggestions((prev) => acceptAiFieldSuggestion(prev, field));
  };

  const handleAcceptSingleAiField = (field: DesignAiFieldKey) => {
    setAiSuggestions((prev) => acceptAiFieldSuggestion(prev, field));
    setManuallyEditedFields((prev) => {
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  const handleRejectSingleAiField = (field: DesignAiFieldKey) => {
    const { nextDraft, nextSuggestions } = rejectAiFieldSuggestion(
      designDraft,
      aiSuggestions,
      field,
    );
    setDesignDraft(nextDraft);
    setAiSuggestions(nextSuggestions);
  };

  const handleAcceptAllDesignAiSuggestions = () => {
    const acceptedKeys = Object.keys(aiSuggestions) as DesignAiFieldKey[];
    setAiSuggestions(acceptAllAiSuggestions());
    setManuallyEditedFields((prev) => {
      const next = new Set(prev);
      for (const k of acceptedKeys) next.add(k);
      return next;
    });
    notify('Accepted all AI-suggested fields. Ready to review, edit, or publish.');
  };

  const handleRejectAllDesignAiSuggestions = () => {
    const { nextDraft, nextSuggestions } = rejectAllAiSuggestions(designDraft, aiSuggestions);
    setDesignDraft(nextDraft);
    setAiSuggestions(nextSuggestions);
    notify('Reverted AI suggestions back to previous field values.');
  };

  // --- AI Auto-Fill Details Handler (Multi-Image, Category-Aware, Single-Field or All) ---
  const handleAiAutoFill = async (
    kind: 'design' | 'ugc' | 'section',
    overrideImageUrl?: string,
    options?: {
      targetField?: 'all' | DesignAiFieldKey;
      forceOverwriteManual?: boolean;
      overrideBeforeImageUrl?: string;
      overrideGalleryImages?: string[];
    },
  ) => {
    const requestedTargetField = options?.targetField ?? 'all';
    setAiLoadingKind(kind);
    if (kind === 'design') {
      setAiLoadingField(requestedTargetField);
      setAiErrorMessage(null);
    }

    try {
      const payload =
        kind === 'design'
          ? {
              kind: 'design',
              title: designDraft.title,
              subtitle: designDraft.subtitle,
              client: designDraft.client,
              category: designDraft.category,
              year: designDraft.year,
              imageUrl: overrideImageUrl ?? designDraft.imageUrl,
              beforeImageUrl: options?.overrideBeforeImageUrl ?? designDraft.beforeImageUrl ?? '',
              galleryImages: options?.overrideGalleryImages ?? designDraft.galleryImages ?? [],
              tools: designDraft.tools,
              deliverables: designDraft.deliverables,
              notes: designDraft.rationale,
              categories: activeCategories,
              targetField: requestedTargetField,
            }
          : kind === 'ugc'
            ? {
                kind: 'ugc',
                title: reelDraft.title,
                client: reelDraft.client,
                platform: reelDraft.platform,
                imageUrl: overrideImageUrl ?? reelDraft.thumbnailUrl,
                notes: `${reelDraft.hookLine} ${reelDraft.campaignBrief}`.trim(),
              }
            : {
                kind: 'section',
                title: sectionDraft.heading,
                subtitle: sectionDraft.eyebrow,
                imageUrl: overrideImageUrl ?? sectionDraft.imageUrl,
                notes: sectionDraft.body,
              };

      const res = await fetch('/api/ai/project-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.details) {
        throw new Error(json?.error || 'AI auto-fill request failed.');
      }
      const d = json.details;

      if (kind === 'design') {
        const draftWithUpdatedImages: Omit<DesignProject, 'id'> = {
          ...designDraft,
          imageUrl: overrideImageUrl ?? designDraft.imageUrl,
          beforeImageUrl:
            options?.overrideBeforeImageUrl !== undefined
              ? options.overrideBeforeImageUrl
              : designDraft.beforeImageUrl,
          galleryImages:
            options?.overrideGalleryImages !== undefined
              ? options.overrideGalleryImages
              : designDraft.galleryImages,
        };

        const {
          nextDraft,
          nextSuggestions,
          updatedFields,
          preservedManualFields,
        } = mergeAiSuggestionsWithDraft({
          currentDraft: draftWithUpdatedImages,
          existingSuggestions: aiSuggestions,
          sanitizedAi: d,
          sources: d.sources || {},
          manuallyEditedFields,
          targetField: requestedTargetField,
          forceOverwriteManual: Boolean(options?.forceOverwriteManual),
        });

        setDesignDraft(nextDraft);
        setAiSuggestions(nextSuggestions);

        if (options?.forceOverwriteManual) {
          setManuallyEditedFields(new Set());
        } else if (requestedTargetField !== 'all') {
          setManuallyEditedFields((prev) => {
            const next = new Set(prev);
            next.delete(requestedTargetField);
            return next;
          });
        }

        setAiAnalysisSummary({
          visualEvidenceSummary:
            typeof d.visualEvidenceSummary === 'string' && d.visualEvidenceSummary.trim()
              ? d.visualEvidenceSummary.trim()
              : 'Analyzed visual composition, color palette, and typography from the uploaded project image(s).',
          creativeInterpretationNotes:
            typeof d.creativeInterpretationNotes === 'string' &&
            d.creativeInterpretationNotes.trim()
              ? d.creativeInterpretationNotes.trim()
              : 'Editorial copy suggestions are grounded in visual evidence and remain 100% editable.',
          analyzedImageCount:
            typeof d.analyzedImageCount === 'number' && d.analyzedImageCount > 0
              ? d.analyzedImageCount
              : 1,
        });

        if (requestedTargetField !== 'all') {
          notify(`Regenerated "${requestedTargetField}" field with AI — review or edit freely.`);
        } else if (preservedManualFields.length > 0) {
          notify(
            `AI suggested ${updatedFields.length} field(s) while preserving ${preservedManualFields.length} manually edited field(s).`,
          );
        } else {
          notify(
            'AI analyzed your project image(s) and suggested editable details — review, accept, or customize before saving.',
          );
        }
      } else if (kind === 'ugc') {
        setReelDraft((prev) => ({
          ...prev,
          thumbnailUrl: overrideImageUrl ?? prev.thumbnailUrl,
          title: typeof d.title === 'string' && d.title.trim() ? d.title.trim() : prev.title,
          client: typeof d.client === 'string' && d.client.trim() ? d.client.trim() : prev.client,
          platform: ['Instagram Reels', 'YouTube Shorts', 'Ad Creative'].includes(d.platform)
            ? (d.platform as UgcPlatform)
            : prev.platform,
          durationSeconds:
            typeof d.durationSeconds === 'number' && d.durationSeconds >= 5 && d.durationSeconds <= 180
              ? Math.round(d.durationSeconds)
              : prev.durationSeconds,
          accentColor: /^#[0-9A-Fa-f]{6}$/.test(String(d.accentColor || ''))
            ? String(d.accentColor).toUpperCase()
            : prev.accentColor,
          hookLine:
            typeof d.hookLine === 'string' && d.hookLine.trim() ? d.hookLine.trim() : prev.hookLine,
          campaignBrief:
            typeof d.campaignBrief === 'string' && d.campaignBrief.trim()
              ? d.campaignBrief.trim()
              : prev.campaignBrief,
          hookStrategy:
            typeof d.hookStrategy === 'string' && d.hookStrategy.trim()
              ? d.hookStrategy.trim()
              : prev.hookStrategy,
          editingBreakdown:
            Array.isArray(d.editingBreakdown) && d.editingBreakdown.length > 0
              ? d.editingBreakdown.map((b: unknown) => String(b).trim()).filter(Boolean)
              : prev.editingBreakdown,
          deliverables:
            typeof d.deliverables === 'string' && d.deliverables.trim()
              ? d.deliverables.trim()
              : prev.deliverables,
        }));
        notify('AI auto-filled UGC reel details — review and edit any field before saving.');
      } else {
        setSectionDraft((prev) => ({
          ...prev,
          imageUrl: overrideImageUrl ?? prev.imageUrl,
          eyebrow:
            typeof d.eyebrow === 'string' && d.eyebrow.trim() ? d.eyebrow.trim() : prev.eyebrow,
          heading:
            typeof d.heading === 'string' && d.heading.trim() ? d.heading.trim() : prev.heading,
          body: typeof d.body === 'string' && d.body.trim() ? d.body.trim() : prev.body,
          ctaLabel:
            typeof d.ctaLabel === 'string' && d.ctaLabel.trim() ? d.ctaLabel.trim() : prev.ctaLabel,
          items:
            Array.isArray(d.items) && d.items.length > 0
              ? d.items.slice(0, 6).map(
                  (
                    item: { badge?: string; title?: string; description?: string },
                    idx: number,
                  ) => ({
                    badge: String(item?.badge || `0${idx + 1}`).slice(0, 24),
                    title: String(item?.title || `Highlight ${idx + 1}`).slice(0, 120),
                    description: String(item?.description || '').slice(0, 420),
                    imageUrl: prev.items[idx]?.imageUrl || '',
                  }),
                )
              : prev.items,
        }));
        notify('AI auto-filled section content — review and edit any field before publishing.');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not auto-fill with AI. Your current work is safe — retry or edit manually.';
      if (kind === 'design') {
        setAiErrorMessage(msg);
      }
      notify(msg, true);
    } finally {
      setAiLoadingKind(null);
      setAiLoadingField(null);
    }
  };

  // --- Design Work Categories Manager ---
  const persistDesignCategories = async (nextCategories: string[], message: string) => {
    const cleaned = sanitizeDesignCategories(nextCategories);
    const nextConfig: SiteConfig = { ...draftConfig, designCategories: cleaned };
    setDraftConfig(nextConfig);
    setSaving(true);
    try {
      await saveSiteConfig(nextConfig);
      notify(message);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update categories.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleAddDesignCategory = async () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) {
      notify('Enter a category name to add.', true);
      return;
    }
    if (trimmed.toLowerCase() === 'all projects') {
      notify('"All Projects" is automatically included as the default filter.', true);
      return;
    }
    if (activeCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      notify('That category already exists in the Design Work gallery.', true);
      return;
    }
    if (activeCategories.length >= 16) {
      notify('Maximum of 16 design categories reached.', true);
      return;
    }
    setNewCategoryInput('');
    await persistDesignCategories(
      [...activeCategories, trimmed],
      `Category "${trimmed}" added to Design Work gallery.`,
    );
  };

  const handleRemoveDesignCategory = async (categoryToRemove: string) => {
    if (activeCategories.length <= 1) {
      notify('At least one category must remain in the Design Work gallery.', true);
      return;
    }
    const next = activeCategories.filter((c) => c !== categoryToRemove);
    await persistDesignCategories(next, `Category "${categoryToRemove}" removed.`);
  };

  const handleMoveDesignCategory = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= activeCategories.length) return;
    const next = [...activeCategories];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    await persistDesignCategories(next, `Design gallery category order updated.`);
  };

  // --- Core Portfolio Sections Manager (Add, Remove & Reorder) ---
  const persistVisibleSections = async (nextSections: NavSectionId[], message: string) => {
    const cleaned = sanitizeVisibleSections(nextSections);
    const nextConfig: SiteConfig = { ...draftConfig, visibleSections: cleaned };
    setDraftConfig(nextConfig);
    setSaving(true);
    try {
      await saveSiteConfig(nextConfig);
      notify(message);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update portfolio sections.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoreSection = async (sectionId: NavSectionId) => {
    if (sectionId === 'about') {
      notify('The Hero / About Me section is always active at the top of the portfolio.', true);
      return;
    }
    const exists = activeVisibleSections.includes(sectionId);
    const meta = CORE_SECTION_META.find((m) => m.id === sectionId);
    if (exists) {
      const next = activeVisibleSections.filter((id) => id !== sectionId);
      await persistVisibleSections(
        next,
        `Removed "${meta?.label || sectionId}" from live site & navigation menu.`,
      );
    } else {
      const next = [...activeVisibleSections, sectionId];
      await persistVisibleSections(
        next,
        `Added "${meta?.label || sectionId}" back to live site & navigation menu.`,
      );
    }
  };

  const handleMoveCoreSection = async (index: number, direction: -1 | 1) => {
    if (index === 0) return; // 'about' stays at index 0
    const targetIndex = index + direction;
    if (targetIndex < 1 || targetIndex >= activeVisibleSections.length) return;
    const next = [...activeVisibleSections];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    await persistVisibleSections(next, 'Core portfolio section order updated live.');
  };

  const handleSeedCloud = async () => {
    setSaving(true);
    try {
      await seedDefaultPortfolioToCloud();
      notify('Default portfolio synced to Firestore cloud database.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to sync defaults.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSiteConfig = async () => {
    setSaving(true);
    try {
      await saveSiteConfig(draftConfig);
      notify('Website settings and palette saved live.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save changes.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleResetPalette = () => {
    setDraftConfig((prev) => ({ ...prev, theme: { ...DEFAULT_THEME_PALETTE } }));
    notify('Default palette loaded — click Save Palette to publish.');
  };

  // --- Custom Sections CRUD ---
  const handleEditSection = (sec: CustomSection) => {
    setEditingSectionId(sec.id);
    setSectionDraft({
      layout: sec.layout,
      placement: sec.placement,
      accentTheme: sec.accentTheme,
      eyebrow: sec.eyebrow,
      heading: sec.heading,
      body: sec.body,
      imageUrl: sec.imageUrl,
      ctaLabel: sec.ctaLabel,
      ctaUrl: sec.ctaUrl,
      items: sec.items ? sec.items.map((i) => ({ ...i })) : [],
      isVisible: sec.isVisible,
      sortOrder: sec.sortOrder ?? 0,
    });
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionDraft.heading.trim()) {
      notify('Please enter a heading for the new section.', true);
      return;
    }
    setSaving(true);
    try {
      await saveCustomSection(
        { ...sectionDraft, id: editingSectionId || undefined },
        sectionDraft.sortOrder,
      );
      setEditingSectionId(null);
      setSectionDraft({ ...EMPTY_CUSTOM_SECTION, sortOrder: customSections.length });
      notify(editingSectionId ? 'Structured section updated live.' : 'New structured section published.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save section.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSectionVisibility = async (sec: CustomSection) => {
    setSaving(true);
    try {
      await saveCustomSection({ ...sec, isVisible: !sec.isVisible }, sec.sortOrder);
      notify(sec.isVisible ? 'Section hidden from public visitors.' : 'Section is now live.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not toggle visibility.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleMoveCustomSection = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= customSections.length) return;
    const current = customSections[index];
    const swapWith = customSections[targetIndex];
    setSaving(true);
    try {
      await saveCustomSection({ ...current, sortOrder: targetIndex }, targetIndex);
      await saveCustomSection({ ...swapWith, sortOrder: index }, index);
      notify('Custom section order updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not reorder section.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSection = async (id: string) => {
    setSaving(true);
    try {
      await deleteCustomSection(id);
      if (editingSectionId === id) {
        setEditingSectionId(null);
        setSectionDraft(EMPTY_CUSTOM_SECTION);
      }
      notify('Structured section removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete section.', true);
    } finally {
      setSaving(false);
    }
  };

  // --- UGC Reels CRUD ---
  const handleSaveReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reelDraft.title.trim()) {
      notify('Please provide a reel title.', true);
      return;
    }
    setSaving(true);
    try {
      await saveUgcReel(
        { ...reelDraft, id: editingReelId || undefined },
        reelDraft.sortOrder ?? ugcReels.length,
      );
      setEditingReelId(null);
      setReelDraft({ ...EMPTY_UGC_REEL, sortOrder: ugcReels.length });
      notify(editingReelId ? 'UGC Reel updated.' : 'New UGC Reel added.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save UGC reel.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReel = async (id: string) => {
    setSaving(true);
    try {
      await deleteUgcReel(id);
      if (editingReelId === id) {
        setEditingReelId(null);
        setReelDraft(EMPTY_UGC_REEL);
      }
      notify('UGC Reel deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete reel.', true);
    } finally {
      setSaving(false);
    }
  };

  // --- Design Projects CRUD & Management ---
  const saveDesignWithStatus = async (statusOverride?: 'published' | 'draft') => {
    if (!designDraft.title.trim()) {
      notify('Please provide a project title.', true);
      return;
    }
    const targetStatus = statusOverride ?? (designDraft.status === 'draft' ? 'draft' : 'published');
    const isEditorial = isEditorialRetouchCategory(designDraft.category);

    setSaving(true);
    try {
      await saveDesignProject(
        {
          ...designDraft,
          beforeImageUrl: isEditorial ? designDraft.beforeImageUrl || '' : '',
          galleryImages: isEditorial ? [] : designDraft.galleryImages || [],
          status: targetStatus,
          id: editingDesignId || undefined,
        },
        designDraft.sortOrder ?? designProjects.length,
      );
      setEditingDesignId(null);
      setShowDesignLivePreview(false);
      resetDesignAiState();
      setDesignDraft({
        ...EMPTY_DESIGN_PROJECT,
        category: activeCategories[0] || 'Brand Identity',
        sortOrder: designProjects.length,
      });
      notify(
        targetStatus === 'draft'
          ? 'Project saved as Draft (hidden from public portfolio).'
          : editingDesignId
            ? 'Design project updated and published live.'
            : 'New design project published live.',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save design project.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDesign = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveDesignWithStatus();
  };

  const handleDeleteDesign = async (id: string) => {
    setSaving(true);
    try {
      await deleteDesignProject(id);
      setConfirmDeleteDesignId(null);
      if (editingDesignId === id) {
        setEditingDesignId(null);
        setDesignDraft({
          ...EMPTY_DESIGN_PROJECT,
          category: activeCategories[0] || 'Brand Identity',
        });
      }
      notify('Design project removed from portfolio.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete project.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDesignStatus = async (project: DesignProject) => {
    const nextStatus: 'published' | 'draft' =
      project.status === 'draft' ? 'published' : 'draft';
    setSaving(true);
    try {
      await saveDesignProject(
        { ...project, status: nextStatus },
        project.sortOrder ?? 0,
      );
      notify(
        nextStatus === 'published'
          ? `"${project.title}" is now Published on the live portfolio.`
          : `"${project.title}" moved to Drafts.`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update project status.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleMoveDesignProject = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= designProjects.length) return;
    const current = designProjects[index];
    const neighbor = designProjects[targetIndex];
    setSaving(true);
    try {
      await saveDesignProject({ ...current, sortOrder: targetIndex }, targetIndex);
      await saveDesignProject({ ...neighbor, sortOrder: index }, index);
      notify('Portfolio project order updated live.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to reorder projects.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadGalleryImage = async (
    slot: number | 'new',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGalleryIdx(slot);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 3840, 0.92);
      const nextGalleryList = [...(designDraft.galleryImages || [])];
      if (slot === 'new') {
        if (nextGalleryList.length < 6) nextGalleryList.push(dataUrl);
      } else if (slot >= 0 && slot < nextGalleryList.length) {
        nextGalleryList[slot] = dataUrl;
      }
      setDesignDraft((prev) => ({ ...prev, galleryImages: nextGalleryList }));
      notify(
        slot === 'new'
          ? 'Additional gallery image added to project.'
          : `Gallery image #${slot + 1} replaced.`,
      );
      if (autoFillOnUpload) {
        void handleAiAutoFill('design', undefined, {
          targetField: 'all',
          overrideGalleryImages: nextGalleryList,
        });
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to upload gallery image.', true);
    } finally {
      setUploadingGalleryIdx(null);
      e.target.value = '';
    }
  };

  const handleMoveGalleryImage = (index: number, direction: -1 | 1) => {
    setDesignDraft((prev) => {
      const list = [...(prev.galleryImages || [])];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= list.length) return prev;
      const [moved] = list.splice(index, 1);
      list.splice(targetIndex, 0, moved);
      return { ...prev, galleryImages: list };
    });
  };

  const handleRemoveGalleryImage = (index: number) => {
    setDesignDraft((prev) => ({
      ...prev,
      galleryImages: (prev.galleryImages || []).filter((_, i) => i !== index),
    }));
  };

  // --- Capabilities CRUD ---
  const handleSaveCapability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capDraft.title.trim()) {
      notify('Please enter a capability title.', true);
      return;
    }
    setSaving(true);
    try {
      await saveCapability(
        { ...capDraft, id: editingCapId || undefined },
        capDraft.sortOrder ?? capabilities.length,
      );
      setEditingCapId(null);
      setCapDraft({ ...EMPTY_CAPABILITY, sortOrder: capabilities.length });
      notify(editingCapId ? 'Capability updated.' : 'New capability added.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save capability.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCapability = async (id: string) => {
    setSaving(true);
    try {
      await deleteCapability(id);
      if (editingCapId === id) {
        setEditingCapId(null);
        setCapDraft(EMPTY_CAPABILITY);
      }
      notify('Capability deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete capability.', true);
    } finally {
      setSaving(false);
    }
  };

  const TABS: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'palette', label: 'Color Palette', icon: <Palette className="w-4 h-4" /> },
    { id: 'content', label: 'Site & Hero', icon: <Type className="w-4 h-4" /> },
    {
      id: 'new-sections',
      label: 'Sections Manager',
      icon: <LayoutGrid className="w-4 h-4" />,
      badge: customSections.length + activeVisibleSections.length,
    },
    { id: 'ugc', label: 'UGC Reels', icon: <Film className="w-4 h-4" />, badge: ugcReels.length },
    {
      id: 'design',
      label: 'Design Work & Categories',
      icon: <ImageIcon className="w-4 h-4" />,
      badge: designProjects.length,
    },
    {
      id: 'capabilities',
      label: 'Capabilities',
      icon: <Sparkles className="w-4 h-4" />,
      badge: capabilities.length,
    },
    {
      id: 'inquiries',
      label: 'Inquiries',
      icon: <Inbox className="w-4 h-4" />,
      badge: inquiries.filter((i) => i.status === 'new').length || undefined,
    },
  ];

  const updateSectionItem = (index: number, patch: Partial<CustomSectionItem>) => {
    setSectionDraft((prev) => {
      const nextItems = [...prev.items];
      nextItems[index] = { ...nextItems[index], ...patch };
      return { ...prev, items: nextItems };
    });
  };

  const categorySelectOptions = activeCategories.includes(designDraft.category)
    ? activeCategories
    : [designDraft.category, ...activeCategories].filter(Boolean);

  return (
    <div className="py-5 sm:py-8 space-y-6">
      {/* Admin Studio Top Header */}
      <div
        className="rounded-[26px] text-white p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--obsidian)' }}
      >
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-semibold text-white/70">Admin Content &amp; Theme Studio</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] leading-tight">
            Portfolio Control Panel
          </h1>
          <p className="text-xs text-white/75 truncate">
            Signed in as <span className="font-mono text-white">{adminEmail}</span> · Changes sync
            live across phone &amp; PC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isUsingCloudDefaults && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSeedCloud}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--apricot)] text-[#111111] text-xs font-extrabold cursor-pointer hover:opacity-95 whitespace-nowrap"
            >
              <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sync Defaults to Cloud</span>
            </button>
          )}
          <button
            type="button"
            onClick={onViewLiveSite}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>View Live Site</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 hover:bg-white/10 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Status Toast */}
      {toast && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 border ${
            toast.isError
              ? 'bg-[#FFF2F2] border-[#E5484D]/30 text-[#A31B1F]'
              : 'bg-[#EEFBF2] border-[#28965A]/30 text-[#15623A]'
          }`}
        >
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            {toast.text}
          </span>
        </div>
      )}

      {/* Responsive Studio Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-[#ECECEE] rounded-2xl"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-[#111111] text-white shadow-sm'
                  : 'text-[#4A4A50] hover:text-[#111111] hover:bg-white/60'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-black/8 text-[#111111]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          TAB 1: COLOR PALETTE STUDIO
          ==================================================================== */}
      {activeTab === 'palette' && (
        <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-[#111111]">
                Website Color Palette
              </h2>
              <p className="text-xs sm:text-sm text-[#55555B] mt-1">
                Customize all 8 core editorial surfaces and accent colors. Saving updates every page
                and bento card immediately.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetPalette}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#ECECEE] hover:bg-[#dfdfE4] text-xs font-bold text-[#111111] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSiteConfig}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save Palette'}</span>
              </button>
            </div>
          </div>

          {/* Live Mini Bento Preview */}
          <div
            className="rounded-2xl p-4 sm:p-5 border border-black/10"
            style={{ backgroundColor: draftConfig.theme.canvasBg }}
          >
            <div
              className="rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3"
              style={{ backgroundColor: draftConfig.theme.workspaceBg }}
            >
              <div
                className="rounded-xl p-3 text-white text-xs font-bold"
                style={{ backgroundColor: draftConfig.theme.primaryAccent }}
              >
                Hero &amp; Brand
              </div>
              <div
                className="rounded-xl p-3 text-[#111111] text-xs font-bold"
                style={{ backgroundColor: draftConfig.theme.secondaryAccent }}
              >
                UGC Videos
              </div>
              <div
                className="rounded-xl p-3 text-[#111111] text-xs font-bold"
                style={{ backgroundColor: draftConfig.theme.highlightAccent }}
              >
                AI &amp; Editorial
              </div>
              <div
                className="rounded-xl p-3 text-white text-xs font-bold"
                style={{ backgroundColor: draftConfig.theme.obsidianSurface }}
              >
                Dark Surface
              </div>
            </div>
          </div>

          {/* 8 Swatch Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PALETTE_FIELDS.map(({ key, label, hint }) => (
              <div
                key={key}
                className="rounded-2xl border border-black/[0.08] bg-[#F7F7F8] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`color-${key}`} className="text-xs font-bold text-[#111111]">
                    {label}
                  </label>
                  <input
                    id={`color-${key}`}
                    type="color"
                    value={draftConfig.theme[key]}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        theme: { ...prev.theme, [key]: e.target.value.toUpperCase() },
                      }))
                    }
                    className="w-8 h-8 rounded-lg border border-black/15 cursor-pointer bg-transparent"
                  />
                </div>
                <input
                  type="text"
                  value={draftConfig.theme[key]}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, [key]: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white border border-black/10 font-mono text-xs text-[#111111]"
                />
                <p className="text-[11px] text-[#66666D] leading-snug">{hint}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: SITE, PROFILE, HERO, SHOWREEL, RETOUCHING & FOOTER COPY
          ==================================================================== */}
      {activeTab === 'content' && (
        <div className="space-y-6">
          {/* Save Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white border border-black/[0.06] p-4 sm:px-6">
            <p className="text-xs sm:text-sm font-semibold text-[#111111]">
              Edit every text block, image, social link, showreel, and footer detail across your
              website.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSiteConfig}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save All Website Content'}</span>
            </button>
          </div>

          {/* Profile & Contact */}
          <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
            <h2 className="text-lg font-extrabold text-[#111111]">Profile, Contact &amp; Portrait</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(
                [
                  ['name', 'Display Name'],
                  ['role', 'Role / Tagline'],
                  ['email', 'Public Email'],
                  ['phoneDisplay', 'Phone / WhatsApp Display'],
                  ['whatsappUrl', 'WhatsApp Link'],
                  ['location', 'Location Text'],
                  ['availability', 'Availability Line'],
                  ['instagramUrl', 'Instagram URL'],
                  ['behanceUrl', 'Behance URL'],
                  ['gumroadUrl', 'Gumroad URL'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-xs font-bold text-[#111111] mb-1">{label}</label>
                  <input
                    type="text"
                    value={draftConfig.profile[field]}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, [field]: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs text-[#111111]"
                  />
                </div>
              ))}
            </div>

            <ImageField
              label="Hero Portrait Photo (Original Resolution)"
              value={draftConfig.profile.portraitUrl}
              onChange={(url) =>
                setDraftConfig((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, portraitUrl: url },
                }))
              }
              onNotify={notify}
              maxWidth={3840}
              circular
              fallbackSrc={FALLBACK_PORTRAIT_URL}
            />
          </div>

          {/* Hero Bento Labels */}
          <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
            <h2 className="text-lg font-extrabold text-[#111111]">Hero Bento Headlines &amp; Tiles</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(
                [
                  ['greetingPrefix', 'Greeting Prefix (e.g. I’m,)'],
                  ['displayTitle', 'Main Big Headline (e.g. Portfolio)'],
                  ['worksLabel', 'Top Right Label'],
                  ['worksSublabel', 'Top Right Sublabel'],
                  ['showreelLabel', 'Showreel Button Label'],
                  ['ugcTileTitle', 'Mint Tile Title'],
                  ['ugcTileSubtitle', 'Mint Tile Subtitle'],
                  ['brandTileTitle', 'Periwinkle Tile Title'],
                  ['brandTileSubtitle', 'Periwinkle Tile Subtitle'],
                  ['clientsTileTitle', 'Charcoal Tile Title'],
                  ['clientsTileSubtitle', 'Charcoal Tile Subtitle'],
                  ['aiTileTitle', 'Apricot Tile Title'],
                  ['aiTileSubtitle', 'Apricot Tile Subtitle'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-xs font-bold text-[#111111] mb-1">{label}</label>
                  <input
                    type="text"
                    value={draftConfig.hero[field]}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        hero: { ...prev.hero, [field]: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs text-[#111111]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Featured Showreel */}
          <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
            <h2 className="text-lg font-extrabold text-[#111111]">Featured Showreel Video</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Showreel Title</label>
                <input
                  type="text"
                  value={draftConfig.showreel.title}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      showreel: { ...prev.showreel, title: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">
                  Video MP4 URL (Optional)
                </label>
                <input
                  type="text"
                  value={draftConfig.showreel.videoUrl}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      showreel: { ...prev.showreel, videoUrl: e.target.value },
                    }))
                  }
                  placeholder="https://.../showreel.mp4"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Duration (sec)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={draftConfig.showreel.durationSeconds}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      showreel: { ...prev.showreel, durationSeconds: Number(e.target.value) || 45 },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Deliverables</label>
                <input
                  type="text"
                  value={draftConfig.showreel.deliverables}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      showreel: { ...prev.showreel, deliverables: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
            </div>
            <ImageField
              label="Showreel Cover Thumbnail"
              value={draftConfig.showreel.thumbnailUrl}
              onChange={(url) =>
                setDraftConfig((prev) => ({
                  ...prev,
                  showreel: { ...prev.showreel, thumbnailUrl: url },
                }))
              }
              onNotify={notify}
            />
            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">Campaign Brief</label>
              <textarea
                rows={3}
                value={draftConfig.showreel.campaignBrief}
                onChange={(e) =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    showreel: { ...prev.showreel, campaignBrief: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>
          </div>

          {/* Section Headings, Retouching & Footer */}
          <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
            <h2 className="text-lg font-extrabold text-[#111111]">
              Section Headings, Retouching Study &amp; Footer Bio
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">UGC Section Heading</label>
                <input
                  type="text"
                  value={draftConfig.sections.ugcHeading}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, ugcHeading: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Design Section Heading</label>
                <input
                  type="text"
                  value={draftConfig.sections.designHeading}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, designHeading: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#111111] mb-1">UGC Intro Description</label>
                <textarea
                  rows={2}
                  value={draftConfig.sections.ugcDescription}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, ugcDescription: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#111111] mb-1">Design Intro Description</label>
                <textarea
                  rows={2}
                  value={draftConfig.sections.designDescription}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, designDescription: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Retouching Title</label>
                <input
                  type="text"
                  value={draftConfig.retouching.title}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      retouching: { ...prev.retouching, title: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Retouching Tools</label>
                <input
                  type="text"
                  value={draftConfig.retouching.toolsSummary}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      retouching: { ...prev.retouching, toolsSummary: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#F7F7F8] border border-black/10 p-4">
                <ImageField
                  label="After / Retouched Final Image (Original Resolution)"
                  value={draftConfig.retouching.imageUrl}
                  onChange={(url) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      retouching: { ...prev.retouching, imageUrl: url },
                    }))
                  }
                  onNotify={notify}
                />
                <ImageField
                  label="Before / Raw Unretouched Image (Optional — enables 2-image comparison)"
                  value={draftConfig.retouching.beforeImageUrl || ''}
                  onChange={(url) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      retouching: { ...prev.retouching, beforeImageUrl: url },
                    }))
                  }
                  onNotify={notify}
                  allowClear
                />
                <div className="sm:col-span-2">
                  <AdminBeforeAfterPreview
                    afterSrc={draftConfig.retouching.imageUrl}
                    beforeSrc={draftConfig.retouching.beforeImageUrl}
                    title={draftConfig.retouching.title}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Footer Bio Heading</label>
                <input
                  type="text"
                  value={draftConfig.sections.footerAboutHeading}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, footerAboutHeading: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Footer CTA Heading</label>
                <input
                  type="text"
                  value={draftConfig.sections.footerContactHeading}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, footerContactHeading: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#111111] mb-1">Footer About Bio</label>
                <textarea
                  rows={3}
                  value={draftConfig.sections.footerAboutBio}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, footerAboutBio: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Copyright Line</label>
                <input
                  type="text"
                  value={draftConfig.sections.copyrightText}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, copyrightText: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Footer Tagline</label>
                <input
                  type="text"
                  value={draftConfig.sections.footerTagline}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      sections: { ...prev.sections, footerTagline: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: SECTIONS MANAGER (CORE SECTIONS + STRUCTURED CUSTOM SECTIONS)
          ==================================================================== */}
      {activeTab === 'new-sections' && (
        <div className="space-y-6">
          {/* Core Portfolio Sections Manager (Add, Remove & Reorder Core Sections) */}
          <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#111111]">
                  Core Portfolio Sections (Add, Remove &amp; Reorder)
                </h2>
                <p className="text-xs text-[#55555B] mt-0.5">
                  Control which main sections appear on the live portfolio and in the navigation
                  menu, and change their vertical order.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistVisibleSections(
                    DEFAULT_VISIBLE_SECTIONS,
                    'All core sections restored in default order.',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECECEE] hover:bg-[#111111] hover:text-white text-xs font-bold text-[#111111] cursor-pointer self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restore Default Sections</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Active Sections in Order */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#111111]">
                  Active Sections on Live Site ({activeVisibleSections.length})
                </p>
                {activeVisibleSections.map((secId, idx) => {
                  const meta = CORE_SECTION_META.find((m) => m.id === secId);
                  if (!meta) return null;
                  return (
                    <div
                      key={secId}
                      className="rounded-2xl bg-[#F7F7F8] border border-black/[0.08] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[#111111] text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#111111] truncate">
                            {meta.label}
                          </p>
                          <p className="text-[11px] text-[#66666D] truncate">{meta.description}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!meta.locked ? (
                          <>
                            <button
                              type="button"
                              disabled={saving || idx <= 1}
                              onClick={() => handleMoveCoreSection(idx, -1)}
                              title="Move section up"
                              className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={saving || idx === activeVisibleSections.length - 1}
                              onClick={() => handleMoveCoreSection(idx, 1)}
                              title="Move section down"
                              className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleCoreSection(secId)}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-black/10 text-[11px] font-bold text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer"
                            >
                              Remove
                            </button>
                          </>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-black/[0.06] text-[10px] font-mono font-bold text-[#55555B]">
                            Pinned Top
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Removed / Available Core Sections to Re-Add */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#111111]">
                  Removed Core Sections (Click to Add Back)
                </p>
                {CORE_SECTION_META.filter((m) => !activeVisibleSections.includes(m.id)).length ===
                0 ? (
                  <div className="rounded-2xl bg-[#F7F7F8] border border-dashed border-black/15 p-5 text-xs text-[#66666D] leading-relaxed">
                    All 5 core portfolio sections are currently active. You can remove any section
                    on the left or add custom structured sections below.
                  </div>
                ) : (
                  CORE_SECTION_META.filter((m) => !activeVisibleSections.includes(m.id)).map(
                    (meta) => (
                      <div
                        key={meta.id}
                        className="rounded-2xl bg-[#F7F7F8] border border-black/[0.08] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#111111] truncate">
                            {meta.label}
                          </p>
                          <p className="text-[11px] text-[#66666D] truncate">{meta.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleToggleCoreSection(meta.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#111111] text-white text-xs font-bold hover:bg-[#2a2a2f] cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Section</span>
                        </button>
                      </div>
                    ),
                  )
                )}
              </div>
            </div>
          </div>

          {/* Custom Structured Sections Builder & List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Builder Form */}
            <form
              onSubmit={handleSaveSection}
              className="lg:col-span-7 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#111111]">
                    {editingSectionId ? 'Edit Custom Section' : 'Add New Custom Section'}
                  </h2>
                  <p className="text-xs text-[#55555B] mt-0.5">
                    Create custom banners, bento card grids, media spotlights, or editorial quotes
                    anywhere on the page.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={aiLoadingKind === 'section'}
                    onClick={() => handleAiAutoFill('section')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8A85E8] hover:bg-[#7670df] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-60"
                  >
                    {aiLoadingKind === 'section' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {aiLoadingKind === 'section' ? 'AI Writing...' : 'AI Auto-Fill Section'}
                    </span>
                  </button>
                  {editingSectionId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSectionId(null);
                        setSectionDraft(EMPTY_CUSTOM_SECTION);
                      }}
                      className="px-3 py-2 rounded-xl bg-[#ECECEE] text-xs font-bold cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    Layout Template
                  </label>
                  <select
                    value={sectionDraft.layout}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({
                        ...prev,
                        layout: e.target.value as CustomSectionLayout,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs font-semibold"
                  >
                    <option value="feature-banner">Feature Banner (Split 7/5)</option>
                    <option value="bento-cards">Bento Cards Grid (1–3 Cols)</option>
                    <option value="media-spotlight">Media Spotlight (Split 6/6)</option>
                    <option value="editorial-quote">Editorial Statement / Quote</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    Page Placement
                  </label>
                  <select
                    value={sectionDraft.placement}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({
                        ...prev,
                        placement: e.target.value as CustomSectionPlacement,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs font-semibold"
                  >
                    <option value="after-hero">Right After Hero Bento</option>
                    <option value="after-ugc">After UGC Reels</option>
                    <option value="after-design">After Design Work</option>
                    <option value="after-capabilities">Before Footer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    Surface Color
                  </label>
                  <select
                    value={sectionDraft.accentTheme}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({
                        ...prev,
                        accentTheme: e.target.value as CustomSectionAccent,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs font-semibold"
                  >
                    <option value="white">Crisp White</option>
                    <option value="periwinkle">Primary Accent</option>
                    <option value="mint">Secondary Accent</option>
                    <option value="apricot">Highlight Accent</option>
                    <option value="charcoal">Obsidian Dark</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    Eyebrow Label
                  </label>
                  <input
                    type="text"
                    value={sectionDraft.eyebrow}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({ ...prev, eyebrow: e.target.value }))
                    }
                    placeholder="e.g. Case Study · New Release"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    Order Priority
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={sectionDraft.sortOrder}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({
                        ...prev,
                        sortOrder: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">
                  Main Heading *
                </label>
                <input
                  type="text"
                  required
                  value={sectionDraft.heading}
                  onChange={(e) =>
                    setSectionDraft((prev) => ({ ...prev, heading: e.target.value }))
                  }
                  placeholder="e.g. Creative Retainer Packages for D2C Brands"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">Body Copy</label>
                <textarea
                  rows={3}
                  value={sectionDraft.body}
                  onChange={(e) => setSectionDraft((prev) => ({ ...prev, body: e.target.value }))}
                  placeholder="Add structured copy, details, or story..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>

              <ImageField
                label="Section Hero / Visual Image (Optional — AI analyzes on upload)"
                value={sectionDraft.imageUrl}
                onChange={(url) => setSectionDraft((prev) => ({ ...prev, imageUrl: url }))}
                onImageUploaded={(dataUrl) => {
                  if (autoFillOnUpload) {
                    void handleAiAutoFill('section', dataUrl);
                  }
                }}
                onNotify={notify}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    CTA Button Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={sectionDraft.ctaLabel}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({ ...prev, ctaLabel: e.target.value }))
                    }
                    placeholder="e.g. Book This Package"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    CTA Link (Blank opens Inquiry Drawer)
                  </label>
                  <input
                    type="text"
                    value={sectionDraft.ctaUrl}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({ ...prev, ctaUrl: e.target.value }))
                    }
                    placeholder="https://... or leave blank for Project Drawer"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
              </div>

              {/* Structured Sub-Cards (up to 6) */}
              <div className="space-y-3 pt-3 border-t border-black/[0.06]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[#111111]">
                      Structured Cards / Highlights ({sectionDraft.items.length}/6)
                    </p>
                    <p className="text-[11px] text-[#66666D]">
                      Ideal for Bento Cards, Pricing Tiers, Process Steps, or Testimonials.
                    </p>
                  </div>
                  {sectionDraft.items.length < 6 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSectionDraft((prev) => ({
                          ...prev,
                          items: [
                            ...prev.items,
                            {
                              title: '',
                              description: '',
                              imageUrl: '',
                              badge: `0${prev.items.length + 1}`,
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#ECECEE] hover:bg-[#111111] hover:text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Card</span>
                    </button>
                  )}
                </div>

                {sectionDraft.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[#F7F7F8] border border-black/10 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-[#55555B]">
                        Card #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSectionDraft((prev) => ({
                            ...prev,
                            items: prev.items.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-xs text-[#C52929] font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={item.badge}
                        onChange={(e) => updateSectionItem(idx, { badge: e.target.value })}
                        placeholder="Label (e.g. 01)"
                        className="px-3 py-2 rounded-xl bg-white border border-black/10 text-xs"
                      />
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateSectionItem(idx, { title: e.target.value })}
                        placeholder="Card Title"
                        className="sm:col-span-2 px-3 py-2 rounded-xl bg-white border border-black/10 text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={item.description}
                      onChange={(e) => updateSectionItem(idx, { description: e.target.value })}
                      placeholder="Card description..."
                      className="w-full px-3 py-2 rounded-xl bg-white border border-black/10 text-xs"
                    />
                    <input
                      type="text"
                      value={item.imageUrl}
                      onChange={(e) => updateSectionItem(idx, { imageUrl: e.target.value })}
                      placeholder="Optional card image URL"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-black/10 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#111111] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sectionDraft.isVisible}
                    onChange={(e) =>
                      setSectionDraft((prev) => ({ ...prev, isVisible: e.target.checked }))
                    }
                    className="w-4 h-4 rounded accent-[#8A85E8]"
                  />
                  <span>Visible to Public Visitors</span>
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{editingSectionId ? 'Update Section' : 'Publish New Section'}</span>
                </button>
              </div>
            </form>

            {/* Existing Custom Sections List */}
            <div className="lg:col-span-5 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-4">
              <h3 className="text-base font-extrabold text-[#111111]">
                Custom Sections ({customSections.length})
              </h3>
              {customSections.length === 0 ? (
                <p className="text-xs text-[#66666D] leading-relaxed">
                  No custom sections added yet. Create a Feature Banner, Bento Cards Grid, Media
                  Spotlight, or Editorial Quote on the left and it will render cleanly on both
                  mobile and desktop.
                </p>
              ) : (
                <div className="space-y-3">
                  {customSections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="rounded-2xl bg-[#F7F7F8] border border-black/[0.07] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-[#5E58CE]">
                            {sec.layout} · {sec.placement} · {sec.isVisible ? 'Live' : 'Hidden'}
                          </p>
                          <h4 className="text-sm font-bold text-[#111111] truncate">
                            {sec.heading}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={saving || idx === 0}
                            onClick={() => handleMoveCustomSection(idx, -1)}
                            title="Move up"
                            className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving || idx === customSections.length - 1}
                            onClick={() => handleMoveCustomSection(idx, 1)}
                            title="Move down"
                            className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSectionVisibility(sec)}
                            title={sec.isVisible ? 'Hide section' : 'Show section'}
                            className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white cursor-pointer"
                          >
                            {sec.isVisible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSection(sec.id)}
                            title="Delete section"
                            className="p-1.5 rounded-lg bg-white border border-black/10 text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEditSection(sec)}
                        className="text-xs font-bold text-[#5E58CE] hover:underline cursor-pointer"
                      >
                        Edit Section
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: UGC REELS MANAGER
          ==================================================================== */}
      {activeTab === 'ugc' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveReel}
            className="lg:col-span-7 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h2 className="text-lg font-extrabold text-[#111111]">
                  {editingReelId ? 'Edit UGC Reel' : 'Add New UGC Reel'}
                </h2>
                <p className="text-[11px] text-[#55555B]">
                  Upload a thumbnail or enter a title and let AI generate editable campaign details.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={aiLoadingKind === 'ugc'}
                  onClick={() => handleAiAutoFill('ugc')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8A85E8] hover:bg-[#7670df] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-60"
                >
                  {aiLoadingKind === 'ugc' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {aiLoadingKind === 'ugc' ? 'AI Generating...' : 'AI Auto-Fill Details'}
                  </span>
                </button>
                {editingReelId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReelId(null);
                      setReelDraft(EMPTY_UGC_REEL);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#ECECEE] text-xs font-bold cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#F7F7F8] border border-black/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoFillOnUpload}
                  onChange={(e) => setAutoFillOnUpload(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-[#8A85E8]"
                />
                <span>Automatically fill editable project details with AI when I upload a photo</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">Reel Title *</label>
                <input
                  type="text"
                  required
                  value={reelDraft.title}
                  onChange={(e) => setReelDraft((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Client / Brand *</label>
                <input
                  type="text"
                  required
                  value={reelDraft.client}
                  onChange={(e) => setReelDraft((p) => ({ ...p, client: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Platform</label>
                <select
                  value={reelDraft.platform}
                  onChange={(e) =>
                    setReelDraft((p) => ({ ...p, platform: e.target.value as UgcPlatform }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                >
                  <option value="Instagram Reels">Instagram Reels</option>
                  <option value="YouTube Shorts">YouTube Shorts</option>
                  <option value="Ad Creative">Ad Creative</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold mb-1">Duration (s)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={reelDraft.durationSeconds}
                    onChange={(e) =>
                      setReelDraft((p) => ({ ...p, durationSeconds: Number(e.target.value) || 15 }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Accent Hex</label>
                  <input
                    type="text"
                    value={reelDraft.accentColor}
                    onChange={(e) => setReelDraft((p) => ({ ...p, accentColor: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <ImageField
              label="Vertical Cover Thumbnail (9:16)"
              value={reelDraft.thumbnailUrl}
              onChange={(url) => setReelDraft((p) => ({ ...p, thumbnailUrl: url }))}
              onImageUploaded={(dataUrl) => {
                if (autoFillOnUpload) {
                  void handleAiAutoFill('ugc', dataUrl);
                }
              }}
              onNotify={notify}
            />

            <div>
              <label className="block text-xs font-bold mb-1">MP4 Video URL (Optional)</label>
              <input
                type="text"
                value={reelDraft.videoUrl || ''}
                onChange={(e) => setReelDraft((p) => ({ ...p, videoUrl: e.target.value }))}
                placeholder="https://.../reel.mp4"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Hook Teaser Line</label>
              <input
                type="text"
                value={reelDraft.hookLine}
                onChange={(e) => setReelDraft((p) => ({ ...p, hookLine: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Campaign Brief</label>
              <textarea
                rows={2}
                value={reelDraft.campaignBrief}
                onChange={(e) => setReelDraft((p) => ({ ...p, campaignBrief: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Hook Strategy</label>
              <textarea
                rows={2}
                value={reelDraft.hookStrategy}
                onChange={(e) => setReelDraft((p) => ({ ...p, hookStrategy: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Edit Breakdown (one beat per line)
              </label>
              <textarea
                rows={3}
                value={reelDraft.editingBreakdown.join('\n')}
                onChange={(e) =>
                  setReelDraft((p) => ({
                    ...p,
                    editingBreakdown: e.target.value.split('\n').filter((line) => line.trim()),
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Deliverables</label>
              <input
                type="text"
                value={reelDraft.deliverables}
                onChange={(e) => setReelDraft((p) => ({ ...p, deliverables: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{editingReelId ? 'Update UGC Reel' : 'Add UGC Reel'}</span>
            </button>
          </form>

          <div className="lg:col-span-5 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-3">
            <h3 className="text-base font-extrabold text-[#111111]">
              Current UGC Reels ({ugcReels.length})
            </h3>
            {ugcReels.map((reel) => (
              <div
                key={reel.id}
                className="rounded-2xl bg-[#F7F7F8] border border-black/[0.07] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={reel.thumbnailUrl}
                    alt={reel.title}
                    className="w-11 h-14 rounded-lg object-cover shrink-0 bg-black/10"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#111111] truncate">{reel.title}</p>
                    <p className="text-[11px] text-[#66666D] truncate">
                      {reel.client} · {reel.platform}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReelId(reel.id);
                        setReelDraft({ ...reel });
                      }}
                      className="text-[11px] font-bold text-[#5E58CE] hover:underline mt-0.5 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteReel(reel.id)}
                  aria-label={`Delete ${reel.title}`}
                  className="p-2 rounded-lg bg-white border border-black/10 text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 5: DESIGN WORK & GALLERY CATEGORIES MANAGER
          ==================================================================== */}
      {activeTab === 'design' && (
        <div className="space-y-6">
          {/* Design Gallery Categories Manager (Add, Remove & Reorder Categories) */}
          <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#111111]">
                  Design Gallery Categories (Add, Remove &amp; Reorder)
                </h2>
                <p className="text-xs text-[#55555B] mt-0.5">
                  Manage filter tabs in the Design Work gallery. “All Projects” always appears
                  first, followed by your categories in the exact order below.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistDesignCategories(
                    DEFAULT_DESIGN_CATEGORIES,
                    'Default design categories restored.',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECECEE] hover:bg-[#111111] hover:text-white text-xs font-bold text-[#111111] cursor-pointer self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restore Default Categories</span>
              </button>
            </div>

            {/* Add New Category Input Row */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddDesignCategory();
                  }
                }}
                placeholder="Enter new category name (e.g. Packaging & 3D Mockups, Social Carousels)"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs text-[#111111]"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleAddDesignCategory}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Category</span>
              </button>
            </div>

            {/* Ordered Category Pills / Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeCategories.map((cat, idx) => {
                const count = designProjects.filter(
                  (p) => p.category.trim().toLowerCase() === cat.trim().toLowerCase(),
                ).length;
                const isEditorialCat = isEditorialRetouchCategory(cat);
                const isConfirmingCatRemoval = confirmRemoveCategory === cat;
                return (
                  <div
                    key={cat}
                    className="rounded-2xl bg-[#F7F7F8] border border-black/[0.08] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-[#111111] text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-extrabold text-[#111111] truncate">{cat}</p>
                          {isEditorialCat && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FFC966]/35 text-[#111111] font-mono text-[9px] font-bold shrink-0">
                              Before/After
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-mono text-[#66666D]">
                          {count} {count === 1 ? 'project' : 'projects'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isConfirmingCatRemoval ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setConfirmRemoveCategory(null);
                              void handleRemoveDesignCategory(cat);
                            }}
                            className="px-2 py-1 rounded-lg bg-[#C52929] text-white text-[10px] font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveCategory(null)}
                            className="px-2 py-1 rounded-lg bg-white border border-black/15 text-[#111111] text-[10px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={saving || idx === 0}
                            onClick={() => handleMoveDesignCategory(idx, -1)}
                            title="Move category earlier"
                            className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving || idx === activeCategories.length - 1}
                            onClick={() => handleMoveDesignCategory(idx, 1)}
                            title="Move category later"
                            className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving || activeCategories.length <= 1}
                            onClick={() => setConfirmRemoveCategory(cat)}
                            title={`Remove ${cat}`}
                            className="p-1.5 rounded-lg bg-white border border-black/10 text-[#C52929] hover:bg-[#C52929] hover:text-white disabled:opacity-35 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Design Project Editor & List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveDesign}
              className="lg:col-span-7 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h2 className="text-lg font-extrabold text-[#111111]">
                    {editingDesignId ? 'Edit Portfolio Project' : 'Add New Portfolio Project'}
                  </h2>
                  <p className="text-[11px] text-[#55555B]">
                    Manage project details, categories, images, and visibility status. Select
                    “Editorial &amp; retouch” to configure Before &amp; After comparison image pairs.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="ai-autofill-design-btn"
                    disabled={aiLoadingKind === 'design'}
                    onClick={() =>
                      handleAiAutoFill('design', undefined, {
                        targetField: 'all',
                        forceOverwriteManual: false,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8A85E8] hover:bg-[#7670df] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-60"
                  >
                    {aiLoadingKind === 'design' && aiLoadingField === 'all' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {aiLoadingKind === 'design' && aiLoadingField === 'all'
                        ? 'AI Analyzing Images...'
                        : 'AI Auto-Fill Details'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDesignLivePreview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECECEE] hover:bg-[#111111] hover:text-white text-xs font-bold text-[#111111] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{showDesignLivePreview ? 'Hide Preview' : 'Preview Card'}</span>
                  </button>
                  {editingDesignId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDesignId(null);
                        setShowDesignLivePreview(false);
                        resetDesignAiState();
                        setDesignDraft({
                          ...EMPTY_DESIGN_PROJECT,
                          category: activeCategories[0] || 'Brand Identity',
                        });
                      }}
                      className="px-3 py-2 rounded-xl bg-[#ECECEE] text-xs font-bold cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#F7F7F8] border border-black/[0.07] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111111] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoFillOnUpload}
                    onChange={(e) => setAutoFillOnUpload(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-[#8A85E8]"
                  />
                  <span>
                    Automatically analyze uploaded images with AI (preserves any fields you edit
                    manually)
                  </span>
                </label>

                {manuallyEditedFields.size > 0 && (
                  <button
                    type="button"
                    disabled={aiLoadingKind === 'design'}
                    onClick={() =>
                      handleAiAutoFill('design', undefined, {
                        targetField: 'all',
                        forceOverwriteManual: true,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-black/12 hover:bg-[#111111] hover:text-white text-[11px] font-bold text-[#111111] cursor-pointer"
                    title="Regenerate every field with AI, replacing manual edits"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Regenerate All (Replace Manual Edits)</span>
                  </button>
                )}
              </div>

              {/* AI Error Banner with Non-Destructive Retry */}
              {aiErrorMessage && (
                <div
                  role="alert"
                  data-testid="ai-error-banner"
                  className="rounded-2xl bg-[#FFF2F2] border border-[#C52929]/30 p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-extrabold text-[#C52929]">
                      AI Analysis Interrupted — Your Current Work Is Safe
                    </p>
                    <p className="text-[11px] text-[#7F1D1D]">{aiErrorMessage}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleAiAutoFill('design', undefined, {
                          targetField: 'all',
                          forceOverwriteManual: false,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-[#C52929] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Retry AI Analysis
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiErrorMessage(null)}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-black/15 text-[#111111] text-[11px] font-bold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* AI Vision Evidence & Editable Suggestions Control Panel */}
              {(aiAnalysisSummary || Object.keys(aiSuggestions).length > 0) && (
                <div
                  data-testid="ai-analysis-summary-banner"
                  className="rounded-2xl bg-[#F4F3FE] border border-[#8A85E8]/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#8A85E8] text-white text-[10px] font-extrabold">
                          <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>AI Vision Analysis</span>
                        </span>
                        {aiAnalysisSummary && (
                          <span className="text-[11px] font-mono font-bold text-[#5E58CE]">
                            Analyzed {aiAnalysisSummary.analyzedImageCount}{' '}
                            {aiAnalysisSummary.analyzedImageCount === 1 ? 'image' : 'images'} ·{' '}
                            {designDraft.category}
                          </span>
                        )}
                      </div>
                      {aiAnalysisSummary && (
                        <div className="space-y-1 pt-1 text-xs">
                          <p className="text-[#111111]">
                            <span className="font-extrabold text-[#1D7A46]">
                              Visually Identified:{' '}
                            </span>
                            {aiAnalysisSummary.visualEvidenceSummary}
                          </p>
                          <p className="text-[#55555B] text-[11px]">
                            <span className="font-bold text-[#5E58CE]">
                              Creative Interpretation:{' '}
                            </span>
                            {aiAnalysisSummary.creativeInterpretationNotes}
                          </p>
                        </div>
                      )}
                    </div>

                    {Object.keys(aiSuggestions).length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid="ai-accept-all-btn"
                          onClick={handleAcceptAllDesignAiSuggestions}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1D7A46] hover:bg-[#166037] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Accept All ({Object.keys(aiSuggestions).length})
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="ai-reject-all-btn"
                          onClick={handleRejectAllDesignAiSuggestions}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-black/15 hover:bg-[#FFF2F2] text-[#C52929] text-[11px] font-bold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Revert All</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Primary Metadata Row: Category, Status, Title, Client, Year, Frame Ratio */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <AiFieldHeaderControls
                    label="Category"
                    required
                    fieldKey="category"
                    suggestion={aiSuggestions.category}
                    isManuallyEdited={manuallyEditedFields.has('category')}
                    isLoading={aiLoadingKind === 'design' && aiLoadingField === 'category'}
                    onAccept={handleAcceptSingleAiField}
                    onReject={handleRejectSingleAiField}
                    onRegenerate={(field) =>
                      void handleAiAutoFill('design', undefined, { targetField: field })
                    }
                  />
                  <select
                    value={designDraft.category}
                    onChange={(e) => {
                      markFieldManuallyEdited('category');
                      setDesignDraft((p) => ({
                        ...p,
                        category: e.target.value,
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs font-semibold text-[#111111]"
                  >
                    {categorySelectOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Public Visibility Status</label>
                  <select
                    value={designDraft.status === 'draft' ? 'draft' : 'published'}
                    onChange={(e) =>
                      setDesignDraft((p) => ({
                        ...p,
                        status: e.target.value === 'draft' ? 'draft' : 'published',
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs font-semibold text-[#111111]"
                  >
                    <option value="published">Published (Visible on Live Portfolio)</option>
                    <option value="draft">Draft (Saved Privately — Hidden from Public)</option>
                  </select>
                </div>
                <div>
                  <AiFieldHeaderControls
                    label="Project Title"
                    required
                    fieldKey="title"
                    suggestion={aiSuggestions.title}
                    isManuallyEdited={manuallyEditedFields.has('title')}
                    isLoading={aiLoadingKind === 'design' && aiLoadingField === 'title'}
                    onAccept={handleAcceptSingleAiField}
                    onReject={handleRejectSingleAiField}
                    onRegenerate={(field) =>
                      void handleAiAutoFill('design', undefined, { targetField: field })
                    }
                  />
                  <input
                    type="text"
                    required
                    value={designDraft.title}
                    onChange={(e) => {
                      markFieldManuallyEdited('title');
                      setDesignDraft((p) => ({ ...p, title: e.target.value }));
                    }}
                    placeholder="e.g. Velvet Hour — Editorial Skin & Tone Retouch"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <AiFieldHeaderControls
                    label="Client"
                    fieldKey="client"
                    suggestion={aiSuggestions.client}
                    isManuallyEdited={manuallyEditedFields.has('client')}
                    isLoading={aiLoadingKind === 'design' && aiLoadingField === 'client'}
                    onAccept={handleAcceptSingleAiField}
                    onReject={handleRejectSingleAiField}
                    onRegenerate={(field) =>
                      void handleAiAutoFill('design', undefined, { targetField: field })
                    }
                  />
                  <input
                    type="text"
                    value={designDraft.client}
                    onChange={(e) => {
                      markFieldManuallyEdited('client');
                      setDesignDraft((p) => ({ ...p, client: e.target.value }));
                    }}
                    placeholder="Left blank unless visible in image or entered manually"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Year</label>
                  <input
                    type="text"
                    value={designDraft.year}
                    onChange={(e) => {
                      markFieldManuallyEdited('year');
                      setDesignDraft((p) => ({ ...p, year: e.target.value }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <AiFieldHeaderControls
                    label="Frame Ratio"
                    fieldKey="aspectClass"
                    suggestion={aiSuggestions.aspectClass}
                    isManuallyEdited={manuallyEditedFields.has('aspectClass')}
                    isLoading={aiLoadingKind === 'design' && aiLoadingField === 'aspectClass'}
                    onAccept={handleAcceptSingleAiField}
                    onReject={handleRejectSingleAiField}
                    onRegenerate={(field) =>
                      void handleAiAutoFill('design', undefined, { targetField: field })
                    }
                  />
                  <select
                    value={designDraft.aspectClass}
                    onChange={(e) => {
                      markFieldManuallyEdited('aspectClass');
                      setDesignDraft((p) => ({
                        ...p,
                        aspectClass: e.target.value as DesignAspectClass,
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  >
                    <option value="aspect-[4/3]">4:3 Landscape</option>
                    <option value="aspect-[3/4]">3:4 Poster</option>
                    <option value="aspect-[16/10]">16:10 Wide</option>
                    <option value="aspect-square">1:1 Square</option>
                  </select>
                </div>
              </div>

              {/* Category-Specific Image Management:
                  - Editorial & retouch: Exclusive Original (Before) & Retouched (After) Image Pair + Live Comparison Slider Preview
                  - All other categories: Standard Primary Image + Multi-Image Gallery Manager (Upload, Replace, Remove, Reorder) */}
              {isEditorialRetouchCategory(designDraft.category) ? (
                <div className="rounded-2xl bg-[#F7F7F8] border border-[#8A85E8]/35 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[#111111]">
                        Editorial &amp; Retouch — Before &amp; After Image Pair
                      </p>
                      <p className="text-[11px] text-[#55555B]">
                        Upload or replace both the Original (Before) and Retouched (After) images.
                        AI Auto-Fill analyzes both images together to describe the visible
                        retouching and colour-grading refinements.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#111111] text-white font-mono text-[10px] font-bold">
                      {hasCompleteBeforeAfterPair(designDraft)
                        ? 'Complete Pair Ready'
                        : 'Single Image Fallback'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <ImageField
                      label="Original (Before) Image — Unretouched Capture"
                      value={designDraft.beforeImageUrl || ''}
                      onChange={(url) => setDesignDraft((p) => ({ ...p, beforeImageUrl: url }))}
                      onImageUploaded={(dataUrl) => {
                        if (autoFillOnUpload) {
                          void handleAiAutoFill('design', undefined, {
                            targetField: 'all',
                            overrideBeforeImageUrl: dataUrl,
                          });
                        }
                      }}
                      onNotify={notify}
                      allowClear
                    />
                    <ImageField
                      label="Retouched (After) Image — Final Enhanced Output *"
                      value={designDraft.imageUrl}
                      onChange={(url) => setDesignDraft((p) => ({ ...p, imageUrl: url }))}
                      onImageUploaded={(dataUrl) => {
                        if (autoFillOnUpload) {
                          void handleAiAutoFill('design', dataUrl, { targetField: 'all' });
                        }
                      }}
                      onNotify={notify}
                    />
                  </div>

                  <AdminBeforeAfterPreview
                    afterSrc={designDraft.imageUrl}
                    beforeSrc={designDraft.beforeImageUrl}
                    title={designDraft.title || 'Editorial Retouch Preview'}
                  />
                </div>
              ) : (
                <div className="rounded-2xl bg-[#F7F7F8] border border-black/10 p-4 space-y-4">
                  <ImageField
                    label="Primary Project Image (Original Resolution — triggers AI Auto-Fill) *"
                    value={designDraft.imageUrl}
                    onChange={(url) => setDesignDraft((p) => ({ ...p, imageUrl: url }))}
                    onImageUploaded={(dataUrl) => {
                      if (autoFillOnUpload) {
                        void handleAiAutoFill('design', dataUrl, { targetField: 'all' });
                      }
                    }}
                    onNotify={notify}
                  />

                  {/* Additional Project Gallery Images (Upload, Replace, Remove & Reorder) */}
                  <div className="pt-3 border-t border-black/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#111111]">
                          Additional Gallery Images ({(designDraft.galleryImages || []).length}/6)
                        </p>
                        <p className="text-[11px] text-[#66666D]">
                          Upload, replace, remove, or reorder supporting project plates. AI
                          analyzes multiple uploaded project images together.
                        </p>
                      </div>
                      {(designDraft.galleryImages || []).length < 6 && (
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/12 hover:bg-[#111111] hover:text-white text-xs font-bold text-[#111111] cursor-pointer">
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {uploadingGalleryIdx === 'new' ? 'Uploading...' : 'Add Gallery Image'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleUploadGalleryImage('new', e)}
                            className="sr-only"
                          />
                        </label>
                      )}
                    </div>

                    {(designDraft.galleryImages || []).length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(designDraft.galleryImages || []).map((imgUrl, idx) => (
                          <div
                            key={`${idx}-${imgUrl.slice(0, 28)}`}
                            className="rounded-xl bg-white border border-black/10 p-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={imgUrl}
                                alt={`Gallery image ${idx + 1}`}
                                className="w-12 h-10 rounded-lg object-cover bg-[#121214] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#111111]">
                                  Plate #{idx + 1}
                                </p>
                                <label className="text-[11px] font-semibold text-[#5E58CE] hover:underline cursor-pointer">
                                  {uploadingGalleryIdx === idx ? 'Replacing...' : 'Replace Image'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleUploadGalleryImage(idx, e)}
                                    className="sr-only"
                                  />
                                </label>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveGalleryImage(idx, -1)}
                                title="Move image earlier"
                                className="p-1.5 rounded-lg bg-[#F7F7F8] border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === (designDraft.galleryImages || []).length - 1}
                                onClick={() => handleMoveGalleryImage(idx, 1)}
                                title="Move image later"
                                className="p-1.5 rounded-lg bg-[#F7F7F8] border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveGalleryImage(idx)}
                                title="Remove image"
                                className="p-1.5 rounded-lg bg-[#FFF2F2] text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <AiFieldHeaderControls
                  label="Subtitle"
                  fieldKey="subtitle"
                  suggestion={aiSuggestions.subtitle}
                  isManuallyEdited={manuallyEditedFields.has('subtitle')}
                  isLoading={aiLoadingKind === 'design' && aiLoadingField === 'subtitle'}
                  onAccept={handleAcceptSingleAiField}
                  onReject={handleRejectSingleAiField}
                  onRegenerate={(field) =>
                    void handleAiAutoFill('design', undefined, { targetField: field })
                  }
                />
                <input
                  type="text"
                  value={designDraft.subtitle}
                  onChange={(e) => {
                    markFieldManuallyEdited('subtitle');
                    setDesignDraft((p) => ({ ...p, subtitle: e.target.value }));
                  }}
                  placeholder="Concise one-line summary of the creative execution"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Tools (comma-separated — entered by administrator)
                  </label>
                  <input
                    type="text"
                    value={designDraft.tools.join(', ')}
                    onChange={(e) => {
                      markFieldManuallyEdited('tools');
                      setDesignDraft((p) => ({
                        ...p,
                        tools: e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean),
                      }));
                    }}
                    placeholder="Optional (AI never guesses unverified software)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
                <div>
                  <AiFieldHeaderControls
                    label="Deliverables"
                    fieldKey="deliverables"
                    suggestion={aiSuggestions.deliverables}
                    isManuallyEdited={manuallyEditedFields.has('deliverables')}
                    isLoading={aiLoadingKind === 'design' && aiLoadingField === 'deliverables'}
                    onAccept={handleAcceptSingleAiField}
                    onReject={handleRejectSingleAiField}
                    onRegenerate={(field) =>
                      void handleAiAutoFill('design', undefined, { targetField: field })
                    }
                  />
                  <input
                    type="text"
                    value={designDraft.deliverables}
                    onChange={(e) => {
                      markFieldManuallyEdited('deliverables');
                      setDesignDraft((p) => ({ ...p, deliverables: e.target.value }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                  />
                </div>
              </div>

              <div>
                <AiFieldHeaderControls
                  label="Design Rationale"
                  fieldKey="rationale"
                  suggestion={aiSuggestions.rationale}
                  isManuallyEdited={manuallyEditedFields.has('rationale')}
                  isLoading={aiLoadingKind === 'design' && aiLoadingField === 'rationale'}
                  onAccept={handleAcceptSingleAiField}
                  onReject={handleRejectSingleAiField}
                  onRegenerate={(field) =>
                    void handleAiAutoFill('design', undefined, { targetField: field })
                  }
                />
                <textarea
                  rows={3}
                  value={designDraft.rationale}
                  onChange={(e) => {
                    markFieldManuallyEdited('rationale');
                    setDesignDraft((p) => ({ ...p, rationale: e.target.value }));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
                />
              </div>

              {/* Editable Color Swatches (Auto-extracted by AI or customized manually) */}
              <div className="space-y-2 pt-2 border-t border-black/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <AiFieldHeaderControls
                    label={`Project Color Swatches (${designDraft.palette.length}/5)`}
                    fieldKey="palette"
                    suggestion={aiSuggestions.palette}
                    isManuallyEdited={manuallyEditedFields.has('palette')}
                    isLoading={aiLoadingKind === 'design' && aiLoadingField === 'palette'}
                    onAccept={handleAcceptSingleAiField}
                    onReject={handleRejectSingleAiField}
                    onRegenerate={(field) =>
                      void handleAiAutoFill('design', undefined, { targetField: field })
                    }
                  />
                  {designDraft.palette.length < 5 && (
                    <button
                      type="button"
                      onClick={() => {
                        markFieldManuallyEdited('palette');
                        setDesignDraft((p) => ({
                          ...p,
                          palette: [...p.palette, { name: 'Accent', hex: '#8A85E8' }],
                        }));
                      }}
                      className="text-[11px] font-bold text-[#5E58CE] hover:underline cursor-pointer"
                    >
                      + Add Swatch
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {designDraft.palette.map((sw, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 rounded-xl bg-[#F7F7F8] border border-black/10 p-2"
                    >
                      <input
                        type="color"
                        value={/^#[0-9A-Fa-f]{6}$/.test(sw.hex) ? sw.hex : '#8A85E8'}
                        onChange={(e) => {
                          markFieldManuallyEdited('palette');
                          setDesignDraft((p) => {
                            const next = [...p.palette];
                            next[idx] = { ...next[idx], hex: e.target.value.toUpperCase() };
                            return { ...p, palette: next };
                          });
                        }}
                        className="w-6 h-6 rounded border border-black/15 cursor-pointer shrink-0 bg-transparent"
                      />
                      <input
                        type="text"
                        value={sw.name}
                        onChange={(e) => {
                          markFieldManuallyEdited('palette');
                          setDesignDraft((p) => {
                            const next = [...p.palette];
                            next[idx] = { ...next[idx], name: e.target.value };
                            return { ...p, palette: next };
                          });
                        }}
                        placeholder="Color Name"
                        className="min-w-0 flex-1 px-2 py-1 rounded bg-white border border-black/10 text-[11px]"
                      />
                      {designDraft.palette.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            markFieldManuallyEdited('palette');
                            setDesignDraft((p) => ({
                              ...p,
                              palette: p.palette.filter((_, i) => i !== idx),
                            }));
                          }}
                          className="text-[11px] text-[#C52929] font-bold px-1 cursor-pointer"
                          title="Remove swatch"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Card Preview Panel Before Publishing */}
              {showDesignLivePreview && (
                <div className="rounded-2xl bg-[#F7F7F8] border border-black/12 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#111111]">
                      Live Portfolio Card Preview ({designDraft.category})
                    </p>
                    <span className="text-[11px] font-mono text-[#5E58CE]">
                      {designDraft.status === 'draft' ? 'Draft Preview' : 'Public Card Preview'}
                    </span>
                  </div>
                  <div className="rounded-[20px] bg-white border border-black/10 overflow-hidden shadow-xs max-w-md">
                    {isEditorialRetouchCategory(designDraft.category) &&
                    hasCompleteBeforeAfterPair(designDraft) ? (
                      <AdminBeforeAfterPreview
                        afterSrc={designDraft.imageUrl}
                        beforeSrc={designDraft.beforeImageUrl}
                        title={designDraft.title || 'Untitled Project'}
                      />
                    ) : (
                      <div className="bg-[#121214]">
                        <ResilientImage
                          src={designDraft.imageUrl}
                          alt={designDraft.title || 'Preview'}
                          className="w-full h-auto max-h-56 object-contain block"
                          fallbackTitle={designDraft.title || 'Preview'}
                        />
                      </div>
                    )}
                    <div className="p-4">
                      <p className="text-[11px] text-[#66666D]">
                        {designDraft.category} · {designDraft.year} ·{' '}
                        {designDraft.client || 'Client'}
                      </p>
                      <h4 className="text-base font-bold text-[#111111] mt-1">
                        {designDraft.title || 'Untitled Project'}
                      </h4>
                      <p className="text-xs text-[#55555B] mt-0.5">
                        {designDraft.subtitle || 'Project subtitle preview'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Save as Draft or Publish Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveDesignWithStatus('draft')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#ECECEE] hover:bg-[#DCDCE0] text-[#111111] text-xs font-bold cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save as Draft</span>
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {editingDesignId
                      ? designDraft.status === 'draft'
                        ? 'Update Draft Project'
                        : 'Update & Publish Project'
                      : designDraft.status === 'draft'
                        ? 'Create Draft Project'
                        : 'Publish New Project'}
                  </span>
                </button>
              </div>
            </form>

            {/* Right Column: Current Design Projects List with Category Filter, Reordering, Status Toggle & Inline Delete Confirmation */}
            <div className="lg:col-span-5 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-[#111111]">
                    Portfolio Projects ({designProjects.length})
                  </h3>
                  <p className="text-[11px] text-[#66666D]">
                    {designProjects.filter((p) => isProjectPublished(p)).length} Published ·{' '}
                    {designProjects.filter((p) => !isProjectPublished(p)).length} Drafts
                  </p>
                </div>

                <select
                  value={adminDesignCategoryFilter}
                  onChange={(e) => setAdminDesignCategoryFilter(e.target.value)}
                  aria-label="Filter admin projects by category"
                  className="px-3 py-1.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs font-semibold text-[#111111]"
                >
                  <option value="All Categories">All Categories</option>
                  {activeCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                {designProjects
                  .map((project, globalIdx) => ({ project, globalIdx }))
                  .filter(
                    ({ project }) =>
                      adminDesignCategoryFilter === 'All Categories' ||
                      project.category.trim().toLowerCase() ===
                        adminDesignCategoryFilter.trim().toLowerCase(),
                  )
                  .map(({ project, globalIdx }) => {
                    const isPublished = isProjectPublished(project);
                    const isEditorial = isEditorialRetouchCategory(project.category);
                    const hasPair = hasCompleteBeforeAfterPair(project);
                    const isConfirmingDelete = confirmDeleteDesignId === project.id;

                    return (
                      <div
                        key={project.id}
                        className="rounded-2xl bg-[#F7F7F8] border border-black/[0.07] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={project.imageUrl}
                              alt={project.title}
                              className="w-14 h-12 rounded-lg object-contain shrink-0 bg-[#121214]"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs font-bold text-[#111111] truncate">
                                  {project.title}
                                </p>
                                <span
                                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold shrink-0 ${
                                    isPublished
                                      ? 'bg-[#1D7A46]/15 text-[#1D7A46]'
                                      : 'bg-[#D97706]/18 text-[#B45309]'
                                  }`}
                                >
                                  {isPublished ? 'Published' : 'Draft'}
                                </span>
                                {isEditorial && hasPair && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#8A85E8]/15 text-[#5E58CE] font-mono text-[9px] font-bold shrink-0">
                                    Before/After Pair
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#66666D] truncate mt-0.5">
                                {project.category} · {project.year}
                                {project.client ? ` · ${project.client}` : ''}
                              </p>
                            </div>
                          </div>

                          {/* Reorder Up / Down Buttons */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={saving || globalIdx === 0}
                              onClick={() => handleMoveDesignProject(globalIdx, -1)}
                              title="Move project earlier"
                              className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={saving || globalIdx === designProjects.length - 1}
                              onClick={() => handleMoveDesignProject(globalIdx, 1)}
                              title="Move project later"
                              className="p-1.5 rounded-lg bg-white border border-black/10 hover:bg-[#111111] hover:text-white disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Action Bar: Edit, Publish/Draft Toggle, Delete with Confirmation */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06]">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDesignId(project.id);
                                resetDesignAiState();
                                setDesignDraft({
                                  ...project,
                                  beforeImageUrl: project.beforeImageUrl || '',
                                  galleryImages: project.galleryImages || [],
                                  status: project.status === 'draft' ? 'draft' : 'published',
                                });
                              }}
                              className="text-[11px] font-bold text-[#5E58CE] hover:underline cursor-pointer"
                            >
                              Edit Project
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleDesignStatus(project)}
                              className="text-[11px] font-bold text-[#111111] hover:underline cursor-pointer"
                            >
                              {isPublished ? 'Move to Draft' : 'Publish Now'}
                            </button>
                          </div>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-bold text-[#C52929]">
                                Delete project?
                              </span>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleDeleteDesign(project.id)}
                                className="px-2.5 py-1 rounded-lg bg-[#C52929] text-white text-[10px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDesignId(null)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-black/15 text-[#111111] text-[10px] font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDesignId(project.id)}
                              aria-label={`Delete ${project.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-black/10 text-[11px] font-semibold text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 6: CAPABILITIES MANAGER
          ==================================================================== */}
      {activeTab === 'capabilities' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveCapability}
            className="lg:col-span-7 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#111111]">
                {editingCapId ? 'Edit Capability Card' : 'Add Capability Card'}
              </h2>
              {editingCapId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCapId(null);
                    setCapDraft(EMPTY_CAPABILITY);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#ECECEE] text-xs font-bold cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Badge Number</label>
                <input
                  type="text"
                  value={capDraft.number}
                  onChange={(e) => setCapDraft((p) => ({ ...p, number: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Badge Bg Hex</label>
                <input
                  type="text"
                  value={capDraft.accentBg}
                  onChange={(e) => setCapDraft((p) => ({ ...p, accentBg: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Badge Text Hex</label>
                <input
                  type="text"
                  value={capDraft.accentText}
                  onChange={(e) => setCapDraft((p) => ({ ...p, accentText: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Title *</label>
              <input
                type="text"
                required
                value={capDraft.title}
                onChange={(e) => setCapDraft((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Summary</label>
              <textarea
                rows={3}
                value={capDraft.summary}
                onChange={(e) => setCapDraft((p) => ({ ...p, summary: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Deliverables (one per line)</label>
              <textarea
                rows={3}
                value={capDraft.deliverables.join('\n')}
                onChange={(e) =>
                  setCapDraft((p) => ({
                    ...p,
                    deliverables: e.target.value.split('\n').filter((line) => line.trim()),
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F8] border border-black/10 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#111111] hover:bg-[#2a2a2f] text-white text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{editingCapId ? 'Update Capability' : 'Add Capability'}</span>
            </button>
          </form>

          <div className="lg:col-span-5 rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-3">
            <h3 className="text-base font-extrabold text-[#111111]">
              Capabilities ({capabilities.length})
            </h3>
            {capabilities.map((cap, idx) => {
              const capId = cap.id || `cap-${idx + 1}`;
              return (
                <div
                  key={capId}
                  className="rounded-2xl bg-[#F7F7F8] border border-black/[0.07] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#111111] truncate">
                      {cap.number} · {cap.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCapId(capId);
                        setCapDraft({ ...cap });
                      }}
                      className="text-[11px] font-bold text-[#5E58CE] hover:underline mt-0.5 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCapability(capId)}
                    className="p-2 rounded-lg bg-white border border-black/10 text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 7: PRIVATE PROJECT INQUIRIES INBOX
          ==================================================================== */}
      {activeTab === 'inquiries' && (
        <div className="rounded-[26px] bg-white border border-black/[0.06] p-5 sm:p-7 space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#111111]">
              Project Inquiries Inbox ({inquiries.length})
            </h2>
            <p className="text-xs text-[#55555B] mt-0.5">
              Private visitor submissions sent via the “Start a Project” drawer. Visible only to
              your admin account.
            </p>
          </div>

          {inquiries.length === 0 ? (
            <div className="rounded-2xl bg-[#F7F7F8] p-8 text-center text-xs text-[#66666D]">
              No project inquiries yet.
            </div>
          ) : (
            <div className="space-y-3">
              {inquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="rounded-2xl bg-[#F7F7F8] border border-black/[0.07] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-[#111111]">
                        {inq.name}{' '}
                        <span className="font-normal text-xs text-[#55555B]">· {inq.email}</span>
                      </p>
                      <p className="text-[11px] font-mono text-[#5E58CE] mt-0.5">
                        {inq.projectType} · {new Date(inq.createdAtMs).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={inq.status}
                        onChange={async (e) => {
                          try {
                            await updateInquiryStatus(inq.id, e.target.value as InquiryStatus);
                            notify('Inquiry status updated.');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Update failed.', true);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white border border-black/10 text-xs font-bold"
                      >
                        <option value="new">New</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="replied">Replied</option>
                      </select>
                      <a
                        href={`mailto:${inq.email}?subject=Re:%20${encodeURIComponent(inq.projectType)}%20Inquiry`}
                        className="p-2 rounded-xl bg-white border border-black/10 text-[#111111] hover:bg-[#111111] hover:text-white"
                        title="Reply via Email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteInquiry(inq.id);
                            notify('Inquiry deleted.');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Delete failed.', true);
                          }
                        }}
                        className="p-2 rounded-xl bg-white border border-black/10 text-[#C52929] hover:bg-[#C52929] hover:text-white cursor-pointer"
                        title="Delete inquiry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#3F3F46] leading-relaxed whitespace-pre-line">
                    {inq.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
