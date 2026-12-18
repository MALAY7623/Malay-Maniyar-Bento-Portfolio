import type {
  CapabilityItem,
  CustomSection,
  DesignProject,
  InquiryStatus,
  ProjectInquiryRecord,
  SiteConfig,
  ThemePalette,
  UgcPlatform,
  UgcReel,
} from '../types/portfolio';
import {
  sanitizeCapabilityPayload,
  sanitizeCustomSectionPayload,
  sanitizeDesignCategories,
  sanitizeDesignProjectPayload,
  sanitizeSiteConfig,
  sanitizeUgcReelPayload,
} from './cmsUtils';
import { isEditorialRetouchCategory, isProjectPublished } from './portfolioLogic';

export interface PalettePreset {
  id: string;
  name: string;
  description: string;
  palette: ThemePalette;
}

export const PALETTE_PRESETS: readonly PalettePreset[] = [
  {
    id: 'editorial-default',
    name: 'Editorial Periwinkle',
    description: 'Signature Swiss editorial canvas with periwinkle, mint & apricot highlights.',
    palette: {
      canvasBg: '#ECECEE',
      workspaceBg: '#F7F7F8',
      primaryAccent: '#8A85E8',
      secondaryAccent: '#82D1AA',
      highlightAccent: '#FFC966',
      darkSurface: '#2C2C2E',
      obsidianSurface: '#121214',
      lilacBackdrop: '#DEC5E8',
    },
  },
  {
    id: 'warm-atelier',
    name: 'Warm Sand Atelier',
    description: 'Gallery parchment tones paired with terracotta, sage, and warm espresso.',
    palette: {
      canvasBg: '#EAE4DC',
      workspaceBg: '#F6F2EC',
      primaryAccent: '#C96A4B',
      secondaryAccent: '#6FA88C',
      highlightAccent: '#EAB85E',
      darkSurface: '#2D2825',
      obsidianSurface: '#171412',
      lilacBackdrop: '#EAD2C5',
    },
  },
  {
    id: 'monochrome-swiss',
    name: 'Monochrome Swiss Ink',
    description: 'High-contrast archival monochrome with crisp cobalt & soft silver accents.',
    palette: {
      canvasBg: '#E6E7EA',
      workspaceBg: '#F5F6F8',
      primaryAccent: '#3D5AFE',
      secondaryAccent: '#4FB3A5',
      highlightAccent: '#F2B84B',
      darkSurface: '#232428',
      obsidianSurface: '#0E0F12',
      lilacBackdrop: '#D6DDF5',
    },
  },
  {
    id: 'botanical-studio',
    name: 'Botanical Sage',
    description: 'Fresh editorial greens with soft eucalyptus, buttercream & slate surfaces.',
    palette: {
      canvasBg: '#E4EBE6',
      workspaceBg: '#F3F7F4',
      primaryAccent: '#3D8B6E',
      secondaryAccent: '#85C7A5',
      highlightAccent: '#F3C668',
      darkSurface: '#25302B',
      obsidianSurface: '#121815',
      lilacBackdrop: '#CEE3D8',
    },
  },
  {
    id: 'midnight-violet',
    name: 'Velvet Indigo',
    description: 'Bold studio indigo with electric lavender, rose quartz & deep graphite.',
    palette: {
      canvasBg: '#E7E5F0',
      workspaceBg: '#F6F5FA',
      primaryAccent: '#635BFF',
      secondaryAccent: '#58C4B0',
      highlightAccent: '#FF9E6D',
      darkSurface: '#262436',
      obsidianSurface: '#11101C',
      lilacBackdrop: '#DDD6FA',
    },
  },
] as const;

/**
 * Moves an item at `fromIndex` up (-1) or down (+1) and normalizes `sortOrder`
 * strictly from 0..n-1 so duplicate or undefined sortOrder values can never break ordering.
 */
export function reorderListWithSortOrder<T extends { sortOrder?: number }>(
  items: readonly T[],
  fromIndex: number,
  direction: -1 | 1,
): T[] | null {
  const targetIndex = fromIndex + direction;
  if (fromIndex < 0 || fromIndex >= items.length) return null;
  if (targetIndex < 0 || targetIndex >= items.length) return null;

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(targetIndex, 0, moved);

  return next.map((item, idx) => ({
    ...item,
    sortOrder: idx,
  }));
}

