import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLINK_PERIOD_S, EARTH_MOON_KM, NEAR_SIDE_TURN, earthSpin, footprintRects, formatCoords, gpsView, mapPoint, routeBlink, routeFor, routeProgress, routeStripLayout, scaleAbout, shipBetween, side, wrapLon, zoomPhases, moonTurn, SUN_LIGHT, SUN_ANGLE, compassNeedle, sunMarker, DEPARTURE_RANGE_KM, departureLayout, departureProgress, mapTargets } from '../lib/gps.js';
import fs from 'node:fs';
import { activeTargets } from '../lib/overlays.js';
import { mapDirection } from '../lib/orientation.js';

const R = 1737.4;

test('the route position grows as the ship nears the Moon, on a log scale', () => {
  assert.equal(routeProgress(EARTH_MOON_KM, R), 0);
  assert.equal(routeProgress(0, R), 1);
  let previous = -1;

  for (const alt of [300000, 50000, 7500, 2500, 300, 5]) {
    const p = routeProgress(alt, R);
    assert.ok(p > previous && p >= 0 && p <= 1);
    previous = p;
  }

  assert.ok(routeProgress(7500, R) > 0.6 && routeProgress(7500, R) < 0.8, 'the start of the episode is clearly en route, not glued to the Moon');
});

test('the GPS shows the route far away, the Moon map close up, and crossfades in between', () => {
  assert.deepEqual(gpsView(7500), { route: 1, moon: 0 });
  assert.deepEqual(gpsView(900), { route: 0, moon: 1 });
  const mid = gpsView(3400);
  assert.ok(mid.route > 0 && mid.route < 1);
  assert.ok(Math.abs(mid.route + mid.moon - 1) < 1e-9);
  assert.ok(gpsView(3000).route < gpsView(3800).route);
});

test('longitudes wrap to -180..180 and the near side is the one facing Earth', () => {
  assert.equal(wrapLon(190), -170);
  assert.equal(wrapLon(-190), 170);
  assert.equal(wrapLon(30), 30);
  assert.equal(wrapLon(180), 180);
  assert.equal(side(30), 'NEAR SIDE');
  assert.equal(side(-80), 'NEAR SIDE');
  assert.equal(side(190), 'FAR SIDE');
  assert.equal(side(100), 'FAR SIDE');
});

test('coordinates are written like a navigation screen', () => {
  assert.equal(formatCoords(12.34, 45.06), '12.3° N 45.1° E');
  assert.equal(formatCoords(-47, 300), '47.0° S 60.0° W');
  assert.equal(formatCoords(0, 0), '0.0° N 0.0° E');
});

test('a longitude/latitude lands on the flat map', () => {
  assert.deepEqual(mapPoint(0, 0, 360, 180), { x: 180, y: 90 });
  assert.deepEqual(mapPoint(-90, 90, 360, 180), { x: 90, y: 0 });
  assert.deepEqual(mapPoint(190, -90, 360, 180), { x: 10, y: 180 });
});

test('the footprint (what the camera can see) grows with the altitude and is cut at the map edges', () => {
  const low = footprintRects(0, 0, 100, R, 360, 180);
  const high = footprintRects(0, 0, 3000, R, 360, 180);
  assert.equal(low.length, 1);
  assert.ok(high[0].w > low[0].w && high[0].h > low[0].h);
  const wrapped = footprintRects(175, 0, 1500, R, 360, 180);
  assert.equal(wrapped.length, 2, 'it crosses the 180° meridian: two pieces');

  for (const r of [...low, ...high, ...wrapped, ...footprintRects(10, -85, 1500, R, 360, 180)]) {
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 360.0001 && r.y + r.h <= 180.0001);
  }
});

