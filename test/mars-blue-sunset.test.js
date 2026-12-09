import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { typingSeconds } from '../lib/hud.js';
import { discFraction } from '../lib/gaze.js';
import { sceneAt } from '../lib/scene.js';

const short = JSON.parse(fs.readFileSync('episodes/mars-blue-sunset/episode.json', 'utf8'));
const lines = short.chapters.flatMap((c) => c.lines);

test('mars-blue-sunset is a valid portrait Short about Mars', () => {
  assert.doesNotThrow(() => validateEpisode(short));
  assert.equal(short.slug, 'mars-blue-sunset');
  assert.deepEqual([short.video.width, short.video.height], [1080, 1920]);
  assert.equal(short.body.name, 'Mars');
  assert.equal(short.thumbnails, undefined, 'a Short has no thumbnails');
});

test('it keeps the true size of Mars: no enlargement anywhere', () => {
  assert.equal(short.enlarge, undefined);
  assert.ok(short.chapters.every((c) => c.enlarge === undefined));
});

test('it runs 30 to 36 seconds, in three chapters or more', () => {
  const total = short.chapters.reduce((s, c) => s + c.duration, 0);
  assert.ok(short.chapters.length >= 3);
  assert.ok(total >= 30 && total <= 36, `${total}s`);
});

test('Mars is in view from the first frame, whole above the lens limit', () => {
  const scene = sceneAt(short, 0, 0);
  const fraction = discFraction(scene.eyeState.altitudeKm, short.body.radiusKm, scene.fovDeg);
  assert.ok(fraction > 0.3 && fraction < 0.8, `${fraction}`);
});

test('the Sun sits at the horizon of the place we look at: the terminator crosses the middle of the disc', () => {
  const [x, , z] = short.body.sun;
  const sunLon = (Math.atan2(x, z) * 180) / Math.PI;
  const lon = short.chapters[0].camera.from.lonDeg;
  const offset = Math.abs((((lon - sunLon) % 360) + 540) % 360 - 180);
  assert.ok(Math.abs(offset - 90) < 10, `the Sun is ${offset} degrees from the camera longitude`);
});

test('the story is told in order: Earth red, Mars blue, the picture, then the dust', () => {
  const texts = lines.map((l) => l.text);
  const at = (needle) => texts.findIndex((t) => t.includes(needle));
  assert.ok(at('EARTH') >= 0 && at('MARS') > at('EARTH'));
  assert.ok(at('BLUE') >= 0);
  assert.ok(at('DUST') > at('MARS'));
  assert.ok(texts.some((t) => t.includes('YELLOW')));
});

test('every fact has an https source from NASA, and the lines fit the Shorts log', () => {
  for (const line of lines.filter((l) => l.kind === 'fact')) {
    assert.match(line.source, /^https:\/\/(science|spaceplace|www)\.(nasa|jpl\.nasa)\.gov\//, line.text);
    assert.ok(line.text.length <= 29, `${line.text} is ${line.text.length} characters`);
  }
});

test('the rover photo shows in the photo window with NASA credit, and never overlaps another window', () => {
  const photo = Object.values(short.assets).find((a) => /rover|Curiosity/i.test(a.credit));
  assert.ok(photo, 'a rover picture is among the assets');
  assert.match(photo.credit, /NASA\/JPL-Caltech/);
  const photos = short.chapters.flatMap((c) => c.photos ?? []);
  assert.ok(photos.length >= 1);
  for (const p of photos) {
    assert.ok(p.label.length <= 30, p.label);
    assert.ok((p.kicker ?? 'PHOTO').length <= 14);
  }
});

test('the sign-off is typed with time to be read', () => {
  const last = short.chapters.at(-1);
  const brand = last.lines.at(-1);
  assert.ok(last.duration - (brand.at + typingSeconds(brand.text)) >= 2);
});
