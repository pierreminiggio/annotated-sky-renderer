import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { discFraction } from '../lib/gaze.js';
import { routeFor, routeProgress } from '../lib/gps.js';
import { visibleLines } from '../lib/hud.js';
import { hudLayout, intersects } from '../lib/layout.js';
import { sceneAt } from '../lib/scene.js';
import { lookSeconds } from '../lib/gaze.js';

const mars = JSON.parse(fs.readFileSync('episodes/mars/episode.json', 'utf8'));
const chapterIndex = (id) => mars.chapters.findIndex((c) => c.id === id);
const R = mars.body.radiusKm;

test('the first frame shows Mars, centred, as a disc of a readable size', () => {
  const scene = sceneAt(mars, 0, 0);
  const fraction = discFraction(scene.eyeState.altitudeKm, R, scene.fovDeg);
  assert.ok(fraction > 0.2 && fraction < 0.35, `${fraction}`);
  assert.equal(scene.state.altitudeKm, mars.chapters[0].camera.from.altitudeKm, 'the readout is the true distance');
  assert.deepEqual(scene.lookAt, [0, 0, 0]);
});

test('the GPS shows the trip from the Moon to Mars, starting at the Moon and ending at Mars', () => {
  const route = routeFor(mars);
  assert.equal(route.from.name, 'MOON');
  assert.equal(route.to.name, 'MARS');
  const first = mars.chapters[0].camera.from.altitudeKm;
  assert.ok(routeProgress(first, R, route.distanceKm) < 0.01, 'the ship starts at the Moon');
  assert.ok(routeProgress(5000, R, route.distanceKm) > 0.9, 'and ends close to Mars');
});

test('an asteroid passes the ship and the camera follows it: it is big and in the middle at the closest approach, then Mars is back', () => {
  const i = chapterIndex('asteroid');
  const chapter = mars.chapters[i];
  const flyby = chapter.flybys[0];
  const closest = sceneAt(mars, i, flyby.closestAt);
  assert.ok(Math.abs(closest.flybys[0].screen.x - 960) < 5 && Math.abs(closest.flybys[0].screen.y - 540) < 5);
  assert.ok(closest.flybys[0].screen.radiusPx > 150, `${closest.flybys[0].screen.radiusPx}`);
  const look = chapter.looks[0];
  const after = sceneAt(mars, i, look.at + lookSeconds(look) + 1);
  assert.deepEqual(after.lookAt, [0, 0, 0], 'facing Mars again');
  assert.ok(closest.flybys[0].distanceKm >= 50, 'it passes at a safe distance');
});

test('turning the camera is turning a head: the lens and the position never change in any look of the episode, so Mars keeps its scale', () => {
  let looks = 0;

  mars.chapters.forEach((chapter, i) => {
    if (!chapter.looks?.length) {
      return;
    }

    const still = structuredClone(mars);
    still.chapters[i].looks = [];

    for (const look of chapter.looks) {
      for (let k = 0; k <= 24; k++) {
        const t = look.at + (lookSeconds(look) * k) / 24;
        const a = sceneAt(mars, i, t);
        const b = sceneAt(still, i, t);
        assert.equal(a.fovDeg, 50, `${chapter.id} ${t}s: lens`);
        assert.deepEqual(a.basis.eye, b.basis.eye, `${chapter.id} ${t}s: position`);
      }

      looks++;
    }
  });

  assert.equal(looks, 3, 'the asteroid, Jupiter and Deimos');
});

