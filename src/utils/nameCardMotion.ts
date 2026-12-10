/**
 * Pure mathematical utilities for the Dynamic Name Card (Hero Bento Card):
 * - Desktop 3D mouse tracking (perspective rotation, directional translation, inner layer parallax)
 * - Mobile & Tablet gyroscope/orientation sensor tracking with auto-calibrated pitch baseline
 * - Frame-rate-independent exponential damping for jitter-free 60/120fps interpolation
 */

export interface NameCardMotionTarget {
  /** Normalized horizontal offset in [-1, 1] (-1 = left, +1 = right) */
  nx: number;
  /** Normalized vertical offset in [-1, 1] (-1 = top/up, +1 = bottom/down) */
  ny: number;
}

export interface NameCardTransformState {
  rotateX: number;
  rotateY: number;
  translateX: number;
  translateY: number;
  avatarX: number;
  avatarY: number;
  textX: number;
  textY: number;
  bottomX: number;
  bottomY: number;
  glareX: number;
  glareY: number;
  glareOpacity: number;
}

export interface NameCardMotionConfig {
  /** Maximum 3D tilt angle in degrees (default 8.5) */
  maxTiltDeg?: number;
  /** Maximum directional translation of the card in pixels (default 10) */
  maxTranslatePx?: number;
  /** Maximum inner parallax shift for the avatar layer in pixels (default 8) */
  maxAvatarParallaxPx?: number;
  /** Maximum inner parallax shift for the greeting text layer in pixels (default 5) */
  maxTextParallaxPx?: number;
  /** Maximum gyroscope tilt range in degrees mapped to full [-1, 1] deflection (default 28) */
  gyroMaxAngleDeg?: number;
}

export const INITIAL_NAME_CARD_TRANSFORM: NameCardTransformState = {
  rotateX: 0,
  rotateY: 0,
  translateX: 0,
  translateY: 0,
  avatarX: 0,
  avatarY: 0,
  textX: 0,
  textY: 0,
  bottomX: 0,
  bottomY: 0,
  glareX: 50,
  glareY: 50,
  glareOpacity: 0,
};

export function clampUnit(value: number, min = -1, max = 1): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(min, Math.min(max, value));
}

/**
 * Softly shapes normalized input in [-1, 1] so motion near the edges of the card
 * decelerates gracefully rather than hitting a hard linear stop.
 */
export function softShapeUnit(value: number): number {
  const c = clampUnit(value, -1, 1);
  return c * (1 - 0.18 * c * c);
}

/**
 * Computes normalized [-1, 1] pointer coordinates from a mouse or touch position
 * relative to the name card's bounding rectangle.
 */
export function computePointerNormalizedOffset(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): NameCardMotionTarget {
  if (rect.width <= 0 || rect.height <= 0) {
    return { nx: 0, ny: 0 };
  }
  const rawX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const rawY = ((clientY - rect.top) / rect.height) * 2 - 1;
  return {
    nx: softShapeUnit(rawX),
    ny: softShapeUnit(rawY),
  };
}

/**
 * Computes normalized [-1, 1] motion offset from DeviceOrientationEvent angles
 * (`beta` front-to-back tilt in [-180, 180], `gamma` left-to-right tilt in [-90, 90]),
 * accounting for a neutral holding pitch baseline and device screen orientation angle.
 */
export function computeGyroNormalizedOffset(
  beta: number | null,
  gamma: number | null,
  baselineBeta = 42,
  screenOrientationAngle = 0,
  maxAngleDeg = 28,
): NameCardMotionTarget {
  if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
    return { nx: 0, ny: 0 };
  }

  const safeMax = Math.max(10, maxAngleDeg);
  const deltaBeta = beta - baselineBeta;
  const deltaGamma = gamma;

  let rawX = deltaGamma / safeMax;
  let rawY = deltaBeta / safeMax;

  // Remap axes when tablet or phone is held in landscape orientation
  const normalizedAngle = ((screenOrientationAngle % 360) + 360) % 360;
  if (normalizedAngle === 90) {
    rawX = -deltaBeta / safeMax;
    rawY = deltaGamma / safeMax;
  } else if (normalizedAngle === 270) {
    rawX = deltaBeta / safeMax;
    rawY = -deltaGamma / safeMax;
  } else if (normalizedAngle === 180) {
    rawX = -deltaGamma / safeMax;
    rawY = -deltaBeta / safeMax;
  }

  return {
    nx: softShapeUnit(rawX),
    ny: softShapeUnit(rawY),
  };
}

