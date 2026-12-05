import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { sceneAt } from '../lib/scene.js';
import { FOV_DEG, PORTRAIT_FOV_DEG, fovFor } from '../lib/projection.js';

const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
const portrait = { ...moon, video: { width: 1080, height: 1920, fps: 30 } };
const R = moon.body.radiusKm;

// Half of the horizontal field of view of a picture, and what share of the width the whole disc of the body takes at an altitude.
const halfHorizontal = (fovDeg, width, height) => Math.atan(Math.tan((fovDeg * Math.PI) / 360) * (width / height));
const discWidthShare = (altitudeKm, fovDeg, width, height) => Math.tan(Math.asin(R / (R + altitudeKm))) / Math.tan(halfHorizontal(fovDeg, width, height));

test('landscape keeps the wide lens of the long episodes, portrait gets a wider one', () => {
  assert.equal(FOV_DEG, 50);
  assert.equal(PORTRAIT_FOV_DEG, 65);
  assert.equal(fovFor(1920, 1080), 50);
  assert.equal(fovFor(1080, 1920), 65);
  assert.equal(fovFor(1080, 1080), 50, 'a square picture is not portrait');
});

test('the scene uses the lens of its picture, and the lens never changes inside a chapter', () => {
  assert.equal(sceneAt(moon, 0, 0).fovDeg, 50);

  for (const [i, chapter] of portrait.chapters.entries()) {
    for (const t of [0, chapter.duration / 2, chapter.duration]) {
      assert.equal(sceneAt(portrait, i, t).fovDeg, 65, `${chapter.id} ${t}s`);
    }
  }
});

test('in portrait the whole Moon disc is in the frame from about 3,400 km of altitude (5,100 km with the landscape lens)', () => {
  assert.ok(discWidthShare(3420, PORTRAIT_FOV_DEG, 1080, 1920) <= 1, 'whole disc at 3,420 km');
  assert.ok(discWidthShare(3380, PORTRAIT_FOV_DEG, 1080, 1920) > 1, 'it starts to overflow just below');
  assert.ok(discWidthShare(5000, FOV_DEG, 1080, 1920) > 1 && discWidthShare(5200, FOV_DEG, 1080, 1920) < 1, 'with the landscape lens the limit would be about 5,100 km');
  assert.ok(discWidthShare(7500, PORTRAIT_FOV_DEG, 1080, 1920) > 0.4, 'at the start of the Moon episode the disc still fills about half of the width');
});
