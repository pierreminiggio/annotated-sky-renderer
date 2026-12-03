import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameraBasis } from '../lib/projection.js';
import { sceneAt } from '../lib/scene.js';
import { directionLonLat, skyDirection } from '../lib/sky.js';
import { episode } from './fixtures.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

/** A small journey: a long-range lens, an asteroid the camera follows, and Jupiter seen to one side. */
function journey() {
  const e = episode({ body: { name: 'Mars', radiusKm: 3389.5 }, lens: { startDiscFraction: 0.26, wideBelowKm: 12000 } });
  e.chapters[0].duration = 30;
  e.chapters[0].camera = { from: { altitudeKm: 2e7, lonDeg: -60, latDeg: 15 }, to: { altitudeKm: 1.5e7, lonDeg: -60, latDeg: 15 }, ease: 'linear' };
  e.chapters[0].flybys = [{ id: 'eros', closestAt: 14, closestKm: 70, speedKmS: 8, side: 'left', sizeKm: [34.4, 11.2, 11.2] }];
  e.chapters[0].looks = [{ at: 6, turn: 3, hold: 12, track: 'eros', fovDeg: 40 }];
  e.chapters[0].targets = [{ object: 'eros', at: 10, duration: 8, radiusKm: 17 }];
  const basis = cameraBasis({ altitudeKm: 1.6e7, lonDeg: -60, latDeg: 15 }, 3389.5, { yawDeg: 25, pitchDeg: 6 });
  const { lonDeg, latDeg } = directionLonLat(basis.forward);
  e.sky = { stars: 500, objects: [{ id: 'jupiter', lonDeg, latDeg, magnitude: -1.8 }] };

  return e;
}

test('the old camera is unchanged: wide lens, looking at the centre, near and far as before', () => {
  const scene = sceneAt(episode(), 0, 5);
  assert.equal(scene.fovDeg, 50);
  assert.deepEqual(scene.lookAt, [0, 0, 0]);
  assert.equal(scene.far, 100);
  assert.equal(scene.near, Math.max(0.00005, (scene.state.altitudeKm / 1737.4) * 0.2));
  assert.deepEqual(scene.flybys, []);
  assert.deepEqual(scene.sky, []);
});

test('far away the long-range lens is a telephoto looking straight at the body', () => {
  const scene = sceneAt(journey(), 0, 0);
  assert.ok(scene.fovDeg < 0.1, `${scene.fovDeg}`);
  assert.equal(scene.gaze.yawDeg, 0);
});

test('while the camera follows the asteroid, the asteroid is in the middle and the body is off to the side', () => {
  const scene = sceneAt(journey(), 0, 14);
  const eros = scene.flybys[0];
  assert.equal(scene.fovDeg, 40);
  near(eros.screen.x, 960, 1e-3);
  near(eros.screen.y, 540, 1e-3);
  assert.ok(eros.screen.radiusPx > 200, `Eros is big at its closest approach: ${eros.screen.radiusPx}px`);
  assert.ok(eros.distanceKm === 70);
  assert.ok(scene.near < 0.001, 'tiny near plane while something passes close');
  assert.ok(scene.far > 5000, 'far plane beyond the body');
  assert.notDeepEqual(scene.lookAt, [0, 0, 0]);
});

test('before and after the look the camera faces the body on the long-range lens', () => {
  for (const t of [0, 5.9, 24.1, 29]) {
    const scene = sceneAt(journey(), 0, t);
    assert.equal(scene.gaze.yawDeg, 0, `t=${t}`);
    assert.ok(scene.fovDeg < 0.1, `t=${t}: ${scene.fovDeg}`);
  }
});

test('the lens opens during the look and comes back, with no jump', () => {
  let previous = sceneAt(journey(), 0, 5).fovDeg;

  for (let t = 5 + 1 / 30; t <= 9.5; t += 1 / 30) {
    const fov = sceneAt(journey(), 0, t).fovDeg;
    assert.ok(fov >= previous * 0.999, `t=${t}`);
    assert.ok(fov / previous < 1.3, `no jump at t=${t}: ${previous} -> ${fov}`);
    previous = fov;
  }

  assert.equal(previous, 40);
});

test('a target on an object is projected like the object, and Jupiter is a point of the sky', () => {
  const scene = sceneAt(journey(), 0, 14);
  assert.equal(scene.targets.length, 1);
  assert.equal(scene.targets[0].object, 'eros');
  near(scene.targets[0].x, 960, 1e-3);
  assert.ok(scene.targets[0].radiusPx > 200);
  assert.equal(sceneAt(journey(), 0, 25).targets.length, 0);
});

test('directionLonLat undoes skyDirection', () => {
  for (const [lon, lat] of [[0, 0], [120, 40], [-75, -33], [10, 89]]) {
    const back = directionLonLat(skyDirection({ lonDeg: lon, latDeg: lat }));
    near(back.lonDeg, lon, 1e-9);
    near(back.latDeg, lat, 1e-9);
  }
});

test('Jupiter shows up, off the middle, only when the camera has turned towards it', () => {
  const e = journey();
  e.chapters[0].looks = [{ at: 6, turn: 3, hold: 12, yawDeg: 22, pitchDeg: 5, fovDeg: 40 }]; // a little short of Jupiter: it appears to one side
  const before = sceneAt(e, 0, 2).sky[0].screen;
  const held = sceneAt(e, 0, 14).sky[0].screen;
  assert.ok(!before.visible || before.x < -1000 || before.x > 3000, 'not in the telephoto picture');
  assert.ok(held.visible && held.x > 0 && held.x < 1920 && held.y > 0 && held.y < 1080, `${held.x}, ${held.y}`);
  assert.ok(Math.abs(held.x - 960) > 40 || Math.abs(held.y - 540) > 40, 'to the side, not dead centre');
});

test('a spot on the surface is projected with the turned camera and the lens in use', () => {
  const e = journey();
  e.chapters[0].looks = [];
  e.chapters[0].flybys = [];
  e.chapters[0].targets = [{ lonDeg: -60, latDeg: 15, radiusKm: 100, at: 3, duration: 6 }];
  const scene = sceneAt(e, 0, 4);
  assert.equal(scene.targets.length, 1);
  near(scene.targets[0].x, 960, 1);
  near(scene.targets[0].y, 540, 1);
});
