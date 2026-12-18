import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  FolderOpen,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { compressImageFileToDataUrl } from '../../utils/cmsUtils';
import { clampComparisonPercent, stepComparisonPercent } from '../../utils/portfolioLogic';
import { ResilientImage } from '../BentoPrimitives';

interface UnsavedChangesBannerProps {
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}

export function UnsavedChangesBanner({
  isDirty,
  isSaving,
  onSave,
  onDiscard,
}: UnsavedChangesBannerProps) {
  if (!isDirty) return null;

  return (
    <div
      role="region"
      aria-label="Unsaved site configuration changes"
      className="rounded-2xl px-4 py-3 border border-[var(--apricot)]/60 bg-[var(--apricot)]/18 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 text-xs font-bold text-[var(--ink)]">
        <AlertTriangle className="w-4 h-4 text-[#B77200] dark:text-[#FFC966] shrink-0" aria-hidden="true" />
        <span>You have unsaved changes in Site &amp; Theme settings.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onDiscard}
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)] text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Discard</span>
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
          style={{ backgroundColor: 'var(--obsidian)' }}
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{isSaving ? 'Saving...' : 'Save Changes Live'}</span>
        </button>
      </div>
    </div>
  );
}

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Delete',
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-6 shadow-2xl space-y-4 text-[var(--ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              danger ? 'bg-[#E5484D]/15 text-[#E5484D]' : 'bg-[var(--periwinkle)]/18 text-[var(--periwinkle)]'
            }`}
          >
            {danger ? (
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1">
            <h3 id="confirm-modal-title" className="text-base font-extrabold tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{description}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] text-[var(--ink)] text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60 ${
              danger ? 'bg-[#E5484D] hover:bg-[#d1383d] text-white' : 'bg-[var(--periwinkle)] text-white'
            }`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ThemeAwareImageFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  helperText?: string;
  previewAspectClass?: string;
  onDimensionsLoaded?: (dims: { width: number; height: number }) => void;
  onOpenMediaPicker?: () => void;
  onError?: (message: string) => void;
}

export function ThemeAwareImageField({
  label,
  value,
  onChange,
  placeholder = 'https://... or /assets/images/...',
  helperText,
  previewAspectClass = 'aspect-[16/10]',
  onDimensionsLoaded,
  onOpenMediaPicker,
  onError,
}: ThemeAwareImageFieldProps) {
  const inputId = useId();
  const fileId = useId();
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const encoded = await compressImageFileToDataUrl(file);
      onChange(encoded);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Unable to process selected image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-bold text-[var(--ink)]">
          {label}
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenMediaPicker && (
            <button
              type="button"
              onClick={onOpenMediaPicker}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--ink)] cursor-pointer"
            >
              <FolderOpen className="w-3 h-3" aria-hidden="true" />
              <span>Media Library</span>
            </button>
          )}
          <label
            htmlFor={fileId}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--periwinkle)]/15 hover:bg-[var(--periwinkle)]/25 text-[var(--periwinkle)] text-[11px] font-bold cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{uploading ? 'Processing…' : 'Upload Image'}</span>
          </label>
          <input
            id={fileId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileChange}
            className="sr-only"
          />
        </div>
      </div>

      <input
        id={inputId}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] focus:border-[var(--periwinkle)] text-xs text-[var(--ink)] outline-none"
      />

      {helperText && <p className="text-[11px] text-[var(--ink-muted)]">{helperText}</p>}

      {value ? (
        <div
          className={`relative rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-subtle)] ${previewAspectClass} max-w-xs`}
        >
          <ResilientImage
            src={value}
            alt={label}
            className="w-full h-full object-cover"
            fallbackTitle={label}
            onDimensionsLoaded={onDimensionsLoaded}
          />
        </div>
      ) : (
        <div
          className={`rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-elevated)]/60 ${previewAspectClass} max-w-xs flex flex-col items-center justify-center gap-1.5 text-[var(--ink-muted)] text-[11px]`}
        >
          <ImagePlus className="w-5 h-5" aria-hidden="true" />
          <span>No image selected</span>
        </div>
      )}
    </div>
  );
}

interface AdminBeforeAfterPreviewProps {
  beforeUrl?: string;
  afterUrl: string;
  title: string;
}

export function AdminBeforeAfterPreview({
  beforeUrl,
  afterUrl,
  title,
}: AdminBeforeAfterPreviewProps) {
  const [splitPercent, setSplitPercent] = useState(50);

  if (!afterUrl) return null;

  const hasCustomBefore = Boolean(beforeUrl && beforeUrl.trim().length > 0);
  const beforeSrc = hasCustomBefore ? beforeUrl! : afterUrl;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-bold text-[var(--ink-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--periwinkle)]" aria-hidden="true" />
          <span>Before / After Comparison Preview</span>
        </span>
        <span className="font-mono">{splitPercent}%</span>
      </div>

      <div
        tabIndex={0}
        role="slider"
        aria-label={`Before and after comparison for ${title}`}
        aria-valuemin={5}
        aria-valuemax={95}
        aria-valuenow={splitPercent}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setSplitPercent((prev) => stepComparisonPercent(prev, -5));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setSplitPercent((prev) => stepComparisonPercent(prev, 5));
          }
        }}
        className="relative aspect-[4/3] max-w-sm rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#141417] select-none cursor-ew-resize"
        onMouseMove={(e) => {
          if (e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          setSplitPercent(clampComparisonPercent(pct));
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          setSplitPercent(clampComparisonPercent(pct));
        }}
      >
        <ResilientImage
          src={afterUrl}
          alt={`${title} retouched after`}
          className="w-full h-full object-cover"
          fallbackTitle={title}
        />

        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
        >
          <ResilientImage
            src={beforeSrc}
            alt={`${title} original before`}
            className="w-full h-full object-cover"
            style={
              hasCustomBefore
                ? undefined
                : { filter: 'saturate(0.45) contrast(0.84) brightness(0.92)' }
            }
            fallbackTitle={`${title} (Before)`}
          />
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 bg-white shadow-md pointer-events-none"
          style={{ left: `${splitPercent}%` }}
        />

        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold">
          BEFORE
        </span>
        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-white/85 text-[#111111] text-[10px] font-bold">
          AFTER
        </span>
      </div>

      <input
        type="range"
        min={5}
        max={95}
        value={splitPercent}
        onChange={(e) => setSplitPercent(clampComparisonPercent(Number(e.target.value)))}
        aria-label="Adjust before and after preview slider"
        className="w-full max-w-sm accent-[#8A85E8] h-1.5 cursor-pointer"
      />
    </div>
  );
}
