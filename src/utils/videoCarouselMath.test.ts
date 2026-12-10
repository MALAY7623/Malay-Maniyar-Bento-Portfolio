import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeScrollLeftToCenterCard,
  computeVideoCardFocusStyle,
  findCenteredVideoIndex,
} from './videoCarouselMath';

test('computeVideoCardFocusStyle peaks scale and opacity at viewport center and scales down off-center', () => {
  const viewportCenter = 500;
  const span = 300;

  const centered = computeVideoCardFocusStyle(500, viewportCenter, span);
  const slightlyRight = computeVideoCardFocusStyle(650, viewportCenter, span);
  const farLeft = computeVideoCardFocusStyle(100, viewportCenter, span);

  assert.equal(centered.focusWeight, 1);
  assert.equal(centered.scale, 1.045);
  assert.equal(centered.opacity, 1);
  assert.equal(centered.translateY, 0);

  assert.ok(slightlyRight.scale < centered.scale && slightlyRight.scale > farLeft.scale);
  assert.ok(slightlyRight.opacity < centered.opacity && slightlyRight.opacity > farLeft.opacity);
  assert.ok(farLeft.translateY > slightlyRight.translateY);
});

test('findCenteredVideoIndex identifies the video closest to viewport center in both directions', () => {
  const cardCenters = [180, 500, 820, 1140];
  assert.equal(findCenteredVideoIndex(cardCenters, 210), 0);
  assert.equal(findCenteredVideoIndex(cardCenters, 490), 1);
  assert.equal(findCenteredVideoIndex(cardCenters, 800), 2);
  assert.equal(findCenteredVideoIndex(cardCenters, 1100), 3);
});

test('computeScrollLeftToCenterCard aligns target card with container center within scroll bounds', () => {
  // Card at offsetLeft 600, width 300 (center = 750), container width 900 (half = 450) -> scrollLeft = 300
  const target = computeScrollLeftToCenterCard(600, 300, 900, 1200);
  assert.equal(target, 300);

  // Clamps to 0 and maxScrollLeft
  assert.equal(computeScrollLeftToCenterCard(50, 300, 900, 1200), 0);
  assert.equal(computeScrollLeftToCenterCard(1800, 300, 900, 1200), 1200);
});
