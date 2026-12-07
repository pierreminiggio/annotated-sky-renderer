import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { bodiesOf, bodyOf } from '../lib/bodies.js';
import { discFraction } from '../lib/gaze.js';
import { routeFor, routeProgress } from '../lib/gps.js';
import { visibleLines } from '../lib/hud.js';
import { hudLayout, intersects } from '../lib/layout.js';
import { compile } from '../lib/timeline.js';
import { sceneAt } from '../lib/scene.js';
import { lookSeconds } from '../lib/gaze.js';
import { texturesFor } from '../scripts/_render.mjs';

const belt = JSON.parse(fs.readFileSync('episodes/asteroid-belt/episode.json', 'utf8'));
const index = (id) => belt.chapters.findIndex((c) => c.id === id);
const inFrame = (s) => s.visible && s.x > 0 && s.x < 1920 && s.y > 0 && s.y < 1080;

test('the belt episode lasts about five minutes and starts with Mars in view, as the Mars episode ended', () => {
  const total = compile(belt).totalSeconds;
  assert.ok(total >= 270 && total <= 330, `${total}s`);
  const first = belt.chapters[0];
  const mars = JSON.parse(fs.readFileSync('episodes/mars/episode.json', 'utf8')).chapters.at(-1).camera.to;
  assert.deepEqual(first.camera.from, mars, 'the camera leaves Mars from where the Mars episode left it');
  const scene = sceneAt(belt, 0, 0);
  assert.ok(discFraction(scene.eyeState.altitudeKm, belt.body.radiusKm, scene.fovDeg) > 0.2, 'Mars is a disc you recognise');
});

test('it visits Vesta, Ceres and Psyche, each its own body, reached by a jump', () => {
  assert.deepEqual(bodiesOf(belt).map((b) => b.name), ['Mars', 'Vesta', 'Ceres', 'Psyche']);
  assert.deepEqual(belt.chapters.filter((c) => c.jump).map((c) => c.body), ['vesta', 'ceres', 'psyche']);
});

test('after a jump the new world is in view at once, as a disc of a readable size (never a black screen once the fade is over)', () => {
  for (const chapter of belt.chapters.filter((c) => c.jump)) {
    const i = index(chapter.id);
    const body = bodyOf(belt, chapter);
    const scene = sceneAt(belt, i, 1);
    const fraction = discFraction(scene.eyeState.altitudeKm, body.radiusKm, scene.fovDeg);
    assert.ok(fraction > 0.15 && fraction < 0.45, `${body.name}: ${fraction}`);
    assert.deepEqual(scene.lookAt, [0, 0, 0]);
  }
});

test('the GPS is truthful: each leg of the route starts where the camera of its first chapter starts, so the ship leaves the left end', () => {
  for (const body of bodiesOf(belt).slice(1)) {
    const route = routeFor({ route: body.route });
    const start = belt.chapters.find((c) => c.body === body.id).camera.from.altitudeKm;
    assert.equal(start, body.route.distanceKm, body.name);
    assert.ok(routeProgress(start, body.radiusKm, route.distanceKm) < 0.01, body.name);
  }

  assert.deepEqual(bodiesOf(belt).slice(1).map((b) => b.route.from.name), ['MARS', 'VESTA', 'CERES'], 'each leg starts at the previous stop');
});

test('every world is drawn from real data: Dawn maps for Vesta and Ceres, a shape model for Psyche, Viking for Mars', () => {
  assert.match(belt.assets['vesta-color'].url, /Vesta_Dawn/);
  assert.match(belt.assets['ceres-color'].url, /Ceres_Dawn/);
  assert.match(belt.assets['psyche-shape'].url, /damit\.cuni\.cz/);
  assert.match(belt.assets.color.url, /Mars_Viking/);
  assert.equal(belt.bodies.vesta.color, 'vesta-color');
  assert.equal(belt.bodies.ceres.color, 'ceres-color');
  assert.equal(belt.bodies.psyche.model, 'psyche-shape');
  assert.ok(belt.assets['psyche-shape'].file.endsWith('.tab'), 'the download is checked as a shape file when it is fetched');
  assert.match(belt.description.note, /Psyche/);
});

