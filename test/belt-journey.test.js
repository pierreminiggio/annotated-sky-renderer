import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { bodiesOf, bodyOf } from '../lib/bodies.js';
import { discFraction } from '../lib/gaze.js';
import { gpsView, routeFor, routeProgress } from '../lib/gps.js';
import { beltDistanceKm } from '../lib/solarmap.js';
import { journeyPhase, trajectorySamples } from '../lib/trajectory.js';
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

test('it visits Vesta, Ceres and Psyche, each its own body, reached by flying there: no jump, no black screen', () => {
  assert.deepEqual(bodiesOf(belt).map((b) => b.name), ['Mars', 'Vesta', 'Ceres', 'Psyche']);
  assert.deepEqual(belt.chapters.filter((c) => c.ahead).map((c) => c.ahead.body), ['vesta', 'ceres', 'psyche']);
  assert.ok(belt.chapters.every((c) => c.jump === undefined), 'no teleporting');
});

test('every handover is seamless: the next chapter starts with the same view direction, the same Sun, the same size and the same distance to go', () => {
  for (const chapter of belt.chapters.filter((c) => c.ahead)) {
    const i = index(chapter.id);
    const last = sceneAt(belt, i, chapter.duration);
    const first = sceneAt(belt, i + 1, 0);

    for (const axis of ['forward', 'up']) {
      for (let k = 0; k < 3; k++) {
        assert.ok(Math.abs(last.basis[axis][k] - first.basis[axis][k]) < 1e-6, `${chapter.id} ${axis}[${k}]`);
      }
    }

    const unit = (v) => v.map((c) => c / Math.hypot(...v));
    unit(last.sun).forEach((c, k) => assert.ok(Math.abs(c - unit(first.sun)[k]) < 1e-6, `${chapter.id} sun`));
    const dest = belt.bodies[chapter.ahead.body];
    const seen = (last.ahead.screen.radiusPx * 2) / 1080;
    const next = discFraction(first.eyeState.altitudeKm, dest.radiusKm, first.fovDeg);
    assert.ok(Math.abs(seen - next) < 0.02, `${chapter.id}: ${seen} vs ${next}`);
    assert.ok(Math.abs(last.ahead.screen.x - 960) < 1 && Math.abs(last.ahead.screen.y - 540) < 1, `${chapter.id}: the world ahead is in the middle at the end`);
  }
});

test('every world is drawn at its true size and distance: nothing is enlarged, the ship is what moves', () => {
  assert.equal(belt.enlarge, undefined);

  for (const body of bodiesOf(belt)) {
    assert.equal(body.enlarge, undefined, `${body.id}: no enlargement`);
  }

  for (const [i, chapter] of belt.chapters.entries()) {
    assert.equal(chapter.enlarge, undefined, `${chapter.id}: no enlargement`);

    for (const t of [0, chapter.duration / 3, (2 * chapter.duration) / 3, chapter.duration]) {
      const scene = sceneAt(belt, i, t);
      assert.equal(scene.eyeState.altitudeKm, scene.state.altitudeKm, `${chapter.id} at ${t}s: the camera is at its true altitude`);

      if (scene.ahead) {
        const truth = belt.bodies[chapter.ahead.body].radiusKm + (belt.bodies[chapter.ahead.body].route.distanceKm - bodyOf(belt, chapter).radiusKm - scene.state.altitudeKm - belt.bodies[chapter.ahead.body].radiusKm);
        assert.ok(Math.abs(scene.ahead.distanceKm - truth) < 1, `${chapter.id} at ${t}s: the world ahead is at its true distance`);
      }
    }
  }
});

test('the ship is seen leaving: the world it leaves shrinks all along, and is only a speck when the ship turns to face the next one', () => {
  for (const chapter of belt.chapters.filter((c) => c.ahead)) {
    const i = index(chapter.id);
    const body = bodyOf(belt, chapter);
    const px = (t) => {
      const scene = sceneAt(belt, i, t);

      return discFraction(scene.eyeState.altitudeKm, body.radiusKm, scene.fovDeg) * 540; // the disc's radius in pixels (1080 px picture)
    };
    const turn = chapter.looks.at(-1).at;
    assert.ok(px(0) > 100, `${chapter.id}: starts as a big disc (${px(0)} px)`);
    assert.ok(px(turn) < 12, `${chapter.id}: a few pixels when the turn starts (${px(turn)} px)`);
    assert.ok(px(chapter.duration) < 1, `${chapter.id}: a point at the end (${px(chapter.duration)} px)`);
    assert.ok(px(turn) < px(turn / 2) && px(turn / 2) < px(0), `${chapter.id}: shrinks all along`);
  }
});

