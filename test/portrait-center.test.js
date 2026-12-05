import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { hudLayout } from '../lib/layout.js';
import { projectPoint, projectSurfacePoint } from '../lib/projection.js';
import { sceneAt } from '../lib/scene.js';

const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
const portrait = { ...moon, video: { width: 1080, height: 1920, fps: 30 } };
const R = moon.body.radiusKm;

test('landscape looks at the middle of the picture and needs no shifted view', () => {
  const scene = sceneAt(moon, 0, 0);
  assert.deepEqual(scene.center, { x: 960, y: 540 });
  assert.equal(scene.viewOffset, null);
});

test('portrait looks at the middle of the safe box, and the view is shifted by the difference', () => {
  const l = hudLayout(1080, 1920, 4);
  const scene = sceneAt(portrait, 0, 0);
  assert.deepEqual(scene.center, l.center);
  assert.equal(l.center.x, 540);
  assert.ok(Math.abs(l.center.y - (l.safe.y + l.safe.h / 2)) <= 0.5);
  assert.ok(l.center.y < 960, 'higher than the middle of the picture, clear of the unused bottom of the frame');
  assert.deepEqual(scene.viewOffset, { x: 540 - l.center.x, y: 960 - l.center.y });
});

test('the body centre and the point under the camera land on the centre of the view, in landscape and in portrait', () => {
  for (const episode of [moon, portrait]) {
    for (const t of [0, 20, 40]) {
      const scene = sceneAt(episode, 1, t);
      const { width, height } = episode.video;
      const view = { bodyRadiusKm: R, fovDeg: scene.fovDeg, width, height, center: scene.center };
      const below = projectSurfacePoint({ lonDeg: scene.eyeState.lonDeg, latDeg: scene.eyeState.latDeg }, scene.eyeState, { ...view, gaze: { yawDeg: 0, pitchDeg: 0 } });
      const centre = projectPoint([0, 0, 0], scene.basis, view);
      assert.ok(Math.abs(below.x - scene.center.x) < 1e-6 && Math.abs(below.y - scene.center.y) < 1e-6, `${width}x${height} at ${t}s: the point under the camera`);
      assert.ok(Math.abs(centre.x - scene.center.x) < 1e-6 && Math.abs(centre.y - scene.center.y) < 1e-6, `${width}x${height} at ${t}s: the body centre`);
    }
  }
});

test('at the start of the Moon episode the whole disc sits inside the portrait safe box', () => {
  const l = hudLayout(1080, 1920, 4);
  const scene = sceneAt(portrait, 0, 0);
  const radiusPx = projectPoint([0, 0, 0], scene.basis, { bodyRadiusKm: R, fovDeg: scene.fovDeg, width: 1080, height: 1920, center: scene.center, radiusKm: R }).radiusPx;
  const apparent = Math.asin(R / (R + scene.eyeState.altitudeKm));
  const discRadiusPx = Math.tan(apparent) * (1920 / 2 / Math.tan((scene.fovDeg * Math.PI) / 360));
  assert.ok(radiusPx > 0);
  assert.ok(scene.center.y - discRadiusPx >= l.safe.y && scene.center.y + discRadiusPx <= l.safe.y + l.safe.h, 'inside the safe box, top and bottom');
  assert.ok(scene.center.x - discRadiusPx >= 0 && scene.center.x + discRadiusPx <= 1080, 'inside the picture, left and right');
});
