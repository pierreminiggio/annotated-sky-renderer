import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EARTH_MOON_KM, MOON_BELOW_KM, ROUTE_ABOVE_KM, departureLayout, gpsView, hemisphere, mapTargets, routeFor, routeProgress, routeStripLayout, secondLine } from '../lib/gps.js';

const MARS = 3389.5;

test('without a route the GPS is the Earth-Moon one', () => {
  const route = routeFor({ body: { name: 'Moon', radiusKm: 1737.4 } });
  assert.deepEqual(route, { from: { name: 'EARTH', kind: 'earth' }, to: { name: 'MOON' }, distanceKm: EARTH_MOON_KM, sizes: { from: 24, to: 11 }, sides: true });
});

test('an episode can name its own route: Moon to Mars', () => {
  const route = routeFor({ body: { name: 'Mars', radiusKm: MARS }, route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'MARS' }, distanceKm: 78340000 } });
  assert.equal(route.from.name, 'MOON');
  assert.equal(route.from.kind, 'moon');
  assert.equal(route.to.name, 'MARS');
  assert.equal(route.distanceKm, 78340000);
  assert.equal(route.sides, false, 'Mars has no near side');
  assert.ok(route.sizes.to > route.sizes.from * 0.8, 'the destination is drawn at least about as big as the Moon');
});

test('the route axis is logarithmic between the two ends, for any distance', () => {
  assert.equal(routeProgress(78340000 - MARS, MARS, 78340000), 0);
  assert.equal(routeProgress(0, MARS, 78340000), 1);
  const mid = routeProgress(Math.sqrt(78340000 * MARS) - MARS, MARS, 78340000);
  assert.ok(Math.abs(mid - 0.5) < 1e-6, 'the geometric mean of the two distances is half way');
  assert.ok(routeProgress(7.8e6, MARS, 78340000) > 0.2 && routeProgress(7.8e6, MARS, 78340000) < 0.3, 'ten times closer is about a quarter of the strip');
});

test('the switch from route to map scales with the body, and is the old one for the Moon', () => {
  assert.deepEqual(gpsView(7500), gpsView(7500, 1737.4));
  assert.equal(gpsView(ROUTE_ABOVE_KM).route, 1);
  assert.equal(gpsView(MOON_BELOW_KM).moon, 1);
  const k = MARS / 1737.4;
  assert.ok(Math.abs(gpsView(ROUTE_ABOVE_KM * k, MARS).route - 1) < 1e-9);
  assert.ok(Math.abs(gpsView(MOON_BELOW_KM * k, MARS).moon - 1) < 1e-9);
  assert.ok(Math.abs(gpsView(((ROUTE_ABOVE_KM + MOON_BELOW_KM) / 2) * k, MARS).route - 0.5) < 1e-9);
});

test('the strip takes the sizes of the two globes', () => {
  const a = routeStripLayout(364, 182, 0.3);
  const b = routeStripLayout(364, 182, 0.3, 0, { from: 14, to: 20 });
  assert.equal(a.earth.r, 24);
  assert.equal(a.moon.r, 11);
  assert.equal(b.earth.r, 14);
  assert.equal(b.moon.r, 20);
  assert.ok(b.line.x1 < a.line.x1, 'a bigger destination leaves a shorter line');
  assert.ok(b.ship.x > b.line.x0 && b.ship.x < b.line.x1);
});

test('the map caption: near or far side for the Moon, the hemisphere for other worlds', () => {
  assert.equal(hemisphere(20), 'NORTH');
  assert.equal(hemisphere(-20), 'SOUTH');
  assert.equal(hemisphere(0.4), 'EQUATOR');
  assert.equal(secondLine({ sides: true }, 120, 10), 'FAR SIDE');
  assert.equal(secondLine({ sides: true }, 20, 10), 'NEAR SIDE');
  assert.equal(secondLine({ sides: false }, 120, 10), 'NORTH');
  assert.equal(secondLine({ sides: false }, 120, -10), 'SOUTH');
});

test('the map marks only targets on the surface: a target that follows Jupiter or an asteroid has no longitude to draw', () => {
  const surface = { lonDeg: -133.8, latDeg: 18.7, radiusKm: 300, appear: 1, alpha: 1 };
  const marks = mapTargets([surface, { object: 'eros', radiusKm: 17, appear: 1, alpha: 1 }, { object: 'jupiter', appear: 1, alpha: 1 }], 364, 182, 3389.5);
  assert.equal(marks.length, 1);
  assert.ok(Number.isFinite(marks[0].x) && Number.isFinite(marks[0].y));
});

test('leaving a body: the body is drawn at the size the route gives it (Mars is bigger than the Moon), the Moon default is unchanged', () => {
  const moon = departureLayout(364, 182, 3000, 1737.4);
  assert.equal(moon.moon.r, 11);
  const mars = departureLayout(364, 182, 3000, 3389.5, 0, 18);
  assert.equal(mars.moon.r, 18);
  assert.ok(mars.ship.x > mars.moon.x + mars.moon.r + mars.ship.size, 'the ship does not touch the body');
  assert.ok(departureLayout(364, 182, 3000, 3389.5, 1, 18).moon.r > 18, 'it still zooms');
});
