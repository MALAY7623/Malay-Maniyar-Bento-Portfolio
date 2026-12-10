import React, { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { Maximize2, Minimize2, MoveHorizontal, Upload } from 'lucide-react';
import { DESIGN_CATEGORIES } from '../data/portfolioData';
import type {
  DesignCategory,
  DesignProject,
  RetouchingConfig,
  SectionCopyConfig,
} from '../types/portfolio';
import {
  clampComparisonPercent,
  filterDesignProjects,
  stepComparisonPercent,
} from '../utils/portfolioLogic';
import { compressImageFileToDataUrl } from '../utils/cmsUtils';
import {
  EDITORIAL_EASE,
  REVEAL_VIEWPORT,
  SCROLL_PARALLAX_SPRING,
  SMOOTH_SPRING,
  SNAPPY_SPRING,
} from '../utils/motionConfig';
import {
  CornerBracket,
  ResilientImage,
  SectionParallaxTilt,
  TiltBentoCard,
} from './BentoPrimitives';

interface DesignWorkSectionProps {
  projects: DesignProject[];
  categories?: string[];
  sectionCopy: SectionCopyConfig;
  retouching: RetouchingConfig;
  activeCategory: DesignCategory;
  onSelectCategory: (category: DesignCategory) => void;
  onSelectProject: (project: DesignProject) => void;
  isAdmin?: boolean;
  onUpdateRetouchingImages?: (patch: { beforeImageUrl?: string; imageUrl?: string }) => Promise<void> | void;
}

/**
 * Interactive Before / After Photo Retouching & Color-Grading Comparison Card.
 * Supports uploading separate Before and After images at original resolution.
 */
function BeforeAfterSliderCard({
  retouching,
  isAdmin = false,
  onUpdateRetouchingImages,
}: {
  retouching: RetouchingConfig;
  isAdmin?: boolean;
  onUpdateRetouchingImages?: (patch: { beforeImageUrl?: string; imageUrl?: string }) => Promise<void> | void;
}) {
  const [splitPercent, setSplitPercent] = useState(52);
  const [isDragging, setIsDragging] = useState(false);
  const [fitOriginal, setFitOriginal] = useState(true);
  const [uploadingSlot, setUploadingSlot] = useState<'before' | 'after' | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);

  const hasCustomBefore = Boolean(retouching.beforeImageUrl && retouching.beforeImageUrl.trim());
  const beforeSrc = hasCustomBefore ? retouching.beforeImageUrl! : retouching.imageUrl;

  const updateFromClientX = (clientX: number) => {
    if (!frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const rawPercent = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(clampComparisonPercent(rawPercent));
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    updateFromClientX(event.clientX);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientX(event.clientX);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitPercent((prev) => stepComparisonPercent(prev, -5));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitPercent((prev) => stepComparisonPercent(prev, 5));
    }
  };

  const handleUploadImage = async (
    slot: 'before' | 'after',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !onUpdateRetouchingImages) return;
    setUploadingSlot(slot);
    setUploadStatus(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 3840, 0.92);
      if (slot === 'before') {
        await onUpdateRetouchingImages({ beforeImageUrl: dataUrl });
        setUploadStatus('Before image updated live.');
      } else {
        await onUpdateRetouchingImages({ imageUrl: dataUrl });
        setUploadStatus('After image updated live.');
      }
      window.setTimeout(() => setUploadStatus(null), 3200);
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : 'Could not update image.');
    } finally {
      setUploadingSlot(null);
      e.target.value = '';
    }
  };

  return (
    <TiltBentoCard maxTilt={2.5}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={REVEAL_VIEWPORT}
        transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
        className="rounded-[26px] border overflow-hidden shadow-[0_8px_24px_rgba(17,17,17,0.04)] dark:shadow-[0_12px_34px_rgba(0,0,0,0.4)] theme-surface"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Interactive Comparison Viewport (7 cols) */}
          <div
            ref={frameRef}
            role="slider"
            tabIndex={0}
            aria-label="Before and after retouching comparison slider"
            aria-valuemin={5}
            aria-valuemax={95}
            aria-valuenow={splitPercent}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown}
            data-cursor="drag"
            data-cursor-label="Drag"
            data-cursor-tone="apricot"
            className={`lg:col-span-7 relative ${
              fitOriginal ? '' : 'aspect-[4/3] lg:aspect-auto lg:min-h-[390px]'
            } overflow-hidden cursor-ew-resize select-none touch-none focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--periwinkle)] flex items-center justify-center`}
            style={{ backgroundColor: 'var(--obsidian)' }}
          >
            {/* AFTER Layer (Full Retouched & Color Graded) */}
            <ResilientImage
              src={retouching.imageUrl}
              alt="Retouched and color-graded editorial portrait (After)"
              className={
                fitOriginal
                  ? 'w-full h-auto block'
                  : 'absolute inset-0 w-full h-full object-cover'
              }
              fallbackTitle="Retouched Portrait (After)"
              fallbackAccent="#FFC966"
            />

            {/* BEFORE Layer (Clipped to left side — either distinct Before image or ungraded raw fallback) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 overflow-hidden flex items-center justify-center"
              style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
            >
              <ResilientImage
                src={beforeSrc}
                alt="Unretouched flat RAW portrait (Before)"
                className={`w-full h-full ${fitOriginal ? 'object-contain' : 'object-cover'}`}
                style={
                  hasCustomBefore
                    ? undefined
                    : {
                        filter:
                          'saturate(0.48) contrast(0.84) brightness(0.92) hue-rotate(-8deg)',
                      }
                }
                fallbackTitle="RAW Portrait (Before)"
                fallbackAccent="#4A4A4E"
              />
            </div>

            {/* Crisp Before / After Scrim Labels */}
            <div
              aria-hidden="true"
              className="absolute top-4 left-4 px-2.5 py-1 rounded-md bg-black/72 text-[11px] font-semibold text-white tracking-wide"
            >
              {hasCustomBefore ? 'Before · Original' : 'Before · Raw Flat'}
            </div>
            <div
              aria-hidden="true"
              className="absolute top-4 right-4 px-2.5 py-1 rounded-md text-[11px] font-bold text-[#111111] tracking-wide"
              style={{ backgroundColor: 'var(--apricot)' }}
            >
              After · Retouched
            </div>

            {/* Vertical Split Divider & Tactile Handle */}
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_16px_rgba(0,0,0,0.65)] pointer-events-none"
              style={{ left: `${splitPercent}%`, transform: 'translateX(-50%)' }}
            >
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-[#111111] shadow-[0_6px_20px_rgba(0,0,0,0.35)] flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Editorial Breakdown Side Panel (5 cols) */}
          <div
            data-cursor="bento"
            data-cursor-tone="neutral"
            className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 theme-surface"
            style={{ backgroundColor: 'var(--surface-card)' }}
          >
            <div className="space-y-3">
              <div
                className="flex items-center justify-between text-xs"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span>Interactive Retouching Study</span>
                <span
                  className="font-mono tabular-nums font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  {splitPercent}% / {100 - splitPercent}%
                </span>
              </div>
              <h3
                className="text-2xl font-extrabold tracking-[-0.03em] leading-tight"
                style={{ color: 'var(--ink)' }}
              >
                {retouching.title}
              </h3>
              <p
                className="text-sm leading-relaxed"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {retouching.subtitle}
              </p>

              {/* Admin-only Quick Before & After Image Update Controls directly on the card */}
              {isAdmin && onUpdateRetouchingImages && (
                <div
                  className="pt-3 mt-2 border-t space-y-2"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <p className="text-[11px] font-bold" style={{ color: 'var(--ink)' }}>
                    Update Before &amp; After Comparison Images
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={beforeInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage('before', e)}
                      className="sr-only"
                    />
                    <input
                      ref={afterInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage('after', e)}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploadingSlot !== null}
                      onClick={() => beforeInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] hover:opacity-90 border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--ink)] cursor-pointer"
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {uploadingSlot === 'before' ? 'Uploading...' : 'Update Before Image'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingSlot !== null}
                      onClick={() => afterInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--periwinkle)] hover:opacity-90 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {uploadingSlot === 'after' ? 'Uploading...' : 'Update After Image'}
                      </span>
                    </button>
                  </div>
                  {uploadStatus && (
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--periwinkle)' }}>
                      {uploadStatus}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div
              className="space-y-4 pt-4 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                  Workflow:
                </span>
                <span>{retouching.workflowSummary}</span>
              </div>
              <div
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span>Tools: {retouching.toolsSummary}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setFitOriginal((prev) => !prev)}
                    className="inline-flex items-center gap-1 font-semibold hover:text-[var(--ink)] transition-colors duration-200 cursor-pointer"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {fitOriginal ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Fill Frame</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Original Uncropped</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitPercent(50)}
                    className="font-semibold hover:text-[var(--ink)] transition-colors duration-200 cursor-pointer"
                    style={{ color: 'var(--periwinkle)' }}
                  >
                    Reset 50/50
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </TiltBentoCard>
  );
}

