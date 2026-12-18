import React, { useRef, useState } from 'react';
import {
  CloudUpload,
  Download,
  ExternalLink,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Inbox,
  LayoutGrid,
  Loader2,
  Palette,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import { importPortfolioBackupToCloud } from '../../services/portfolioStore';
import type {
  CapabilityItem,
  CustomSection,
  DesignProject,
  MediaItem,
  ProjectInquiryRecord,
  SiteConfig,
  UgcReel,
} from '../../types/portfolio';
import { sanitizeSiteConfig } from '../../utils/cmsUtils';

export type AdminTabId =
  | 'overview'
  | 'media'
  | 'design'
  | 'ugc'
  | 'content'
  | 'palette'
  | 'new-sections'
  | 'capabilities'
  | 'inquiries';

interface AdminOverviewTabProps {
  isUsingCloudDefaults: boolean;
  siteConfig: SiteConfig;
  mediaItems: MediaItem[];
  ugcReels: UgcReel[];
  designProjects: DesignProject[];
  capabilities: CapabilityItem[];
  customSections: CustomSection[];
  inquiries: ProjectInquiryRecord[];
  saving: boolean;
  onSeedDefaults: () => Promise<void>;
  onNavigateTab: (tab: AdminTabId) => void;
  onViewLiveSite: () => void;
  onNotify: (text: string, isError?: boolean) => void;
}

export function AdminOverviewTab({
  isUsingCloudDefaults,
  siteConfig,
  mediaItems,
  ugcReels,
  designProjects,
  capabilities,
  customSections,
  inquiries,
  saving,
  onSeedDefaults,
  onNavigateTab,
  onViewLiveSite,
  onNotify,
}: AdminOverviewTabProps) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const unreadInquiries = inquiries.filter((i) => i.status === 'new').length;
  const publishedProjects = designProjects.filter((p) => p.status !== 'draft').length;

  const quickCards: {
    id: AdminTabId;
    title: string;
    metric: string;
    subtitle: string;
    icon: React.ElementType;
    accent: string;
  }[] = [
    {
      id: 'media',
      title: 'Add Media & Library',
      metric: `${mediaItems.length} Assets`,
      subtitle: 'Instagram Reels, Google Drive & device uploads',
      icon: FolderPlus,
      accent: 'var(--periwinkle)',
    },
    {
      id: 'design',
      title: 'Design Projects',
      metric: `${publishedProjects} Live / ${designProjects.length} Total`,
      subtitle: `${siteConfig.designCategories.length} categories incl. Editorial & retouch`,
      icon: ImageIcon,
      accent: 'var(--mint)',
    },
    {
      id: 'ugc',
      title: 'UGC Reels',
      metric: `${ugcReels.length} Reels`,
      subtitle: 'Vertical showcases, Reels links & breakdowns',
      icon: Film,
      accent: 'var(--apricot)',
    },
    {
      id: 'inquiries',
      title: 'Client Inquiries',
      metric: unreadInquiries > 0 ? `${unreadInquiries} New` : `${inquiries.length} Saved`,
      subtitle: 'Project leads submitted from the portfolio',
      icon: Inbox,
      accent: 'var(--periwinkle)',
    },
  ];

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      siteConfig,
      ugcReels,
      designProjects,
      capabilities,
      customSections,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Portfolio JSON backup downloaded.');
  };

  const handleImportBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const raw = JSON.parse(await file.text()) as {
        siteConfig?: Partial<SiteConfig>;
        ugcReels?: UgcReel[];
        designProjects?: DesignProject[];
        capabilities?: CapabilityItem[];
        customSections?: CustomSection[];
      };
      if (!raw || !raw.siteConfig || !Array.isArray(raw.designProjects)) {
        throw new Error('Invalid backup JSON file.');
      }
      await importPortfolioBackupToCloud({
        siteConfig: sanitizeSiteConfig(raw.siteConfig),
        ugcReels: Array.isArray(raw.ugcReels) ? raw.ugcReels : ugcReels,
        designProjects: raw.designProjects,
        capabilities: Array.isArray(raw.capabilities) ? raw.capabilities : capabilities,
        customSections: Array.isArray(raw.customSections) ? raw.customSections : customSections,
      });
      onNotify('Portfolio backup restored to Cloud Firestore.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to import backup JSON.', true);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {isUsingCloudDefaults && (
        <div className="rounded-[22px] p-4 sm:p-5 bg-[var(--apricot)]/18 border border-[var(--apricot)]/55 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-extrabold">Cloud CMS Not Seeded Yet</h3>
            <p className="text-xs text-[var(--ink-secondary)]">
              Your site is currently displaying built-in starter defaults. Sync them once to customize everything in Firestore.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onSeedDefaults}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFC966] text-[#111111] text-xs font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
          >
            <CloudUpload className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Syncing…' : 'Sync Defaults to Cloud'}</span>
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {quickCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigateTab(card.id)}
              className="text-left rounded-[22px] bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] p-5 transition-all cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[#111111]"
                  style={{ backgroundColor: card.accent }}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-extrabold text-[var(--periwinkle)]">Open →</span>
              </div>
              <div>
                <div className="text-xs font-bold text-[var(--ink-secondary)]">{card.title}</div>
                <div className="text-xl font-extrabold tracking-tight mt-0.5">{card.metric}</div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-1">{card.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Workspace Shortcuts + Cloud Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-extrabold tracking-tight">Quick Studio Shortcuts</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('content')}
              className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-left flex items-center gap-3 cursor-pointer"
            >
              <Type className="w-4 h-4 text-[var(--periwinkle)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-extrabold">Profile, Hero &amp; Showreel</div>
                <div className="text-[11px] text-[var(--ink-muted)]">Update portrait, copy &amp; featured cut</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('palette')}
              className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-left flex items-center gap-3 cursor-pointer"
            >
              <Palette className="w-4 h-4 text-[var(--periwinkle)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-extrabold">Live Theme &amp; Palette</div>
                <div className="text-[11px] text-[var(--ink-muted)]">Customize brand accents live</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('new-sections')}
              className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-left flex items-center gap-3 cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4 text-[var(--periwinkle)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-extrabold">Sections &amp; Custom Blocks</div>
                <div className="text-[11px] text-[var(--ink-muted)]">Visibility &amp; custom banners</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('capabilities')}
              className="p-3.5 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--periwinkle)] text-left flex items-center gap-3 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[var(--periwinkle)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-extrabold">Capabilities &amp; Services</div>
                <div className="text-[11px] text-[var(--ink-muted)]">{capabilities.length} active capability pillars</div>
              </div>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-extrabold tracking-tight">Portfolio Backup &amp; Preview</h3>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            Export a full JSON snapshot of your portfolio configuration, reels, projects, and custom sections or restore from a saved backup.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export JSON Backup</span>
            </button>

            <button
              type="button"
              disabled={importing}
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{importing ? 'Restoring…' : 'Restore JSON'}</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportBackup}
              className="sr-only"
            />

            <button
              type="button"
              onClick={onViewLiveSite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
              style={{ backgroundColor: 'var(--obsidian)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Live Portfolio</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
