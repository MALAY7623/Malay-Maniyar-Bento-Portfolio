import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGyroNormalizedOffset,
  computeNameCardTargetTransform,
  computePointerNormalizedOffset,
  INITIAL_NAME_CARD_TRANSFORM,
  stepDampedNameCardTransform,
} from './nameCardMotion';

test('computePointerNormalizedOffset maps cursor position to directional [-1, 1] offsets', () => {
  const rect = { left: 100, top: 200, width: 400, height: 600 };

  // Center of card -> (0, 0)
  const center = computePointerNormalizedOffset(300, 500, rect);
  assert.equal(center.nx, 0);
  assert.equal(center.ny, 0);

  // Move mouse to the right and down -> positive nx, positive ny
  const bottomRight = computePointerNormalizedOffset(480, 760, rect);
  assert.ok(bottomRight.nx > 0.6);
  assert.ok(bottomRight.ny > 0.6);

  // Move mouse to the left and up -> negative nx, negative ny
  const topLeft = computePointerNormalizedOffset(120, 240, rect);
  assert.ok(topLeft.nx < -0.6);
  assert.ok(topLeft.ny < -0.6);
});

test('computeGyroNormalizedOffset maps device tilt relative to holding pitch baseline', () => {
  // Neutral posture at baselineBeta = 42, gamma = 0 -> (0, 0)
  const neutral = computeGyroNormalizedOffset(42, 0, 42, 0);
  assert.equal(neutral.nx, 0);
  assert.equal(neutral.ny, 0);

  // Tilt device right (gamma > 0) and forward/down (beta > 42)
  const tiltedRightForward = computeGyroNormalizedOffset(58, 16, 42, 0);
  assert.ok(tiltedRightForward.nx > 0.4);
  assert.ok(tiltedRightForward.ny > 0.4);

  // Tilt device left (gamma < 0) and backward/up (beta < 42)
  const tiltedLeftBack = computeGyroNormalizedOffset(26, -16, 42, 0);
  assert.ok(tiltedLeftBack.nx < -0.4);
  assert.ok(tiltedLeftBack.ny < -0.4);
});

test('computeNameCardTargetTransform produces 3D rotation, directional shift, and inner parallax', () => {
  const target = computeNameCardTargetTransform({ nx: 0.5, ny: -0.5 });
  // Moving right (nx > 0) rotates Y positively and translates X right
  assert.ok(target.rotateY > 0);
  assert.ok(target.translateX > 0);
  assert.ok(target.avatarX > target.textX);
  // Moving up (ny < 0) rotates X positively and translates Y up (negative)
  assert.ok(target.rotateX > 0);
  assert.ok(target.translateY < 0);
});

test('stepDampedNameCardTransform smoothly converges toward target and settles', () => {
  const target = computeNameCardTargetTransform({ nx: 0.8, ny: 0.4 });
  let current = { ...INITIAL_NAME_CARD_TRANSFORM };
  let settled = false;

  for (let i = 0; i < 90; i++) {
    const res = stepDampedNameCardTransform(current, target, 16.67, 12);
    current = res.state;
    settled = res.settled;
    if (settled) break;
  }

  assert.equal(settled, true);
  assert.equal(current.rotateX, target.rotateX);
  assert.equal(current.rotateY, target.rotateY);
  assert.equal(current.translateX, target.translateX);
});
