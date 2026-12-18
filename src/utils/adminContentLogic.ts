import type {
  CapabilityItem,
  CustomSection,
  DesignProject,
  SiteConfig,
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

export function moveOrderedItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const targetIndex = index + direction;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export function duplicateDesignProject(
  project: DesignProject,
  totalCount: number,
): Omit<DesignProject, 'id'> {
  const baseTitle = project.title.replace(/\s*\(Copy\)$/i, '').trim() || 'Project';
  return {
    title: `${baseTitle} (Copy)`.slice(0, 140),
    subtitle: project.subtitle,
    category: project.category,
    year: project.year,
    client: project.client,
    imageUrl: project.imageUrl,
    beforeImageUrl: project.beforeImageUrl || '',
    galleryImages: [...(project.galleryImages || [])],
    status: 'draft',
    aspectClass: project.aspectClass,
    palette: project.palette.map((s) => ({ ...s })),
    tools: [...project.tools],
    rationale: project.rationale,
    deliverables: project.deliverables,
    sortOrder: Math.max(0, totalCount),
  };
}

export function duplicateUgcReel(reel: UgcReel, totalCount: number): Omit<UgcReel, 'id'> {
  const baseTitle = reel.title.replace(/\s*\(Copy\)$/i, '').trim() || 'UGC Reel';
  return {
    title: `${baseTitle} (Copy)`.slice(0, 140),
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
    sortOrder: Math.max(0, totalCount),
  };
}

export function duplicateCapability(
  cap: CapabilityItem,
  totalCount: number,
): Omit<CapabilityItem, 'id'> {
  const baseTitle = cap.title.replace(/\s*\(Copy\)$/i, '').trim() || 'Capability';
  const nextNumber = String(Math.min(99, Math.max(1, totalCount + 1))).padStart(2, '0');
  return {
    number: nextNumber,
    title: `${baseTitle} (Copy)`.slice(0, 120),
    summary: cap.summary,
    deliverables: [...cap.deliverables],
    accentBg: cap.accentBg,
    accentText: cap.accentText,
    sortOrder: Math.max(0, totalCount),
  };
}

export function duplicateCustomSection(
  section: CustomSection,
  totalCount: number,
): Omit<CustomSection, 'id'> {
  const baseHeading = section.heading.replace(/\s*\(Copy\)$/i, '').trim() || 'Custom Section';
  return {
    layout: section.layout,
    placement: section.placement,
    accentTheme: section.accentTheme,
    eyebrow: section.eyebrow,
    heading: `${baseHeading} (Copy)`.slice(0, 160),
    body: section.body,
    imageUrl: section.imageUrl,
    ctaLabel: section.ctaLabel,
    ctaUrl: section.ctaUrl,
    items: (section.items || []).map((item) => ({ ...item })),
    isVisible: false,
    sortOrder: Math.max(0, totalCount),
  };
}

export function renameCategoryAcrossProjects(
  categories: string[],
  projects: DesignProject[],
  oldName: string,
  newName: string,
): {
  ok: boolean;
  error?: string;
  nextCategories: string[];
  affectedProjects: DesignProject[];
} {
  const trimmedOld = (oldName || '').trim();
  const trimmedNew = (newName || '').trim().slice(0, 60);

  if (!trimmedNew) {
    return {
      ok: false,
      error: 'Enter a new category name.',
      nextCategories: categories,
      affectedProjects: [],
    };
  }

  if (trimmedNew.toLowerCase() === 'all projects') {
    return {
      ok: false,
      error: '"All Projects" is reserved for the gallery all-items filter.',
      nextCategories: categories,
      affectedProjects: [],
    };
  }

  const targetKey = trimmedOld.toLowerCase();
  const newKey = trimmedNew.toLowerCase();

  const duplicateExists = categories.some(
    (c) => c.trim().toLowerCase() === newKey && c.trim().toLowerCase() !== targetKey,
  );
  if (duplicateExists) {
    return {
      ok: false,
      error: `Category "${trimmedNew}" already exists.`,
      nextCategories: categories,
      affectedProjects: [],
    };
  }

  const nextCategories = sanitizeDesignCategories(
    categories.map((cat) => (cat.trim().toLowerCase() === targetKey ? trimmedNew : cat)),
  );

  const affectedProjects = projects
    .filter((p) => p.category.trim().toLowerCase() === targetKey)
    .map((p) => ({ ...p, category: trimmedNew }));

  return {
    ok: true,
    nextCategories,
    affectedProjects,
  };
}

export interface PortfolioBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  siteConfig: SiteConfig;
  ugcReels: UgcReel[];
  designProjects: DesignProject[];
  capabilities: CapabilityItem[];
  customSections: CustomSection[];
}

