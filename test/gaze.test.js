import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOV_DEG } from '../lib/projection.js';
import { LONG_RANGE_NEAR, discFraction, gazeAt, lensFovDeg, lookEnvelope, lookSeconds, nearPlane, planeFar } from '../lib/gaze.js';

const MARS = 3389.5;
const lens = { startDiscFraction: 0.26, wideBelowKm: 12000 };
const START = 78340000;

test('without a lens the camera keeps the wide lens of the Moon episode', () => {
  assert.equal(lensFovDeg(7500, 1737.4, undefined, 7500), FOV_DEG);
  assert.equal(lensFovDeg(78340000, MARS, undefined, START), FOV_DEG);
});

test('far away the long-range lens frames the body at the chosen size, and widens as the ship closes in', () => {
  const start = lensFovDeg(START, MARS, lens, START);
  assert.ok(start < 0.05, `a telephoto of ${start} degrees`);
  assert.ok(Math.abs(discFraction(START, MARS, start) - 0.26) < 1e-6, 'the disc is 26% of the picture height');
  let previous = 0;

  for (const h of [START, 3e7, 1e7, 1e6, 1e5, 3e4, 12000]) {
    const fov = lensFovDeg(h, MARS, lens, START);
    assert.ok(fov > previous, `${h} km: ${fov}`);
    previous = fov;
  }
});

test('the lens reaches the wide lens exactly where the natural view takes over (no jump)', () => {
  assert.ok(Math.abs(lensFovDeg(12000, MARS, lens, START) - FOV_DEG) < 1e-6);
  assert.equal(lensFovDeg(5000, MARS, lens, START), FOV_DEG);
  assert.ok(Math.abs(lensFovDeg(12001, MARS, lens, START) - FOV_DEG) < 0.01, 'continuous');
});

test('the disc grows steadily while the lens widens (distance is felt as growth)', () => {
  let previous = 0;

  for (const h of [START, 3e7, 1e7, 1e6, 1e5, 3e4, 12000, 6000]) {
    const fraction = discFraction(h, MARS, lensFovDeg(h, MARS, lens, START));
    assert.ok(fraction > previous, `${h} km: ${fraction}`);
    previous = fraction;
  }
});

const look = { at: 10, turn: 3, hold: 4, yawDeg: -30, pitchDeg: 8, fovDeg: 40 };

test('a look turns the camera aside, holds, and turns back (an excursion)', () => {
  assert.equal(lookSeconds(look), 10);
  assert.equal(lookEnvelope(look, 9), 0);
  assert.equal(lookEnvelope(look, 10), 0);
  assert.equal(lookEnvelope(look, 11.5), 0.5);
  assert.equal(lookEnvelope(look, 13), 1);
  assert.equal(lookEnvelope(look, 15), 1);
  assert.equal(lookEnvelope(look, 18.5), 0.5);
  assert.equal(lookEnvelope(look, 20), 0);
  assert.equal(lookEnvelope(look, 25), 0);
});

test('the camera is facing the body again, and back on the base lens, once the look is over', () => {
  const chapter = { looks: [look] };

  for (const t of [0, 9.9, 20, 20.1, 40]) {
    assert.deepEqual(gazeAt(chapter, t), { yawDeg: 0, pitchDeg: 0, fovDeg: null, widen: 0, swing: 0, look: null }, `t=${t}`);
  }

  const held = gazeAt(chapter, 14);
  assert.equal(held.yawDeg, -30);
  assert.equal(held.pitchDeg, 8);
  assert.equal(held.fovDeg, 40);
  assert.equal(held.widen, 1);
});

test('the lens widens before the camera swings, and the camera swings back before the lens narrows', () => {
  const chapter = { looks: [look] };
  const out = gazeAt(chapter, 10.75); // a quarter of the way out
  assert.ok(out.widen > 0.2 && out.swing < 0.01, `widen ${out.widen}, swing ${out.swing}`);
  const back = gazeAt(chapter, 19.25); // the same, going back
  assert.ok(back.widen > 0.2 && back.swing < 0.01);
  const mid = gazeAt(chapter, 11.5);
  assert.equal(mid.widen, 1);
  assert.ok(mid.swing > 0.05 && mid.swing < 0.8);
  // yaw is monotonic on the way out
  let previous = 0;

  for (let t = 10; t <= 13; t += 0.25) {
    const yaw = Math.abs(gazeAt(chapter, t).yawDeg);
    assert.ok(yaw >= previous - 1e-9);
    previous = yaw;
  }
});

test('a look that tracks an object follows its direction, scaled by how far the camera has swung', () => {
  const chapter = { looks: [{ at: 0, turn: 2, hold: 6, track: 'eros', fovDeg: 40 }] };
  const track = (id, t) => (id === 'eros' ? { yawDeg: -60 + 10 * t, pitchDeg: 5 } : null);
  const held = gazeAt(chapter, 4, { track });
  assert.equal(held.yawDeg, -20);
  assert.equal(held.pitchDeg, 5);
  assert.equal(gazeAt(chapter, 20, { track }).yawDeg, 0);
  assert.equal(gazeAt(chapter, 4).yawDeg, 0, 'nothing to track: faces the body');
});

test('depth range: tiny near plane only for chapters with a close object, far plane beyond the body', () => {
  assert.equal(nearPlane({ altitudeKm: 7500 }, 1737.4, false), Math.max(0.00005, (7500 / 1737.4) * 0.2));
  assert.equal(nearPlane({ altitudeKm: 2e7 }, MARS, true), LONG_RANGE_NEAR);
  assert.ok(nearPlane({ altitudeKm: 2e7 }, MARS, false) > 100);
  assert.ok(planeFar({ altitudeKm: 2e7 }, MARS) > (2e7 + MARS) / MARS);
  assert.equal(planeFar({ altitudeKm: 300 }, MARS), 100, 'close up the old far plane stays');
});
