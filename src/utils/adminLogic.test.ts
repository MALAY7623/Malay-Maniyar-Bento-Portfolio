import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInquiriesCsv,
  buildPortfolioBackupJson,
  computeAdminDashboardStats,
  createDuplicatedTitle,
  filterAdminDesignProjects,
  filterAdminInquiries,
  filterAdminUgcReels,
  PALETTE_PRESETS,
  parseAndValidatePortfolioBackup,
  removeCategoryAndReassignProjects,
  renameCategoryAndMigrateProjects,
  reorderListWithSortOrder,
} from './adminLogic';
import {
  CAPABILITIES,
  DEFAULT_SITE_CONFIG,
  DESIGN_PROJECTS,
  UGC_REELS,
} from '../data/portfolioData';
import type { DesignProject, ProjectInquiryRecord } from '../types/portfolio';

test('reorderListWithSortOrder re-indexes all items cleanly even with duplicate sortOrder', () => {
  const items = [
    { id: 'a', sortOrder: 0 },
    { id: 'b', sortOrder: 0 },
    { id: 'c', sortOrder: 0 },
  ];
  const movedDown = reorderListWithSortOrder(items, 0, 1);
  assert.ok(movedDown);
  assert.deepEqual(
    movedDown.map((x) => [x.id, x.sortOrder]),
    [
      ['b', 0],
      ['a', 1],
      ['c', 2],
    ],
  );

  // Out of bounds returns null
  assert.equal(reorderListWithSortOrder(items, 0, -1), null);
  assert.equal(reorderListWithSortOrder(items, 2, 1), null);
});

test('renameCategoryAndMigrateProjects renames category and migrates matching projects', () => {
  const categories = ['Brand Identity', 'Posters & Campaigns', 'Editorial & retouch'];
  const projects: DesignProject[] = [
    { ...DESIGN_PROJECTS[0], id: 'p1', category: 'Brand Identity' },
    { ...DESIGN_PROJECTS[0], id: 'p2', category: 'Posters & Campaigns' },
  ];

  const result = renameCategoryAndMigrateProjects(
    categories,
    projects,
    'Brand Identity',
    'Visual Identity',
  );
  assert.equal(result.ok, true);
  assert.deepEqual(result.categories, ['Visual Identity', 'Posters & Campaigns', 'Editorial & retouch']);
  assert.deepEqual(result.affectedProjectIds, ['p1']);
  assert.equal(result.migratedProjects[0].category, 'Visual Identity');
  assert.equal(result.migratedProjects[1].category, 'Posters & Campaigns');

  // Rejects duplicate name
  const dup = renameCategoryAndMigrateProjects(
    categories,
    projects,
    'Brand Identity',
    'Posters & Campaigns',
  );
  assert.equal(dup.ok, false);

  // Rejects reserved "All Projects"
  const reserved = renameCategoryAndMigrateProjects(
    categories,
    projects,
    'Brand Identity',
    'All Projects',
  );
  assert.equal(reserved.ok, false);
});

test('removeCategoryAndReassignProjects moves orphaned projects to fallback and blocks removing last category', () => {
  const categories = ['Brand Identity', 'Digital E-Books'];
  const projects: DesignProject[] = [
    { ...DESIGN_PROJECTS[0], id: 'p1', category: 'Digital E-Books' },
  ];

  const removed = removeCategoryAndReassignProjects(categories, projects, 'Digital E-Books');
  assert.equal(removed.ok, true);
  assert.deepEqual(removed.categories, ['Brand Identity']);
  assert.deepEqual(removed.affectedProjectIds, ['p1']);
  assert.equal(removed.reassignedProjects[0].category, 'Brand Identity');

  const blocked = removeCategoryAndReassignProjects(['Brand Identity'], projects, 'Brand Identity');
  assert.equal(blocked.ok, false);
});

