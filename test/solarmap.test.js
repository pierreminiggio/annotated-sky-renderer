import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AU_KM, BELT_FILL, activeSolarMap, beltDistanceKm, beltLayout, beltShip, legOf, shipAu } from '../lib/solarmap.js';
import { validateEpisode } from '../lib/episode.js';
import { addVesta, episode } from './fixtures.js';

const CFG = {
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

test('a map window is open between its start and its end; it fades only where it does not carry on from or into the next chapter', () => {
  const chapter = { duration: 30, solarMap: { at: 5, duration: 10 } };
  assert.equal(activeSolarMap(chapter, 4), null);
  assert.ok(activeSolarMap(chapter, 5.3).open < 1, 'fades in');
  assert.equal(activeSolarMap(chapter, 10).open, 1);
  assert.ok(activeSolarMap(chapter, 14.8).open < 1, 'fades out');
  assert.equal(activeSolarMap(chapter, 15), null);
  assert.equal(activeSolarMap({ duration: 30 }, 3), null);

  const carryOn = { duration: 30, solarMap: { at: 0 } };
  assert.equal(activeSolarMap(carryOn, 0).open, 1, 'a window that starts with the chapter is open on its first frame');
  assert.equal(activeSolarMap(carryOn, 29.99).open, 1, 'and one that lasts to the end stays open on the last: no blink at a handover');
});

test('the leg of a chapter: the world it leaves and the one it flies to', () => {
  const e = withMap();
  const leaving = 2; // leaves the Moon, ahead: vesta
  assert.deepEqual(legOf(e, leaving).from.name, 'MOON');
  assert.deepEqual(legOf(e, leaving).to.name, 'VESTA');
  const arriving = 3;
  assert.deepEqual([legOf(e, arriving).from.name, legOf(e, arriving).to.name], ['MOON', 'VESTA'], 'the approach flies the same leg as the departure: the map does not change at the handover');
  assert.deepEqual(legOf(e, leaving), legOf(e, arriving));
});

test('the leg fills the map from the origin on the left to the destination on the right, and the Sun is off to the left', () => {
  const leg = { from: { name: 'A', au: 2.4 }, to: { name: 'B', au: 2.8 } };
  const l = beltLayout(CFG, leg, 364, 182, 'x');
  assert.ok(Math.abs((l.end.x - l.start.x) - BELT_FILL * 364) < 1e-6);
  assert.ok(Math.abs((l.start.x + l.end.x) / 2 - 182) < 1e-6, 'centred');
  assert.ok(l.start.x > 0 && l.end.x < 364 && l.start.y === l.end.y);
  assert.ok(l.sun.x < 0, 'the Sun is not on the map: the leg is zoomed on');
  assert.ok(l.pxPerAu > 364 / 5.6 * 3, 'much closer than the whole region');
});

test('the belt dots are deterministic, stay in the belt and cover the map at a constant density whatever the zoom', () => {
  const short = { from: { name: 'CERES', au: 2.768 }, to: { name: 'PSYCHE', au: 2.92 } };
  const long = { from: { name: 'MARS', au: 1.524 }, to: { name: 'VESTA', au: 2.362 } };
  const a = beltLayout({ ...CFG, belt: { innerAu: 2.1, outerAu: 3.2 } }, short, 364, 182, 'x');
  const b = beltLayout({ ...CFG, belt: { innerAu: 2.1, outerAu: 3.2 } }, short, 364, 182, 'x');
  assert.deepEqual(a.belt.dots, b.belt.dots);
  assert.ok(a.belt.dots.length > 100, `a short leg is deep inside the belt: ${a.belt.dots.length} dots`);

  for (const d of a.belt.dots) {
    const r = Math.hypot(d.x - a.sun.x, d.y - a.sun.y);
    assert.ok(r >= a.belt.inner - 1e-6 && r <= a.belt.outer + 1e-6);
  }

  const c = beltLayout(CFG, long, 364, 182, 'x');
  assert.ok(c.belt.dots.length > 0 && c.belt.dots.length < a.belt.dots.length, 'Mars to Vesta: the belt starts only in the right part of the map');
  assert.ok(c.belt.dots.every((d) => d.x > c.at(2.1).x - 20), 'no dot before the inner edge of the belt');
});

test('the orbit of each end shows as an arc through its dot; those off the map are left out', () => {
  const leg = { from: { name: 'MARS', au: 1.5 }, to: { name: 'VESTA', au: 2.4 } };
  const l = beltLayout(CFG, leg, 364, 182, 'x');
  assert.ok(l.arcs.some((a) => Math.abs(a.au - 1.5) < 1e-9) && l.arcs.some((a) => Math.abs(a.au - 5.2) < 1e-9) === false, 'Mars arc yes, Jupiter far off the map no');
  for (const a of l.arcs) {
    assert.ok(Math.abs(a.r - a.au * l.pxPerAu) < 1e-9);
  }
});

test('the Trojans, 60 degrees from Jupiter, are flagged where their orbit leaves the map on the way to Jupiter', () => {
  const leg = { from: { name: 'PSYCHE', au: 2.92 }, to: { name: 'JUPITER', au: 5.2 } };
  const l = beltLayout(CFG, leg, 364, 182, 'x');
  assert.equal(l.flags.length, 1, 'only the swarm with a name is flagged');
  assert.equal(l.flags[0].name, 'TROJANS');
  assert.equal(l.flags[0].up, true);
  assert.equal(l.flags[0].y, 0, 'at the top edge');
  assert.ok(l.flags[0].x > 0 && l.flags[0].x < 364);
  const r = Math.hypot(l.flags[0].x - l.sun.x, l.flags[0].y - l.sun.y);
  assert.ok(Math.abs(r - 5.2 * l.pxPerAu) < 1e-6, 'on the orbit of Jupiter');
});

test('the ship is at the first stop when it has just left it, at the next one when it arrives, and the two chapters of a leg agree at the handover', () => {
  const e = withMap();
  const leaving = 2;
  const start = shipAu(e, leaving, { altitudeKm: 300 });
  assert.ok(Math.abs(start - 1.5) < 0.001);
  const handover = e.chapters[leaving].camera.to.altitudeKm;
  const end = shipAu(e, leaving, { altitudeKm: handover });
  const first = shipAu(e, 3, { altitudeKm: 600000 });
  assert.ok(Math.abs(end - first) < 1e-5, `${end} vs ${first}`);
  assert.ok(Math.abs(shipAu(e, 3, { altitudeKm: 1 }) - CFG.stops[1].au) < 0.001, 'next to Vesta: at its stop');
});

test('the distance to destination is the altitude above the world ahead, and it carries on from one chapter to the next', () => {
  const e = withMap();
  const leaving = 2;
  const handover = e.chapters[leaving].camera.to.altitudeKm;
  const last = beltDistanceKm(e, leaving, { altitudeKm: handover });
  const first = beltDistanceKm(e, 3, { altitudeKm: e.chapters[3].camera.from.altitudeKm });
  assert.ok(Math.abs(last - first) / first < 0.001, `${last} vs ${first}`);
  assert.ok(beltDistanceKm(e, leaving, { altitudeKm: 300 }) > beltDistanceKm(e, leaving, { altitudeKm: handover }), 'it shrinks as the ship climbs away from the origin');
});

test('the ship on the map points along the ray and moves right as it goes', () => {
  const l = beltLayout(CFG, { from: { name: 'A', au: 2 }, to: { name: 'B', au: 3 } }, 364, 182, 'x');
  const a = beltShip(l, 2.2);
  const b = beltShip(l, 2.8);
  assert.equal(a.angle, 0);
  assert.ok(b.x > a.x && a.y === b.y);
});

test('a map is checked: its stops are bodies of the episode, its legs match the routes, its windows fit in the chapter', () => {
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
});