test('the route line blinks slowly: smooth, periodic, never fully out', () => {
  assert.ok(BLINK_PERIOD_S >= 2, 'slower than the REC dot, which blinks twice a second');
  assert.equal(routeBlink(0), 1);
  assert.ok(Math.abs(routeBlink(BLINK_PERIOD_S / 2) - 0.4) < 1e-9, 'dims to 40%, not to nothing');
  assert.ok(Math.abs(routeBlink(1.234) - routeBlink(1.234 + BLINK_PERIOD_S)) < 1e-9);
  let previous = routeBlink(0);

  for (let t = 0.05; t <= BLINK_PERIOD_S; t += 0.05) {
    const o = routeBlink(t);
    assert.ok(o >= 0.4 - 1e-9 && o <= 1 + 1e-9);
    assert.ok(Math.abs(o - previous) < 0.1, 'no abrupt jump from one 1/20 s to the next');
    previous = o;
  }
});

test('the route strip: Earth on the left, Moon on the right, the ship on the line, covered part behind it', () => {
  const s = routeStripLayout(364, 182, 0.5);
  assert.ok(s.earth.r > s.moon.r, 'the Earth is the bigger one');
  assert.ok(s.earth.x < s.line.x0 && s.line.x0 < s.line.x1 && s.line.x1 < s.moon.x);
  assert.equal(s.ship.y, s.line.y);
  assert.equal(s.ship.angle, 0, 'the ship points at the Moon');
  assert.ok(s.ship.x > s.line.x0 && s.ship.x < s.line.x1);
  assert.deepEqual(s.covered, { x0: s.line.x0, x1: s.ship.x, y: s.line.y });
  assert.deepEqual(s.remaining, { x0: s.ship.x, x1: s.line.x1, y: s.line.y });
});

test('the ship slides along the line with the progress and never overlaps a globe', () => {
  let previous = -Infinity;

  for (let p = 0; p <= 1.0001; p += 0.1) {
    const s = routeStripLayout(364, 182, p);
    assert.ok(s.ship.x - s.ship.size >= s.line.x0 - 1e-9 && s.ship.x + s.ship.size <= s.line.x1 + 1e-9, `ship sticks out of the line (p=${p})`);
    assert.ok(s.ship.x > previous);
    previous = s.ship.x;
  }

  assert.equal(routeStripLayout(364, 182, -3).ship.x, routeStripLayout(364, 182, 0).ship.x, 'progress is clamped');
  assert.equal(routeStripLayout(364, 182, 7).ship.x, routeStripLayout(364, 182, 1).ship.x);
});

test('the strip fits its area (globes inside, captions under them, a line long enough to read) and has no YOU caption to make room for', () => {
  const s = routeStripLayout(364, 182, 1);
  assert.ok(s.earth.x - s.earth.r >= 0 && s.moon.x + s.moon.r <= 364, 'globes inside the width');
  assert.ok(s.earth.y - s.earth.r >= 0 && s.earth.y + s.earth.r + 30 <= 182, 'the globe and its caption inside the height');
  assert.ok(s.earth.x + s.earth.r < s.moon.x - s.moon.r);
  assert.ok(s.line.x1 - s.line.x0 > 200);
  assert.ok(s.ship.size >= 14, 'the ship is big enough to see');
  assert.equal(s.labels, undefined, 'only EARTH and MOON are captioned');
});

test('one ship glides from the route line to its place on the Moon map during the transition', () => {
  const route = { x: 250, y: 76, size: 16, angle: 0 };
  const map = { x: 120, y: 90, size: 11, angle: -Math.PI / 2 };
  assert.deepEqual(shipBetween(route, map, 0), route);
  assert.deepEqual(shipBetween(route, map, 1), map);
  const mid = shipBetween(route, map, 0.5);
  assert.ok(Math.abs(mid.x - 185) < 1e-9 && Math.abs(mid.y - 83) < 1e-9 && Math.abs(mid.size - 13.5) < 1e-9);
  assert.ok(Math.abs(mid.angle + Math.PI / 4) < 1e-9);
  const across = shipBetween({ ...route, angle: 3 }, { ...map, angle: -3 }, 0.5); // 3 rad and -3 rad are close: turn through pi, not through 0
  assert.ok(Math.abs(Math.abs(across.angle) - Math.PI) < 0.01);
  assert.deepEqual(shipBetween(route, map, 7), map, 'clamped');
});