test('a world far away is a labelled point of light, which fades into its disc as the ship nears it', () => {
  const i = index('vesta-approach');
  const first = sceneAt(belt, i, 0);
  assert.equal(first.dots.length, 1);
  assert.equal(first.dots[0].name, 'Vesta');
  assert.equal(first.dots[0].opacity, 1);
  assert.ok(first.dots[0].radiusPx < 0.1, `a speck: ${first.dots[0].radiusPx} px`);

  const chapter = belt.chapters[i];
  const lastDot = [...Array(281).keys()].map((k) => (k / 280) * chapter.duration).filter((t) => sceneAt(belt, i, t).dots.length > 0).at(-1);
  assert.ok(lastDot > 3 && lastDot < 11, `the point is replaced by the disc after ${lastDot}s: the dead part of the flight is short`);
  assert.equal(sceneAt(belt, i, chapter.duration).dots.length, 0, 'a disc at the end: no point');

  // the ship turns towards the world ahead while it is still a speck: it comes into the picture as a point
  const leaving = index('vesta-leaving');
  const turned = sceneAt(belt, leaving, belt.chapters[leaving].duration);
  assert.ok(turned.dots.some((d) => d.name === 'Ceres' && d.opacity === 1), 'the world ahead is a point of light dead ahead after the turn');
  assert.ok(Math.hypot(turned.dots.find((d) => d.name === 'Ceres').x - turned.center.x, turned.dots.find((d) => d.name === 'Ceres').y - turned.center.y) < 2, 'in the middle of the picture');
});

test('the camera planes reach the true distances of the journey', () => {
  const i = index('vesta-approach');
  const scene = sceneAt(belt, i, 0);
  const distance = (bodyOf(belt, belt.chapters[i]).radiusKm + scene.state.altitudeKm) / bodyOf(belt, belt.chapters[i]).radiusKm;
  assert.ok(scene.far > distance && scene.near < distance, 'the world is between the near and the far plane');
  assert.ok(scene.far / scene.near < 5e7, `a depth range the GPU can resolve (${scene.far / scene.near})`);
});

test('the first frame says the ship is leaving Mars, not heading to it', () => {
  const first = belt.chapters[0];
  const path = trajectorySamples(belt, 1, 'main');
  assert.equal(journeyPhase(path, 0), 'departing');
  assert.equal(first.ahead.body, 'vesta');
});

test('the GPS is truthful and continuous: the leg to each world starts at its left end, and the progress at the handover is the same on both sides', () => {
  for (const body of bodiesOf(belt).slice(1)) {
    const route = routeFor({ route: body.route });
    const first = belt.chapters.find((c) => c.body === body.id);
    const start = first.camera.from.altitudeKm;
    assert.ok(start < body.route.distanceKm, body.name);
    const leaving = belt.chapters[belt.chapters.indexOf(first) - 1];
    const before = routeProgress(body.route.distanceKm - bodyOf(belt, leaving).radiusKm - leaving.camera.to.altitudeKm - body.radiusKm, body.radiusKm, route.distanceKm);
    const after = routeProgress(start, body.radiusKm, route.distanceKm);
    assert.ok(Math.abs(before - after) < 0.002, `${body.name}: ${before} vs ${after}`);
  }

  assert.deepEqual(bodiesOf(belt).slice(1).map((b) => b.route.from.name), ['MARS', 'VESTA', 'CERES'], 'each leg starts at the previous stop');
  assert.deepEqual(bodiesOf(belt).slice(1).map((b) => b.route.from.body), ['main', 'vesta', 'ceres'], "and draws that world's own map");
});

