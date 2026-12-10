import type { ColorSwatch, DesignAspectClass, DesignProject } from '../types/portfolio';
import { isEditorialRetouchCategory } from './portfolioLogic';

export type DesignAiFieldKey =
  | 'title'
  | 'subtitle'
  | 'client'
  | 'category'
  | 'year'
  | 'aspectClass'
  | 'tools'
  | 'deliverables'
  | 'rationale'
  | 'palette';

export const ALL_DESIGN_AI_FIELDS: readonly DesignAiFieldKey[] = [
  'title',
  'subtitle',
  'client',
  'category',
  'year',
  'aspectClass',
  'tools',
  'deliverables',
  'rationale',
  'palette',
] as const;

export type AiSuggestionSource = 'visual-evidence' | 'creative-interpretation';

export interface AiFieldSuggestionMeta<T = unknown> {
  field: DesignAiFieldKey;
  previousValue: T;
  suggestedValue: T;
  source: AiSuggestionSource;
  accepted: boolean;
}

export type AiFieldSuggestionMap = Partial<Record<DesignAiFieldKey, AiFieldSuggestionMeta>>;

export interface RawAiDesignResponse {
  title?: string;
  subtitle?: string;
  client?: string;
  clientVisibleInImage?: boolean;
  category?: string;
  year?: string;
  aspectClass?: string;
  tools?: string[];
  deliverables?: string;
  rationale?: string;
  palette?: { name?: string; hex?: string }[];
  visualEvidenceSummary?: string;
  creativeInterpretationNotes?: string;
  analyzedImageCount?: number;
}

const VALID_ASPECT_CLASSES: readonly DesignAspectClass[] = [
  'aspect-[4/3]',
  'aspect-[3/4]',
  'aspect-[16/10]',
  'aspect-square',
];

const BEFORE_AFTER_REGEX =
  /\b(before[\s-]*and[\s-]*after|before\s*\/\s*after|split[\s-]*comparison|retouching\s+comparison)\b/gi;

/**
 * Strips any accidental "before and after" phrasing from generated copy when the project
 * belongs to any category outside 'Editorial & retouch'.
 */
