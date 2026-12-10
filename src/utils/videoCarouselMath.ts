/**
 * Pure mathematical utilities for the Center-Focused Interactive Video Carousel:
 * Calculates each video card's distance from the viewport center and derives
 * smooth scale, opacity, 3D perspective depth, and parallax offsets for both
 * left-to-right and right-to-left scrolling.
 */

export interface VideoCardFocusStyle {
  /** Normalized signed distance from viewport center (-1 = one card left, 0 = centered, +1 = one card right) */
  signedOffset: number;
  /** Focus weight in [0, 1] where 1 is dead-center and 0 is peripheral */
  focusWeight: number;
  /** Scale factor (e.g. 1.05 at center, 0.87 in background) */
  scale: number;
  /** Visual opacity (1.0 at center, ~0.46 at periphery) */
  opacity: number;
  /** Subtle vertical recession in pixels (0 at center, positive for background cards) */
  translateY: number;
  /** Subtle 3D Y-axis perspective rotation in degrees */
  rotateY: number;
  /** Internal media counter-parallax horizontal shift in pixels */
  parallaxX: number;
  /** Stacking order so centered card stays visually prominent */
  zIndex: number;
}

export interface VideoCarouselFocusConfig {
  /** Scale when card is centered in the viewport (default 1.045) */
  centerScale?: number;
  /** Scale when card has moved away into the background (default 0.875) */
  minScale?: number;
  /** Opacity when card is centered (default 1) */
  centerOpacity?: number;
  /** Minimum opacity for peripheral cards (default 0.48) */
  minOpacity?: number;
  /** Max vertical drop in pixels for off-center cards (default 10) */
  maxTranslateYPx?: number;
  /** Max 3D perspective rotation in degrees (default 9) */
  maxRotateYDeg?: number;
  /** Max inner image/video parallax shift in pixels (default 16) */
  maxParallaxXPx?: number;
}

/**
 * Computes the visual focus style for a single video card given its center X coordinate,
 * the viewport/container center X coordinate, and the reference card spacing.
 */
export function computeVideoCardFocusStyle(
  cardCenterX: number,
  viewportCenterX: number,
  cardSpanPx: number,
  config: VideoCarouselFocusConfig = {},
): VideoCardFocusStyle {
  const safeSpan = Math.max(120, cardSpanPx);
  const signedOffset = (cardCenterX - viewportCenterX) / safeSpan;
  const absDistance = Math.abs(signedOffset);

  // Smooth raised-cosine bell curve across [0, 1.35] card spans
  const normalizedDist = Math.min(1, absDistance / 1.35);
  const focusWeight = 0.5 * (1 + Math.cos(Math.PI * normalizedDist));

  const centerScale = config.centerScale ?? 1.045;
  const minScale = config.minScale ?? 0.875;
  const centerOpacity = config.centerOpacity ?? 1;
  const minOpacity = config.minOpacity ?? 0.48;
  const maxTranslateYPx = config.maxTranslateYPx ?? 10;
  const maxRotateYDeg = config.maxRotateYDeg ?? 9;
  const maxParallaxXPx = config.maxParallaxXPx ?? 16;

  const scale = minScale + (centerScale - minScale) * focusWeight;
  const opacity = minOpacity + (centerOpacity - minOpacity) * Math.pow(focusWeight, 0.78);
  const translateY = (1 - focusWeight) * maxTranslateYPx;

  const clampedSigned = Math.max(-1.4, Math.min(1.4, signedOffset));
  const rotateY = -clampedSigned * maxRotateYDeg;
  const parallaxX = -clampedSigned * maxParallaxXPx;
  const zIndex = Math.round(10 + focusWeight * 20);

  return {
    signedOffset: Number(signedOffset.toFixed(4)),
    focusWeight: Number(focusWeight.toFixed(4)),
    scale: Number(scale.toFixed(4)),
    opacity: Number(opacity.toFixed(4)),
    translateY: Number(translateY.toFixed(2)),
    rotateY: Number(rotateY.toFixed(2)),
    parallaxX: Number(parallaxX.toFixed(2)),
    zIndex,
  };
}

/**
 * Returns the index of the video card whose center is currently closest to the
 * horizontal center of the viewport/track container.
 */
export function findCenteredVideoIndex(
  cardCentersX: readonly number[],
  viewportCenterX: number,
): number {
  if (cardCentersX.length === 0) return 0;
  let bestIndex = 0;
  let bestDistance = Infinity;

  for (let i = 0; i < cardCentersX.length; i++) {
    const dist = Math.abs(cardCentersX[i] - viewportCenterX);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/**
 * Computes the target `scrollLeft` value required to align a given card element
 * with the exact horizontal center of its scrollable track container.
 */
export function computeScrollLeftToCenterCard(
  cardOffsetLeft: number,
  cardWidth: number,
  containerClientWidth: number,
  maxScrollLeft: number,
): number {
  const rawTarget = cardOffsetLeft + cardWidth / 2 - containerClientWidth / 2;
  const clampedMax = Math.max(0, maxScrollLeft);
  return Math.max(0, Math.min(clampedMax, Math.round(rawTarget)));
}
