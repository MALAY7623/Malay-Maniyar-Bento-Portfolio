/**
 * Unified silky motion constants used across all Framer Motion transitions,
 * scroll-linked parallax springs, modals, drawers, and tactile bento hovers.
 */

export const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const;

export const SMOOTH_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.6,
};

export const SNAPPY_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 31,
  mass: 0.5,
};

export const SCROLL_PARALLAX_SPRING = {
  stiffness: 220,
  damping: 26,
  mass: 0.2,
  restDelta: 0.0005,
};

export const REVEAL_VIEWPORT = {
  once: false,
  amount: 0.08 as const,
};