export function buildPortfolioBackupPayload(input: {
  siteConfig: SiteConfig;
  ugcReels: UgcReel[];
  designProjects: DesignProject[];
  capabilities: CapabilityItem[];
  customSections: CustomSection[];
}): PortfolioBackupPayload {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    siteConfig: sanitizeSiteConfig(input.siteConfig),
    ugcReels: input.ugcReels.map((reel, idx) => ({
      id: reel.id || `reel-${idx + 1}`,
      ...sanitizeUgcReelPayload(reel, idx),
    })),
    designProjects: input.designProjects.map((proj, idx) => ({
      id: proj.id || `design-${idx + 1}`,
      ...sanitizeDesignProjectPayload(proj, idx),
    })),
    capabilities: input.capabilities.map((cap, idx) => ({
      id: cap.id || `cap-${idx + 1}`,
      ...sanitizeCapabilityPayload(cap, idx),
    })),
    customSections: input.customSections.map((sec, idx) => ({
      id: sec.id || `section-${idx + 1}`,
      ...sanitizeCustomSectionPayload(sec, idx),
    })),
  };
}

export function parsePortfolioBackupPayload(rawJsonText: string): {
  ok: boolean;
  error?: string;
  backup?: PortfolioBackupPayload;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup file must contain a portfolio JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj.siteConfig || typeof obj.siteConfig !== 'object') {
    return { ok: false, error: 'Backup file is missing siteConfig data.' };
  }

  const siteConfig = sanitizeSiteConfig(obj.siteConfig as Partial<SiteConfig>);
  const rawReels = Array.isArray(obj.ugcReels) ? obj.ugcReels : [];
  const rawDesigns = Array.isArray(obj.designProjects) ? obj.designProjects : [];
  const rawCaps = Array.isArray(obj.capabilities) ? obj.capabilities : [];
  const rawSections = Array.isArray(obj.customSections) ? obj.customSections : [];

  const safeId = (val: unknown, fallback: string) => {
    const cleaned = typeof val === 'string' ? val.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    return cleaned.slice(0, 120) || fallback;
  };

  return {
    ok: true,
    backup: {
      schemaVersion: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      siteConfig,
      ugcReels: rawReels.slice(0, 40).map((item, idx) => {
        const rec = (typeof item === 'object' && item !== null ? item : {}) as UgcReel;
        return {
          id: safeId(rec.id, `reel-${idx + 1}`),
          ...sanitizeUgcReelPayload(rec, idx),
        };
      }),
      designProjects: rawDesigns.slice(0, 80).map((item, idx) => {
        const rec = (typeof item === 'object' && item !== null ? item : {}) as DesignProject;
        return {
          id: safeId(rec.id, `design-${idx + 1}`),
          ...sanitizeDesignProjectPayload(rec, idx),
        };
      }),
      capabilities: rawCaps.slice(0, 20).map((item, idx) => {
        const rec = (typeof item === 'object' && item !== null ? item : {}) as CapabilityItem;
        return {
          id: safeId(rec.id, `cap-${idx + 1}`),
          ...sanitizeCapabilityPayload(rec, idx),
        };
      }),
      customSections: rawSections.slice(0, 25).map((item, idx) => {
        const rec = (typeof item === 'object' && item !== null ? item : {}) as CustomSection;
        return {
          id: safeId(rec.id, `section-${idx + 1}`),
          ...sanitizeCustomSectionPayload(rec, idx),
        };
      }),
    },
  };
}
