import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCartesian } from '../lib/camera.js';
import { FOV_DEG, cameraBasis, projectDirection, projectPoint, projectSurfacePoint } from '../lib/projection.js';

const view = { bodyRadiusKm: 3389.5, width: 1920, height: 1080 };
const camera = { altitudeKm: 5000, lonDeg: 20, latDeg: 10 };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('without a gaze the camera looks at the centre of the body, as before', () => {
  const basis = cameraBasis(camera, view.bodyRadiusKm);
  const eye = toCartesian((3389.5 + 5000) / 3389.5, 20, 10);
  near(dot(basis.forward, eye), -Math.hypot(...eye));
  near(dot(basis.forward, basis.right), 0);
  near(dot(basis.forward, basis.up), 0);
  near(dot(basis.right, basis.up), 0);
  assert.ok(basis.up[1] > 0, 'up is up');
  const centre = projectPoint([0, 0, 0], basis, view);
  near(centre.x, 960, 1e-6);
  near(centre.y, 540, 1e-6);
});

test('projectSurfacePoint is unchanged when the gaze is zero or missing', () => {
  const spot = { lonDeg: 25, latDeg: 12, radiusKm: 100 };
  const a = projectSurfacePoint(spot, camera, view);
  const b = projectSurfacePoint(spot, camera, { ...view, gaze: { yawDeg: 0, pitchDeg: 0 }, fovDeg: FOV_DEG });
  assert.deepEqual(a, b);
  assert.ok(a.visible);
});

test('turning the camera to the right moves the body to the left of the picture', () => {
  const straight = projectPoint([0, 0, 0], cameraBasis(camera, view.bodyRadiusKm), view);
  const turned = projectPoint([0, 0, 0], cameraBasis(camera, view.bodyRadiusKm, { yawDeg: 20, pitchDeg: 0 }), view);
  assert.ok(turned.x < straight.x - 100, `${turned.x} vs ${straight.x}`);
  near(turned.y, straight.y, 40);
  const up = projectPoint([0, 0, 0], cameraBasis(camera, view.bodyRadiusKm, { yawDeg: 0, pitchDeg: 15 }), view);
  assert.ok(up.y > straight.y + 100, 'looking up moves the body down the picture');
});

test('a direction in the sky lands in the middle of the picture when the camera is turned exactly towards it', () => {
  for (const [yaw, pitch] of [[30, 8], [-45, 0], [90, -20], [-120, 30]]) {
    const basis = cameraBasis(camera, view.bodyRadiusKm, { yawDeg: yaw, pitchDeg: pitch });
    const p = projectDirection(basis.forward, basis, view);
    assert.ok(p.visible);
    near(p.x, 960, 1e-6);
    near(p.y, 540, 1e-6);
  }
});

test('a direction behind the camera is not visible, a direction beside it is visible only with a wide lens', () => {
  const basis = cameraBasis(camera, view.bodyRadiusKm);
  assert.ok(!projectDirection(basis.forward.map((x) => -x), basis, view).visible);
  const side = basis.forward.map((x, i) => x * Math.cos(0.5) + basis.right[i] * Math.sin(0.5)); // 28.6 degrees to the right
  const narrow = projectDirection(side, basis, { ...view, fovDeg: 0.05 });
  const wide = projectDirection(side, basis, { ...view, fovDeg: 40 });
  assert.ok(narrow.x > 1920 * 10, 'far outside a telephoto picture');
  assert.ok(wide.x > 960 && wide.x < 1920, 'inside a 40 degree picture');
});

test('the focal length follows the field of view: a narrower lens magnifies', () => {
  const basis = cameraBasis(camera, view.bodyRadiusKm);
  const wide = projectPoint([0.2, 0, 0], basis, { ...view, fovDeg: 50 });
  const narrow = projectPoint([0.2, 0, 0], basis, { ...view, fovDeg: 25 });
  assert.ok(Math.abs(narrow.x - 960) > Math.abs(wide.x - 960) * 1.9);
});

test('a point near the ship is sized by how close it is', () => {
  const basis = cameraBasis({ altitudeKm: 2e7, lonDeg: 0, latDeg: 0 }, view.bodyRadiusKm);
  const here = [basis.eye[0] + basis.forward[0] * 0.01, basis.eye[1] + basis.forward[1] * 0.01, basis.eye[2] + basis.forward[2] * 0.01];
  const p = projectPoint(here, basis, { ...view, radiusKm: 17, fovDeg: 40 });
  assert.ok(p.visible);
  // 17 km across the radius, 33.9 km away: the radius is half the distance, so it is wider than half the picture height
  assert.ok(p.radiusPx > 540, `${p.radiusPx}`);
});