test('the little Earth turns steadily, the little Moon shows its near side turned towards the Earth (on its left)', () => {
  assert.equal(earthSpin(0), 0);
  assert.ok(earthSpin(10) > earthSpin(5) && earthSpin(5) > 0);
  assert.ok(earthSpin(60) < 2 * Math.PI * 3, 'slow: no more than 3 turns a minute');
  const [x, , z] = mapDirection(0, 0); // longitude 0 looks along +z
  const a = NEAR_SIDE_TURN;
  const turned = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
  assert.ok(turned[0] < -0.5, 'longitude 0 points to the left, where the Earth is');
  assert.ok(turned[1] > 0.3, '...and still faces the viewer');
});

// --- the zoom between the Earth-Moon route and the Moon map: zooming onto the Moon, which turns into the map; the other way round is the same thing backwards ---

test('the zoom phases start on the route and end on the map, and are clamped', () => {
  const start = zoomPhases(0);
  const end = zoomPhases(1);
  assert.deepEqual([start.zoom, start.mapOpacity, start.lineOpacity, start.shipT], [0, 0, 1, 0]);
  assert.deepEqual([end.zoom, end.mapOpacity, end.lineOpacity, end.shipT, end.mapScale], [1, 1, 0, 1, 1]);
  assert.deepEqual(zoomPhases(-4), start);
  assert.deepEqual(zoomPhases(9), end);
});

test('the map only appears once the zoom has nearly filled the area with the Moon', () => {
  for (let t = 0; t <= 1.0001; t += 0.01) {
    const p = zoomPhases(t);

    if (p.mapOpacity > 0.01) {
      assert.ok(p.zoom >= 0.8, `the map shows at t=${t} but the zoom is only at ${p.zoom}`);
    }
  }
});

test('everything moves one way only (so going back is the same zoom, reversed): zoom in, map in, line and captions out, map settling', () => {
  let previous = zoomPhases(0);

  for (let t = 0.01; t <= 1.0001; t += 0.01) {
    const p = zoomPhases(t);
    assert.ok(p.zoom >= previous.zoom && p.mapOpacity >= previous.mapOpacity && p.shipT >= previous.shipT);
    assert.ok(p.lineOpacity <= previous.lineOpacity && p.captionOpacity <= previous.captionOpacity && p.mapScale <= previous.mapScale);
    assert.ok(p.zoom - previous.zoom < 0.1 && p.mapOpacity - previous.mapOpacity < 0.1, 'smooth: no jump from one percent to the next');
    previous = p;
  }

  assert.equal(zoomPhases(0.5).captionOpacity, 0, 'captions are gone long before the Moon fills the area');
  assert.ok(zoomPhases(0.3).lineOpacity < 0.05, 'the line is gone once the zoom is a quarter of the way');
  assert.ok(zoomPhases(0.55).mapScale > 1.4, 'the map starts bigger than its frame and settles to its size, like the zoom going on');
});

test('zoom 0 is the plain route strip; zoom 1 is the Moon filling the whole area, the Earth far off screen', () => {
  const plain = routeStripLayout(364, 182, 0.7);
  assert.deepEqual(routeStripLayout(364, 182, 0.7, 0), plain);
  const zoomed = routeStripLayout(364, 182, 0.7, 1);
  assert.ok(Math.abs(zoomed.moon.x - 182) < 1e-6 && Math.abs(zoomed.moon.y - 91) < 1e-6, 'the Moon is in the middle');
  assert.ok(zoomed.moon.r >= Math.hypot(182, 91), 'its disc covers the four corners');
  assert.ok(zoomed.earth.x + zoomed.earth.r < 0, 'the Earth is gone, to the left');
  assert.deepEqual(zoomed.ship, plain.ship, 'the ship does not zoom: it is the viewer');
  assert.equal(zoomed.zoom, 1);
});

