import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { episode } from './fixtures.js';

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

function journey() {
  const e = episode({
    body: { name: 'Mars', radiusKm: 3389.5, palette: 'mars', sun: [-5.8, 1.5, 0] },
    route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'MARS' }, distanceKm: 78340000 },
    lens: { startDiscFraction: 0.26, wideBelowKm: 12000 },
    sky: { stars: 1500, objects: [{ id: 'jupiter', lonDeg: 10, latDeg: 5, magnitude: -1.8 }] },
  });
  e.chapters[0].camera = { from: { altitudeKm: 78340000, lonDeg: -60, latDeg: 15 }, to: { altitudeKm: 10000, lonDeg: -60, latDeg: 15 }, ease: 'linear' };
  e.chapters[1].camera.from = { altitudeKm: 10000, lonDeg: -60, latDeg: 15 };
  e.chapters[0].flybys = [{ id: 'eros', closestAt: 12, closestKm: 70, speedKmS: 8, side: 'left', sizeKm: [34.4, 11.2, 11.2] }];
  e.chapters[0].looks = [
    { at: 4, turn: 3, hold: 2, track: 'eros', fovDeg: 40 },
    { at: 12, turn: 3, hold: 2, yawDeg: -25, pitchDeg: 5, fovDeg: 40 },
  ];
  e.chapters[0].targets = [{ object: 'eros', at: 8, duration: 6 }, { object: 'jupiter', at: 13, duration: 4 }];

  return e;
}

test('a journey with a lens, looks, an asteroid, Jupiter and a route is valid', () => {
  assert.deepEqual(validateEpisode(journey()), { ok: true, errors: [] });
});

test('the body, the route, the lens and the sky are checked', () => {
  let e = journey();
  e.body.palette = 'cheese';
  assert.match(errorsOf(e), /palette/);
  e = journey();
  e.body.sun = [1, 2];
  assert.match(errorsOf(e), /body.sun/);
  e = journey();
  e.route.from.kind = 'sun';
  assert.match(errorsOf(e), /route.from.kind/);
  e = journey();
  e.route.distanceKm = 100;
  assert.match(errorsOf(e), /route.distanceKm/);
  e = journey();
  e.lens.startDiscFraction = 2;
  assert.match(errorsOf(e), /lens.startDiscFraction/);
  e = journey();
  e.lens.wideBelowKm = 0;
  assert.match(errorsOf(e), /lens.wideBelowKm/);
  e = journey();
  e.sky.stars = -1;
  assert.match(errorsOf(e), /sky.stars/);
  e = journey();
  e.sky.objects[0].latDeg = 120;
  assert.match(errorsOf(e), /sky.objects\[0\]/);
});

test('an asteroid needs a time, a distance, a speed, a side and a size', () => {
  for (const [field, value, message] of [['closestAt', 99, /closestAt/], ['closestKm', 0, /closestKm/], ['speedKmS', -1, /speedKmS/], ['side', 'up', /side/], ['sizeKm', [1, 2], /sizeKm/], ['id', 'Bad Id', /id/]]) {
    const e = journey();
    e.chapters[0].flybys[0][field] = value;
    assert.match(errorsOf(e), message, field);
  }
});

test('a look must fit in the chapter, not overlap another, and follow something that exists', () => {
  let e = journey();
  e.chapters[0].looks[1].at = 18;
  e.chapters[0].duration = 20;
  assert.match(errorsOf(e), /looks\[1\].*chapter ends/);
  e = journey();
  e.chapters[0].looks[1].at = 7;
  assert.match(errorsOf(e), /overlaps/);
  e = journey();
  e.chapters[0].looks[0].track = 'nothing';
  assert.match(errorsOf(e), /track/);
  e = journey();
  delete e.chapters[0].looks[1].yawDeg;
  assert.match(errorsOf(e), /yawDeg/);
  e = journey();
  e.chapters[0].looks[0].fovDeg = 120;
  assert.match(errorsOf(e), /fovDeg/);
});

test('a target can follow a sky object or an asteroid, and must name one that exists', () => {
  const e = journey();
  e.chapters[0].targets[0].object = 'pluto';
  assert.match(errorsOf(e), /targets\[0\].*pluto/);
});

test('the Mars episode of this repository is valid when it exists', async () => {
  const fs = await import('node:fs');
  const url = new URL('../episodes/mars/episode.json', import.meta.url);

  if (fs.existsSync(url)) {
    assert.deepEqual(validateEpisode(JSON.parse(fs.readFileSync(url, 'utf8'))).errors, []);
  }
});
