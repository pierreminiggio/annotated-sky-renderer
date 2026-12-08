import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AU_KM, activeSolarMap, nextStop, shipAu, solarLayout, solarShip } from '../lib/solarmap.js';
import { validateEpisode } from '../lib/episode.js';
import { hudLayout, intersects, zoomRect } from '../lib/layout.js';
import { addVesta, episode } from './fixtures.js';

const CFG = {
  maxAu: 5.6,
  orbits: [{ name: 'MOON', au: 1.5 }, { name: 'JUPITER', au: 5.2 }],
  belt: { innerAu: 2.1, outerAu: 3.2 },
  stops: [{ body: 'main', au: 1.5 }, { body: 'vesta', au: 1.5 + 1000000 / AU_KM }],
  swarms: [{ name: 'TROJANS', au: 5.2, angleDeg: 60 }, { au: 5.2, angleDeg: -60 }],
};

const withMap = () => {
  const e = addVesta(episode());
  e.solarMap = structuredClone(CFG);
  return e;
};

test('a map window is open between its start and its end, fading in and out', () => {
  const chapter = { duration: 30, solarMap: { at: 5, duration: 10 } };
  assert.equal(activeSolarMap(chapter, 4), null);
  assert.ok(activeSolarMap(chapter, 5.3).open < 1);
  assert.equal(activeSolarMap(chapter, 10).open, 1);
  assert.equal(activeSolarMap(chapter, 15), null);
  assert.equal(activeSolarMap({ duration: 30 }, 3), null);
  assert.equal(activeSolarMap({ duration: 30, solarMap: { at: 20 } }, 29.9).open < 1, true, 'without a duration it stays until the chapter ends');
});

test('the layout puts the Sun in the middle and the belt between its two radii, deterministically', () => {
  const a = solarLayout(CFG, 324, 'x');
  const b = solarLayout(CFG, 324, 'x');
  assert.deepEqual(a.belt.dots, b.belt.dots);
  assert.deepEqual(a.sun, { x: 162, y: 162 });
  assert.ok(Math.abs(a.orbits[1].r - 5.2 * a.pxPerAu) < 1e-9);
  assert.ok(a.orbits[1].r < 162, 'Jupiter orbit is inside the picture');
  for (const d of a.belt.dots) {
    const r = Math.hypot(d.x - 162, d.y - 162);
    assert.ok(r >= a.belt.inner - 1e-6 && r <= a.belt.outer + 1e-6);
  }
  assert.ok(a.swarms.every((s) => s.dots.every((d) => d.x > 0 && d.x < 324 && d.y > 0 && d.y < 324)), 'the swarms are inside the picture');
});

test('the Trojans lead Jupiter by 60 degrees and trail it by 60 degrees on its orbit', () => {
  const l = solarLayout(CFG, 324);
  const angle = (p) => (Math.atan2(-(p.y - 162), p.x - 162) * 180) / Math.PI;
  assert.ok(Math.abs(angle(l.swarms[0].centre) - 60) < 1e-6);
  assert.ok(Math.abs(angle(l.swarms[1].centre) + 60) < 1e-6);
  assert.ok(Math.abs(angle(l.orbits[1].dot)) < 1e-6, 'Jupiter is on the ray the ship flies along');
});

test('the stops lie along the ray at the distances of their orbits', () => {
  const l = solarLayout(CFG, 324);
  assert.ok(l.stops[1].x > l.stops[0].x);
  assert.ok(Math.abs(l.stops[0].y - 162) < 1e-9);
  assert.ok(Math.abs(l.stops[0].x - 162 - 1.5 * l.pxPerAu) < 1e-9);
});

test('the ship is at the first stop when it has just left it, at the next one when it arrives, and keeps going outwards', () => {
  const e = withMap();
  const leaving = 2; // the chapter that leaves the Moon (ahead: vesta)
  const start = shipAu(e, leaving, { altitudeKm: 300 });
  assert.ok(Math.abs(start - 1.5) < 0.001);
  const handover = e.chapters[leaving].camera.to.altitudeKm;
  const end = shipAu(e, leaving, { altitudeKm: handover });
  const first = shipAu(e, 3, { altitudeKm: 600000 });
  assert.ok(Math.abs(end - first) < 1e-5, `${end} vs ${first}`);
  assert.ok(Math.abs(shipAu(e, 3, { altitudeKm: 1 }) - CFG.stops[1].au) < 0.001, 'next to Vesta: at its stop');
  assert.ok(shipAu(e, 3, { altitudeKm: 300000 }) < CFG.stops[1].au);
});

test('the ship on the map points along the ray, and the next stop is the world ahead', () => {
  const l = solarLayout(CFG, 324);
  const ship = solarShip(l, 2, CFG);
  assert.ok(Math.abs(ship.angle) < 1e-9);
  assert.ok(ship.x > l.stops[0].x);
  const e = withMap();
  assert.equal(nextStop(e, 2).name, 'Vesta');
  assert.equal(nextStop(e, 0).name, 'Moon');
});

test('a map is checked: its stops are bodies of the episode, its legs match the routes, its windows fit in the chapter and keep clear of a zoom in the same corner', () => {
  assert.deepEqual(validateEpisode(withMap()).errors, []);
  const noBody = withMap();
  noBody.solarMap.stops[1].body = 'nowhere';
  assert.match(validateEpisode(noBody).errors.join('\n'), /solarMap.stops\[1\].*nowhere/);
  const wrongLeg = withMap();
  wrongLeg.solarMap.stops[1].au = 3;
  assert.match(validateEpisode(wrongLeg).errors.join('\n'), /solarMap.*route/);
  const late = withMap();
  late.chapters[0].solarMap = { at: 25 };
  assert.match(validateEpisode(late).errors.join('\n'), /solarMap.*chapter/);
  const noMap = episode();
  noMap.chapters[0].solarMap = { at: 1 };
  assert.match(validateEpisode(noMap).errors.join('\n'), /solarMap/);
  const clash = withMap();
  clash.sky = { objects: [{ id: 'jupiter', lonDeg: 0, latDeg: 0, magnitude: -1.8 }] };
  clash.chapters[0].solarMap = { at: 2, duration: 8 };
  clash.chapters[0].zooms = [{ object: 'jupiter', at: 4, duration: 4, corner: 'top-right' }];
  assert.match(validateEpisode(clash).errors.join('\n'), /top-right/);
});

test('the map panel keeps clear of the title, the REC clock, the log and the GPS at every log length', () => {
  for (const lines of [0, 1, 2, 3, 4]) {
    const layout = hudLayout(1920, 1080, lines);
    const rect = zoomRect(1920, 1080, 'top-right');

    for (const other of [layout.title, layout.rec, layout.log, layout.gps]) {
      assert.ok(!intersects(rect, other), `${lines} lines`);
    }
  }
});