test('the zoom is steady: the Moon grows by the same factor each step and drifts to the middle', () => {
  const at = (z) => routeStripLayout(364, 182, 0.7, z);
  const [a, b, c] = [at(0).moon, at(0.5).moon, at(1).moon];
  assert.ok(Math.abs(b.r / a.r - c.r / b.r) < 1e-9, 'geometric growth');
  assert.ok(a.x > b.x && b.x > c.x && a.y < b.y && b.y < c.y, 'the Moon moves towards the middle (it starts right of centre, above it)');
  const gap = (z) => at(z).moon.x - at(z).earth.x;
  assert.ok(Math.abs(gap(0.5) / gap(0) - b.r / a.r) < 1e-9, 'the Earth-Moon distance grows with the Moon: it is one zoom');
  const line = at(0.5).line;
  assert.ok(Math.abs((line.x1 - line.x0) / (at(0).line.x1 - at(0).line.x0) - b.r / a.r) < 0.05 * (b.r / a.r), 'the line is zoomed too');
});

test('the little Moon turns to show its face to the viewer as the zoom ends', () => {
  assert.equal(moonTurn(0), NEAR_SIDE_TURN);
  assert.equal(moonTurn(1), 0);
  assert.ok(Math.abs(moonTurn(0.5) - NEAR_SIDE_TURN / 2) < 1e-9);
});

test('scaleAbout enlarges a point away from a centre, so the ship stays on the line of a map that is zoomed', () => {
  assert.deepEqual(scaleAbout({ x: 10, y: 20, angle: 1 }, { x: 5, y: 5 }, 1), { x: 10, y: 20, angle: 1 });
  assert.deepEqual(scaleAbout({ x: 10, y: 20, angle: 1 }, { x: 5, y: 5 }, 2), { x: 15, y: 35, angle: 1 });
});

// --- the two corner icons: a compass on the Moon map, the direction of the Sun on the route. Both take an angle, for episodes where it will change. ---

test('the Sun icon points where the light on the Earth and the Moon comes from (one source for both)', () => {
  const [x, y] = SUN_LIGHT; // x right, y up, z towards the viewer
  const planar = Math.hypot(x, y);
  assert.ok(Math.abs(Math.cos(SUN_ANGLE) - x / planar) < 1e-9, 'same direction left-right');
  assert.ok(Math.abs(Math.sin(SUN_ANGLE) + y / planar) < 1e-9, 'same direction up-down (screen y goes down)');
  assert.ok(Math.cos(SUN_ANGLE) < 0 && Math.sin(SUN_ANGLE) < 0, 'the Sun is up and to the left, as the globes are lit');
});

test('the Sun marker sits on the opposite side of its ring (where we are, seen from the Sun) and its arrow points at the Sun', () => {
  const m = sunMarker(SUN_ANGLE);
  assert.ok(Math.abs(Math.cos(m.angle) + Math.cos(SUN_ANGLE)) < 1e-9 && Math.abs(Math.sin(m.angle) + Math.sin(SUN_ANGLE)) < 1e-9);
  assert.ok(m.angle > -Math.PI && m.angle <= Math.PI);
  assert.ok(Math.abs(m.x - 15 - 10.5 * Math.cos(m.angle)) < 1e-9 && Math.abs(m.y - 15 - 10.5 * Math.sin(m.angle)) < 1e-9, 'on the ring of a 30 px icon');
  assert.ok(Math.abs(Math.cos(m.pointing) - Math.cos(SUN_ANGLE)) < 1e-9 && Math.abs(Math.sin(m.pointing) - Math.sin(SUN_ANGLE)) < 1e-9);
  const other = sunMarker(0); // a Sun due east: we are due west of it
  assert.ok(Math.abs(other.angle - Math.PI) < 1e-9 && other.x < 15, 'it can be turned for another episode');
});

test('the compass needle stays up (the map is fixed); with a heading-up view it would turn the other way', () => {
  assert.equal(compassNeedle(0), 0);
  assert.ok(Math.abs(compassNeedle(Math.PI / 2) + 90) < 1e-9, 'a view whose top is a quarter turn clockwise of north (east up): north is a quarter turn anticlockwise (degrees)');
  assert.ok(Math.abs(compassNeedle(-Math.PI / 4) - 45) < 1e-9);
});