test('the map of the belt is shown while the ship travels, with the stops at the distances of their orbits and the GPS legs adding up', () => {
  const map = belt.solarMap;
  assert.deepEqual(map.stops.map((s) => s.body), ['main', 'vesta', 'ceres', 'psyche']);
  assert.ok(map.belt.innerAu >= 2 && map.belt.outerAu <= 3.3, 'the belt lies between 2.1 and 3.2 AU');
  assert.equal(map.orbits[0].name, 'MARS');
  assert.equal(map.orbits.at(-1).name, 'JUPITER');
  assert.equal(map.swarms.length, 2, 'one swarm ahead of Jupiter, one behind');
  const travelling = belt.chapters.filter((c) => c.ahead || /approach/.test(c.id) || c.id === 'trojans');
  assert.ok(travelling.every((c) => c.solarMap !== undefined), 'every leg of the trip shows the map');
  assert.ok(belt.chapters.filter((c) => c.solarMap).length >= 7);
});

test('there is a real route around Vesta and Ceres on the GPS map: long, low, below the map threshold', () => {
  for (const [id, minSeconds] of [['vesta', 8], ['ceres', 8]]) {
    const body = belt.bodies[id];
    const samples = trajectorySamples(belt, 1, id);
    const low = samples.filter((p) => gpsView(p.altitudeKm, body.radiusKm).moon >= 1);
    assert.ok(low.length >= minSeconds, `${id}: ${low.length}s on the local map`);
    const lons = low.map((p) => p.lonDeg);
    assert.ok(Math.max(...lons) - Math.min(...lons) >= 40 || low.length >= 12, `${id}: the route covers a stretch of the map`);
  }

  const psyche = belt.bodies.psyche;
  assert.ok(trajectorySamples(belt, 1, 'psyche').every((p) => gpsView(p.altitudeKm, psyche.radiusKm).moon === 0), 'no local map for a world with no map to draw');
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

test('Jupiter is ahead: the ship turns round to face it, it ends up in the middle with a zoom screen, and it is not in the picture while looking back at Psyche', () => {
  const i = index('trojans');
  const chapter = belt.chapters[i];
  const look = chapter.looks[0];
  assert.ok(look.stay && Math.abs(look.yawDeg) === 180);

  for (const t of [0, look.at - 0.5]) {
    assert.ok(!inFrame(sceneAt(belt, i, t).sky[0].screen), `Jupiter in the picture at ${t}s while the ship looks back`);
  }

  const end = sceneAt(belt, i, chapter.duration).sky[0];
  assert.ok(Math.abs(end.screen.x - 960) < 2 && Math.abs(end.screen.y - 540) < 2, 'Jupiter dead ahead when the chapter ends');
  assert.ok(inFrame(sceneAt(belt, i, look.at + look.turn + 0.5).sky[0].screen), 'in the picture as soon as the turn is done');

  const zoom = chapter.zooms[0];
  assert.ok(zoom.at >= look.at && zoom.corner === 'top-left', 'the zoom screen opens as the ship turns');
  assert.ok(chapter.solarMap, 'and the GPS shows the map of the belt with the distance still to fly');
  const texts = chapter.lines.map((l) => l.text).join(' ');
  assert.match(texts, /JUPITER/);
  assert.match(texts, /LUCY/);
  assert.ok(chapter.lines.some((l) => /AHEAD OF JUPITER/.test(l.text) && l.kind === 'fact' && /nasa\.gov/.test(l.source)));
});

test('every mission, photograph or event the log mentions is illustrated by a photo window or on the object', () => {
  const lucy = belt.chapters.find((c) => c.lines.some((l) => /LUCY LAUNCHED/.test(l.text)));
  const launched = lucy.lines.find((l) => /LUCY LAUNCHED/.test(l.text));
  const shown = (chapter, line, asset) => chapter.photos.some((p) => p.asset === asset && p.at <= line.at + 2 && p.at + (p.duration ?? 8) > line.at + 1);
  assert.ok(shown(lucy, launched, 'lucy-launch'), 'Lucy');
  const psyche = belt.chapters.find((c) => c.id === 'psyche');
  assert.ok(shown(psyche, psyche.lines.find((l) => /LAUNCHED IN OCT 2023/.test(l.text)), 'psyche-launch'), 'the Psyche launch');
  assert.ok(shown(psyche, psyche.lines.find((l) => /ARRIVE IN AUGUST 2029/.test(l.text)), 'psyche-craft'), 'the arrival');
  assert.ok(shown(belt.chapters[index('vesta')], belt.chapters[index('vesta')].lines.find((l) => /DAWN ORBITED VESTA/.test(l.text)), 'dawn-vesta'), 'Dawn at Vesta');
  const ceres = belt.chapters[index('ceres')];
  assert.ok(shown(ceres, ceres.lines.find((l) => /DAWN: FIRST/.test(l.text)), 'dawn-ceres'), 'Dawn at Ceres');
  assert.ok(shown(ceres, ceres.lines.find((l) => /BRIGHT SPOTS/.test(l.text)), 'occator'), 'the bright spots');

  for (const chapter of belt.chapters) {
    for (const photo of chapter.photos ?? []) {
      const asset = belt.assets[photo.asset];
      assert.ok(asset.credit && asset.license && /^https:\/\//.test(asset.url), photo.asset);
    }

    for (const line of chapter.lines) {
      assert.ok(!/METEORITES|SINCE 2006/.test(line.text), `${line.text}: nothing in the log without a picture`);
    }
  }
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
  for (const [id, words] of [['vesta-approach', ['MILLION', 'MOON']], ['vesta', ['RHEASILVIA', 'CENTRAL PEAK']], ['ceres', ['OCCATOR', 'AHUNA']], ['psyche', ['METAL', 'LAUNCHED']]]) {
    const facts = belt.chapters[index(id)].lines.filter((l) => l.kind === 'fact');
    assert.ok(facts.length >= 3, id);
    assert.ok(facts.every((l) => /^https:\/\//.test(l.source)), id);

    for (const word of words) {
      assert.ok(facts.some((l) => l.text.includes(word)), `${id}: ${word}`);
    }
  }
});

test('the belt map is the GPS of every leg: open from the first frame of a leaving chapter to the last, then through the first seconds of the approach, which ends with the two-world route', () => {
  for (const id of ['leaving-mars', 'vesta-leaving', 'ceres-leaving', 'trojans']) {
    const chapter = belt.chapters[index(id)];
    assert.deepEqual(chapter.solarMap, { at: 0 }, `${id}: open for the whole chapter, so its handover does not blink`);
  }

  for (const id of ['vesta-approach', 'ceres-approach', 'psyche-approach']) {
    const chapter = belt.chapters[index(id)];
    assert.equal(chapter.solarMap.at, 0, `${id}: continues the map of the leaving chapter`);
    assert.ok(chapter.solarMap.duration >= 8 && chapter.solarMap.duration <= chapter.duration - 10, `${id}: the map ends ${chapter.duration - chapter.solarMap.duration}s before the end, leaving time for the route of the two worlds`);
    const approaching = chapter.lines.find((l) => /APPROACHING/.test(l.text));
    assert.ok(chapter.solarMap.duration < approaching.at, `${id}: the route of the two worlds is on before "${approaching.text}" is typed`);
  }

  assert.equal(belt.solarMap.maxAu, undefined, 'the map is zoomed on the leg: it has no scale for the whole ring');
});

test('the readout of the map is the distance to the world ahead and carries on as the altitude of the next chapter', () => {
  for (const [leaving, arriving] of [['leaving-mars', 'vesta-approach'], ['vesta-leaving', 'ceres-approach'], ['ceres-leaving', 'psyche-approach']]) {
    const i = index(leaving);
    const end = beltDistanceKm(belt, i, sceneAt(belt, i, belt.chapters[i].duration).state);
    const j = index(arriving);
    const start = beltDistanceKm(belt, j, sceneAt(belt, j, 0).state);
    assert.ok(Math.abs(end - start) / start < 0.002, `${leaving}: ${end} km at the end, ${start} km at the start of ${arriving}`);
  }

  const i = index('leaving-mars');
  assert.ok(Math.abs(beltDistanceKm(belt, i, sceneAt(belt, i, 0).state) - 125000000) / 125000000 < 0.01, 'the first frame: the whole leg is still to fly');
});
