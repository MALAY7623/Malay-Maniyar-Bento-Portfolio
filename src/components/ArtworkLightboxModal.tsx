import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  Send,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DesignCategory, DesignProject } from '../types/portfolio';
import {
  clampComparisonPercent,
  hasCompleteBeforeAfterPair,
  isEditorialRetouchCategory,
  stepComparisonPercent,
} from '../utils/portfolioLogic';
import { compressImageFileToDataUrl } from '../utils/cmsUtils';
import { EDITORIAL_EASE, SMOOTH_SPRING } from '../utils/motionConfig';
import { resolveImageCandidates } from '../utils/imageUrl';
import { ResilientImage } from './BentoPrimitives';

interface ArtworkLightboxModalProps {
  project: DesignProject | null;
  activeCategory?: DesignCategory;
  isAdmin?: boolean;
  onUpdateProject?: (updated: DesignProject) => Promise<void> | void;
  onClose: () => void;
  onStartProject: () => void;
}

function isBuiltInRawSamplePlate(beforeUrl: string, afterUrl: string): boolean {
  const trimmedBefore = beforeUrl.trim();
  return trimmedBefore.endsWith('_before.jpg') || trimmedBefore === afterUrl.trim();
}

export function ArtworkLightboxModal({
  project,
  activeCategory = 'All Projects',
  isAdmin = false,
  onUpdateProject,
  onClose,
  onStartProject,
}: ArtworkLightboxModalProps) {
  const [viewMode, setViewMode] = useState<'after' | 'before' | 'compare' | 'original-pixels'>(
    'after',
  );
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [panOrigin, setPanOrigin] = useState({ x: 50, y: 50 });
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [nativeDims, setNativeDims] = useState<{ width: number; height: number } | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<'before' | 'after' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const compareFrameRef = useRef<HTMLDivElement>(null);
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);

  const isEditorialProject = Boolean(project && isEditorialRetouchCategory(project.category));
  const isEditorialContext = isEditorialRetouchCategory(activeCategory);
  const hasBeforePair = hasCompleteBeforeAfterPair(project);
  // Strict separation: comparison slider only activates when viewing within 'Editorial & retouch'
  const allowComparisonMode = isEditorialContext && isEditorialProject && hasBeforePair;

  const allProjectImages = React.useMemo(() => {
    if (!project) return [];
    const extras = Array.isArray(project.galleryImages)
      ? project.galleryImages.filter((u) => typeof u === 'string' && u.trim().length > 0)
      : [];
    return [project.imageUrl, ...extras];
  }, [project]);

  const currentDisplayImage =
    allProjectImages[activeGalleryIdx] || project?.imageUrl || '';
  const resolvedDisplayImage =
    resolveImageCandidates(currentDisplayImage)[0] || currentDisplayImage;

  useEffect(() => {
    if (!project) return;
    setIsZoomed(false);
    setPanOrigin({ x: 50, y: 50 });
    setCopiedHex(null);
    setNativeDims(null);
    setSplitPercent(50);
    setActiveGalleryIdx(0);
    const shouldCompare =
      isEditorialRetouchCategory(activeCategory) &&
      isEditorialRetouchCategory(project.category) &&
      hasCompleteBeforeAfterPair(project);
    setViewMode(shouldCompare ? 'compare' : 'after');
  }, [project?.id, project?.beforeImageUrl, project?.category, activeCategory]);

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [project, onClose]);

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed || viewMode === 'compare' || viewMode === 'original-pixels') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
    setPanOrigin({ x, y });
  };

  const updateCompareFromClientX = (clientX: number) => {
    if (!compareFrameRef.current) return;
    const rect = compareFrameRef.current.getBoundingClientRect();
    const rawPercent = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(clampComparisonPercent(rawPercent));
  };

  const handleSliderPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingSlider(true);
    updateCompareFromClientX(event.clientX);
  };

  const handleSliderPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSlider) return;
    updateCompareFromClientX(event.clientX);
  };

  const handleSliderPointerUp = () => {
    setIsDraggingSlider(false);
  };

  const handleSliderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitPercent((prev) => stepComparisonPercent(prev, -5));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitPercent((prev) => stepComparisonPercent(prev, 5));
    }
  };

  const handleCopySwatch = (hex: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(hex).catch(() => {});
    }
    setCopiedHex(hex);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hex ? null : prev));
    }, 1600);
  };

  const handleQuickImageUpdate = async (
    slot: 'before' | 'after',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !project || !onUpdateProject) return;
    setUploadingSlot(slot);
    setStatusMessage(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 3840, 0.92);
      const updated: DesignProject =
        slot === 'before'
          ? { ...project, beforeImageUrl: dataUrl }
          : { ...project, imageUrl: dataUrl };
      await onUpdateProject(updated);
      if (slot === 'before') {
        if (isEditorialContext && isEditorialProject) {
          setViewMode('compare');
        }
        setStatusMessage('Original (Before) image updated.');
      } else {
        setStatusMessage('Retouched (After) image updated at original resolution.');
      }
      window.setTimeout(() => setStatusMessage(null), 3200);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to update image.');
    } finally {
      setUploadingSlot(null);
      e.target.value = '';
    }
  };

  return (
    <AnimatePresence>
      {project && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="artwork-lightbox-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={SMOOTH_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-6xl rounded-[28px] bg-[var(--workspace-bg)] text-[var(--ink)] border border-[var(--border-subtle)] overflow-hidden shadow-2xl my-auto theme-surface"
          >
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                  <span>{project.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{project.client}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{project.year}</span>
                  {nativeDims && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[var(--periwinkle)]">
                        {nativeDims.width} × {nativeDims.height} px
                      </span>
                    </>
                  )}
                </div>
                <h2
                  id="artwork-lightbox-title"
                  className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink)] truncate mt-0.5"
                >
                  {project.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Before / After Mode Switcher ONLY when in Editorial & retouch with a complete pair */}
                {allowComparisonMode && (
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setViewMode('compare')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        viewMode === 'compare'
                          ? 'bg-[var(--ink)] text-[var(--workspace-bg)]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Before / After Split
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('before')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        viewMode === 'before'
                          ? 'bg-[var(--ink)] text-[var(--workspace-bg)]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Before
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('after')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        viewMode === 'after'
                          ? 'bg-[var(--ink)] text-[var(--workspace-bg)]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      After
                    </button>
                  </div>
                )}

                {/* 1:1 Original Native Pixel Resolution Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setViewMode((prev) =>
                      prev === 'original-pixels'
                        ? allowComparisonMode
                          ? 'compare'
                          : 'after'
                        : 'original-pixels',
                    )
                  }
                  aria-pressed={viewMode === 'original-pixels'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-elevated)] hover:opacity-85 text-xs font-semibold text-[var(--ink)] border border-[var(--border-subtle)] transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  {viewMode === 'original-pixels' ? (
                    <>
                      <Minimize2 className="w-4 h-4" aria-hidden="true" />
                      <span>Fit Screen</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-4 h-4" aria-hidden="true" />
                      <span>1:1 Original Pixels</span>
                    </>
                  )}
                </button>

                {viewMode !== 'compare' && viewMode !== 'original-pixels' && (
                  <button
                    type="button"
                    onClick={() => setIsZoomed((prev) => !prev)}
                    aria-label={isZoomed ? 'Zoom out artwork' : 'Zoom in artwork'}
                    aria-pressed={isZoomed}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-elevated)] hover:opacity-85 text-xs font-semibold text-[var(--ink)] border border-[var(--border-subtle)] transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isZoomed ? (
                      <>
                        <ZoomOut className="w-4 h-4" aria-hidden="true" />
                        <span>1× Fit</span>
                      </>
                    ) : (
                      <>
                        <ZoomIn className="w-4 h-4" aria-hidden="true" />
                        <span>Zoom 1.75×</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close artwork lightbox"
                  className="w-10 h-10 rounded-full bg-[var(--ink)] hover:opacity-85 text-[var(--workspace-bg)] flex items-center justify-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Body Split: High-Res Zoomable / Before-After Artwork + Palette, Tools & Rationale */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Artwork Canvas */}
              {viewMode === 'compare' && allowComparisonMode ? (
                <div
                  ref={compareFrameRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Before and after project comparison slider"
                  aria-valuemin={5}
                  aria-valuemax={95}
                  aria-valuenow={splitPercent}
                  onPointerDown={handleSliderPointerDown}
                  onPointerMove={handleSliderPointerMove}
                  onPointerUp={handleSliderPointerUp}
                  onPointerCancel={handleSliderPointerUp}
                  onKeyDown={handleSliderKeyDown}
                  className="lg:col-span-7 bg-[#0E0E11] relative min-h-[340px] sm:min-h-[480px] flex items-center justify-center overflow-hidden cursor-ew-resize select-none touch-none"
                >
                  {/* AFTER Image (Base Layer) */}
                  <ResilientImage
                    src={project.imageUrl}
                    alt={`${project.title} — After`}
                    className="w-full h-full max-h-[72vh] object-contain"
                    fallbackTitle={project.title}
                    fallbackAccent={project.palette[0]?.hex || '#8A85E8'}
                    onDimensionsLoaded={setNativeDims}
                  />

                  {/* BEFORE Image (Clipped to left side) */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  >
                    <ResilientImage
                      src={project.beforeImageUrl!}
                      alt={`${project.title} — Before`}
                      className="w-full h-full max-h-[72vh] object-contain"
                      style={
                        isBuiltInRawSamplePlate(project.beforeImageUrl!, project.imageUrl)
                          ? {
                              filter:
                                'saturate(0.35) contrast(0.83) brightness(0.94) hue-rotate(-6deg)',
                            }
                          : undefined
                      }
                      fallbackTitle={`${project.title} (Before)`}
                      fallbackAccent="#4A4A4E"
                    />
                  </div>

                  {/* Minimal Before and After Labels */}
                  <div
                    aria-hidden="true"
                    className="absolute top-4 left-4 px-2.5 py-1 rounded-md bg-black/75 text-[11px] font-semibold text-white tracking-wide"
                  >
                    Before
                  </div>
                  <div
                    aria-hidden="true"
                    className="absolute top-4 right-4 px-2.5 py-1 rounded-md text-[11px] font-bold text-[#111111] tracking-wide"
                    style={{ backgroundColor: 'var(--apricot)' }}
                  >
                    After
                  </div>

                  {/* Handle */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_16px_rgba(0,0,0,0.7)] pointer-events-none"
                    style={{ left: `${splitPercent}%`, transform: 'translateX(-50%)' }}
                  >
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-[#111111] shadow-lg flex items-center justify-center">
                      <MoveHorizontal className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              ) : viewMode === 'original-pixels' ? (
                <div className="lg:col-span-7 bg-[#0E0E11] relative max-h-[74vh] overflow-auto p-4 flex items-start justify-start">
                  <img
                    src={resolvedDisplayImage}
                    alt={`${project.title} 1:1 original pixel resolution`}
                    onLoad={(e) =>
                      setNativeDims({
                        width: e.currentTarget.naturalWidth,
                        height: e.currentTarget.naturalHeight,
                      })
                    }
                    className="max-w-none h-auto block"
                  />
                </div>
              ) : (
                <div className="lg:col-span-7 bg-[#0E0E11] flex flex-col justify-between">
                  <div
                    onMouseMove={handleMouseMove}
                    onClick={() => setIsZoomed((prev) => !prev)}
                    className={`relative min-h-[340px] sm:min-h-[480px] flex-1 flex items-center justify-center overflow-hidden ${
                      isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                    }`}
                  >
                    <div
                      className="w-full h-full flex items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                      style={{
                        transform: isZoomed ? 'scale(1.75)' : 'scale(1)',
                        transformOrigin: `${panOrigin.x}% ${panOrigin.y}%`,
                      }}
                    >
                      <ResilientImage
                        src={
                          viewMode === 'before' && allowComparisonMode
                            ? project.beforeImageUrl!
                            : currentDisplayImage
                        }
                        alt={`${project.title} high-resolution view`}
                        className="w-full h-full max-h-[70vh] object-contain"
                        style={
                          viewMode === 'before' &&
                          allowComparisonMode &&
                          isBuiltInRawSamplePlate(project.beforeImageUrl!, project.imageUrl)
                            ? {
                                filter:
                                  'saturate(0.35) contrast(0.83) brightness(0.94) hue-rotate(-6deg)',
                              }
                            : undefined
                        }
                        fallbackTitle={project.title}
                        fallbackAccent={project.palette[0]?.hex || '#8A85E8'}
                        onDimensionsLoaded={setNativeDims}
                      />
                    </div>
                  </div>

                  {/* Multi-Image Gallery Strip when project has additional galleryImages */}
                  {allProjectImages.length > 1 && (
                    <div className="px-4 py-3 border-t border-white/10 bg-black/50 flex items-center gap-2.5 overflow-x-auto">
                      {allProjectImages.map((imgUrl, idx) => {
                        const isSelected = activeGalleryIdx === idx;
                        return (
                          <button
                            key={`${imgUrl}-${idx}`}
                            type="button"
                            onClick={() => {
                              setActiveGalleryIdx(idx);
                              setIsZoomed(false);
                            }}
                            aria-label={`View project image ${idx + 1}`}
                            className={`relative w-14 h-11 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                              isSelected
                                ? 'border-[var(--periwinkle)] scale-105'
                                : 'border-white/20 opacity-70 hover:opacity-100'
                            }`}
                          >
                            <ResilientImage
                              src={imgUrl}
                              alt={`${project.title} plate ${idx + 1}`}
                              className="w-full h-full object-cover"
                              fallbackTitle={`${idx + 1}`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Editorial Specs Panel */}
              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-[var(--surface-card)]">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--periwinkle)] mb-2">
                      Design Rationale
                    </h3>
                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {project.rationale}
                    </p>
                  </div>

                  {/* Admin Quick Image Update Option inside Lightbox (shows Before/After only for Editorial & retouch projects) */}
                  {isAdmin && onUpdateProject && (
                    <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[var(--ink)]">
                          {isEditorialProject
                            ? 'Editorial Before & After Image Update'
                            : 'Artwork Image Update'}
                        </p>
                        {isEditorialProject && hasBeforePair && (
                          <button
                            type="button"
                            onClick={() => {
                              void onUpdateProject({ ...project, beforeImageUrl: '' });
                              setViewMode('after');
                              setStatusMessage('Before image removed.');
                            }}
                            className="text-[11px] font-semibold text-[#C52929] hover:underline cursor-pointer"
                          >
                            Remove Before
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isEditorialProject && (
                          <>
                            <input
                              ref={beforeInputRef}
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleQuickImageUpdate('before', e)}
                              className="sr-only"
                            />
                            <button
                              type="button"
                              disabled={uploadingSlot !== null}
                              onClick={() => beforeInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink)] hover:opacity-90 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {uploadingSlot === 'before'
                                  ? 'Uploading...'
                                  : hasBeforePair
                                    ? 'Update Before Photo'
                                    : 'Add Before Photo'}
                              </span>
                            </button>
                          </>
                        )}
                        <input
                          ref={afterInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleQuickImageUpdate('after', e)}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          disabled={uploadingSlot !== null}
                          onClick={() => afterInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--periwinkle)] text-xs font-bold text-white hover:opacity-90 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {uploadingSlot === 'after'
                              ? 'Uploading...'
                              : isEditorialProject
                                ? 'Update After Photo'
                                : 'Replace Artwork Photo'}
                          </span>
                        </button>
                      </div>
                      {statusMessage && (
                        <p className="text-[11px] font-semibold text-[var(--periwinkle)]">
                          {statusMessage}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Click-to-Copy Color Palette Swatches */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="text-xs font-semibold text-[var(--ink)]">Color Palette</h3>
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        Click swatch to copy hex
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {project.palette.map((swatch) => {
                        const isCopied = copiedHex === swatch.hex;
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => handleCopySwatch(swatch.hex)}
                            className="flex items-center gap-2.5 p-2 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-subtle)] text-left transition-colors cursor-pointer"
                            aria-label={`Copy color ${swatch.name} ${swatch.hex}`}
                          >
                            <span
                              className="w-8 h-8 rounded-lg shrink-0 border border-black/15 dark:border-white/15"
                              style={{ backgroundColor: swatch.hex }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--ink)] truncate">
                                {swatch.name}
                              </p>
                              <p className="font-mono text-[11px] text-[var(--ink-muted)] flex items-center gap-1">
                                {isCopied ? (
                                  <>
                                    <Check
                                      className="w-3 h-3 text-[var(--periwinkle)]"
                                      aria-hidden="true"
                                    />
                                    <span className="text-[var(--periwinkle)] font-semibold">
                                      Copied
                                    </span>
                                  </>
                                ) : (
                                  swatch.hex
                                )}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tools & Deliverables (Clean Unboxed Inline Metadata) */}
                  <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)] text-xs text-[var(--ink-muted)]">
                    <div>
                      <span className="font-semibold text-[var(--ink)]">Tools Used: </span>
                      <span>{project.tools.join(' · ')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-[var(--ink)]">Deliverables: </span>
                      <span>{project.deliverables}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartProject();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[var(--periwinkle)] hover:opacity-90 text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Request Similar Design</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl bg-[var(--surface-elevated)] hover:opacity-85 text-[var(--ink)] border border-[var(--border-subtle)] text-xs font-semibold transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
