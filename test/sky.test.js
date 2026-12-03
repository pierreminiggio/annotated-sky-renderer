import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCartesian } from '../lib/camera.js';
import { cameraBasis } from '../lib/projection.js';
import { flybyDistanceKm, flybyPosition, shipToScene, skyDirection, trackAngles, trackerFor } from '../lib/sky.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const flyby = { id: 'eros', closestAt: 10, closestKm: 60, speedKmS: 8, side: 'left', sizeKm: [34.4, 11.2, 11.2] };

test('a sky object sits at infinity, in the direction of a longitude and latitude (same convention as the camera)', () => {
  assert.deepEqual(skyDirection({ lonDeg: 30, latDeg: 10 }), toCartesian(1, 30, 10));
  near(Math.hypot(...skyDirection({ lonDeg: -75, latDeg: 33 })), 1);
});

test('an asteroid passing the ship comes from ahead, is closest at the chosen time, and falls behind', () => {
  assert.deepEqual(flybyPosition(flyby, 10), [-60, 0, 0], 'on the left, level with the ship');
  assert.ok(flybyPosition(flyby, 5)[2] > 0, 'ahead before');
  assert.ok(flybyPosition(flyby, 15)[2] < 0, 'behind after');
  near(flybyPosition(flyby, 5)[2], 40);
  assert.deepEqual(flybyPosition({ ...flyby, side: 'right' }, 10), [60, 0, 0]);
  assert.equal(flybyPosition({ ...flyby, heightKm: 15 }, 10)[1], 15);
});

test('the distance to the asteroid is smallest at the closest approach', () => {
  assert.equal(flybyDistanceKm(flyby, 10), 60);
  for (const t of [0, 4, 8, 9.9, 10.1, 12, 20]) {
    assert.ok(flybyDistanceKm(flyby, t) > 60, `t=${t}`);
  }
});

test('the angles that point the camera at a position in the ship frame', () => {
  assert.deepEqual(trackAngles([0, 0, 100]), { yawDeg: 0, pitchDeg: 0 });
  near(trackAngles([100, 0, 100]).yawDeg, 45);
  near(trackAngles([-50, 0, 0]).yawDeg, -90);
  near(trackAngles([0, 100, 100]).pitchDeg, 45);
  near(trackAngles([10, 0, -10]).yawDeg, 135, 1e-9);
});

test('tracking an asteroid with those angles puts it in the middle of the picture', () => {
  const basis = cameraBasis({ altitudeKm: 2e7, lonDeg: 10, latDeg: 5 }, 3389.5, trackAngles(flybyPosition(flyby, 8)));
  const p = flybyPosition(flyby, 8);
  const dir = [0, 1, 2].map((i) => basis.ship.right[i] * p[0] + basis.ship.up[i] * p[1] + basis.ship.forward[i] * p[2]);
  const n = Math.hypot(...dir);
  near(dir[0] / n, basis.forward[0], 1e-9);
  near(dir[1] / n, basis.forward[1], 1e-9);
  near(dir[2] / n, basis.forward[2], 1e-9);
});

test('a position in the ship frame becomes a position in the scene (body radii) around the camera', () => {
  const basis = cameraBasis({ altitudeKm: 2e7, lonDeg: 10, latDeg: 5 }, 3389.5);
  const scene = shipToScene(basis, [0, 0, 3389.5], 3389.5); // one body radius ahead
  near(scene[0], basis.eye[0] + basis.ship.forward[0], 1e-9);
  near(scene[1], basis.eye[1] + basis.ship.forward[1], 1e-9);
  near(scene[2], basis.eye[2] + basis.ship.forward[2], 1e-9);
  assert.deepEqual(shipToScene(basis, [0, 0, 0], 3389.5), basis.eye);
});

test('trackerFor answers for the asteroids of one chapter only', () => {
  const track = trackerFor({ flybys: [flyby] });
  assert.deepEqual(track('eros', 10), { yawDeg: -90, pitchDeg: 0 });
  assert.equal(track('nope', 10), null);
  assert.equal(trackerFor({})('eros', 10), null);
});

test('the Sun as the camera sees it: the same direction, in the camera frame (x right, y up, z towards the viewer)', async () => {
  const { sunInCameraFrame } = await import('../lib/sky.js');
  const basis = cameraBasis({ altitudeKm: 5e4, lonDeg: -55, latDeg: 14 }, 3389.5);
  const toward = (v) => [0, 1, 2].reduce((s, i) => s + v[i] * basis.forward[i], 0);
  // the Sun straight ahead is straight away from the viewer: z negative
  const ahead = sunInCameraFrame(basis.forward.map((x) => x * 5), basis);
  assert.ok(Math.abs(ahead[0]) < 1e-9 && Math.abs(ahead[1]) < 1e-9 && ahead[2] < 0);
  // the Sun on the right of the camera lands on +x
  const right = sunInCameraFrame(basis.right.map((x) => x * 3), basis);
  assert.ok(right[0] > 2.99 && Math.abs(right[2]) < 1e-9);
  const behind = sunInCameraFrame(basis.forward.map((x) => -x), basis);
  assert.ok(behind[2] > 0.99, 'a Sun behind the camera lights what the camera sees');
  assert.ok(Math.abs(Math.hypot(...sunInCameraFrame([-5.8, 1.25, -1], basis)) - Math.hypot(-5.8, 1.25, -1)) < 1e-9, 'a rotation keeps the length');
  assert.ok(toward(basis.forward) > 0.99);
});