// --- leaving the Moon: no destination, so no Earth and no line; only the Moon and the ship moving away from it ---

const MOON_R = 1737;

test('on departure the ship is shown further from the Moon the higher it is, on a log scale, and clamped', () => {
  assert.equal(departureProgress(0, MOON_R), 0);
  assert.equal(departureProgress(DEPARTURE_RANGE_KM, MOON_R), 1);
  assert.equal(departureProgress(5 * DEPARTURE_RANGE_KM, MOON_R), 1);
  assert.equal(departureProgress(-5, MOON_R), 0);
  let previous = -1;

  for (let km = 0; km <= DEPARTURE_RANGE_KM; km += 250) {
    const p = departureProgress(km, MOON_R);
    assert.ok(p > previous, 'it moves away as the altitude grows');
    previous = p;
  }

  assert.ok(departureProgress(300, MOON_R) - departureProgress(0, MOON_R) > departureProgress(10000, MOON_R) - departureProgress(9700, MOON_R), 'log: more room for the first kilometres');
});

test('the departure scene is the Moon at the left and the ship in space to its right, pointing away: nothing else', () => {
  const d = departureLayout(364, 182, 6000, MOON_R);
  assert.equal(d.earth, undefined, 'no Earth');
  assert.equal(d.line, undefined, 'no planned route');
  assert.equal(d.covered, undefined);
  assert.equal(d.remaining, undefined);
  assert.ok(d.moon.x < 364 / 4, 'the Moon is on the left');
  assert.equal(d.moon.r, routeStripLayout(364, 182, 0.5).moon.r, 'the Moon has the size it has on the route, so the zoom is the same');
  assert.equal(d.ship.y, d.moon.y);
  assert.equal(d.ship.angle, 0, 'away from the Moon');
  assert.ok(d.ship.x - d.ship.size > d.moon.x + d.moon.r, 'clear of the Moon');
  assert.ok(d.ship.x + d.ship.size <= 364, 'inside the area');
  assert.ok(d.ship.size >= 14);
});

test('the departing ship moves away from the Moon as the altitude grows, up to the end of its track, never over the Moon', () => {
  let previous = -Infinity;

  for (let km = 0; km <= 12000; km += 500) {
    const d = departureLayout(364, 182, km, MOON_R);
    assert.ok(d.ship.x >= previous);
    assert.ok(d.ship.x - d.ship.size >= d.moon.x + d.moon.r - 1e-9 && d.ship.x + d.ship.size <= 364 + 1e-9);
    previous = d.ship.x;
  }

  assert.ok(departureLayout(364, 182, 8000, MOON_R).ship.x - departureLayout(364, 182, 4000, MOON_R).ship.x > 25, 'the 4,000 to 8,000 km of the last chapter are a visible move');
});

test('the departure scene zooms like the route does: zoom 0 is plain, zoom 1 the Moon filling the area, the ship does not zoom', () => {
  const plain = departureLayout(364, 182, 6000, MOON_R);
  assert.deepEqual(departureLayout(364, 182, 6000, MOON_R, 0), plain);
  const zoomed = departureLayout(364, 182, 6000, MOON_R, 1);
  assert.ok(Math.abs(zoomed.moon.x - 182) < 1e-6 && Math.abs(zoomed.moon.y - 91) < 1e-6);
  assert.ok(zoomed.moon.r >= Math.hypot(182, 91));
  assert.deepEqual(zoomed.ship, plain.ship);
  const [a, b, c] = [0, 0.5, 1].map((z) => departureLayout(364, 182, 6000, MOON_R, z).moon);
  assert.ok(Math.abs(b.r / a.r - c.r / b.r) < 1e-9, 'steady growth');
});

// --- the targets shown on the Moon are shown on the Moon map too ---

