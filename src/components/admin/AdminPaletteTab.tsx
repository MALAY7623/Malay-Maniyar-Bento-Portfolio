import React from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { DEFAULT_THEME_PALETTE } from '../../data/portfolioData';
import type { SiteConfig, ThemePalette } from '../../types/portfolio';
import { isValidHexColor } from '../../utils/cmsUtils';

interface AdminPaletteTabProps {
  draftConfig: SiteConfig;
  saving: boolean;
  onUpdatePalette: (nextTheme: ThemePalette) => void;
  onSaveConfig: () => Promise<void>;
}

const PALETTE_FIELDS: { key: keyof ThemePalette; label: string; hint: string }[] = [
  { key: 'primaryAccent', label: 'Primary Accent (Periwinkle)', hint: 'Buttons, active states & name card' },
  { key: 'secondaryAccent', label: 'Secondary Accent (Mint)', hint: 'Capabilities, dividers & status pills' },
  { key: 'highlightAccent', label: 'Highlight Accent (Apricot)', hint: 'Callouts, CTAs & featured highlights' },
  { key: 'lilacBackdrop', label: 'Portrait Backdrop (Lilac)', hint: 'Circular frame backdrop around portrait' },
  { key: 'canvasBg', label: 'Outer Canvas Background', hint: 'Outer viewport studio backdrop' },
  { key: 'workspaceBg', label: 'Workspace Container Background', hint: 'Main rounded bento surface' },
  { key: 'darkSurface', label: 'Dark Card Surface', hint: 'Editorial dark cards' },
  { key: 'obsidianSurface', label: 'Obsidian Surface', hint: 'Header & primary dark CTAs' },
];

export function AdminPaletteTab({
  draftConfig,
  saving,
  onUpdatePalette,
  onSaveConfig,
}: AdminPaletteTabProps) {
  const theme = draftConfig.theme;

  const updateKey = (key: keyof ThemePalette, value: string) => {
    onUpdatePalette({ ...theme, [key]: value });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Live Theme &amp; Color System</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Adjust brand colors cleanly with instant preview, then save live to Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdatePalette({ ...DEFAULT_THEME_PALETTE })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSaveConfig}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--obsidian)' }}
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{saving ? 'Saving…' : 'Save Theme'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PALETTE_FIELDS.map((field) => {
          const val = theme[field.key];
          const colorPickerVal = isValidHexColor(val) ? val : '#8A85E8';
          return (
            <div
              key={field.key}
              className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold">{field.label}</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{field.hint}</div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="color"
                  value={colorPickerVal}
                  aria-label={`${field.label} color picker`}
                  onChange={(e) => updateKey(field.key, e.target.value.toUpperCase())}
                  className="w-10 h-10 rounded-xl border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={val}
                  aria-label={`${field.label} hex code`}
                  onChange={(e) => updateKey(field.key, e.target.value)}
                  className="w-24 px-2.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] font-mono text-xs uppercase outline-none"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
