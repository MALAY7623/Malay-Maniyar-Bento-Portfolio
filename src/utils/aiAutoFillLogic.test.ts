import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptAiFieldSuggestion,
  buildCategorySpecificAiInstructions,
  mergeAiSuggestionsWithDraft,
  rejectAiFieldSuggestion,
  rejectAllAiSuggestions,
  sanitizeAiDesignResponse,
  sanitizeNonEditorialBeforeAfterCopy,
  type DesignAiFieldKey,
} from './aiAutoFillLogic';
import type { DesignProject } from '../types/portfolio';

const SAMPLE_DRAFT: Omit<DesignProject, 'id'> = {
  title: '',
  subtitle: '',
  category: 'Brand Identity',
  year: '2026',
  client: '',
  imageUrl: '/assets/images/design_brand_identity_1795169924996.jpg',
  beforeImageUrl: '',
  galleryImages: [],
  status: 'published',
  aspectClass: 'aspect-[4/3]',
  palette: [{ name: 'Primary', hex: '#8A85E8' }],
  tools: [],
  rationale: '',
  deliverables: '',
  sortOrder: 0,
};

test('buildCategorySpecificAiInstructions tailors guidance per category and forbids before/after outside Editorial & retouch', () => {
  const brandPrompt = buildCategorySpecificAiInstructions('Brand Identity', false);
  assert.match(brandPrompt, /Brand Identity/);
  assert.match(brandPrompt, /NEVER generate before-and-after comparison descriptions/);

  const editorialPrompt = buildCategorySpecificAiInstructions('Editorial & retouch', true);
  assert.match(editorialPrompt, /Editorial & retouch — Before & After Pair Provided/);
  assert.match(editorialPrompt, /skin texture preservation/);
});

test('sanitizeNonEditorialBeforeAfterCopy strips accidental before-and-after phrasing from non-editorial categories', () => {
  const cleaned = sanitizeNonEditorialBeforeAfterCopy(
    'A bold poster featuring a before and after layout and split comparison.',
    'Posters & Campaigns',
  );
  assert.doesNotMatch(cleaned, /before and after/i);
  assert.doesNotMatch(cleaned, /split comparison/i);

  const preservedEditorial = sanitizeNonEditorialBeforeAfterCopy(
    'High-fashion portrait with a before and after split comparison.',
    'Editorial & retouch',
  );
  assert.match(preservedEditorial, /before and after/i);
});

test('sanitizeAiDesignResponse never fabricates client names or software tools when not visible or provided', () => {
  const result = sanitizeAiDesignResponse({
    raw: {
      title: 'Kanso Botanicals — Monolith Packaging',
      subtitle: 'Tactile minimalist brand system and typographic hierarchy',
      client: 'Invented Corp LLC',
      clientVisibleInImage: false,
      category: 'Brand Identity',
      aspectClass: 'aspect-[4/3]',
      tools: ['Guessed Tool 1', 'Guessed Tool 2'],
      deliverables: 'Brand Identity System · Packaging Suite',
      rationale: 'Constructed around warm alabaster tones and high-contrast serif typography.',
      palette: [
        { name: 'Alabaster', hex: '#F4F1EA' },
        { name: 'Obsidian', hex: '#141416' },
      ],
      visualEvidenceSummary: 'Visible serif wordmark on warm cream packaging box.',
    },
    category: 'Brand Identity',
    availableCategories: ['Brand Identity', 'Posters & Campaigns', 'Editorial & retouch'],
    adminProvidedClient: '',
    adminProvidedTools: [],
    adminProvidedYear: '2026',
  });

  // Client was NOT visible in image and not provided by admin -> must be empty string ""
  assert.equal(result.sanitized.client, '');
  // Tools were not provided by admin -> must be empty array [] rather than guessed software
  assert.deepEqual(result.sanitized.tools, []);
  assert.equal(result.sanitized.title, 'Kanso Botanicals — Monolith Packaging');
  assert.equal(result.sources.palette, 'visual-evidence');
  assert.equal(result.sources.rationale, 'creative-interpretation');
});