test('Vesta and Ceres are flattened worlds whose published axes agree with their mean radius', () => {
  for (const id of ['vesta', 'ceres']) {
    const b = belt.bodies[id];
    const mean = Math.cbrt(b.axesKm[0] * b.axesKm[1] * b.axesKm[2]);
    assert.ok(Math.abs(mean - b.radiusKm) / b.radiusKm < 0.01, `${id}: ${mean} vs ${b.radiusKm}`);
    assert.ok(b.axesKm[1] < b.axesKm[0], `${id}: flattened at the poles`);
  }
});

test('each body gets its own textures (procedural stand-ins give none, a model is named)', () => {
  const textures = texturesFor(belt, true);
  assert.deepEqual(Object.keys(textures.bodies), ['vesta', 'ceres', 'psyche']);
  assert.equal(textures.bodies.vesta.palette, 'rock');
  assert.equal(textures.palette, 'mars');
});

test('the log shows what the camera shows: Rheasilvia and Occator are bracketed while their lines are typed', () => {
  for (const [id, text] of [['vesta', 'RHEASILVIA'], ['ceres', 'OCCATOR CRATER'], ['ceres', 'AHUNA']]) {
    const i = index(id);
    const line = belt.chapters[i].lines.find((l) => l.text.includes(text));
    const scene = sceneAt(belt, i, line.at + 1.5);
    assert.ok(scene.targets.length >= 1 && scene.targets.every((t) => t.visible && t.mu > 0.3), `${text}: targets ${JSON.stringify(scene.targets.map((t) => t.mu))}`);
  }
});

test('the Trojans are only described: Jupiter is revealed to one side with a zoom screen, and is not in the picture before or after', () => {
  const i = index('trojans');
  const chapter = belt.chapters[i];
  const look = chapter.looks[0];
  let shown = 0;
  let zoomed = 0;
  const samples = 20;

  for (let n = 0; n < samples; n++) {
    const t = look.at + look.turn + (look.hold * n) / (samples - 1);
    const scene = sceneAt(belt, i, t);
    const jupiter = scene.sky.find((s) => s.id === 'jupiter');
    const layout = hudLayout(1920, 1080, visibleLines(chapter, t, { maxLines: 4 }).length);
    const box = { x: jupiter.screen.x - 40, y: jupiter.screen.y - 40, w: 80, h: 80 };

    if (inFrame(jupiter.screen) && ![layout.log, layout.gps, layout.rec, layout.title].some((p) => intersects(box, p)) && Math.abs(jupiter.screen.x - 960) > 80) {
      shown++;
    }

    if (n >= 2 && scene.zooms.some((z) => z.object === 'jupiter')) {
      zoomed++;
    }
  }

  assert.ok(shown / samples >= 0.9, `${shown}/${samples}`);
  assert.ok(zoomed >= samples * 0.6, `${zoomed}`);

  for (const t of [0, look.at - 0.5, look.at + lookSeconds(look) + 1, chapter.duration - 1]) {
    assert.ok(!inFrame(sceneAt(belt, i, t).sky[0].screen), `Jupiter in the picture at ${t}s`);
  }

  const texts = chapter.lines.map((l) => l.text).join(' ');
  assert.match(texts, /JUPITER/);
  assert.match(texts, /LUCY/);
  assert.ok(chapter.lines.some((l) => /AHEAD OF JUPITER/.test(l.text) && l.kind === 'fact' && /nasa\.gov/.test(l.source)));
});

test('the episode stops right after the last object before Jupiter and signs off, the last line typed with seconds to spare', () => {
  const last = belt.chapters.at(-1);
  assert.equal(last.body, 'psyche');
  const texts = last.lines.map((l) => l.text);
  assert.equal(texts.at(-2), '> END OF TRANSMISSION');
  assert.equal(texts.at(-1), '> ANNOTATED SKY');
  assert.ok(last.duration - last.lines.at(-1).at >= 3);
});

test('every stop says what it is with sourced facts: the belt, Vesta, Ceres and Psyche', () => {
  for (const [id, words] of [['belt', ['MILLION', 'MOON']], ['vesta', ['RHEASILVIA', 'METEORITES']], ['ceres', ['OCCATOR', 'AHUNA']], ['psyche', ['METAL', 'LAUNCHED']]]) {
    const facts = belt.chapters[index(id)].lines.filter((l) => l.kind === 'fact');
    assert.ok(facts.length >= 3, id);
    assert.ok(facts.every((l) => /^https:\/\//.test(l.source)), id);

    for (const word of words) {
      assert.ok(facts.some((l) => l.text.includes(word)), `${id}: ${word}`);
    }
  }
});