/**
 * Ensures every item in a list has a sequential 0..n-1 sortOrder.
 */
export function normalizeSortOrders<T extends { sortOrder?: number }>(items: readonly T[]): T[] {
  return items.map((item, idx) => ({
    ...item,
    sortOrder: idx,
  }));
}

/**
 * Renames a design category cleanly and migrates all projects that belonged to `oldName`
 * so zero projects are orphaned.
 */
export function renameCategoryAndMigrateProjects(
  categories: readonly string[],
  projects: readonly DesignProject[],
  oldName: string,
  newNameRaw: string,
): {
  ok: boolean;
  error?: string;
  categories: string[];
  migratedProjects: DesignProject[];
  affectedProjectIds: string[];
} {
  const newName = newNameRaw.trim().slice(0, 60);
  if (!newName) {
    return {
      ok: false,
      error: 'Category name cannot be empty.',
      categories: [...categories],
      migratedProjects: [...projects],
      affectedProjectIds: [],
    };
  }
  if (newName.toLowerCase() === 'all projects') {
    return {
      ok: false,
      error: '"All Projects" is reserved for the global view.',
      categories: [...categories],
      migratedProjects: [...projects],
      affectedProjectIds: [],
    };
  }

  const oldIndex = categories.findIndex((c) => c.toLowerCase() === oldName.trim().toLowerCase());
  if (oldIndex === -1) {
    return {
      ok: false,
      error: 'Original category not found.',
      categories: [...categories],
      migratedProjects: [...projects],
      affectedProjectIds: [],
    };
  }

  const duplicateExists = categories.some(
    (c, idx) => idx !== oldIndex && c.toLowerCase() === newName.toLowerCase(),
  );
  if (duplicateExists) {
    return {
      ok: false,
      error: `Category "${newName}" already exists.`,
      categories: [...categories],
      migratedProjects: [...projects],
      affectedProjectIds: [],
    };
  }

  const nextCategories = [...categories];
  nextCategories[oldIndex] = newName;

  const affectedProjectIds: string[] = [];
  const migratedProjects = projects.map((project, idx) => {
    if (project.category.trim().toLowerCase() === oldName.trim().toLowerCase()) {
      affectedProjectIds.push(project.id);
      return { ...project, category: newName, sortOrder: project.sortOrder ?? idx };
    }
    return project;
  });

  return {
    ok: true,
    categories: sanitizeDesignCategories(nextCategories),
    migratedProjects,
    affectedProjectIds,
  };
}

/**
 * Removes a design category (while guaranteeing at least 1 category remains) and reassigns
 * any projects in that category to `fallbackCategory` (or the first remaining category).
 */
export function removeCategoryAndReassignProjects(
  categories: readonly string[],
  projects: readonly DesignProject[],
  categoryToRemove: string,
  fallbackCategory?: string,
): {
  ok: boolean;
  error?: string;
  categories: string[];
  reassignedProjects: DesignProject[];
  affectedProjectIds: string[];
  targetCategory: string;
} {
  const remaining = categories.filter(
    (c) => c.toLowerCase() !== categoryToRemove.trim().toLowerCase(),
  );
  if (remaining.length === 0) {
    return {
      ok: false,
      error: 'At least one design category must remain.',
      categories: [...categories],
      reassignedProjects: [...projects],
      affectedProjectIds: [],
      targetCategory: categoryToRemove,
    };
  }

  const resolvedFallback =
    fallbackCategory && remaining.some((c) => c.toLowerCase() === fallbackCategory.toLowerCase())
      ? remaining.find((c) => c.toLowerCase() === fallbackCategory.toLowerCase())!
      : remaining[0];

  const affectedProjectIds: string[] = [];
  const reassignedProjects = projects.map((project, idx) => {
    if (project.category.trim().toLowerCase() === categoryToRemove.trim().toLowerCase()) {
      affectedProjectIds.push(project.id);
      return { ...project, category: resolvedFallback, sortOrder: project.sortOrder ?? idx };
    }
    return project;
  });

  return {
    ok: true,
    categories: remaining,
    reassignedProjects,
    affectedProjectIds,
    targetCategory: resolvedFallback,
  };
}

