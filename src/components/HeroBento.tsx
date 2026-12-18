import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { Check, Copy, Mail, Play, Upload, Users } from 'lucide-react';
import { FALLBACK_PORTRAIT_URL } from '../data/portfolioData';
import type { DesignCategory, NavSectionId, SiteConfig } from '../types/portfolio';
import { formatDuration } from '../utils/portfolioLogic';
import { compressImageFileToDataUrl } from '../utils/cmsUtils';
import {
  EDITORIAL_EASE,
  REVEAL_VIEWPORT,
  SCROLL_PARALLAX_SPRING,
} from '../utils/motionConfig';
import {
  computeGyroNormalizedOffset,
  computeNameCardTargetTransform,
  computePointerNormalizedOffset,
  INITIAL_NAME_CARD_TRANSFORM,
  stepDampedNameCardTransform,
  type NameCardTransformState,
} from '../utils/nameCardMotion';
import {
  CornerBracket,
  IridescentSphere,
  ResilientImage,
  RotatingStampBadge,
  SectionParallaxTilt,
  TiltBentoCard,
} from './BentoPrimitives';

interface HeroBentoProps {
  config: SiteConfig;
  isAdmin: boolean;
  onPortraitChange: (dataUrl: string) => Promise<void> | void;
  copiedEmail: boolean;
  onCopyEmail: () => void;
  onOpenShowreel: () => void;
  onNavigate: (sectionId: NavSectionId) => void;
  onNavigateDesignCategory: (category: DesignCategory) => void;
  onOpenAdminAccess?: () => void;
}

type DeviceOrientationEventWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied' | 'default'>;
};

