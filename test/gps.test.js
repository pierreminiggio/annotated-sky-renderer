import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLINK_PERIOD_S, EARTH_MOON_KM, NEAR_SIDE_TURN, STRIP_ROW_H, earthSpin, footprintRects, formatCoords, gpsView, mapPoint, routeBlink, routeProgress, routeStripLayout, side, wrapLon } from '../lib/gps.js';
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
  assert.equal(formatCoords(12.34, 45.06), '12.3° N  45.1° E');
  assert.equal(formatCoords(-47, 300), '47.0° S  60.0° W');
  assert.equal(formatCoords(0, 0), '0.0° N  0.0° E');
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
  const s = routeStripLayout(356, 234, 0, 0.5);
  assert.ok(s.earth.r > s.moon.r, 'the Earth is the bigger one');
  assert.ok(s.earth.x < s.line.x0 && s.line.x0 < s.line.x1 && s.line.x1 < s.moon.x);
  assert.equal(s.ship.y, s.line.y);
  assert.ok(s.ship.x > s.line.x0 && s.ship.x < s.line.x1);
  assert.deepEqual(s.covered, { x0: s.line.x0, x1: s.ship.x, y: s.line.y });
  assert.deepEqual(s.remaining, { x0: s.ship.x, x1: s.line.x1, y: s.line.y });
});

test('the ship slides along the line with the progress and never overlaps a globe', () => {
  let previous = -Infinity;

  for (const t of [0, 0.5, 1]) {
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const s = routeStripLayout(356, 234, t, p);
      assert.ok(s.ship.x - s.ship.size >= s.line.x0 - 1e-9 && s.ship.x + s.ship.size <= s.line.x1 + 1e-9, `ship sticks out of the line (t=${t}, p=${p})`);
    }
  }

  for (let p = 0; p <= 1.0001; p += 0.1) {
    const x = routeStripLayout(356, 234, 0, p).ship.x;
    assert.ok(x > previous);
    previous = x;
  }

  assert.equal(routeStripLayout(356, 234, 0, -3).ship.x, routeStripLayout(356, 234, 0, 0).ship.x, 'progress is clamped');
  assert.equal(routeStripLayout(356, 234, 0, 7).ship.x, routeStripLayout(356, 234, 0, 1).ship.x);
});

test('the route strip moves from big and centred (far) to a compact row at the top (near), smoothly', () => {
  const far = routeStripLayout(356, 234, 0, 0.7);
  const near = routeStripLayout(356, 234, 1, 0.7);
  assert.ok(far.line.y > STRIP_ROW_H, 'far: in the middle of the whole area');
  assert.equal(near.line.y, STRIP_ROW_H / 2, 'near: centred in the top row');
  assert.ok(near.earth.r < far.earth.r && near.moon.r < far.moon.r && near.ship.size < far.ship.size);
  assert.equal(far.labels, 1);
  assert.equal(near.labels, 0, 'EARTH / YOU / MOON captions are gone once the Moon map is there');
  assert.equal(routeStripLayout(356, 234, 0.5, 0.7).labels, 0, 'captions are gone by half way, before they could sit over the Moon map');
  assert.ok(far.ship.size >= 14, 'the ship is big enough to see');
  let previous = routeStripLayout(356, 234, 0, 0.7);

  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const s = routeStripLayout(356, 234, t, 0.7);
    assert.ok(s.line.y <= previous.line.y && s.earth.r <= previous.earth.r && s.labels <= previous.labels, 'monotonic');
    assert.ok(Math.abs(s.ship.x - previous.ship.x) < 8 && Math.abs(s.line.y - previous.line.y) < 12, 'no jump from one step to the next');
    previous = s;
  }
});

test('in its compact form the strip fits in its row, and in every form inside the width', () => {
  for (let t = 0; t <= 1.0001; t += 0.25) {
    const s = routeStripLayout(356, 234, t, 1);
    assert.ok(s.earth.x - s.earth.r >= 0 && s.moon.x + s.moon.r <= 356, 'globes inside the width');
    assert.ok(s.earth.x + s.earth.r < s.moon.x - s.moon.r, 'globes do not touch');
    assert.ok(s.line.x1 - s.line.x0 > 150, 'a line long enough to read');
  }

  const near = routeStripLayout(356, 234, 1, 1);
  assert.ok(near.earth.y - near.earth.r >= 0 && near.earth.y + near.earth.r <= STRIP_ROW_H);
  assert.ok(near.ship.y - near.ship.size >= 0 && near.ship.y + near.ship.size <= STRIP_ROW_H);
});

test('the strip follows the GPS view: full size at the start of the episode, compact when the map is there', () => {
  assert.equal(gpsView(7500).moon, 0);
  assert.equal(gpsView(900).moon, 1);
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