test('Jupiter is revealed slightly to one side while the camera is turned, with a zoom screen to see it by, and is not there before or after', () => {
  const i = chapterIndex('jupiter');
  const chapter = mars.chapters[i];
  const look = chapter.looks[0];
  const inFrame = (s) => s.screen.visible && s.screen.x > 0 && s.screen.x < 1920 && s.screen.y > 0 && s.screen.y < 1080;
  let shown = 0;
  let zoomed = 0;
  const samples = 20;

  for (let n = 0; n < samples; n++) {
    const t = look.at + look.turn + (look.hold * n) / (samples - 1);
    const scene = sceneAt(mars, i, t);
    const jupiter = scene.sky.find((s) => s.id === 'jupiter');
    const lines = visibleLines(chapter, t, { maxLines: 4 }).length;
    const layout = hudLayout(1920, 1080, lines);
    const box = { x: jupiter.screen.x - 40, y: jupiter.screen.y - 40, w: 80, h: 80 };

    if (inFrame(jupiter) && ![layout.log, layout.gps, layout.rec, layout.title].some((p) => intersects(box, p)) && Math.abs(jupiter.screen.x - 960) > 80) {
      shown++;
    }

    if (n >= 2 && scene.zooms.some((z) => z.object === 'jupiter')) {
      zoomed++;
    }
  }

  assert.ok(shown / samples >= 0.9, `Jupiter is visible, to the side, in only ${shown}/${samples} samples of the hold`);
  assert.ok(zoomed >= samples * 0.6, `the zoom screen shows Jupiter in only ${zoomed}/${samples} samples`);
  assert.ok(Math.abs(look.yawDeg) <= 35, 'the camera turns only slightly');

  for (const t of [1, look.at - 0.5, look.at + lookSeconds(look) + 1, chapter.duration - 1]) {
    assert.ok(!inFrame(sceneAt(mars, i, t).sky.find((s) => s.id === 'jupiter')), `Jupiter in the picture at ${t}s, before the camera turns`);
  }
});

test('the moons of Mars are shown, with a zoom screen, whenever the log talks about them', () => {
  const i = chapterIndex('moons');
  const chapter = mars.chapters[i];

  for (const name of ['phobos', 'deimos']) {
    const lines = chapter.lines.filter((l) => l.text.toUpperCase().includes(name.toUpperCase()) && l.kind === 'fact' && !/TWO MOONS/.test(l.text));
    assert.ok(lines.length >= 2, `${name}: a size and a period are given`);

    for (const line of lines) {
      let inView = 0;
      let zoomed = 0;

      for (let n = 0; n < 5; n++) {
        const t = line.at + 0.5 + n * 0.8;
        const scene = sceneAt(mars, i, t);
        inView += scene.moons.find((m) => m.id === name).screen.visible ? 1 : 0;
        zoomed += scene.zooms.some((z) => z.object === name) ? 1 : 0;
      }

      assert.ok(inView >= 4 && zoomed >= 4, `${name} at ${line.at}s (${line.text}): in the picture ${inView}/5, zoomed ${zoomed}/5`);
    }
  }
});

test('the moons are real-sized and on their real orbits (NASA sizes; orbit radii 9,377 and 23,460 km)', () => {
  const [phobos, deimos] = mars.chapters[chapterIndex('moons')].moons;
  assert.equal(phobos.id, 'phobos');
  assert.ok(phobos.orbitKm > 9300 && phobos.orbitKm < 9450 && Math.max(...phobos.sizeKm) < 30 && Math.max(...phobos.sizeKm) > 22);
  assert.equal(deimos.id, 'deimos');
  assert.ok(deimos.orbitKm > 23400 && deimos.orbitKm < 23520 && Math.max(...deimos.sizeKm) < 18 && Math.max(...deimos.sizeKm) > 13);
  assert.ok(phobos.degPerSecond / deimos.degPerSecond > 3.5 && phobos.degPerSecond / deimos.degPerSecond < 4.5, 'their speeds keep the real ratio (8 h against 30 h)');
});

test('Jupiter is not seen while the camera follows the asteroid (it would spoil the reveal), nor in the first chapters', () => {
  for (const id of ['departure', 'crossing', 'asteroid']) {
    const i = chapterIndex(id);

    for (let t = 0; t < mars.chapters[i].duration; t += 0.5) {
      const jupiter = sceneAt(mars, i, t).sky[0].screen;
      assert.ok(!(jupiter.visible && jupiter.x > 0 && jupiter.x < 1920 && jupiter.y > 0 && jupiter.y < 1080), `${id} ${t}s`);
    }
  }
});

test('the chapters tell the viewer how Jupiter can be observed from Mars (sourced) and that the main belt is beyond Mars', () => {
  const texts = mars.chapters.flatMap((c) => c.lines);
  assert.ok(texts.some((l) => /JUPITER/.test(l.text) && l.kind === 'fact' && /jpl\.nasa\.gov/.test(l.source)));
  assert.ok(texts.some((l) => /VISIBLE/.test(l.text) && /SUN/.test(l.text)));
  assert.ok(texts.some((l) => /MAIN ASTEROID BELT LIES BEYOND MARS/.test(l.text) && l.kind === 'fact' && /nasa\.gov/.test(l.source)));
});