export function sanitizeNonEditorialBeforeAfterCopy(text: string, category: string): string {
  if (!text) return '';
  if (isEditorialRetouchCategory(category)) {
    return text.trim();
  }
  return text
    .replace(BEFORE_AFTER_REGEX, 'visual refinement')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Returns the category-specific writing instructions and strict anti-hallucination rules
 * for the AI Auto-Fill assistant.
 */
export function buildCategorySpecificAiInstructions(
  category: string,
  hasBeforeAndAfterPair: boolean,
): string {
  const normalized = category.trim().toLowerCase();

  let categoryGuidance: string;
  if (normalized === 'brand identity') {
    categoryGuidance =
      'CATEGORY FOCUS (Brand Identity): Focus on brand personality, visual identity, logo/mark architecture, typography hierarchy, colour systems, and cohesive brand applications visible in the image(s).';
  } else if (normalized === 'posters & campaigns') {
    categoryGuidance =
      'CATEGORY FOCUS (Posters & Campaigns): Focus on campaign objectives, visual communication, grid composition, typographic contrast, advertising direction, and promotional design visible in the artwork.';
  } else if (normalized === 'digital e-books') {
    categoryGuidance =
      'CATEGORY FOCUS (Digital E-Books): Focus on editorial layout, typographic hierarchy, information structure, cover/page composition, and the digital reading experience.';
  } else if (normalized === 'ai visuals & portraits') {
    categoryGuidance =
      'CATEGORY FOCUS (AI Visuals & Portraits): Focus on visual concept, subject characterization, art direction, atmospheric lighting, composition, and image-generation aesthetics.';
  } else if (isEditorialRetouchCategory(category)) {
    categoryGuidance = hasBeforeAndAfterPair
      ? 'CATEGORY FOCUS (Editorial & retouch — Before & After Pair Provided): Compare the Original (Before) capture and the Retouched (After) output together. Describe the visible improvements in skin texture preservation, tonal balance, colour correction, lighting refinement, detail enhancement, and visual consistency without claiming unverified edits.'
      : 'CATEGORY FOCUS (Editorial & retouch): Focus on editorial photography, retouching approach, natural skin texture, tonal grading, lighting refinement, and detail enhancement visible in the image.';
  } else {
    categoryGuidance = `CATEGORY FOCUS (${category || 'Creative Design'}): Focus on the visual composition, typography, colour palette, and design execution directly observable in the uploaded image(s).`;
  }

  const strictSeparationRule = isEditorialRetouchCategory(category)
    ? 'EDITORIAL & RETOUCH RULE: You may reference the original capture and retouched transformation grounded in the visible image(s).'
    : 'STRICT SEPARATION RULE: NEVER generate before-and-after comparison descriptions or mention before/after sliders for this category.';

  const antiHallucinationRules = [
    'ACCURACY & ANTI-HALLUCINATION RULES:',
    '1. Base all descriptions strictly on visual evidence in the uploaded image(s). Avoid generic filler, repetitive wording, or marketing clichés.',
    '2. NEVER invent fake client names, brand names, project dates, campaign metrics, conversion rates, or business achievements.',
    '3. Set clientVisibleInImage=true ONLY if a brand, publication, or client name is clearly legible inside the artwork text. If no client/brand name is visible in the image and none was provided by the administrator, set clientVisibleInImage=false and return client="".',
    '4. NEVER guess or claim specific software applications (tools) were used unless provided by the administrator. If the administrator did not provide tools, return an empty array [] for tools.',
    '5. Clearly separate factual visual observations (visualEvidenceSummary) from editorial positioning (creativeInterpretationNotes).',
  ].join('\n');

  return `${categoryGuidance}\n${strictSeparationRule}\n${antiHallucinationRules}`;
}

/**
 * Normalizes and sanitizes the raw AI JSON response against strict accuracy rules:
 * - Prevents fabricated client names when `clientVisibleInImage` is false and the user didn't supply a client
 * - Prevents fabricated software tools when the user didn't supply tools
 * - Strips before/after wording from non-editorial categories
 */
export function sanitizeAiDesignResponse(params: {
  raw: RawAiDesignResponse;
  category: string;
  availableCategories: string[];
  adminProvidedClient: string;
  adminProvidedTools: string[];
  adminProvidedYear: string;
}): {
  sanitized: Partial<Omit<DesignProject, 'id'>>;
  sources: Partial<Record<DesignAiFieldKey, AiSuggestionSource>>;
  visualEvidenceSummary: string;
  creativeInterpretationNotes: string;
} {
  const {
    raw,
    category,
    availableCategories,
    adminProvidedClient,
    adminProvidedTools,
    adminProvidedYear,
  } = params;

  const resolvedCategory =
    typeof raw.category === 'string' &&
    availableCategories.some((c) => c.toLowerCase() === raw.category!.trim().toLowerCase())
      ? availableCategories.find((c) => c.toLowerCase() === raw.category!.trim().toLowerCase())!
      : category || availableCategories[0] || 'Brand Identity';

  const title = sanitizeNonEditorialBeforeAfterCopy(
    typeof raw.title === 'string' ? raw.title.trim() : '',
    resolvedCategory,
  );
  const subtitle = sanitizeNonEditorialBeforeAfterCopy(
    typeof raw.subtitle === 'string' ? raw.subtitle.trim() : '',
    resolvedCategory,
  );
  const rationale = sanitizeNonEditorialBeforeAfterCopy(
    typeof raw.rationale === 'string' ? raw.rationale.trim() : '',
    resolvedCategory,
  );
  const deliverables = sanitizeNonEditorialBeforeAfterCopy(
    typeof raw.deliverables === 'string' ? raw.deliverables.trim() : '',
    resolvedCategory,
  );

  // Client rule: Only populate client if visually identified in the image OR already provided by admin
  const clientVisible = Boolean(raw.clientVisibleInImage);
  const rawClient = typeof raw.client === 'string' ? raw.client.trim() : '';
  const sanitizedClient = clientVisible
    ? rawClient
    : adminProvidedClient.trim()
      ? adminProvidedClient.trim()
      : '';

  // Tools rule: Never fabricate software tools; preserve admin-provided tools or leave empty
  const sanitizedTools =
    adminProvidedTools.length > 0
      ? adminProvidedTools.map((t) => t.trim()).filter(Boolean)
      : [];

  // Year rule: Keep admin-provided year instead of inventing a date
  const sanitizedYear = adminProvidedYear.trim() || new Date().getFullYear().toString();

  const aspectClass: DesignAspectClass = VALID_ASPECT_CLASSES.includes(
    raw.aspectClass as DesignAspectClass,
  )
    ? (raw.aspectClass as DesignAspectClass)
    : 'aspect-[4/3]';

  const palette: ColorSwatch[] =
    Array.isArray(raw.palette) && raw.palette.length > 0
      ? raw.palette.slice(0, 5).map((sw, idx) => ({
          name: String(sw?.name || `Swatch ${idx + 1}`).trim().slice(0, 40),
          hex: /^#[0-9A-Fa-f]{6}$/.test(String(sw?.hex || '').trim())
            ? String(sw.hex).trim().toUpperCase()
            : '#8A85E8',
        }))
      : [];

  const sanitized: Partial<Omit<DesignProject, 'id'>> = {
    category: resolvedCategory,
    year: sanitizedYear,
    aspectClass,
  };

  if (title) sanitized.title = title;
  if (subtitle) sanitized.subtitle = subtitle;
  sanitized.client = sanitizedClient;
  sanitized.tools = sanitizedTools;
  if (deliverables) sanitized.deliverables = deliverables;
  if (rationale) sanitized.rationale = rationale;
  if (palette.length > 0) sanitized.palette = palette;

  const sources: Partial<Record<DesignAiFieldKey, AiSuggestionSource>> = {
    title: 'creative-interpretation',
    subtitle: 'creative-interpretation',
    client: clientVisible ? 'visual-evidence' : 'creative-interpretation',
    category: 'visual-evidence',
    year: 'visual-evidence',
    aspectClass: 'visual-evidence',
    tools: 'visual-evidence',
    deliverables: 'creative-interpretation',
    rationale: 'creative-interpretation',
    palette: 'visual-evidence',
  };

  const visualEvidenceSummary = sanitizeNonEditorialBeforeAfterCopy(
    typeof raw.visualEvidenceSummary === 'string' && raw.visualEvidenceSummary.trim()
      ? raw.visualEvidenceSummary.trim()
      : 'Analyzed visual composition, color palette, and typographic structure directly from the uploaded project image(s).',
    resolvedCategory,
  );

  const creativeInterpretationNotes = sanitizeNonEditorialBeforeAfterCopy(
    typeof raw.creativeInterpretationNotes === 'string' && raw.creativeInterpretationNotes.trim()
      ? raw.creativeInterpretationNotes.trim()
      : 'Title, subtitle, design rationale, and deliverables are editorial suggestions crafted from visual cues and can be customized freely.',
    resolvedCategory,
  );

  return {
    sanitized,
    sources,
    visualEvidenceSummary,
    creativeInterpretationNotes,
  };
}

function areFieldValuesEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Merges AI-generated suggestions into the current project draft while:
 * 1. Supporting single-field regeneration (`targetField !== 'all'`) without touching any other fields.
 * 2. Preserving administrator's manual edits (`manuallyEditedFields`) during full auto-fill unless
 *    `forceOverwriteManual` is explicitly true.
 * 3. Recording per-field suggestion metadata (`previousValue`, `suggestedValue`, `source`, `accepted: false`)
 *    so the administrator can Accept, Reject/Revert, or Regenerate individual fields.
 */
export function mergeAiSuggestionsWithDraft(params: {
  currentDraft: Omit<DesignProject, 'id'>;
  existingSuggestions: AiFieldSuggestionMap;
  sanitizedAi: Partial<Omit<DesignProject, 'id'>>;
  sources: Partial<Record<DesignAiFieldKey, AiSuggestionSource>>;
  manuallyEditedFields: ReadonlySet<DesignAiFieldKey>;
  targetField: 'all' | DesignAiFieldKey;
  forceOverwriteManual?: boolean;
}): {
  nextDraft: Omit<DesignProject, 'id'>;
  nextSuggestions: AiFieldSuggestionMap;
  updatedFields: DesignAiFieldKey[];
  preservedManualFields: DesignAiFieldKey[];
} {
  const {
    currentDraft,
    existingSuggestions,
    sanitizedAi,
    sources,
    manuallyEditedFields,
    targetField,
    forceOverwriteManual = false,
  } = params;

  const candidateFields: DesignAiFieldKey[] =
    targetField === 'all' ? [...ALL_DESIGN_AI_FIELDS] : [targetField];

  const nextDraft: Omit<DesignProject, 'id'> = {
    ...currentDraft,
    tools: [...currentDraft.tools],
    palette: currentDraft.palette.map((sw) => ({ ...sw })),
  };
  const nextSuggestions: AiFieldSuggestionMap = { ...existingSuggestions };
  const updatedFields: DesignAiFieldKey[] = [];
  const preservedManualFields: DesignAiFieldKey[] = [];

  for (const field of candidateFields) {
    // When regenerating a single explicit field, always apply it even if previously edited manually.
    // When running 'all' auto-fill, preserve any field the administrator manually edited unless forceOverwriteManual is true.
    const isManual = manuallyEditedFields.has(field);
    if (targetField === 'all' && isManual && !forceOverwriteManual) {
      preservedManualFields.push(field);
      continue;
    }

    const newVal = sanitizedAi[field];
    if (newVal === undefined) continue;

    // For client or tools, if AI returned empty because it refused to fabricate them and current draft is already empty, skip noise
    const prevVal = currentDraft[field];
    if (field === 'client' && newVal === '' && prevVal === '') {
      continue;
    }
    if (field === 'tools' && Array.isArray(newVal) && newVal.length === 0) {
      continue;
    }

    if (areFieldValuesEqual(prevVal, newVal) && targetField === 'all') {
      continue;
    }

    // Preserve the original baseline value if there was already an unaccepted AI suggestion on this field
    const priorBaseline =
      existingSuggestions[field] && !existingSuggestions[field]!.accepted
        ? existingSuggestions[field]!.previousValue
        : prevVal;

    (nextDraft as Record<string, unknown>)[field] = newVal;
    nextSuggestions[field] = {
      field,
      previousValue: priorBaseline,
      suggestedValue: newVal,
      source: sources[field] ?? 'creative-interpretation',
      accepted: false,
    };
    updatedFields.push(field);
  }

  return {
    nextDraft,
    nextSuggestions,
    updatedFields,
    preservedManualFields,
  };
}

/**
 * Marks a single AI-suggested field as accepted by the administrator.
 */
export function acceptAiFieldSuggestion(
  suggestions: AiFieldSuggestionMap,
  field: DesignAiFieldKey,
): AiFieldSuggestionMap {
  const current = suggestions[field];
  if (!current) return suggestions;
  const next = { ...suggestions };
  delete next[field];
  return next;
}

/**
 * Rejects/reverts a single AI-suggested field back to its `previousValue`.
 */
export function rejectAiFieldSuggestion(
  currentDraft: Omit<DesignProject, 'id'>,
  suggestions: AiFieldSuggestionMap,
  field: DesignAiFieldKey,
): {
  nextDraft: Omit<DesignProject, 'id'>;
  nextSuggestions: AiFieldSuggestionMap;
} {
  const meta = suggestions[field];
  if (!meta) {
    return { nextDraft: currentDraft, nextSuggestions: suggestions };
  }
  const nextDraft: Omit<DesignProject, 'id'> = {
    ...currentDraft,
    [field]: meta.previousValue,
  };
  const nextSuggestions: AiFieldSuggestionMap = { ...suggestions };
  delete nextSuggestions[field];
  return { nextDraft, nextSuggestions };
}

/**
 * Accepts all active AI suggestions on the draft.
 */
export function acceptAllAiSuggestions(): AiFieldSuggestionMap {
  return {};
}

/**
 * Rejects/reverts all active AI suggestions back to their previous values.
 */
export function rejectAllAiSuggestions(
  currentDraft: Omit<DesignProject, 'id'>,
  suggestions: AiFieldSuggestionMap,
): {
  nextDraft: Omit<DesignProject, 'id'>;
  nextSuggestions: AiFieldSuggestionMap;
} {
  let nextDraft = { ...currentDraft };
  for (const key of Object.keys(suggestions) as DesignAiFieldKey[]) {
    const meta = suggestions[key];
    if (meta) {
      nextDraft = {
        ...nextDraft,
        [key]: meta.previousValue,
      };
    }
  }
  return { nextDraft, nextSuggestions: {} };
}
