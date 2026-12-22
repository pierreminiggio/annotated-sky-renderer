import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCartesian } from '../lib/camera.js';
import { mapDirection } from '../lib/orientation.js';
import { activeLens, activeTargets, nearInfraredFilter, sensorLevel } from '../lib/overlays.js';
import { projectSurfacePoint } from '../lib/projection.js';

const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} vs ${b}`);

test('a map point turns up where the camera convention says: lon 0 on +z, east towards +x, north up', () => {
  for (const [lon, lat] of [[0, 0], [90, 0], [-90, 0], [180, 0], [0, 90], [-11.4, -43.3], [190, -53], [59, 17]]) {
    const direction = mapDirection(lon, lat);
    const expected = toCartesian(1, lon, lat);
    direction.forEach((component, i) => near(component, expected[i], 1e-9));
  }
});

const view = { bodyRadiusKm: 1737.4, width: 1920, height: 1080 };

test('the point the camera looks at lands in the middle of the screen', () => {
  const p = projectSurfacePoint({ lonDeg: 0, latDeg: 0, radiusKm: 100 }, { altitudeKm: 5000, lonDeg: 0, latDeg: 0 }, view);
  assert.equal(p.visible, true);
  near(p.x, 960, 1e-6);
  near(p.y, 540, 1e-6);
  assert.ok(p.radiusPx > 0);
});

test('east is on the right and north is up', () => {
  const camera = { altitudeKm: 5000, lonDeg: 0, latDeg: 0 };
  const east = projectSurfacePoint({ lonDeg: 20, latDeg: 0 }, camera, view);
  const north = projectSurfacePoint({ lonDeg: 0, latDeg: 20 }, camera, view);
  assert.ok(east.x > 960);
  near(east.y, 540, 1e-6);
  assert.ok(north.y < 540);
});

test('the far side is not visible, and the limb is the horizon', () => {
  const camera = { altitudeKm: 5000, lonDeg: 0, latDeg: 0 };
  assert.equal(projectSurfacePoint({ lonDeg: 180, latDeg: 0 }, camera, view).visible, false);
  assert.equal(projectSurfacePoint({ lonDeg: 70, latDeg: 0 }, camera, view).visible, true);
  assert.equal(projectSurfacePoint({ lonDeg: 80, latDeg: 0 }, camera, view).visible, false);
});

test('a bigger spot is bigger on screen, and a closer camera makes it bigger too', () => {
  const far = { altitudeKm: 9000, lonDeg: 0, latDeg: 0 };
  const close = { altitudeKm: 2000, lonDeg: 0, latDeg: 0 };
  const small = projectSurfacePoint({ lonDeg: 0, latDeg: 0, radiusKm: 50 }, far, view).radiusPx;
  assert.ok(projectSurfacePoint({ lonDeg: 0, latDeg: 0, radiusKm: 500 }, far, view).radiusPx > small);
  assert.ok(projectSurfacePoint({ lonDeg: 0, latDeg: 0, radiusKm: 50 }, close, view).radiusPx > small);
});

test('looking straight down a pole does not break the projection', () => {
  const p = projectSurfacePoint({ lonDeg: 10, latDeg: -89 }, { altitudeKm: 600, lonDeg: 0, latDeg: -90 }, view);
  assert.equal(p.visible, true);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

const chapter = {
  duration: 40,
  targets: [
    { at: 10, lonDeg: 1, latDeg: 2, radiusKm: 100 },
    { at: 10, lonDeg: 3, latDeg: 4, radiusKm: 50, duration: 3 },
  ],
  lens: [{ at: 20, duration: 8, epoch: 'lava', label: 'X', lonDeg: 0, latDeg: 0 }],
  sensors: [{ mode: 'infrared', from: 30 }],
};

test('targets are shown together, close in, and leave', () => {
  assert.equal(activeTargets(chapter, 9.9).length, 0);
  assert.equal(activeTargets(chapter, 10.1).length, 2, 'several at once');
  assert.ok(activeTargets(chapter, 10.1)[0].appear < 0.2);
  assert.equal(activeTargets(chapter, 11).at(0).appear, 1);
  assert.equal(activeTargets(chapter, 13.5).length, 1, 'the short one left');
  assert.ok(activeTargets(chapter, 15.8)[0].alpha < 0.5, 'fading out');
  assert.equal(activeTargets(chapter, 16.1).length, 0, 'default duration is 6 s');
});

test('the lens opens, stays, closes', () => {
  assert.equal(activeLens(chapter, 19), null);
  assert.ok(activeLens(chapter, 20.1).open < 0.2);
  assert.equal(activeLens(chapter, 24).open, 1);
  assert.equal(activeLens(chapter, 24).epoch, 'lava');
  assert.ok(activeLens(chapter, 27.8).open < 0.5);
  assert.equal(activeLens(chapter, 28), null);
});

test('the infrared imager fades in, stays until the end of the chapter, and can start on', () => {
  assert.equal(sensorLevel(chapter, 29), 0);
  assert.ok(sensorLevel(chapter, 30.5) > 0 && sensorLevel(chapter, 30.5) < 1);
  assert.equal(sensorLevel(chapter, 35), 1);
  assert.equal(sensorLevel(chapter, 40), 1, 'no fade-out when it stays on to the end of the chapter');
  assert.equal(sensorLevel({ duration: 30, sensors: [{ mode: 'infrared', from: 0 }] }, 0), 1, 'already on at the start');
  const fading = { duration: 30, sensors: [{ mode: 'infrared', from: 0, to: 8 }] };
  assert.equal(sensorLevel(fading, 0), 1);
  assert.ok(sensorLevel(fading, 7.5) < 0.5);
  assert.equal(sensorLevel(fading, 9), 0);
});

test('each imager has its own level: the 938 nm one does not light the infrared one', () => {
  const both = { duration: 20, sensors: [{ mode: 'infrared', from: 0, to: 6 }, { mode: 'nearinfrared', from: 10 }] };
  assert.equal(sensorLevel(both, 2, 'infrared'), 1);
  assert.equal(sensorLevel(both, 2, 'nearinfrared'), 0);
  assert.equal(sensorLevel(both, 15, 'infrared'), 0);
  assert.equal(sensorLevel(both, 15, 'nearinfrared'), 1);
  assert.equal(sensorLevel(both, 2), 1, 'the infrared imager is the default');
  assert.equal(nearInfraredFilter(0), 'none');
  assert.match(nearInfraredFilter(1), /grayscale/);
});
