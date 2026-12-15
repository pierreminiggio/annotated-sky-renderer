import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { localize, validateTranslation } from '../lib/translation.js';
import { typingSeconds } from '../lib/hud.js';
import { discFraction } from '../lib/gaze.js';
import { sceneAt } from '../lib/scene.js';

const short = JSON.parse(fs.readFileSync('episodes/valles-marineris/episode.json', 'utf8'));
const lines = short.chapters.flatMap((c) => c.lines);
const all = lines.map((l) => l.text).join('\n');
const total = short.chapters.reduce((s, c) => s + c.duration, 0);

test('valles-marineris is a valid portrait Short about Mars at its true size', () => {
  assert.doesNotThrow(() => validateEpisode(short));
  assert.equal(short.slug, 'valles-marineris');
  assert.deepEqual([short.video.width, short.video.height], [1080, 1920]);
  assert.equal(short.body.name, 'Mars');
  assert.equal(short.enlarge, undefined);
  assert.ok(short.chapters.every((c) => c.enlarge === undefined));
  assert.equal(short.thumbnails, undefined);
  assert.ok(short.chapters.length >= 3);
  assert.ok(total >= 30 && total <= 40, `${total}s`);
});

test('the camera looks at the canyon (centred about 12 degrees south, 65 degrees west; aimed 10 degrees south of it so the canyon sits above the HUD) with Mars whole and lit', () => {
  const { lonDeg, latDeg } = short.chapters[0].camera.from;
  assert.ok(lonDeg > -85 && lonDeg < -45 && latDeg > -30 && latDeg < -10, `${lonDeg}, ${latDeg}`);
  const scene = sceneAt(short, 0, 0);
  const fraction = discFraction(scene.eyeState.altitudeKm, short.body.radiusKm, scene.fovDeg);
  assert.ok(fraction > 0.3 && fraction < 0.8, `${fraction}`);
  const [x, , z] = short.body.sun;
  const sunLon = (Math.atan2(x, z) * 180) / Math.PI;
  const offset = Math.abs((((lonDeg - sunLon) % 360) + 540) % 360 - 180);
  assert.ok(offset < 45, `the Sun is ${offset} degrees from the camera longitude`);
});

test('the numbers are the sourced ones: ESA 4,000 x 200 x 7 km, "almost 10 times", Grand Canyon 447 km (NPS); nothing from the concept without a source', () => {
  for (const needle of ['4,000 KM', '200 KM', '7 KM DEEP', 'GRAND CANYON: 447 KM', 'ALMOST 10 TIMES', '20 TIMES WIDER', '5 TIMES DEEPER']) {
    assert.ok(all.includes(needle), needle);
  }
  assert.doesNotThrow(() => validateEpisode(short));
  assert.doesNotMatch(all, /NEW YORK|LOS ANGELES|UNITED STATES|\b446\b|\b800 KM|\b600 KM|3,870|9\.3|10X|10 X/);
});

test('it goes: name, size, the Grand Canyon, the comparison, Europe, the question', () => {
  const at = (needle) => all.indexOf(needle);
  assert.ok(at('VALLES MARINERIS') >= 0);
  assert.ok(at('4,000 KM') > at('VALLES MARINERIS'));
  assert.ok(at('7 KM DEEP') > at('4,000 KM'));
  assert.ok(at('GRAND CANYON') > at('7 KM DEEP'));
  assert.ok(at('ALMOST 10 TIMES') > at('GRAND CANYON'));
  assert.ok(at('NORWAY') > at('5 TIMES DEEPER'));
  assert.ok(at('SICILY') > at('NORWAY'));
  assert.ok(at('WOULD YOU EXPLORE IT?') > at('SICILY'));
});

test('every fact has an https source from ESA, NASA or the National Park Service and every line fits the Shorts log (29 characters)', () => {
  const facts = lines.filter((l) => l.kind === 'fact');
  assert.ok(facts.length >= 9);
  for (const line of facts) {
    assert.match(line.source, /^https:\/\/(www\.esa\.int|science\.nasa\.gov|www\.nasa\.gov|www\.jpl\.nasa\.gov|www\.nps\.gov)\//, line.text);
  }
  for (const line of lines) {
    assert.ok(line.text.length <= 29, `${line.text} is ${line.text.length}`);
  }
});

test('a bracket marks the canyon while it is named, and a NASA picture shows in the photo window', () => {
  const targets = short.chapters.flatMap((c) => c.targets ?? []);
  assert.ok(targets.length >= 1);
  assert.ok(targets.every((t) => t.radiusKm >= 400), 'the canyon is 4,000 km long: a bracket of its size');
  const photos = short.chapters.flatMap((c) => c.photos ?? []);
  assert.equal(photos.length, 1);
  assert.ok(photos[0].label.length <= 30);
  assert.match(short.assets[photos[0].asset].credit, /NASA/);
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