export function DesignWorkSection({
  projects,
  categories,
  sectionCopy,
  retouching,
  activeCategory,
  onSelectCategory,
  onSelectProject,
  isAdmin = false,
  onUpdateRetouchingImages,
}: DesignWorkSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [imageFitMode, setImageFitMode] = useState<'original' | 'cover'>('original');

  const filterCategories = React.useMemo(() => {
    const base =
      Array.isArray(categories) && categories.length > 0
        ? categories.filter((c) => c && c !== 'All Projects')
        : DESIGN_CATEGORIES.filter((c) => c !== 'All Projects');
    return ['All Projects', ...base];
  }, [categories]);

  const effectiveCategory = filterCategories.includes(activeCategory)
    ? activeCategory
    : 'All Projects';

  const filteredProjects = filterDesignProjects(projects, effectiveCategory);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const smoothScrollProgress = useSpring(scrollYProgress, SCROLL_PARALLAX_SPRING);

  // Silky vertical parallax difference between left and right masonry columns
  const columnOddY = useTransform(smoothScrollProgress, [0, 1], [16, -18]);
  const columnEvenY = useTransform(smoothScrollProgress, [0, 1], [-12, 18]);

  const leftColumn = filteredProjects.filter((_, idx) => idx % 2 === 0);
  const rightColumn = filteredProjects.filter((_, idx) => idx % 2 === 1);

  const renderProjectCard = (project: DesignProject, idx: number) => {
    const hasBeforeAfter = Boolean(project.beforeImageUrl && project.beforeImageUrl.trim());
    return (
      <motion.div
        key={project.id}
        layout="position"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={REVEAL_VIEWPORT}
        transition={{
          layout: SMOOTH_SPRING,
          opacity: { duration: 0.55, delay: Math.min(idx * 0.05, 0.2), ease: EDITORIAL_EASE },
          y: { duration: 0.55, delay: Math.min(idx * 0.05, 0.2), ease: EDITORIAL_EASE },
        }}
      >
        <TiltBentoCard maxTilt={3.5}>
          <button
            type="button"
            onClick={() => onSelectProject(project)}
            data-cursor="action"
            data-cursor-label={hasBeforeAfter ? 'Compare' : 'Inspect'}
            data-cursor-tone="neutral"
            aria-label={`Inspect ${project.title} in lightbox`}
            className="group block w-full text-left rounded-[24px] border overflow-hidden shadow-[0_8px_24px_rgba(17,17,17,0.04)] hover:shadow-[0_14px_34px_rgba(17,17,17,0.1)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] dark:hover:shadow-[0_16px_40px_rgba(0,0,0,0.55)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)] theme-surface"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div
              className={`relative w-full ${
                imageFitMode === 'original' ? '' : project.aspectClass
              } overflow-hidden`}
              style={{ backgroundColor: 'var(--surface-elevated)' }}
            >
              <ResilientImage
                src={project.imageUrl}
                alt={`${project.title} — ${project.subtitle}`}
                className={
                  imageFitMode === 'original'
                    ? 'w-full h-auto block transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]'
                    : 'w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]'
                }
                fallbackTitle={project.title}
                fallbackAccent={project.palette[0]?.hex || '#8A85E8'}
                blurPlaceholder
                placeholderColor={project.palette[0]?.hex || '#8A85E8'}
              />
              {hasBeforeAfter && (
                <div
                  aria-hidden="true"
                  className="absolute top-3.5 left-3.5 px-2.5 py-1 rounded-md bg-black/75 text-white text-[11px] font-semibold tracking-wide flex items-center gap-1.5 z-20"
                >
                  <MoveHorizontal className="w-3.5 h-3.5 text-[var(--apricot)]" />
                  <span>Before / After</span>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/92 dark:bg-[#121214]/92 text-[#111111] dark:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 shadow-sm z-20"
              >
                <CornerBracket size={14} strokeWidth={2.2} />
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {/* Unboxed clean inline metadata */}
              <div
                className="flex items-center gap-2 text-xs"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span>{project.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{project.year}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{project.client}</span>
                {hasBeforeAfter && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={{ color: 'var(--periwinkle)' }}>Before &amp; After</span>
                  </>
                )}
              </div>

              <div className="flex items-start justify-between gap-3 mt-1.5">
                <div>
                  <h3
                    className="text-lg sm:text-xl font-bold tracking-[-0.02em] leading-snug"
                    style={{ color: 'var(--ink)' }}
                  >
                    {project.title}
                  </h3>
                  <p
                    className="text-sm mt-1 leading-relaxed"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {project.subtitle}
                  </p>
                </div>
                <CornerBracket
                  className="text-[var(--ink)]/55 group-hover:text-[var(--ink)] mt-1"
                  size={16}
                />
              </div>
            </div>
          </button>
        </TiltBentoCard>
      </motion.div>
    );
  };

  return (
    <section
      id="design-work"
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="design-work-heading"
      className="scroll-mt-16 lg:scroll-mt-6 py-10 sm:py-14 outline-none theme-surface"
    >
      <SectionParallaxTilt maxTilt={1.1} maxShift={4}>
        {/* Header + Interactive Category Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8 sm:mb-10">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-semibold tracking-[0.02em]" style={{ color: 'var(--periwinkle)' }}>
              {sectionCopy.designEyebrow}
            </p>
            <h2
              id="design-work-heading"
              data-gsap="section-heading"
              className="text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] [text-wrap:balance]"
              style={{ color: 'var(--ink)' }}
            >
              {sectionCopy.designHeading}
            </h2>
            <p
              className="text-sm sm:text-[15px] leading-relaxed"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {sectionCopy.designDescription}
            </p>
          </div>

          {/* Interactive Filter Controls with smooth sliding layoutId pill */}
          <div
            role="tablist"
            aria-label="Filter design work by category"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl self-start lg:self-end theme-surface"
            style={{ backgroundColor: 'var(--surface-elevated)' }}
          >
            {filterCategories.map((category) => {
              const isActive = effectiveCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectCategory(category)}
                  className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--periwinkle)] ${
                    isActive
                      ? 'text-[var(--workspace-bg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="design-category-pill"
                      transition={SNAPPY_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl shadow-sm"
                      style={{ backgroundColor: 'var(--ink)' }}
                    />
                  )}
                  <span className="relative z-10">{category}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter Result Count Line + Original Resolution / Framed Fit Switch */}
        <div
          className="mb-6 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ color: 'var(--ink-muted)' }}
        >
          <span data-testid="design-work-count" className="font-mono tabular-nums">
            Showing {filteredProjects.length} {filteredProjects.length === 1 ? 'project' : 'projects'} · {effectiveCategory}
          </span>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl"
            style={{ backgroundColor: 'var(--surface-elevated)' }}
          >
            <button
              type="button"
              onClick={() => setImageFitMode('original')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                imageFitMode === 'original'
                  ? 'bg-[var(--ink)] text-[var(--workspace-bg)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              Original Resolution (Uncropped)
            </button>
            <button
              type="button"
              onClick={() => setImageFitMode('cover')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                imageFitMode === 'cover'
                  ? 'bg-[var(--ink)] text-[var(--workspace-bg)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              Uniform Frame
            </button>
          </div>
        </div>

        {/* 2-Column Offset Parallax Masonry Grid */}
        {filteredProjects.length === 0 ? (
          <div
            className="rounded-[24px] border p-12 text-center theme-surface"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
              No artworks match this filter yet.
            </p>
            <button
              type="button"
              onClick={() => onSelectCategory('All Projects')}
              className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--ink)',
                color: 'var(--workspace-bg)',
              }}
            >
              Show All Projects
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 items-start">
            <motion.div
              style={prefersReducedMotion ? undefined : { y: columnOddY }}
              className="flex flex-col gap-5 lg:gap-6"
            >
              {leftColumn.map((project, idx) => renderProjectCard(project, idx))}
            </motion.div>

            <motion.div
              style={prefersReducedMotion ? undefined : { y: columnEvenY }}
              className="flex flex-col gap-5 lg:gap-6 md:pt-8"
            >
              {rightColumn.map((project, idx) => renderProjectCard(project, idx + 1))}
            </motion.div>
          </div>
        )}

        {/* Featured Interactive Before / After Retouching & Color Grading Card */}
        <div className="mt-10 sm:mt-14">
          <BeforeAfterSliderCard
            retouching={retouching}
            isAdmin={isAdmin}
            onUpdateRetouchingImages={onUpdateRetouchingImages}
          />
        </div>
      </SectionParallaxTilt>
    </section>
  );
}
