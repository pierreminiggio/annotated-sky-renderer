import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EARTH_MOON_KM, footprintRects, formatCoords, gpsView, mapPoint, routeProgress, side, wrapLon } from '../lib/gps.js';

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