const target = (extra = {}) => ({ lonDeg: 31.4, latDeg: 8.5, radiusKm: 440, appear: 1, alpha: 1, ...extra });

test('a target is marked on the map at its own longitude and latitude, with its own fade', () => {
  const [mark] = mapTargets([target({ alpha: 0.4 })], 364, 182, 1737);
  const at = mapPoint(31.4, 8.5, 364, 182);
  assert.ok(Math.abs(mark.x - at.x) < 1e-9 && Math.abs(mark.y - at.y) < 1e-9);
  assert.equal(mark.opacity, 0.4);
  assert.deepEqual(mapTargets([], 364, 182, 1737), []);
  const east = mapTargets([target({ lonDeg: 190 })], 364, 182, 1737)[0];
  const west = mapTargets([target({ lonDeg: -170 })], 364, 182, 1737)[0];
  assert.ok(Math.abs(east.x - west.x) < 1e-9, 'longitudes wrap like the map does');
});

test('the marker is a bracket that grows with the target but stays a marker, and closes in as the target is locked', () => {
  const half = (extra) => mapTargets([target(extra)], 364, 182, 1737)[0].half;
  assert.equal(half({ radiusKm: 1 }), 6, 'never smaller than 6 px');
  assert.equal(half({ radiusKm: 100000 }), 14, 'never bigger than 14 px');
  assert.ok(half({ radiusKm: 300 }) < half({ radiusKm: 600 }) && half({ radiusKm: 300 }) > 6);
  assert.ok(Math.abs(half({ radiusKm: 440, appear: 0 }) / half({ radiusKm: 440, appear: 1 }) - 2.1) < 1e-9, 'twice as wide when it appears');
  const mark = mapTargets([target()], 364, 182, 1737)[0];
  assert.ok(mark.arm > 0 && mark.arm <= mark.half, 'the arms of the corners fit in the bracket');
});

test('in the Moon episode every target shown on the Moon is on the map, inside it, for its whole time', () => {
  const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
  let seen = 0;

  for (const chapter of moon.chapters) {
    for (const t of chapter.targets ?? []) {
      const at = t.at + 1; // well into its window: appeared, not yet fading
      const active = activeTargets(chapter, at);
      const marks = mapTargets(active, 364, 182, moon.body.radiusKm);
      assert.equal(marks.length, active.length, 'one mark per target on the Moon');
      const here = mapPoint(t.lonDeg, t.latDeg, 364, 182);
      assert.ok(marks.some((m) => Math.abs(m.x - here.x) < 1e-9 && Math.abs(m.y - here.y) < 1e-9), `no mark for the target at ${t.lonDeg}, ${t.latDeg}`);
      seen += 1;
    }
  }

  assert.ok(seen >= 1, 'the episode has targets to check');
});

test('a ship leaving a world on the way to the next zooms onto the world it leaves (the left end of the strip), not onto the destination', () => {
  const w = 384;
  const h = 192;
  const from = routeStripLayout(w, h, 0.02, 1, { from: 14, to: 18 }, 'from');
  assert.ok(Math.abs(from.earth.x - w / 2) < 1 && Math.abs(from.earth.y - h / 2) < 1, 'the origin ends up in the middle of the area');
  assert.ok(from.earth.r > Math.hypot(w, h) / 2, 'and covers it, for the map to come in over it');
  const to = routeStripLayout(w, h, 0.02, 1, { from: 14, to: 18 });
  assert.ok(Math.abs(to.moon.x - w / 2) < 1, 'by default the zoom goes to the destination');
  assert.deepEqual(routeStripLayout(w, h, 0.02, 0, { from: 14, to: 18 }, 'from').earth, routeStripLayout(w, h, 0.02, 0, { from: 14, to: 18 }).earth, 'unzoomed, the same strip');
});

test('the route of a body can name where it starts: its textures are those of that body', () => {
  const route = routeFor({ route: { from: { name: 'MARS', kind: 'mars', body: 'main' }, to: { name: 'VESTA' }, distanceKm: 125000000 } });
  assert.equal(route.from.body, 'main');
});
