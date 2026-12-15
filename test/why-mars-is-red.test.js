import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { localize, validateTranslation } from '../lib/translation.js';
import { typingSeconds } from '../lib/hud.js';
import { discFraction } from '../lib/gaze.js';
import { sceneAt } from '../lib/scene.js';

const short = JSON.parse(fs.readFileSync('episodes/why-mars-is-red/episode.json', 'utf8'));
const lines = short.chapters.flatMap((c) => c.lines);
const all = lines.map((l) => l.text).join('\n');
const total = short.chapters.reduce((s, c) => s + c.duration, 0);

test('why-mars-is-red is a valid portrait Short about Mars at its true size', () => {
  assert.doesNotThrow(() => validateEpisode(short));
  assert.equal(short.slug, 'why-mars-is-red');
  assert.deepEqual([short.video.width, short.video.height], [1080, 1920]);
  assert.equal(short.body.name, 'Mars');
  assert.equal(short.enlarge, undefined);
  assert.ok(short.chapters.every((c) => c.enlarge === undefined));
  assert.equal(short.thumbnails, undefined);
  assert.ok(short.chapters.length >= 3);
  assert.ok(total >= 30 && total <= 36, `${total}s`);
});

test('Mars is whole and well lit from the first frame', () => {
  const scene = sceneAt(short, 0, 0);
  const fraction = discFraction(scene.eyeState.altitudeKm, short.body.radiusKm, scene.fovDeg);
  assert.ok(fraction > 0.3 && fraction < 0.8, `${fraction}`);
  const [x, , z] = short.body.sun;
  const sunLon = (Math.atan2(x, z) * 180) / Math.PI;
  const offset = Math.abs((((short.chapters[0].camera.from.lonDeg - sunLon) % 360) + 540) % 360 - 180);
  assert.ok(offset < 45, `the Sun is ${offset} degrees from the camera longitude: the face we look at is lit`);
});

test('it asks, then answers in the order of the sources: rust, the dust, the colours up close, the water', () => {
  const at = (needle) => all.indexOf(needle);
  assert.ok(at('WHY IS MARS RED?') >= 0);
  assert.ok(at('RUSTED') > at('WHY IS MARS RED?'));
  assert.ok(at('IRON OXIDE') > at('RUSTED'));
  assert.ok(at('BUTTERSCOTCH') > at('IRON OXIDE'));
  assert.ok(at('PINK') > at('BUTTERSCOTCH'));
  assert.ok(at('COOL WATER') > at('PINK'));
  assert.ok(at('BILLIONS OF YEARS') > at('COOL WATER'));
});

test('it claims only what the sources say: a 2025 study "suggests", no blood, no boots, no "covered in rust", no oxygen from memory', () => {
  assert.match(all, /2025 STUDY SUGGESTS/);
  assert.doesNotMatch(all, /BLOOD|BOOT|COVERED|OXYGEN|HEMATITE|FERRIHYDRITE/);
});

test('every fact has an https source from NASA, JPL or ESA and fits the Shorts log (29 characters)', () => {
  const facts = lines.filter((l) => l.kind === 'fact');
  assert.ok(facts.length >= 8);
  for (const line of facts) {
    assert.match(line.source, /^https:\/\/(science\.nasa\.gov|www\.nasa\.gov|www\.jpl\.nasa\.gov|www\.esa\.int)\//, line.text);
  }
  for (const line of lines) {
    assert.ok(line.text.length <= 29, `${line.text} is ${line.text.length}`);
  }
});

test('the photo window shows a NASA picture that says it is enhanced colour, in its label and in its credit', () => {
  const photos = short.chapters.flatMap((c) => c.photos ?? []);
  assert.equal(photos.length, 1);
  assert.match(photos[0].label, /ENHANCED COLOR/);
  assert.ok(photos[0].label.length <= 30);
  const asset = short.assets[photos[0].asset];
  assert.match(asset.credit, /enhanced.colou?r/i);
  assert.match(asset.credit, /NASA\/JPL-Caltech/);
});

test('the sign-off is typed with time to be read', () => {
  const last = short.chapters.at(-1);
  const brand = last.lines.at(-1);
  assert.equal(brand.text, '> ANNOTATED SKY');
  assert.ok(last.duration - (brand.at + typingSeconds(brand.text)) >= 2);
});

test('it is also available in Spanish, with the same numbers and its own sign-off', () => {
  assert.deepEqual(validateTranslation(short, 'es'), []);
  assert.doesNotThrow(() => validateEpisode(localize(short, 'es')));
  const spanish = localize(short, 'es').chapters.flatMap((c) => c.lines).map((l) => l.text);
  assert.deepEqual(spanish.slice(-2), ['> FIN DE LA TRANSMISIÓN', '> CIELO ANOTADO']);
});
