import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Play, Volume2, VolumeX } from 'lucide-react';
import type { SectionCopyConfig, UgcReel } from '../types/portfolio';
import { formatDuration } from '../utils/portfolioLogic';
import { EDITORIAL_EASE, REVEAL_VIEWPORT } from '../utils/motionConfig';
import {
  computeScrollLeftToCenterCard,
  computeVideoCardFocusStyle,
  findCenteredVideoIndex,
} from '../utils/videoCarouselMath';
import {
  CornerBracket,
  ResilientImage,
  SectionParallaxTilt,
  TiltBentoCard,
} from './BentoPrimitives';

interface UgcReelsSectionProps {
  reels: UgcReel[];
  sectionCopy: SectionCopyConfig;
  onSelectReel: (reel: UgcReel) => void;
}

interface UgcReelCardProps {
  reel: UgcReel;
  index: number;
  isCentered: boolean;
  onSelect: (reel: UgcReel) => void;
  onCenterRequest: (index: number) => void;
  registerCardRef: (index: number, el: HTMLDivElement | null) => void;
  registerMediaParallaxRef: (index: number, el: HTMLDivElement | null) => void;
}

function UgcReelCard({
  reel,
  index,
  isCentered,
  onSelect,
  onCenterRequest,
  registerCardRef,
  registerMediaParallaxRef,
}: UgcReelCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (isHovered || isCentered) {
      videoEl.play().catch(() => {});
    } else {
      videoEl.pause();
      videoEl.currentTime = 0;
    }
  }, [isHovered, isCentered]);

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const toggleMute = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsMuted((prev) => {
      const next = !prev;
      if (videoRef.current) {
        videoRef.current.muted = next;
      }
      return next;
    });
  };

  const handleCardClick = () => {
    if (!isCentered) {
      onCenterRequest(index);
    }
    onSelect(reel);
  };

  const isPreviewActive = isHovered || isCentered;

  return (
    <div
      ref={(el) => registerCardRef(index, el)}
      data-testid={`ugc-reel-card-${index}`}
      data-centered={String(isCentered)}
      className="w-[268px] sm:w-[292px] lg:w-[304px] shrink-0 snap-center will-change-[transform,opacity] [transform-style:preserve-3d]"
    >
      <TiltBentoCard maxTilt={3.5} className="w-full">
        <motion.article
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={REVEAL_VIEWPORT}
          transition={{
            duration: 0.55,
            delay: Math.min(index * 0.06, 0.24),
            ease: EDITORIAL_EASE,
          }}
          className={`group relative w-full rounded-[26px] overflow-hidden border transition-shadow duration-300 select-none ${
            isCentered
              ? 'border-[var(--periwinkle)]/55 shadow-[0_18px_42px_rgba(17,17,17,0.18)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]'
              : 'border-black/[0.06] dark:border-white/[0.1] shadow-[0_10px_24px_rgba(17,17,17,0.08)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.4)]'
          }`}
          style={{ backgroundColor: 'var(--obsidian)' }}
        >
          {/* Primary clickable media area (9:16 vertical frame) */}
          <button
            type="button"
            onClick={handleCardClick}
            data-cursor="media"
            data-cursor-label="Watch"
            data-cursor-tone="obsidian"
            aria-label={`Open ${reel.title} (${reel.platform}, ${formatDuration(reel.durationSeconds)})`}
            className="relative block w-full aspect-[9/16] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--periwinkle)] overflow-hidden"
          >
            {/* Inner media layer receives subtle counter-directional horizontal parallax */}
            <div
              ref={(el) => registerMediaParallaxRef(index, el)}
              className="w-full h-full will-change-transform scale-[1.07]"
            >
              {reel.videoUrl ? (
                <video
                  ref={videoRef}
                  src={reel.videoUrl}
                  poster={reel.thumbnailUrl}
                  muted={isMuted}
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className={`w-full h-full ${
                    isPreviewActive ? 'animate-ugc-preview' : 'transition-transform duration-500'
                  }`}
                >
                  <ResilientImage
                    src={reel.thumbnailUrl}
                    alt={`${reel.title} vertical UGC video frame`}
                    className="w-full h-full object-cover"
                    fallbackTitle={reel.title}
                    fallbackAccent={reel.accentColor}
                  />
                </div>
              )}
            </div>

            {/* Measured top & bottom legibility scrim */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/5 to-black/85 pointer-events-none"
            />

            {/* Top clean metadata row (unboxed inline typography) */}
            <div className="absolute top-4 left-4 right-14 flex items-center gap-2 text-[11px] font-medium text-white/90 tracking-wide">
              <span>{reel.platform}</span>
              <span aria-hidden="true" className="text-white/45">
                ·
              </span>
              <span className="font-mono tabular-nums">{formatDuration(reel.durationSeconds)}</span>
            </div>

            {/* Center Play indicator */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 flex items-center justify-center transition-all duration-300 ${
                isPreviewActive ? 'opacity-100 scale-100' : 'opacity-75 scale-90'
              }`}
            >
              <span
                className={`w-14 h-14 rounded-full backdrop-blur-md border flex items-center justify-center text-white shadow-lg transition-transform duration-200 group-hover:scale-110 ${
                  isCentered
                    ? 'bg-white/28 border-white/55 scale-105'
                    : 'bg-white/18 border-white/30'
                }`}
              >
                <Play className="w-6 h-6 fill-white translate-x-0.5" />
              </span>
            </div>

            {/* Animated preview progress rail when centered or hovered */}
            <div
              aria-hidden="true"
              className="absolute bottom-[102px] left-4 right-4 h-[2px] bg-white/20 overflow-hidden rounded-full"
            >
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: reel.accentColor }}
                initial={{ scaleX: 0, originX: 0 }}
                animate={isPreviewActive ? { scaleX: [0, 1] } : { scaleX: 0 }}
                transition={
                  isPreviewActive
                    ? {
                        duration: Math.max(4, reel.durationSeconds * 0.28),
                        repeat: Infinity,
                        ease: 'linear',
                      }
                    : { duration: 0.2 }
                }
              />
            </div>

            {/* Bottom Caption & Hook Teaser */}
            <div className="absolute bottom-0 inset-x-0 p-5 text-white">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-white/70 truncate">{reel.client}</p>
                  <h3 className="text-base font-bold tracking-[-0.015em] leading-snug text-white mt-0.5 line-clamp-2">
                    {reel.title}
                  </h3>
                </div>
                <CornerBracket className="text-white/80 mt-1" size={14} strokeWidth={2.2} />
              </div>
              <p className="text-xs text-white/75 mt-2 line-clamp-1">
                {isHovered
                  ? isMuted
                    ? 'Previewing · Sound muted'
                    : 'Previewing · Sound on'
                  : reel.hookLine}
              </p>
            </div>
          </button>

          {/* Sibling accessible Mute / Unmute preview button */}
          <button
            type="button"
            onClick={toggleMute}
            data-cursor="interactive"
            data-cursor-tone="obsidian"
            aria-label={
              isMuted ? `Unmute preview for ${reel.title}` : `Mute preview for ${reel.title}`
            }
            aria-pressed={!isMuted}
            className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </motion.article>
      </TiltBentoCard>
    </div>
  );
}

export function UgcReelsSection({ reels, sectionCopy, onSelectReel }: UgcReelsSectionProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mediaParallaxRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rafIdRef = useRef<number>(0);
  const [centeredIndex, setCenteredIndex] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  const registerCardRef = useCallback((index: number, el: HTMLDivElement | null) => {
    cardRefs.current[index] = el;
  }, []);

  const registerMediaParallaxRef = useCallback((index: number, el: HTMLDivElement | null) => {
    mediaParallaxRefs.current[index] = el;
  }, []);

  // Compute every video card's center-proximity animation state from the current scroll position
  const updateCarouselFocusStyles = useCallback(() => {
    rafIdRef.current = 0;
    const track = trackRef.current;
    if (!track) return;

    const trackRect = track.getBoundingClientRect();
    if (trackRect.width <= 0) return;

    const viewportCenterX = trackRect.left + trackRect.width / 2;
    const cardCenters: number[] = [];

    for (let i = 0; i < reels.length; i++) {
      const cardEl = cardRefs.current[i];
      if (!cardEl) {
        cardCenters.push(Infinity);
        continue;
      }
      const rect = cardEl.getBoundingClientRect();
      const cardCenterX = rect.left + rect.width / 2;
      cardCenters.push(cardCenterX);

      if (prefersReducedMotion) {
        cardEl.style.transform = '';
        cardEl.style.opacity = '1';
        cardEl.style.zIndex = '1';
        continue;
      }

      const cardSpan = Math.max(260, rect.width + 20);
      const focusStyle = computeVideoCardFocusStyle(cardCenterX, viewportCenterX, cardSpan);

      cardEl.style.transform = `perspective(1100px) translate3d(0px, ${focusStyle.translateY}px, 0px) scale(${focusStyle.scale}) rotateY(${focusStyle.rotateY}deg)`;
      cardEl.style.opacity = String(focusStyle.opacity);
      cardEl.style.zIndex = String(focusStyle.zIndex);
      cardEl.dataset.focusScale = focusStyle.scale.toFixed(3);
      cardEl.dataset.focusOpacity = focusStyle.opacity.toFixed(3);

      const mediaLayer = mediaParallaxRefs.current[i];
      if (mediaLayer) {
        mediaLayer.style.transform = `scale(1.07) translate3d(${focusStyle.parallaxX}px, 0px, 0px)`;
      }
    }

    const closestIdx = findCenteredVideoIndex(cardCenters, viewportCenterX);
    setCenteredIndex((prev) => (prev === closestIdx ? prev : closestIdx));
  }, [prefersReducedMotion, reels.length]);

  const scheduleFocusUpdate = useCallback(() => {
    if (rafIdRef.current !== 0) return;
    rafIdRef.current = window.requestAnimationFrame(updateCarouselFocusStyles);
  }, [updateCarouselFocusStyles]);

  const scrollCardIntoCenter = useCallback(
    (targetIndex: number, behavior: ScrollBehavior = 'smooth') => {
      const track = trackRef.current;
      const clampedIndex = Math.max(0, Math.min(reels.length - 1, targetIndex));
      const cardEl = cardRefs.current[clampedIndex];
      if (!track || !cardEl) return;

      const maxScrollLeft = Math.max(0, track.scrollWidth - track.clientWidth);
      const nextScrollLeft = computeScrollLeftToCenterCard(
        cardEl.offsetLeft,
        cardEl.offsetWidth,
        track.clientWidth,
        maxScrollLeft,
      );

      track.scrollTo({ left: nextScrollLeft, behavior });
      scheduleFocusUpdate();
    },
    [reels.length, scheduleFocusUpdate],
  );

  // Attach passive scroll and resize listeners to keep center-focused animations in sync
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    updateCarouselFocusStyles();

    track.addEventListener('scroll', scheduleFocusUpdate, { passive: true });
    window.addEventListener('resize', scheduleFocusUpdate, { passive: true });

    // Translate vertical mouse-wheel scrolling over the horizontal track when horizontal scrolling is intended
    const handleWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const maxScrollLeft = Math.max(0, track.scrollWidth - track.clientWidth);
      if (maxScrollLeft <= 0) return;

      const canScrollRight = event.deltaY > 0 && track.scrollLeft < maxScrollLeft - 2;
      const canScrollLeft = event.deltaY < 0 && track.scrollLeft > 2;

      if (canScrollRight || canScrollLeft) {
        event.preventDefault();
        track.scrollLeft += event.deltaY;
        scheduleFocusUpdate();
      }
    };

    track.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      if (rafIdRef.current !== 0) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      track.removeEventListener('scroll', scheduleFocusUpdate);
      track.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', scheduleFocusUpdate);
    };
  }, [scheduleFocusUpdate, updateCarouselFocusStyles]);

  const handleManualScroll = (direction: 'prev' | 'next') => {
    const nextIndex =
      direction === 'next'
        ? Math.min(reels.length - 1, centeredIndex + 1)
        : Math.max(0, centeredIndex - 1);
    scrollCardIntoCenter(nextIndex, 'smooth');
  };

  return (
    <section
      id="ugc-reels"
      tabIndex={-1}
      aria-labelledby="ugc-reels-heading"
      className="scroll-mt-16 lg:scroll-mt-6 py-10 sm:py-14 outline-none theme-surface"
    >
      <SectionParallaxTilt maxTilt={1.1} maxShift={4}>
        {/* Section Header with Repeatable Scroll-Triggered Reveal */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={REVEAL_VIEWPORT}
          transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8"
        >
          <div className="space-y-2 max-w-xl">
            <p
              className="text-xs font-semibold tracking-[0.02em]"
              style={{ color: 'var(--periwinkle)' }}
            >
              {sectionCopy.ugcEyebrow}
            </p>
            <h2
              id="ugc-reels-heading"
              data-gsap="section-heading"
              className="text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] [text-wrap:balance]"
              style={{ color: 'var(--ink)' }}
            >
              {sectionCopy.ugcHeading}
            </h2>
            <p
              className="text-sm sm:text-[15px] leading-relaxed"
              style={{ color: 'var(--ink-secondary)' }}
            >
              {sectionCopy.ugcDescription}
            </p>
          </div>

          {/* Clean Track Navigation Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleManualScroll('prev')}
              disabled={centeredIndex <= 0}
              aria-label="Scroll UGC reels left"
              className="w-10 h-10 rounded-full border theme-surface text-[var(--ink)] bg-[var(--surface-card)] border-[var(--border-strong)] hover:bg-[var(--ink)] hover:text-[var(--workspace-bg)] disabled:opacity-40 transition-colors duration-200 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleManualScroll('next')}
              disabled={centeredIndex >= reels.length - 1}
              aria-label="Scroll UGC reels right"
              className="w-10 h-10 rounded-full border theme-surface text-[var(--ink)] bg-[var(--surface-card)] border-[var(--border-strong)] hover:bg-[var(--ink)] hover:text-[var(--workspace-bg)] disabled:opacity-40 transition-colors duration-200 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)]"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>

        {/* Center-Focused Interactive Horizontal Video Track (Desktop, Tablet & Mobile) */}
        <div
          ref={trackRef}
          data-testid="ugc-desktop-track"
          data-active-index={centeredIndex}
          style={{
            paddingInline: 'max(1.25rem, calc(50% - 150px))',
          }}
          className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar py-5 -mx-2 snap-x snap-mandatory [perspective:1200px]"
        >
          {reels.map((reel, index) => (
            <UgcReelCard
              key={reel.id}
              reel={reel}
              index={index}
              isCentered={index === centeredIndex}
              onSelect={onSelectReel}
              onCenterRequest={(idx) => scrollCardIntoCenter(idx, 'smooth')}
              registerCardRef={registerCardRef}
              registerMediaParallaxRef={registerMediaParallaxRef}
            />
          ))}
        </div>

        {/* Quiet Scroll Guidance Metadata & Interactive Center Focus Dots */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ color: 'var(--ink-muted)' }}
        >
          <span>
            {reels.length} Selected Vertical {reels.length === 1 ? 'Cut' : 'Cuts'} · 9:16 Aspect
            Ratio
          </span>

          <div className="flex items-center gap-1.5" role="group" aria-label="Focused reel indicator">
            {reels.map((reel, idx) => {
              const isActive = idx === centeredIndex;
              return (
                <button
                  key={reel.id}
                  type="button"
                  onClick={() => scrollCardIntoCenter(idx, 'smooth')}
                  aria-label={`Center reel ${idx + 1}: ${reel.title}`}
                  aria-current={isActive ? 'true' : undefined}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'w-6 bg-[var(--periwinkle)]'
                      : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--ink-secondary)]'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </SectionParallaxTilt>
    </section>
  );
}