test('sanitizeAiDesignResponse keeps client when clientVisibleInImage is true', () => {
  const result = sanitizeAiDesignResponse({
    raw: {
      title: 'Kanso Botanicals Identity',
      client: 'Kanso Botanicals',
      clientVisibleInImage: true,
      category: 'Brand Identity',
    },
    category: 'Brand Identity',
    availableCategories: ['Brand Identity', 'Editorial & retouch'],
    adminProvidedClient: '',
    adminProvidedTools: ['Adobe Illustrator'],
    adminProvidedYear: '2026',
  });

  assert.equal(result.sanitized.client, 'Kanso Botanicals');
  assert.equal(result.sources.client, 'visual-evidence');
  assert.deepEqual(result.sanitized.tools, ['Adobe Illustrator']);
});

test('mergeAiSuggestionsWithDraft preserves manually edited fields during full auto-fill and supports single-field regeneration', () => {
  const manualDraft: Omit<DesignProject, 'id'> = {
    ...SAMPLE_DRAFT,
    title: 'My Custom Hand-Written Title',
    subtitle: 'Original subtitle',
  };
  const manuallyEdited = new Set<DesignAiFieldKey>(['title']);

  const { sanitized, sources } = sanitizeAiDesignResponse({
    raw: {
      title: 'AI Suggested Title',
      subtitle: 'AI Suggested Subtitle',
      rationale: 'AI Suggested Rationale',
      deliverables: 'Brand Guidelines · Print Suite',
    },
    category: 'Brand Identity',
    availableCategories: ['Brand Identity'],
    adminProvidedClient: '',
    adminProvidedTools: [],
    adminProvidedYear: '2026',
  });

  // 1. Full auto-fill ('all') must preserve 'title' because it is in manuallyEdited
  const fullMerge = mergeAiSuggestionsWithDraft({
    currentDraft: manualDraft,
    existingSuggestions: {},
    sanitizedAi: sanitized,
    sources,
    manuallyEditedFields: manuallyEdited,
    targetField: 'all',
  });

  assert.equal(fullMerge.nextDraft.title, 'My Custom Hand-Written Title');
  assert.deepEqual(fullMerge.preservedManualFields, ['title']);
  assert.equal(fullMerge.nextDraft.subtitle, 'AI Suggested Subtitle');
  assert.equal(fullMerge.nextDraft.rationale, 'AI Suggested Rationale');
  assert.ok(fullMerge.nextSuggestions.subtitle);
  assert.equal(fullMerge.nextSuggestions.subtitle?.previousValue, 'Original subtitle');

  // 2. Single-field regeneration on 'title' updates ONLY 'title' even if it was manually edited
  const singleFieldMerge = mergeAiSuggestionsWithDraft({
    currentDraft: fullMerge.nextDraft,
    existingSuggestions: fullMerge.nextSuggestions,
    sanitizedAi: { ...sanitized, title: 'Freshly Regenerated Title', subtitle: 'Other Subtitle' },
    sources,
    manuallyEditedFields: manuallyEdited,
    targetField: 'title',
  });

  assert.equal(singleFieldMerge.nextDraft.title, 'Freshly Regenerated Title');
  assert.equal(singleFieldMerge.nextDraft.subtitle, 'AI Suggested Subtitle');
  assert.deepEqual(singleFieldMerge.updatedFields, ['title']);

  // 3. Rejecting 'subtitle' reverts it back to 'Original subtitle'
  const afterReject = rejectAiFieldSuggestion(
    singleFieldMerge.nextDraft,
    singleFieldMerge.nextSuggestions,
    'subtitle',
  );
  assert.equal(afterReject.nextDraft.subtitle, 'Original subtitle');
  assert.equal(afterReject.nextSuggestions.subtitle, undefined);

  // 4. Accepting 'title' clears its suggestion badge while keeping the new value
  const afterAccept = acceptAiFieldSuggestion(afterReject.nextSuggestions, 'title');
  assert.equal(afterAccept.title, undefined);

  // 5. Reject all reverts remaining suggestions
  const afterRejectAll = rejectAllAiSuggestions(afterReject.nextDraft, afterAccept);
  assert.equal(afterRejectAll.nextDraft.rationale, '');
});
