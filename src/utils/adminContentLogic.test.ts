import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_CONFIG, DESIGN_PROJECTS, UGC_REELS, CAPABILITIES } from '../data/portfolioData';
import {
  buildPortfolioBackupPayload,
  duplicateDesignProject,
  duplicateUgcReel,
  moveOrderedItem,
  parsePortfolioBackupPayload,
  renameCategoryAcrossProjects,
} from './adminContentLogic';

test('moveOrderedItem shifts elements safely within bounds', () => {
  assert.deepEqual(moveOrderedItem(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveOrderedItem(['a', 'b', 'c'], 1, 1), ['a', 'c', 'b']);
  assert.deepEqual(moveOrderedItem(['a', 'b', 'c'], 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(moveOrderedItem(['a', 'b', 'c'], 2, 1), ['a', 'b', 'c']);
});

test('duplicateDesignProject creates a draft copy without altering source arrays', () => {
  const source = DESIGN_PROJECTS[0];
  const copy = duplicateDesignProject(source, DESIGN_PROJECTS.length);
  assert.equal(copy.status, 'draft');
  assert.match(copy.title, /\(Copy\)$/);
  assert.equal(copy.sortOrder, DESIGN_PROJECTS.length);
  assert.notEqual(copy.palette, source.palette);
});

test('duplicateUgcReel creates an independent copy with updated sortOrder', () => {
  const source = UGC_REELS[0];
  const copy = duplicateUgcReel(source, UGC_REELS.length);
  assert.match(copy.title, /\(Copy\)$/);
  assert.equal(copy.sortOrder, UGC_REELS.length);
  assert.notEqual(copy.editingBreakdown, source.editingBreakdown);
});

test('renameCategoryAcrossProjects renames the target category and matching projects', () => {
  const cats = ['Brand Identity', 'Posters & Campaigns', 'Editorial & retouch'];
  const result = renameCategoryAcrossProjects(
    cats,
    DESIGN_PROJECTS,
    'Brand Identity',
    'Visual Systems',
  );
  assert.equal(result.ok, true);
  assert.equal(result.nextCategories[0], 'Visual Systems');
  assert.ok(result.affectedProjects.length >= 1);
  assert.ok(result.affectedProjects.every((p) => p.category === 'Visual Systems'));

  const conflict = renameCategoryAcrossProjects(
    cats,
    DESIGN_PROJECTS,
    'Brand Identity',
    'Posters & Campaigns',
  );
  assert.equal(conflict.ok, false);
});

test('buildPortfolioBackupPayload and parsePortfolioBackupPayload roundtrip cleanly', () => {
  const backup = buildPortfolioBackupPayload({
    siteConfig: DEFAULT_SITE_CONFIG,
    ugcReels: UGC_REELS,
    designProjects: DESIGN_PROJECTS,
    capabilities: CAPABILITIES,
    customSections: [],
  });
  const json = JSON.stringify(backup);
  const parsed = parsePortfolioBackupPayload(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.backup?.ugcReels.length, UGC_REELS.length);
  assert.equal(parsed.backup?.designProjects.length, DESIGN_PROJECTS.length);
  assert.equal(parsed.backup?.capabilities.length, CAPABILITIES.length);

  const invalid = parsePortfolioBackupPayload('{not-json');
  assert.equal(invalid.ok, false);
});