export function filterAdminDesignProjects(
  projects: readonly DesignProject[],
  filters: {
    search?: string;
    category?: string;
    status?: 'all' | 'published' | 'draft';
  },
): DesignProject[] {
  const q = (filters.search || '').trim().toLowerCase();
  const cat = (filters.category || 'All Categories').trim();
  const status = filters.status || 'all';

  return projects.filter((project) => {
    if (cat !== 'All Categories' && cat !== 'All Projects') {
      if (project.category.trim().toLowerCase() !== cat.toLowerCase()) return false;
    }
    const published = isProjectPublished(project);
    if (status === 'published' && !published) return false;
    if (status === 'draft' && published) return false;

    if (!q) return true;
    const haystack = [
      project.title,
      project.subtitle,
      project.client,
      project.category,
      project.year,
      project.deliverables,
      ...(project.tools || []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterAdminUgcReels(
  reels: readonly UgcReel[],
  filters: {
    search?: string;
    platform?: 'all' | UgcPlatform;
  },
): UgcReel[] {
  const q = (filters.search || '').trim().toLowerCase();
  const platform = filters.platform || 'all';

  return reels.filter((reel) => {
    if (platform !== 'all' && reel.platform !== platform) return false;
    if (!q) return true;
    const haystack = [
      reel.title,
      reel.client,
      reel.platform,
      reel.hookLine,
      reel.deliverables,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterAdminInquiries(
  inquiries: readonly ProjectInquiryRecord[],
  filters: {
    search?: string;
    status?: 'all' | InquiryStatus;
  },
): ProjectInquiryRecord[] {
  const q = (filters.search || '').trim().toLowerCase();
  const status = filters.status || 'all';

  return inquiries.filter((inq) => {
    if (status !== 'all' && inq.status !== status) return false;
    if (!q) return true;
    const haystack = [inq.name, inq.email, inq.projectType, inq.message].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildInquiriesCsv(inquiries: readonly ProjectInquiryRecord[]): string {
  const headers = ['Date', 'Status', 'Name', 'Email', 'Project Type', 'Message'];
  const rows = inquiries.map((inq) => [
    new Date(inq.createdAtMs).toISOString(),
    inq.status,
    inq.name,
    inq.email,
    inq.projectType,
    inq.message,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export interface PortfolioBackupBundle {
  schemaVersion: 1;
  exportedAt: string;
  siteConfig: SiteConfig;
  ugcReels: UgcReel[];
  designProjects: DesignProject[];
  capabilities: CapabilityItem[];
  customSections: CustomSection[];
}

export function buildPortfolioBackupJson(bundle: {
  siteConfig: SiteConfig;
  ugcReels: UgcReel[];
  designProjects: DesignProject[];
  capabilities: CapabilityItem[];
  customSections: CustomSection[];
}): string {
  const payload: PortfolioBackupBundle = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    siteConfig: sanitizeSiteConfig(bundle.siteConfig),
    ugcReels: bundle.ugcReels.map((r, idx) => ({
      id: r.id,
      ...sanitizeUgcReelPayload(r, idx),
    })),
    designProjects: bundle.designProjects.map((p, idx) => ({
      id: p.id,
      ...sanitizeDesignProjectPayload(p, idx),
    })),
    capabilities: bundle.capabilities.map((c, idx) => ({
      id: c.id || `cap-${idx + 1}`,
      ...sanitizeCapabilityPayload(c, idx),
    })),
    customSections: bundle.customSections.map((s, idx) => ({
      id: s.id,
      ...sanitizeCustomSectionPayload(s, idx),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidatePortfolioBackup(jsonText: string): {
  ok: boolean;
  error?: string;
  data?: PortfolioBackupBundle;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please select a valid portfolio backup JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup file structure is not an object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj.siteConfig || typeof obj.siteConfig !== 'object') {
    return { ok: false, error: 'Backup is missing required "siteConfig" section.' };
  }

  const siteConfig = sanitizeSiteConfig(obj.siteConfig as Partial<SiteConfig>);

  const rawReels = Array.isArray(obj.ugcReels) ? obj.ugcReels : [];
  const ugcReels: UgcReel[] = rawReels.slice(0, 50).map((item, idx) => {
    const rec = (item && typeof item === 'object' ? item : {}) as Partial<UgcReel>;
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(rec.id)
        ? rec.id
        : `reel-restored-${idx + 1}`;
    return {
      id,
      ...sanitizeUgcReelPayload(rec as Omit<UgcReel, 'id'>, idx),
    };
  });

  const rawDesigns = Array.isArray(obj.designProjects) ? obj.designProjects : [];
  const designProjects: DesignProject[] = rawDesigns.slice(0, 100).map((item, idx) => {
    const rec = (item && typeof item === 'object' ? item : {}) as Partial<DesignProject>;
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(rec.id)
        ? rec.id
        : `design-restored-${idx + 1}`;
    return {
      id,
      ...sanitizeDesignProjectPayload(rec as Omit<DesignProject, 'id'>, idx),
    };
  });

  const rawCaps = Array.isArray(obj.capabilities) ? obj.capabilities : [];
  const capabilities: CapabilityItem[] = rawCaps.slice(0, 20).map((item, idx) => {
    const rec = (item && typeof item === 'object' ? item : {}) as Partial<CapabilityItem>;
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(rec.id)
        ? rec.id
        : `cap-restored-${idx + 1}`;
    return {
      id,
      ...sanitizeCapabilityPayload(rec as Omit<CapabilityItem, 'id'>, idx),
    };
  });

  const rawSections = Array.isArray(obj.customSections) ? obj.customSections : [];
  const customSections: CustomSection[] = rawSections.slice(0, 30).map((item, idx) => {
    const rec = (item && typeof item === 'object' ? item : {}) as Partial<CustomSection>;
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(rec.id)
        ? rec.id
        : `section-restored-${idx + 1}`;
    return {
      id,
      ...sanitizeCustomSectionPayload(rec as Omit<CustomSection, 'id'>, idx),
    };
  });

  return {
    ok: true,
    data: {
      schemaVersion: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      siteConfig,
      ugcReels,
      designProjects,
      capabilities,
      customSections,
    },
  };
}

export interface AdminDashboardStats {
  totalDesigns: number;
  publishedDesigns: number;
  draftDesigns: number;
  editorialRetouchCount: number;
  totalReels: number;
  totalCapabilities: number;
  visibleCustomSections: number;
  totalCustomSections: number;
  totalInquiries: number;
  unreadInquiries: number;
  repliedInquiries: number;
  categoriesCount: number;
}

export function computeAdminDashboardStats(params: {
  siteConfig: SiteConfig;
  ugcReels: readonly UgcReel[];
  designProjects: readonly DesignProject[];
  capabilities: readonly CapabilityItem[];
  customSections: readonly CustomSection[];
  inquiries: readonly ProjectInquiryRecord[];
}): AdminDashboardStats {
  const publishedDesigns = params.designProjects.filter((p) => isProjectPublished(p)).length;
  const editorialRetouchCount = params.designProjects.filter((p) =>
    isEditorialRetouchCategory(p.category),
  ).length;

  return {
    totalDesigns: params.designProjects.length,
    publishedDesigns,
    draftDesigns: params.designProjects.length - publishedDesigns,
    editorialRetouchCount,
    totalReels: params.ugcReels.length,
    totalCapabilities: params.capabilities.length,
    visibleCustomSections: params.customSections.filter((s) => s.isVisible).length,
    totalCustomSections: params.customSections.length,
    totalInquiries: params.inquiries.length,
    unreadInquiries: params.inquiries.filter((i) => i.status === 'new').length,
    repliedInquiries: params.inquiries.filter((i) => i.status === 'replied').length,
    categoriesCount: params.siteConfig.designCategories.length,
  };
}

export function createDuplicatedTitle(originalTitle: string): string {
  const cleaned = originalTitle.trim();
  if (!cleaned) return 'Untitled Copy';
  if (cleaned.endsWith('(Copy)')) return `${cleaned} 2`;
  return `${cleaned} (Copy)`;
}