test('filterAdminDesignProjects filters by search, category, and publish status', () => {
  const projects: DesignProject[] = [
    { ...DESIGN_PROJECTS[0], id: 'p1', title: 'Lumina Coffee', category: 'Brand Identity', status: 'published' },
    { ...DESIGN_PROJECTS[0], id: 'p2', title: 'Editorial Portrait', category: 'Editorial & retouch', status: 'draft' },
  ];

  assert.equal(filterAdminDesignProjects(projects, { status: 'draft' }).length, 1);
  assert.equal(filterAdminDesignProjects(projects, { status: 'published' }).length, 1);
  assert.equal(filterAdminDesignProjects(projects, { search: 'lumina' })[0].id, 'p1');
  assert.equal(
    filterAdminDesignProjects(projects, { category: 'Editorial & retouch' })[0].id,
    'p2',
  );
});

test('filterAdminUgcReels and filterAdminInquiries filter accurately', () => {
  const reelsFiltered = filterAdminUgcReels(UGC_REELS, { platform: 'Instagram Reels' });
  assert.ok(reelsFiltered.every((r) => r.platform === 'Instagram Reels'));

  const inquiries: ProjectInquiryRecord[] = [
    {
      id: 'inq-1',
      name: 'Aarav Shah',
      email: 'aarav@studio.com',
      projectType: 'UGC Video',
      message: 'Need 4 reels for launch, "urgent" timeline.',
      status: 'new',
      createdAtMs: 1700000000000,
    },
    {
      id: 'inq-2',
      name: 'Maya Patel',
      email: 'maya@brand.co',
      projectType: 'Graphic Design',
      message: 'Brand refresh',
      status: 'replied',
      createdAtMs: 1700000100000,
    },
  ];

  assert.equal(filterAdminInquiries(inquiries, { status: 'new' }).length, 1);
  assert.equal(filterAdminInquiries(inquiries, { search: 'maya' })[0].id, 'inq-2');

  const csv = buildInquiriesCsv(inquiries);
  assert.ok(csv.includes('Date,Status,Name,Email,Project Type,Message'));
  assert.ok(csv.includes('"Need 4 reels for launch, ""urgent"" timeline."'));
});

test('buildPortfolioBackupJson & parseAndValidatePortfolioBackup round-trip cleanly', () => {
  const json = buildPortfolioBackupJson({
    siteConfig: DEFAULT_SITE_CONFIG,
    ugcReels: UGC_REELS,
    designProjects: DESIGN_PROJECTS,
    capabilities: CAPABILITIES,
    customSections: [],
  });

  const parsed = parseAndValidatePortfolioBackup(json);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.data);
  assert.equal(parsed.data.ugcReels.length, UGC_REELS.length);
  assert.equal(parsed.data.designProjects.length, DESIGN_PROJECTS.length);
  assert.equal(parsed.data.capabilities.length, CAPABILITIES.length);

  assert.equal(parseAndValidatePortfolioBackup('not-json').ok, false);
  assert.equal(parseAndValidatePortfolioBackup('{}').ok, false);
});

test('computeAdminDashboardStats and PALETTE_PRESETS return valid metrics', () => {
  const stats = computeAdminDashboardStats({
    siteConfig: DEFAULT_SITE_CONFIG,
    ugcReels: UGC_REELS,
    designProjects: DESIGN_PROJECTS,
    capabilities: CAPABILITIES,
    customSections: [],
    inquiries: [],
  });
  assert.equal(stats.totalDesigns, DESIGN_PROJECTS.length);
  assert.equal(stats.totalReels, UGC_REELS.length);
  assert.ok(stats.editorialRetouchCount >= 1);
  assert.ok(PALETTE_PRESETS.length >= 5);
  assert.equal(createDuplicatedTitle('Brand Deck'), 'Brand Deck (Copy)');
  assert.equal(createDuplicatedTitle('Brand Deck (Copy)'), 'Brand Deck (Copy) 2');
});
