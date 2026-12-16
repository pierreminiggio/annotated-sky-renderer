// The six asteroid Shorts (portrait, about 35 s each): what each one may claim is only what its NASA / mission page says.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { availableLanguages } from '../lib/language.js';
import { discFraction } from '../lib/gaze.js';
import { sceneAt } from '../lib/scene.js';
import { texturesFor } from '../scripts/_render.mjs';

const SLUGS = ['asteroid-belt-empty', 'asteroid-belt-mass', 'ceres-bright-spots', 'psyche-metal-world', 'vesta-rheasilvia', 'jupiter-trojans'];
const load = (slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'));
const shorts = Object.fromEntries(SLUGS.map((slug) => [slug, load(slug)]));
const linesOf = (short) => short.chapters.flatMap((c) => c.lines);
const textOf = (short) => linesOf(short).map((l) => l.text).join('\n');
const total = (short) => short.chapters.reduce((sum, c) => sum + c.duration, 0);
const SOURCES = /^https:\/\/(science\.nasa\.gov|www\.nasa\.gov|www\.jpl\.nasa\.gov|trek\.nasa\.gov|lucy\.swri\.edu|www\.astronomy\.com)\//;

test('every asteroid Short is a valid portrait Short of 30 to 40 s at true size, available in English and Spanish', () => {
  for (const [slug, short] of Object.entries(shorts)) {
    assert.deepEqual(validateEpisode(short).errors, [], slug);
    assert.deepEqual([short.video.width, short.video.height], [1080, 1920], slug);
    assert.ok(total(short) >= 30 && total(short) <= 40, `${slug}: ${total(short)}s`);
    assert.ok(short.chapters.length >= 3 && short.chapters.every((c) => c.duration >= 10), slug);
    assert.equal(short.enlarge, undefined, slug);
    assert.ok(short.chapters.every((c) => c.enlarge === undefined), slug);
    assert.equal(short.thumbnails, undefined, slug);
    assert.deepEqual(availableLanguages(short), ['en', 'es'], `${slug}: a new episode is made in every available language`);
  }
});

test('the body is in view from the first frame', () => {
  for (const [slug, short] of Object.entries(shorts)) {
    const scene = sceneAt(short, 0, 0);
    const fraction = discFraction(scene.eyeState.altitudeKm, short.body.radiusKm, scene.fovDeg);
    assert.ok(fraction > 0.25 && fraction < 1.6, `${slug}: ${fraction}`);
  }
});

test('every line fits the Shorts log (29 characters) and every fact has an agency or mission source', () => {
  for (const [slug, short] of Object.entries(shorts)) {
    for (const line of linesOf(short)) {
      assert.ok(line.text.length <= 29, `${slug}: ${line.text} is ${line.text.length}`);

      if (line.kind === 'fact') {
        assert.match(line.source, SOURCES, `${slug}: ${line.text}`);
      }
    }
  }
});

test('each Short ends with a question for the viewer, then the usual sign-off', () => {
  for (const [slug, short] of Object.entries(shorts)) {
    const lines = short.chapters.at(-1).lines;
    const [question, transmission, brand] = lines.slice(-3);
    assert.equal(question.kind, 'status', slug);
    assert.match(question.text, /\?$/, slug);
    assert.equal(transmission.text, '> END OF TRANSMISSION', slug);
    assert.equal(brand.text, '> ANNOTATED SKY', slug);
  }
});

test('every photo is a NASA picture with its credit, in a label of 30 characters or fewer', () => {
  for (const [slug, short] of Object.entries(shorts)) {
    for (const photo of short.chapters.flatMap((c) => c.photos ?? [])) {
      assert.ok(photo.label.length <= 30, `${slug}: ${photo.label}`);
      assert.match(short.assets[photo.asset].credit, /NASA/, slug);
    }
  }
});

test('asteroid-belt-empty: the 965,600 km average gap is about 1 million km, 2.5 Earth-Moon distances; the film hook is only what the Lucy page says', () => {
  const short = shorts['asteroid-belt-empty'];
  const all = textOf(short);
  assert.match(all, /~1 MILLION KM/);
  assert.match(all, /384,400 KM/);
  assert.match(all, /~2\.5 EARTH-MOONS/);
  assert.ok(Math.abs(965600 / 384400 - 2.5) < 0.02);
  assert.match(all, /FILMS SHOW/);
  assert.doesNotMatch(all, /LIED|NEVER|IMPOSSIBLE/);
  assert.ok(short.chapters.some((c) => (c.looks ?? []).some((look) => look.yawDeg === 180)), 'the ship turns to show the empty sky');
  assert.equal(short.body.name, 'Ceres');
});

test('asteroid-belt-mass: 3-4% of the Moon (never "4%" alone), Ceres 35% and 940 km, drawn over the real Moon', () => {
  const short = shorts['asteroid-belt-mass'];
  const all = textOf(short);
  assert.match(all, /3-4%/);
  assert.match(all, /35%/);
  assert.match(all, /940 KM/);
  assert.doesNotMatch(all.replaceAll('3-4%', ''), /\b4%/);
  assert.equal(short.body.name, 'Moon');
});

test('ceres-bright-spots: Occator 92 km, sodium carbonate, a brine reservoir about 40 km deep, water-rich; a bracket on Occator', () => {
  const short = shorts['ceres-bright-spots'];
  const all = textOf(short);
  assert.match(all, /92 KM/);
  assert.match(all, /SODIUM/);
  assert.match(all, /CARBONATE/);
  assert.match(all, /BRINE/);
  assert.match(all, /40 KM/);
  assert.match(all, /WATER-RICH/);
  assert.ok(short.chapters.some((c) => (c.targets ?? []).some((t) => Math.abs(t.latDeg - 19.8) < 1 && Math.abs(t.lonDeg + 120.7) < 1)));
  assert.ok(short.chapters.flatMap((c) => c.photos ?? []).some((p) => p.asset === 'occator'));
});

test('psyche-metal-world: NASA says 30-60% metal by volume and "may be" a core; no money figure and no "mostly metal"', () => {
  const short = shorts['psyche-metal-world'];
  const all = textOf(short);
  assert.match(all, /30-60% METAL/);
  assert.match(all, /MAY BE/);
  assert.match(all, /AUG 2029/);
  assert.match(all, /NOT MINING/);
  assert.doesNotMatch(all, /MOSTLY METAL|QUINTILLION|BILLION|TRILLION|\$|WORTH/);
  assert.equal(short.body.name, 'Psyche');
  assert.equal(short.body.model, 'psyche-shape');
  assert.deepEqual(short.body.sizeKm, [280, 232, 189]);
});

test('vesta-rheasilvia: "almost fatal" (NASA), ~500 km, 95% of 525 km, 19 km deep, a 23 km peak; no unsourced "largest crater"', () => {
  const short = shorts['vesta-rheasilvia'];
  const all = textOf(short);
  assert.match(all, /ALMOST FATAL/);
  assert.match(all, /~500 KM/);
  assert.match(all, /525 KM/);
  assert.match(all, /95%/);
  assert.match(all, /19 KM DEEP/);
  assert.match(all, /23 KM/);
  assert.doesNotMatch(all, /LARGEST CRATER|DESTROYED/);
  const target = short.chapters.flatMap((c) => c.targets ?? [])[0];
  assert.ok(Math.abs(target.latDeg + 71.95) < 0.5 && Math.abs(target.lonDeg - 86.3) < 0.5, 'the gazetteer centre of Rheasilvia');
});

test('jupiter-trojans: the asteroids are the picture and Jupiter is a point in the background; Lucy dates are NASA\'s; no count of Trojans', () => {
  const short = shorts['jupiter-trojans'];
  const all = textOf(short);
  assert.match(all, /TWO SWARMS/);
  assert.match(all, /OCT 16, 2021/);
  assert.match(all, /8 TROJANS/);
  assert.match(all, /AUG 11, 2027/);
  assert.equal(short.solarMap.swarms.length, 2);
  assert.deepEqual(short.solarMap.swarms.map((s) => s.angleDeg).sort((a, b) => a - b), [-60, 60]);
  assert.ok(short.chapters.some((c) => c.solarMap), 'the map is the diagram');
  assert.match(short.description.note, /schematic/i);
  assert.match(short.description.note, /stylised|stylized/i, 'the rocks are stand-ins, not spacecraft imagery: the description says so');

  // the asteroid is the body (a stylised stand-in at a size inside the range NASA states, 1 km to about 250 km); Jupiter is not
  assert.notEqual(short.body.name, 'Jupiter');
  assert.equal(short.body.stylised, true);
  assert.ok(Math.max(...short.body.sizeKm) <= 250 && Math.min(...short.body.sizeKm) >= 1);
  assert.ok(short.chapters.some((c) => (c.flybys ?? []).length > 0), 'more than one asteroid is shown');

  // Jupiter sits in the background at its true size: a point, found in the picture from the first frame, with no disc map on the body
  const jupiter = short.sky.objects.find((o) => o.id === 'jupiter');
  assert.ok(jupiter, 'Jupiter is a sky object');
  assert.equal(short.assets.color, undefined, 'no Jupiter map is wrapped on the body');
  assert.equal(jupiter.texture, undefined, 'and none is drawn at all: at that distance Jupiter is a point');
  assert.ok(short.chapters[0].targets.some((t) => t.object === 'jupiter'), 'the point is marked');

  for (const t of [0, 6, 11]) {
    const screen = sceneAt(short, 0, t).sky.find((o) => o.id === 'jupiter').screen;
    assert.ok(screen.visible && screen.x > 0 && screen.x < 1080 && screen.y > 0 && screen.y < 1920, `Jupiter is in the picture at ${t}s: ${JSON.stringify(screen)}`);
  }
});

test('a stylised main body (a rock with no real model yet) is valid with its size, and only then', () => {
  const short = structuredClone(shorts['jupiter-trojans']);
  assert.deepEqual(validateEpisode(short).errors, []);
  short.body.stylised = 'yes';
  assert.match(validateEpisode(short).errors.join('\n'), /stylised/);
  short.body.stylised = true;
  delete short.body.sizeKm;
  assert.match(validateEpisode(short).errors.join('\n'), /sizeKm/);
  const textures = texturesFor(shorts['jupiter-trojans'], false, () => true);
  assert.equal(textures.model, null, 'a stylised body has no model file');
  assert.equal(textures.color, null, 'and no map to wrap');
});

test('a main body with a shape model gets it in its textures (Psyche), and the file is not listed twice', () => {
  const psyche = shorts['psyche-metal-world'];
  const textures = texturesFor(psyche, false, () => true);
  assert.equal(textures.model, psyche.assets['psyche-shape'].file);
  assert.equal(textures.files['psyche-shape'], undefined);
  assert.equal(texturesFor(psyche, true).model, null, 'a procedural run has no model: the stand-in is drawn');
  assert.equal(texturesFor(shorts['vesta-rheasilvia'], true).model ?? null, null);
});
