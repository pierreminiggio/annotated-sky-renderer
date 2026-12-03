import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOV_DEG } from '../lib/projection.js';
import { LONG_RANGE_NEAR, apparentAltitudeKm, discFraction, gazeAt, lookEnvelope, lookSeconds, nearPlane, planeFar } from '../lib/gaze.js';

const MARS = 3389.5;
const enlarge = { startDiscFraction: 0.26, naturalBelowKm: 12000 };
const START = 78340000;

test('without an enlargement the camera is where the episode says (the Moon episode)', () => {
  assert.equal(apparentAltitudeKm(7500, 1737.4, undefined, 7500), 7500);
  assert.equal(apparentAltitudeKm(78340000, MARS, undefined, START), 78340000);
});

test('far away the body is shown at a readable size with the same lens, and grows as the ship closes in', () => {
  const start = apparentAltitudeKm(START, MARS, enlarge, START);
  assert.ok(start < 10 * MARS && start > 3 * MARS, `drawn from ${start} km`);
  assert.ok(Math.abs(discFraction(start, MARS, FOV_DEG) - 0.26) < 1e-9, 'the disc is 26% of the picture height');
  let previous = Infinity;

  for (const h of [START, 3e7, 1e7, 1e6, 1e5, 3e4, 12000, 8000]) {
    const shown = apparentAltitudeKm(h, MARS, enlarge, START);
    assert.ok(shown < previous, `${h} km: drawn from ${shown}`);
    previous = shown;
  }
});

test('the disc grows steadily with each factor of closeness', () => {
  let previous = 0;

  for (const h of [START, 3e7, 1e7, 1e6, 1e5, 3e4, 12000, 6000]) {
    const fraction = discFraction(apparentAltitudeKm(h, MARS, enlarge, START), MARS, FOV_DEG);
    assert.ok(fraction > previous, `${h} km: ${fraction}`);
    previous = fraction;
  }
});

test('from the altitude where the natural view takes over, the real altitude is used (no jump)', () => {
  assert.ok(Math.abs(apparentAltitudeKm(12000, MARS, enlarge, START) - 12000) < 1e-6);
  assert.equal(apparentAltitudeKm(5000, MARS, enlarge, START), 5000);
  assert.ok(Math.abs(apparentAltitudeKm(12001, MARS, enlarge, START) - 12001) < 1, 'continuous: one km further changes the drawing by less than one km');
});

const look = { at: 10, turn: 3, hold: 4, yawDeg: -30, pitchDeg: 8 };

test('a look turns the camera aside, holds, and turns back (an excursion)', () => {
  assert.equal(lookSeconds(look), 10);
  assert.equal(lookEnvelope(look, 9), 0);
  assert.equal(lookEnvelope(look, 11.5), 0.5);
  assert.equal(lookEnvelope(look, 13), 1);
  assert.equal(lookEnvelope(look, 18.5), 0.5);
  assert.equal(lookEnvelope(look, 20), 0);
});

test('the camera only turns: no lens change, and it faces the body again once the look is over', () => {
  const chapter = { looks: [look] };

  for (const t of [0, 9.9, 20, 20.1, 40]) {
    assert.deepEqual(gazeAt(chapter, t), { yawDeg: 0, pitchDeg: 0, swing: 0, look: null }, `t=${t}`);
  }

  const held = gazeAt(chapter, 14);
  assert.equal(held.yawDeg, -30);
  assert.equal(held.pitchDeg, 8);
  assert.equal(held.swing, 1);
  assert.equal('fovDeg' in held || 'widen' in held, false, 'the lens is not part of a look');
});

test('the turn is smooth, like a head: eased at both ends, steady in between, never a jump', () => {
  const chapter = { looks: [look] };
  let previous = 0;
  let biggestStep = 0;

  for (let t = 10; t <= 13; t += 1 / 30) {
    const yaw = Math.abs(gazeAt(chapter, t).yawDeg);
    assert.ok(yaw >= previous - 1e-9, 'monotonic on the way out');
    biggestStep = Math.max(biggestStep, yaw - previous);
    previous = yaw;
  }

  assert.ok(biggestStep < 30 * 1.6 / (3 * 30), `no frame turns more than 1.6x the average speed: ${biggestStep}`);
  assert.ok(Math.abs(gazeAt(chapter, 10 + 1 / 30).yawDeg) < 1.2, 'starts gently (about 1 degree in the first frame, not 10)');
});

test('a look that tracks an object follows its direction, scaled by how far the camera has swung', () => {
  const chapter = { looks: [{ at: 0, turn: 2, hold: 6, track: 'eros' }] };
  const track = (id, t) => (id === 'eros' ? { yawDeg: -60 + 10 * t, pitchDeg: 5 } : null);
  const held = gazeAt(chapter, 4, { track });
  assert.equal(held.yawDeg, -20);
  assert.equal(held.pitchDeg, 5);
  assert.equal(gazeAt(chapter, 20, { track }).yawDeg, 0);
  assert.equal(gazeAt(chapter, 4).yawDeg, 0, 'nothing to track: faces the body');
});

test('near plane: tiny only for chapters with a close object', () => {
  assert.equal(nearPlane({ altitudeKm: 7500 }, 1737.4, false), Math.max(0.00005, (7500 / 1737.4) * 0.2));
  assert.equal(nearPlane({ altitudeKm: 2e7 }, MARS, true), LONG_RANGE_NEAR);
});

test('far plane: 100 body radii close up, beyond the body when the camera is far (the thumbnails use it)', () => {
  assert.equal(planeFar({ altitudeKm: 300 }, MARS), 100);
  assert.ok(planeFar({ altitudeKm: 2e7 }, MARS) > (2e7 + MARS) / MARS);
});