export function HeroBento({
  config,
  isAdmin,
  onPortraitChange,
  copiedEmail,
  onCopyEmail,
  onOpenShowreel,
  onNavigate,
  onNavigateDesignCategory,
  onOpenAdminAccess,
}: HeroBentoProps) {
  const heroRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [uploadingPortrait, setUploadingPortrait] = useState(false);
  const [portraitError, setPortraitError] = useState<string | null>(null);

  // Refs for direct, zero-re-render 60/120fps requestAnimationFrame updates on the Dynamic Name Card
  const nameCardContainerRef = useRef<HTMLDivElement>(null);
  const nameCardSurfaceRef = useRef<HTMLDivElement>(null);
  const avatarParallaxRef = useRef<HTMLDivElement>(null);
  const textParallaxRef = useRef<HTMLDivElement>(null);
  const bottomParallaxRef = useRef<HTMLDivElement>(null);
  const glareOverlayRef = useRef<HTMLDivElement>(null);

  const currentTransformRef = useRef<NameCardTransformState>({
    ...INITIAL_NAME_CARD_TRANSFORM,
  });
  const targetTransformRef = useRef<NameCardTransformState>({
    ...INITIAL_NAME_CARD_TRANSFORM,
  });
  const rafIdRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);
  const hasActiveGyroRef = useRef<boolean>(false);
  const baselineBetaRef = useRef<number | null>(null);
  const motionModeRef = useRef<'idle' | 'mouse' | 'gyroscope' | 'touch'>('idle');

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const smoothScrollProgress = useSpring(scrollYProgress, SCROLL_PARALLAX_SPRING);

  // Silky scroll-linked parallax separation between left & right bento columns
  const leftColumnY = useTransform(smoothScrollProgress, [0, 1], [0, -28]);
  const rightTopY = useTransform(smoothScrollProgress, [0, 1], [0, -14]);
  const rightBottomY = useTransform(smoothScrollProgress, [0, 1], [0, 22]);

  // Apply current damped transform state directly to DOM nodes
  const applyTransformToDom = (state: NameCardTransformState) => {
    const surface = nameCardSurfaceRef.current;
    if (!surface) return;

    surface.style.transform = `perspective(1050px) translate3d(${state.translateX.toFixed(2)}px, ${state.translateY.toFixed(2)}px, 0px) rotateX(${state.rotateX.toFixed(2)}deg) rotateY(${state.rotateY.toFixed(2)}deg)`;
    surface.dataset.motionMode = motionModeRef.current;
    surface.dataset.rotateX = state.rotateX.toFixed(2);
    surface.dataset.rotateY = state.rotateY.toFixed(2);
    surface.dataset.translateX = state.translateX.toFixed(2);
    surface.dataset.translateY = state.translateY.toFixed(2);

    if (avatarParallaxRef.current) {
      avatarParallaxRef.current.style.transform = `translate3d(${state.avatarX.toFixed(2)}px, ${state.avatarY.toFixed(2)}px, 18px)`;
    }
    if (textParallaxRef.current) {
      textParallaxRef.current.style.transform = `translate3d(${state.textX.toFixed(2)}px, ${state.textY.toFixed(2)}px, 12px)`;
    }
    if (bottomParallaxRef.current) {
      bottomParallaxRef.current.style.transform = `translate3d(${state.bottomX.toFixed(2)}px, ${state.bottomY.toFixed(2)}px, 10px)`;
    }
    if (glareOverlayRef.current) {
      glareOverlayRef.current.style.opacity = state.glareOpacity.toFixed(3);
      glareOverlayRef.current.style.background = `radial-gradient(circle at ${state.glareX.toFixed(1)}% ${state.glareY.toFixed(1)}%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.22) 34%, transparent 68%)`;
    }
  };

  const startDampingLoop = () => {
    if (prefersReducedMotion || rafIdRef.current !== 0) return;

    const tick = (now: number) => {
      const dt = lastFrameTimeRef.current > 0 ? now - lastFrameTimeRef.current : 16.67;
      lastFrameTimeRef.current = now;

      const { state, settled } = stepDampedNameCardTransform(
        currentTransformRef.current,
        targetTransformRef.current,
        dt,
        14.0,
      );
      currentTransformRef.current = state;
      applyTransformToDom(state);

      if (!settled) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = 0;
        lastFrameTimeRef.current = 0;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  };

  // Automatic Device Capabilities Detection: Gyroscope (with iOS permission flow) + Touch Fallback + Mouse Tracking
  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return;

    const cardEl = nameCardContainerRef.current;
    if (!cardEl) return;

    let gyroListenerAttached = false;
    let permissionRequested = false;

    const getScreenAngle = (): number => {
      if (typeof window.screen?.orientation?.angle === 'number') {
        return window.screen.orientation.angle;
      }
      const legacyOrientation = (window as Window & { orientation?: number }).orientation;
      return typeof legacyOrientation === 'number' ? legacyOrientation : 0;
    };

    const handleDeviceOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;
      if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;

      hasActiveGyroRef.current = true;
      motionModeRef.current = 'gyroscope';

      if (baselineBetaRef.current === null) {
        baselineBetaRef.current = Math.max(10, Math.min(75, event.beta));
      } else {
        // Gradually adapt neutral pitch baseline so shifting posture stays centered
        baselineBetaRef.current += (event.beta - baselineBetaRef.current) * 0.012;
      }

      const normalized = computeGyroNormalizedOffset(
        event.beta,
        event.gamma,
        baselineBetaRef.current,
        getScreenAngle(),
        26,
      );
      targetTransformRef.current = computeNameCardTargetTransform(normalized);
      startDampingLoop();
    };

    const attachGyroListener = () => {
      if (gyroListenerAttached || typeof window.DeviceOrientationEvent === 'undefined') return;
      gyroListenerAttached = true;
      window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
    };

    const OrientationCtor =
      typeof window.DeviceOrientationEvent !== 'undefined'
        ? (window.DeviceOrientationEvent as DeviceOrientationEventWithPermission)
        : undefined;

    const requiresIosPermission =
      Boolean(OrientationCtor) && typeof OrientationCtor?.requestPermission === 'function';

    if (OrientationCtor && !requiresIosPermission) {
      attachGyroListener();
    }

    const requestSensorPermissionOnGesture = async () => {
      if (!requiresIosPermission || permissionRequested || !OrientationCtor?.requestPermission) {
        return;
      }
      permissionRequested = true;
      try {
        const status = await OrientationCtor.requestPermission();
        if (status === 'granted') {
          attachGyroListener();
        }
      } catch {
        // Fall back gracefully to touch/pointer tracking when permission is denied or unavailable
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (hasActiveGyroRef.current || event.touches.length === 0) return;
      const touch = event.touches[0];
      const rect = cardEl.getBoundingClientRect();
      const offset = computePointerNormalizedOffset(touch.clientX, touch.clientY, rect);
      motionModeRef.current = 'touch';
      targetTransformRef.current = computeNameCardTargetTransform(offset);
      startDampingLoop();
    };

    const handleTouchEnd = () => {
      void requestSensorPermissionOnGesture();
      if (hasActiveGyroRef.current) return;
      targetTransformRef.current = { ...INITIAL_NAME_CARD_TRANSFORM };
      startDampingLoop();
    };

    cardEl.addEventListener('touchstart', handleTouchMove, { passive: true });
    cardEl.addEventListener('touchmove', handleTouchMove, { passive: true });
    cardEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    cardEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    if (requiresIosPermission) {
      window.addEventListener('touchend', requestSensorPermissionOnGesture, {
        passive: true,
        once: true,
      });
    }

    return () => {
      if (rafIdRef.current !== 0) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      if (gyroListenerAttached) {
        window.removeEventListener('deviceorientation', handleDeviceOrientation);
      }
      cardEl.removeEventListener('touchstart', handleTouchMove);
      cardEl.removeEventListener('touchmove', handleTouchMove);
      cardEl.removeEventListener('touchend', handleTouchEnd);
      cardEl.removeEventListener('touchcancel', handleTouchEnd);
      if (requiresIosPermission) {
        window.removeEventListener('touchend', requestSensorPermissionOnGesture);
      }
    };
  }, [prefersReducedMotion]);

  const handleNameCardMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !nameCardContainerRef.current) return;
    const rect = nameCardContainerRef.current.getBoundingClientRect();
    const offset = computePointerNormalizedOffset(event.clientX, event.clientY, rect);
    motionModeRef.current = 'mouse';
    targetTransformRef.current = computeNameCardTargetTransform(offset);
    startDampingLoop();
  };

  const handleNameCardMouseLeave = () => {
    if (prefersReducedMotion) return;
    targetTransformRef.current = { ...INITIAL_NAME_CARD_TRANSFORM };
    startDampingLoop();
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingPortrait(true);
    setPortraitError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 3840, 0.92);
      await onPortraitChange(compressed);
    } catch (err) {
      setPortraitError(err instanceof Error ? err.message : 'Could not update profile picture.');
    } finally {
      setUploadingPortrait(false);
      event.target.value = '';
    }
  };

  const { profile, hero, showreel, theme } = config;

  return (
    <section
      id="about"
      ref={heroRef}
      tabIndex={-1}
      aria-label="Hero Portfolio Overview"
      className="scroll-mt-16 lg:scroll-mt-6 pt-4 pb-10 sm:pt-6 sm:pb-14 lg:pt-8 lg:pb-16 outline-none"
    >
      <SectionParallaxTilt maxTilt={1.2} maxShift={5}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
          {/* ============================================================
              LEFT TALL PRIMARY ACCENT HERO NAME CARD (5 columns, full height)
              Interactive Mouse Tracking (Desktop) & Gyroscope / Touch (Mobile & Tablet)
              ============================================================ */}
          <motion.div
            style={prefersReducedMotion ? undefined : { y: leftColumnY }}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.38, ease: EDITORIAL_EASE }}
            className="lg:col-span-5 flex"
          >
            <div
              ref={nameCardContainerRef}
              onMouseMove={handleNameCardMouseMove}
              onMouseLeave={handleNameCardMouseLeave}
              className="w-full flex [perspective:1050px]"
            >
              <div
                ref={nameCardSurfaceRef}
                data-testid="dynamic-name-card"
                data-motion-mode="idle"
                data-cursor="bento"
                data-cursor-tone="periwinkle"
                className="relative w-full min-h-[540px] lg:min-h-[610px] rounded-[32px] text-white p-5 sm:p-6 flex flex-col justify-between overflow-hidden liquid-glass-hero-shell will-change-transform [transform-style:preserve-3d]"
              >
                {/* Internal Chromatic Refraction Glow inside the Outer Glass Shell */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none z-0 opacity-90"
                  style={{
                    background:
                      'radial-gradient(62% 52% at 82% 18%, rgba(255, 134, 96, 0.56) 0%, rgba(244, 152, 168, 0.32) 45%, transparent 78%), radial-gradient(65% 58% at 14% 24%, rgba(124, 212, 232, 0.44) 0%, rgba(139, 130, 246, 0.38) 52%, transparent 82%), radial-gradient(70% 62% at 52% 88%, rgba(255, 128, 92, 0.48) 0%, rgba(118, 108, 238, 0.36) 55%, transparent 85%)',
                  }}
                />

                {/* Dynamic Specular Lighting Glare Layer */}
                <div
                  ref={glareOverlayRef}
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none z-10 mix-blend-soft-light opacity-0"
                />

                {/* Top Refractive Header Space + Corner Bracket */}
                <div className="relative z-20 flex items-start justify-between px-1.5 pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide text-white/95 border border-white/45 bg-white/12 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#BCE1D3] shadow-[0_0_8px_#BCE1D3]" />
                    {profile.location}
                  </span>
                  <div className="liquid-glass-circle-btn w-10 h-10 flex items-center justify-center text-white/95">
                    <CornerBracket size={16} strokeWidth={2.2} />
                  </div>
                </div>

                {/* Two-Layer Glass-on-Glass Construction (Matching Reference Image):
                    Circular Portrait Avatar Straddling the Top Edge of the Nested Frosted Glass Plate */}
                <div className="relative z-20 mt-auto pt-14 sm:pt-16">
                  {/* Circular Portrait Straddling Top-Left of the Inner Frosted Glass Plate */}
                  <div
                    ref={avatarParallaxRef}
                    className="relative z-30 ml-4 sm:ml-6 -mb-14 sm:-mb-16 w-fit group/avatar will-change-transform"
                  >
                    <div
                      className="w-32 h-32 sm:w-36 sm:h-36 rounded-full p-1.5 shadow-[0_16px_36px_rgba(14,12,24,0.34),inset_0_1.5px_1.5px_rgba(255,255,255,0.92)] overflow-hidden border-[1.5px] border-white/75 backdrop-blur-md"
                      style={{
                        background:
                          'linear-gradient(145deg, rgba(255,255,255,0.52) 0%, rgba(226,184,234,0.32) 55%, rgba(255,154,126,0.36) 100%)',
                      }}
                    >
                      <div
                        className="w-full h-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--lilac-backdrop)' }}
                      >
                        <ResilientImage
                          src={profile.portraitUrl || FALLBACK_PORTRAIT_URL}
                          fallbackSrc={FALLBACK_PORTRAIT_URL}
                          alt={`${profile.name} — ${profile.role} portrait`}
                          className="w-full h-full object-cover object-top transition-transform duration-500 group-hover/avatar:scale-105"
                          fallbackTitle={profile.name}
                          fallbackAccent={theme.lilacBackdrop}
                          priority
                        />
                      </div>
                    </div>

                    {isAdmin && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleFileSelected}
                          className="sr-only"
                          aria-label="Upload custom portrait photo"
                        />
                        <button
                          type="button"
                          disabled={uploadingPortrait}
                          onClick={() => fileInputRef.current?.click()}
                          title="Replace Photo (Saves to Cloud)"
                          className="absolute bottom-1 right-0 inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-full bg-white text-[#111111] text-[11px] font-semibold shadow-md transition-all duration-200 cursor-pointer hover:bg-[#121214] hover:text-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:opacity-0 sm:group-hover/avatar:opacity-100 focus-visible:opacity-100"
                          aria-label="Replace portrait photo"
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">
                            {uploadingPortrait ? 'Saving...' : 'Replace Photo'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Nested Inner Frosted Glass Plate (.liquid-glass-inner-plate) */}
                  <div className="liquid-glass-inner-plate rounded-[26px] pt-16 sm:pt-20 px-5 pb-5 sm:px-6 sm:pb-6 flex flex-col justify-between gap-5">
                    {portraitError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-white bg-black/45 px-3 py-1.5 rounded-xl max-w-xs border border-white/25"
                      >
                        {portraitError}
                      </p>
                    )}

                    {/* Bold White Stacked Greeting & Role inside the Recessed Glass Plate */}
                    <div
                      ref={textParallaxRef}
                      className="space-y-3 max-w-md will-change-transform"
                    >
                      <h1
                        data-gsap="hero-clip"
                        className="text-3xl sm:text-[2.55rem] xl:text-[2.85rem] font-extrabold tracking-[-0.035em] leading-[1.04] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.24)] [text-wrap:balance]"
                      >
                        {hero.greetingPrefix}{' '}
                        <br />
                        {profile.name}
                      </h1>

                      {/* Thin Specular Glass Role Descriptors matching the reference card */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <p
                          data-gsap="hero-clip"
                          className="inline-flex items-center px-3 py-1 rounded-full text-xs sm:text-[13px] font-semibold text-white border border-white/55 bg-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] tracking-[-0.01em]"
                        >
                          {profile.role}
                        </p>
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] sm:text-xs font-medium text-white/90 border border-white/40 bg-white/10">
                          {profile.availability}
                        </span>
                      </div>

                      <p className="text-xs sm:text-[13.5px] leading-relaxed text-white/90 font-medium pt-0.5">
                        Brand identity systems, campaign print posters, short-form UGC reels, and tactile editorial retouching.
                      </p>
                    </div>

                    {/* Bottom 3-Element Refractive Glass Action Row (Wide Capsule CTA + Direct Mail Circle + Rotating Stamp Circle) */}
                    <div
                      ref={bottomParallaxRef}
                      className="relative z-10 flex items-center justify-between gap-2.5 pt-2 will-change-transform"
                    >
                      <button
                        type="button"
                        onClick={onCopyEmail}
                        data-cursor="action"
                        data-cursor-label={copiedEmail ? 'Copied' : 'Copy'}
                        data-cursor-tone="periwinkle"
                        className="liquid-glass-capsule-btn group flex-1 min-w-0 inline-flex items-center justify-between gap-2 px-4 py-3 text-white text-[11px] sm:text-[13px] font-semibold active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        aria-label={`Copy email address ${profile.email}`}
                      >
                        <span className="truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.3)]">
                          {profile.email}
                        </span>
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full shrink-0 bg-white/20 text-white border border-white/40">
                          {copiedEmail ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </span>
                        {copiedEmail && (
                          <span className="sr-only" role="status">
                            Email copied to clipboard
                          </span>
                        )}
                      </button>

                      <a
                        href={`mailto:${profile.email}`}
                        className="liquid-glass-circle-btn w-11 h-11 sm:w-12 sm:h-12 shrink-0 inline-flex items-center justify-center text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        aria-label={`Send email to ${profile.email}`}
                        title="Send direct email"
                      >
                        <Mail className="w-4 h-4" aria-hidden="true" />
                      </a>

                      <div className="liquid-glass-circle-btn p-0.5 shrink-0 flex items-center justify-center">
                        <RotatingStampBadge onRapidTapTrigger={onOpenAdminAccess} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* ============================================================
              RIGHT ASYMMETRICAL BENTO AREA (7 columns)
              ============================================================ */}
          <div className="lg:col-span-7 flex flex-col gap-4 xl:gap-5">
            {/* Top Display Headline Row */}
            <motion.div
              style={prefersReducedMotion ? undefined : { y: rightTopY }}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.36, delay: 0.02, ease: EDITORIAL_EASE }}
              className="flex items-start justify-between gap-4 px-1 pt-1"
            >
              <div className="flex items-start gap-2.5 sm:gap-4">
                <h2
                  data-gsap="hero-clip"
                  className="text-[3.25rem] sm:text-[4.5rem] xl:text-[5.25rem] font-extrabold tracking-[-0.045em] leading-[0.92] transition-colors duration-300"
                  style={{ color: 'var(--ink)' }}
                >
                  {hero.displayTitle}
                </h2>
                <span
                  className="mt-1.5 sm:mt-2.5 transition-colors duration-300"
                  style={{ color: 'var(--ink)' }}
                  aria-hidden="true"
                >
                  <CornerBracket size={24} strokeWidth={2.6} />
                </span>
              </div>

              <div
                className="hidden sm:flex flex-col items-end text-right pt-2 text-xs leading-relaxed transition-colors duration-300"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                  {hero.worksLabel}
                </span>
                <span>{hero.worksSublabel}</span>
              </div>
            </motion.div>

            {/* Middle Row: Featured Showreel + Right Stacked Category Tiles */}
            <motion.div
              style={prefersReducedMotion ? undefined : { y: rightTopY }}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.38, delay: 0.04, ease: EDITORIAL_EASE }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-4 xl:gap-5 flex-1"
            >
              {/* Center Featured Showreel Card (7 cols) */}
              <TiltBentoCard maxTilt={4} className="sm:col-span-7 flex">
                <button
                  type="button"
                  onClick={onOpenShowreel}
                  data-cursor="media"
                  data-cursor-label="Play"
                  data-cursor-tone="obsidian"
                  className="group relative w-full min-h-[270px] sm:min-h-[300px] rounded-[28px] overflow-hidden text-left cursor-pointer liquid-glass-tint-obsidian focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)]"
                  aria-label="Play Creative Showreel Video"
                >
                  <ResilientImage
                    src={showreel.thumbnailUrl}
                    alt={`${profile.name} Showreel cover preview`}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    fallbackTitle={showreel.title}
                    fallbackAccent={theme.primaryAccent}
                    priority
                  />

                  {/* Measured gradient scrim for crisp legibility */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10 transition-opacity duration-300 group-hover:opacity-90"
                  />

                  {/* Top-right subtle bracket */}
                  <div className="absolute top-4 right-4 text-white/90">
                    <CornerBracket size={16} strokeWidth={2.2} />
                  </div>

                  {/* Central Refractive Glass Play Button */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="liquid-glass-circle-btn w-16 h-16 sm:w-[70px] sm:h-[70px] flex items-center justify-center text-white transition-transform duration-200 ease-out group-hover:scale-110">
                      <Play className="w-7 h-7 fill-white translate-x-0.5" aria-hidden="true" />
                    </span>
                  </div>

                  {/* Bottom Refractive Frosted Label Bar */}
                  <div className="absolute bottom-3.5 left-3.5 right-3.5 liquid-glass-inner-plate rounded-[20px] px-4 py-2.5 flex items-end justify-between gap-2 text-white">
                    <div>
                      <p className="text-sm font-bold tracking-tight leading-snug">
                        {hero.showreelLabel}
                      </p>
                      <p className="text-xs text-white/85">
                        UGC &amp; Art Direction · {formatDuration(showreel.durationSeconds)}
                      </p>
                    </div>
                  </div>
                </button>
              </TiltBentoCard>

              {/* Right Stacked Project Category Tiles (5 cols) */}
              <div className="sm:col-span-5 flex flex-col gap-4 xl:gap-5">
                {/* Top Secondary Accent Tile: UGC Videos */}
                <TiltBentoCard maxTilt={5} className="flex-1 flex">
                  <button
                    type="button"
                    onClick={() => onNavigate('ugc-reels')}
                    data-cursor="tile"
                    data-cursor-tone="mint"
                    className="group relative w-full min-h-[138px] rounded-[26px] text-[#111111] p-5 sm:p-6 flex flex-col justify-between text-left transition-all hover:brightness-[1.03] cursor-pointer liquid-glass-tint-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
                  >
                    <div className="flex items-start justify-between w-full">
                      <span className="text-[11px] font-semibold text-[#111111]/75">
                        {hero.ugcTileEyebrow}
                      </span>
                      <CornerBracket className="text-[#111111]" size={16} strokeWidth={2.2} />
                    </div>
                    <div className="pt-4">
                      <h3 className="text-xl sm:text-[22px] font-extrabold tracking-[-0.025em] leading-tight">
                        {hero.ugcTileTitle}
                      </h3>
                      <p className="text-xs sm:text-[13px] font-medium text-[#111111]/80 mt-1">
                        {hero.ugcTileSubtitle}
                      </p>
                    </div>
                  </button>
                </TiltBentoCard>

                {/* Middle Primary Accent Tile: Brand & Print */}
                <TiltBentoCard maxTilt={5} className="flex-1 flex">
                  <button
                    type="button"
                    onClick={() => onNavigateDesignCategory('All Projects')}
                    data-cursor="tile"
                    data-cursor-tone="periwinkle"
                    className="group relative w-full min-h-[138px] rounded-[26px] text-white p-5 sm:p-6 flex flex-col justify-between text-left transition-all hover:brightness-[1.04] cursor-pointer liquid-glass-tint-periwinkle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
                  >
                    <div className="flex items-start justify-between w-full">
                      <span className="text-[11px] font-semibold text-white/85">
                        {hero.brandTileEyebrow}
                      </span>
                      <CornerBracket className="text-white" size={16} strokeWidth={2.2} />
                    </div>
                    <div className="pt-4">
                      <h3 className="text-xl sm:text-[22px] font-extrabold tracking-[-0.025em] leading-tight">
                        {hero.brandTileTitle}
                      </h3>
                      <p className="text-xs sm:text-[13px] font-medium text-white/90 mt-1">
                        {hero.brandTileSubtitle}
                      </p>
                    </div>
                  </button>
                </TiltBentoCard>
              </div>
            </motion.div>

            {/* Bottom Row: Charcoal Clients Tile + Split Obsidian/Apricot AI & Editorial Tile */}
            <motion.div
              style={prefersReducedMotion ? undefined : { y: rightBottomY }}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.38, delay: 0.06, ease: EDITORIAL_EASE }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-4 xl:gap-5"
            >
              {/* Left Dark Charcoal Card: Clients */}
              <TiltBentoCard maxTilt={5} className="sm:col-span-4 flex">
                <button
                  type="button"
                  onClick={() => onNavigate('clients')}
                  aria-label="Jump to Capabilities"
                  data-cursor="tile"
                  data-cursor-tone="charcoal"
                  className="group relative w-full min-h-[146px] rounded-[26px] text-white p-5 sm:p-6 flex flex-col justify-between text-left transition-all duration-300 hover:brightness-110 cursor-pointer liquid-glass-tint-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)]"
                >
                  <div className="flex items-start justify-between w-full">
                    <span className="w-9 h-9 rounded-xl bg-white/14 border border-white/30 flex items-center justify-center text-white">
                      <Users className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <CornerBracket className="text-white/90" size={16} strokeWidth={2.2} />
                  </div>
                  <div className="pt-4">
                    <h3 className="text-xl font-extrabold tracking-[-0.02em] leading-tight">
                      {hero.clientsTileTitle}
                    </h3>
                    <p className="text-xs text-white/80 mt-1">{hero.clientsTileSubtitle}</p>
                  </div>
                </button>
              </TiltBentoCard>

              {/* Right Split Card: Obsidian Iridescent Sphere + Highlight Accent AI & Editorial */}
              <TiltBentoCard maxTilt={4.5} className="sm:col-span-8 flex">
                <button
                  type="button"
                  onClick={() => onNavigateDesignCategory('AI Visuals & Portraits')}
                  data-cursor="tile"
                  data-cursor-tone="apricot"
                  className="group relative w-full min-h-[146px] rounded-[26px] overflow-hidden grid grid-cols-12 text-left cursor-pointer liquid-glass-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--periwinkle)]"
                >
                  {/* Left Obsidian Half with Animated 3D Iridescent Sphere */}
                  <div className="col-span-5 min-h-[146px] liquid-glass-tint-obsidian !rounded-none !border-0">
                    <IridescentSphere />
                  </div>

                  {/* Right Highlight Accent Half */}
                  <div className="col-span-7 transition-all group-hover:brightness-[1.03] text-[#111111] p-5 sm:p-6 flex flex-col justify-between liquid-glass-tint-apricot !rounded-none !border-0">
                    <div className="flex items-start justify-between w-full">
                      <span className="text-[11px] font-semibold text-[#111111]/75">
                        {hero.aiTileEyebrow}
                      </span>
                      <CornerBracket className="text-[#111111]" size={16} strokeWidth={2.2} />
                    </div>
                    <div className="pt-4">
                      <h3 className="text-xl sm:text-[22px] font-extrabold tracking-[-0.025em] leading-tight">
                        {hero.aiTileTitle}
                      </h3>
                      <p className="text-xs sm:text-[13px] font-medium text-[#111111]/80 mt-1">
                        {hero.aiTileSubtitle}
                      </p>
                    </div>
                  </div>
                </button>
              </TiltBentoCard>
            </motion.div>
          </div>
        </div>
      </SectionParallaxTilt>
    </section>
  );
}
