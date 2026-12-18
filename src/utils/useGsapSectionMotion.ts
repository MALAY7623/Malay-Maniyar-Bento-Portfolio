import { useEffect, type RefObject } from 'react';

/**
 * Repeatable Scroll-Triggered Editorial Typography & Spatial Card Choreography Hook.
 * Uses IntersectionObserver + GSAP to trigger coordinated entrance animations whenever
 * elements enter the viewport (scrolling downward OR upward) and cleanly resets their
 * state when they leave the viewport so animations replay consistently on every revisit.
 */
export function useGsapSectionMotion(
  scopeRef: RefObject<HTMLElement | null>,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const scope = scopeRef.current;
    if (!scope) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let cancelled = false;
    let cleanupFn: (() => void) | null = null;

    const initRepeatableMotion = async () => {
      try {
        const { default: gsap } = await import('gsap');
        if (cancelled || !scopeRef.current) return;

        const currentScope = scopeRef.current;
        const heroGroup = currentScope.querySelector<HTMLElement>('#about');
        const sectionHeadings = Array.from(
          currentScope.querySelectorAll<HTMLElement>('[data-gsap="section-heading"]'),
        );
        const spatialGroups = Array.from(
          currentScope.querySelectorAll<HTMLElement>('[data-gsap="spatial-group"]'),
        );

        const activeStateMap = new WeakMap<Element, boolean>();

        const playHeroClips = (container: HTMLElement) => {
          const clips = container.querySelectorAll<HTMLElement>('[data-gsap="hero-clip"]');
          if (clips.length === 0) return;
          gsap.killTweensOf(clips);
          gsap.fromTo(
            clips,
            { y: 12, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.38,
              stagger: 0.04,
              ease: 'power3.out',
              overwrite: 'auto',
            },
          );
        };

        const resetHeroClips = (container: HTMLElement) => {
          const clips = container.querySelectorAll<HTMLElement>('[data-gsap="hero-clip"]');
          if (clips.length === 0) return;
          gsap.killTweensOf(clips);
          gsap.set(clips, { y: 12, opacity: 0 });
        };

        const playHeading = (heading: HTMLElement) => {
          gsap.killTweensOf(heading);
          heading.style.clipPath = '';
          heading.style.opacity = '';
          gsap.fromTo(
            heading,
            {
              y: 10,
            },
            {
              y: 0,
              duration: 0.26,
              ease: 'power3.out',
              overwrite: 'auto',
              clearProps: 'transform,opacity,clipPath',
            },
          );
        };

        const resetHeading = (heading: HTMLElement) => {
          gsap.killTweensOf(heading);
          gsap.set(heading, {
            y: 10,
          });
        };

        const playSpatialGroup = (group: HTMLElement) => {
          const cards = group.querySelectorAll<HTMLElement>('[data-gsap="spatial-card"]');
          if (cards.length === 0) return;
          gsap.killTweensOf(cards);
          cards.forEach((card) => {
            card.style.opacity = '';
          });
          gsap.fromTo(
            cards,
            {
              y: 10,
            },
            {
              y: 0,
              duration: 0.26,
              stagger: 0.03,
              ease: 'power3.out',
              overwrite: 'auto',
              clearProps: 'transform,opacity',
            },
          );
        };

        const resetSpatialGroup = (group: HTMLElement) => {
          const cards = group.querySelectorAll<HTMLElement>('[data-gsap="spatial-card"]');
          if (cards.length === 0) return;
          gsap.killTweensOf(cards);
          gsap.set(cards, {
            y: 10,
          });
        };

        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const target = entry.target as HTMLElement;
              const wasActive = activeStateMap.get(target) ?? false;

              if (entry.isIntersecting) {
                if (!wasActive) {
                  activeStateMap.set(target, true);
                  target.dataset.scrollReveal = 'visible';

                  if (target === heroGroup) {
                    playHeroClips(target);
                  } else if (target.dataset.gsap === 'section-heading') {
                    playHeading(target);
                  } else if (target.dataset.gsap === 'spatial-group') {
                    playSpatialGroup(target);
                  }
                }
              } else {
                // Element has completely left the viewport (above or below) — reset for next visit
                if (wasActive) {
                  activeStateMap.set(target, false);
                  target.dataset.scrollReveal = 'hidden';

                  if (target === heroGroup) {
                    resetHeroClips(target);
                  } else if (target.dataset.gsap === 'section-heading') {
                    resetHeading(target);
                  } else if (target.dataset.gsap === 'spatial-group') {
                    resetSpatialGroup(target);
                  }
                }
              }
            }
          },
          {
            threshold: 0.01,
            rootMargin: '80px 0px 80px 0px',
          },
        );

        if (heroGroup) {
          observer.observe(heroGroup);
        }
        sectionHeadings.forEach((heading) => observer.observe(heading));
        spatialGroups.forEach((group) => observer.observe(group));

        cleanupFn = () => {
          observer.disconnect();
        };
      } catch {
        // Leave native readable typography intact if chunk fails to load
      }
    };

    const rafId = window.requestAnimationFrame(() => {
      void initRepeatableMotion();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      cleanupFn?.();
    };
  }, [scopeRef, enabled]);
}