/**
 * Converts a normalized [-1, 1] target offset into 3D rotation, translation,
 * and multi-layer parallax coordinates for the Name Card.
 */
export function computeNameCardTargetTransform(
  target: NameCardMotionTarget,
  config: NameCardMotionConfig = {},
): NameCardTransformState {
  const maxTiltDeg = config.maxTiltDeg ?? 8.5;
  const maxTranslatePx = config.maxTranslatePx ?? 10;
  const maxAvatarParallaxPx = config.maxAvatarParallaxPx ?? 8;
  const maxTextParallaxPx = config.maxTextParallaxPx ?? 5;

  const nx = clampUnit(target.nx, -1, 1);
  const ny = clampUnit(target.ny, -1, 1);
  const magnitude = Math.min(1, Math.hypot(nx, ny));

  return {
    // Tilts toward the direction of movement in 3D space
    rotateX: Number((-ny * maxTiltDeg).toFixed(3)),
    rotateY: Number((nx * maxTiltDeg).toFixed(3)),
    // Subtly moves in the corresponding direction
    translateX: Number((nx * maxTranslatePx).toFixed(3)),
    translateY: Number((ny * maxTranslatePx).toFixed(3)),
    // Multi-plane inner parallax depth
    avatarX: Number((nx * maxAvatarParallaxPx).toFixed(3)),
    avatarY: Number((ny * maxAvatarParallaxPx).toFixed(3)),
    textX: Number((nx * maxTextParallaxPx).toFixed(3)),
    textY: Number((ny * maxTextParallaxPx).toFixed(3)),
    bottomX: Number((nx * (maxTextParallaxPx * 0.7)).toFixed(3)),
    bottomY: Number((ny * (maxTextParallaxPx * 0.7)).toFixed(3)),
    // Subtle specular light follow
    glareX: Number((50 + nx * 38).toFixed(2)),
    glareY: Number((50 + ny * 38).toFixed(2)),
    glareOpacity: Number((magnitude * 0.16).toFixed(3)),
  };
}

/**
 * Steps the current Name Card transform state toward the target state using
 * frame-rate-independent exponential smoothing (`requestAnimationFrame` delta).
 */
export function stepDampedNameCardTransform(
  current: NameCardTransformState,
  target: NameCardTransformState,
  dtMs: number,
  dampingSpeed = 10.5,
): { state: NameCardTransformState; settled: boolean } {
  const safeDt = Math.max(1, Math.min(64, Number.isFinite(dtMs) ? dtMs : 16.67));
  const alpha = 1 - Math.exp((-dampingSpeed * safeDt) / 1000);

  const lerp = (a: number, b: number) => a + (b - a) * alpha;

  const next: NameCardTransformState = {
    rotateX: lerp(current.rotateX, target.rotateX),
    rotateY: lerp(current.rotateY, target.rotateY),
    translateX: lerp(current.translateX, target.translateX),
    translateY: lerp(current.translateY, target.translateY),
    avatarX: lerp(current.avatarX, target.avatarX),
    avatarY: lerp(current.avatarY, target.avatarY),
    textX: lerp(current.textX, target.textX),
    textY: lerp(current.textY, target.textY),
    bottomX: lerp(current.bottomX, target.bottomX),
    bottomY: lerp(current.bottomY, target.bottomY),
    glareX: lerp(current.glareX, target.glareX),
    glareY: lerp(current.glareY, target.glareY),
    glareOpacity: lerp(current.glareOpacity, target.glareOpacity),
  };

  const maxDelta = Math.max(
    Math.abs(next.rotateX - target.rotateX),
    Math.abs(next.rotateY - target.rotateY),
    Math.abs(next.translateX - target.translateX),
    Math.abs(next.translateY - target.translateY),
    Math.abs(next.avatarX - target.avatarX),
    Math.abs(next.avatarY - target.avatarY),
  );

  if (maxDelta < 0.008) {
    return { state: { ...target }, settled: true };
  }

  return { state: next, settled: false };
}
