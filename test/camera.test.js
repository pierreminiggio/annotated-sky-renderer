import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraInChapter, scenePosition, toCartesian } from '../lib/camera.js';
import { episode } from './fixtures.js';

const chapter = episode().chapters[0];
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not close to ${b}`);

test('the camera starts and ends where the chapter says', () => {
  const start = cameraInChapter(chapter, 0);
  const end = cameraInChapter(chapter, 20);

  close(start.altitudeKm, 100000);
  close(end.altitudeKm, 10000);
  close(end.lonDeg, 20);
  close(end.latDeg, 10);
});

test('altitude moves in log space: halfway is the geometric mean', () => {
  close(cameraInChapter(chapter, 10).altitudeKm, Math.sqrt(100000 * 10000), 1e-6);
  close(cameraInChapter(chapter, 10).lonDeg, 10);
});

test('the camera stays at the ends outside the chapter', () => {
  close(cameraInChapter(chapter, -5).altitudeKm, 100000);
  close(cameraInChapter(chapter, 99).altitudeKm, 10000);
});

test('altitude only ever falls while approaching', () => {
  let previous = Infinity;

  for (let t = 0; t <= 20; t += 0.5) {
    const { altitudeKm } = cameraInChapter(episode().chapters[1], t);
    assert.ok(altitudeKm <= previous + 1e-9);
    previous = altitudeKm;
  }
});

test('an ease changes the pace but not the ends', () => {
  const eased = { ...chapter, camera: { ...chapter.camera, ease: 'inOutCubic' } };

  assert.ok(cameraInChapter(eased, 2).altitudeKm > cameraInChapter(chapter, 2).altitudeKm);
  close(cameraInChapter(eased, 20).altitudeKm, 10000);
});

test('an unknown ease is an error', () => {
  assert.throws(() => cameraInChapter({ ...chapter, camera: { ...chapter.camera, ease: 'wobble' } }, 1), /Unknown ease/);
});

test('longitude 0 / latitude 0 faces +z, longitude 90 faces +x, the pole is up', () => {
  const [x0, y0, z0] = toCartesian(2, 0, 0);
  const [x1, , z1] = toCartesian(2, 90, 0);
  const [, y2] = toCartesian(2, 0, 90);

  close(x0, 0); close(y0, 0); close(z0, 2);
  close(x1, 2); close(z1, 0, 1e-12);
  close(y2, 2);
});

test('the scene position is in Moon radii: the surface is at distance 1', () => {
  const [x, y, z] = scenePosition({ altitudeKm: 0, lonDeg: 30, latDeg: 20 }, 1737.4);

  close(Math.hypot(x, y, z), 1);
  close(Math.hypot(...scenePosition({ altitudeKm: 1737.4, lonDeg: 0, latDeg: 0 }, 1737.4)), 2);
});
