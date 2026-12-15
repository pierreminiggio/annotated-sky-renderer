import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { localize, validateTranslation } from '../lib/translation.js';
import { typingSeconds } from '../lib/hud.js';
import { discFraction } from '../lib/gaze.js';
import { sceneAt } from '../lib/scene.js';

const short = JSON.parse(fs.readFileSync('episodes/olympus-mons-size/episode.json', 'utf8'));
const lines = short.chapters.flatMap((c) => c.lines);
const texts = lines.map((l) => l.text);
const total = short.chapters.reduce((s, c) => s + c.duration, 0);

test('olympus-mons-size is a valid portrait Short about Mars at its true size', () => {
  assert.doesNotThrow(() => validateEpisode(short));
  assert.deepEqual([short.video.width, short.video.height], [1080, 1920]);
  assert.equal(short.body.name, 'Mars');
  assert.equal(short.enlarge, undefined);
  assert.equal(short.thumbnails, undefined);
  assert.ok(total >= 22 && total <= 35, `${total}s`);
});

test('Mars is in view from the first frame', () => {
  const scene = sceneAt(short, 0, 0);
  const fraction = discFraction(scene.eyeState.altitudeKm, short.body.radiusKm, scene.fovDeg);
  assert.ok(fraction > 0.3 && fraction < 0.8, `${fraction}`);
});

test('the numbers are the sourced ones: 21.9 km, Everest 8,849 m, 2.5 times; never the unsourced "3 times", France or 27 km', () => {
  const all = texts.join('\n');
  assert.match(all, /21\.9 KM/);
  assert.match(all, /8,849 M/);
  assert.match(all, /2\.5 TIMES/);
  assert.doesNotMatch(all, /3 TIMES|3X|3×|FRANCE|\b2[5-7] KM/);
  assert.ok(short.chapters.every((c) => c.enlarge === undefined));
});

test('every fact has a NASA, USGS or EarthDate source and fits the Shorts log (29 characters)', () => {
  for (const line of lines.filter((l) => l.kind === 'fact')) {
    assert.match(line.source, /^https:\/\/(science\.nasa\.gov|www\.nasa\.gov|www\.jpl\.nasa\.gov|www\.usgs\.gov|www\.earthdate\.org)\//, line.text);
    assert.ok(line.text.length <= 29, `${line.text} is ${line.text.length}`);
  }
});

test('what the text mentions is shown: a bracket on the volcano while it is named, a photo for the slopes', () => {
  assert.ok(short.chapters.some((c) => c.targets?.length), 'targets');
  const photos = short.chapters.flatMap((c) => c.photos ?? []);
  assert.ok(photos.length >= 1);
  for (const p of photos) {
    assert.ok(p.label.length <= 30);
    const credit = short.assets[p.asset]?.credit ?? '';
    assert.match(credit, /NASA/);
  }
});

test('a Short sign-off with time to read', () => {
  const last = short.chapters.at(-1);
  const brand = last.lines.at(-1);
  assert.equal(brand.text, '> ANNOTATED SKY');
  assert.ok(last.duration - (brand.at + typingSeconds(brand.text)) >= 2);
});

test('it is also available in Spanish, with the same numbers, the same frames and its own sign-off', () => {
  assert.ok(short.translations?.es, 'translations.es');
  assert.deepEqual(validateTranslation(short, 'es'), []);
  assert.doesNotThrow(() => validateEpisode(localize(short, 'es')));
  const last = localize(short, 'es').chapters.at(-1).lines;
  assert.deepEqual(last.slice(-2).map((l) => l.text), ['> FIN DE LA TRANSMISIÓN', '> CIELO ANOTADO']);
});
