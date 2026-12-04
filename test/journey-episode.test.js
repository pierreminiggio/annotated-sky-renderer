import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { episode } from './fixtures.js';

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

function journey() {
  const e = episode({
    body: { name: 'Mars', radiusKm: 3389.5, palette: 'mars', sun: [-5.8, 1.5, 0] },
    route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'MARS' }, distanceKm: 78340000 },
    enlarge: { startDiscFraction: 0.26, naturalBelowKm: 12000 },
    sky: { stars: 1500, objects: [{ id: 'jupiter', lonDeg: 10, latDeg: 5, magnitude: -1.8 }] },
  });
  e.chapters[0].camera = { from: { altitudeKm: 78340000, lonDeg: -60, latDeg: 15 }, to: { altitudeKm: 10000, lonDeg: -60, latDeg: 15 }, ease: 'linear' };
  e.chapters[1].camera.from = { altitudeKm: 10000, lonDeg: -60, latDeg: 15 };
  e.chapters[0].flybys = [{ id: 'eros', closestAt: 12, closestKm: 70, speedKmS: 8, side: 'left', sizeKm: [34.4, 11.2, 11.2] }];
  e.chapters[0].looks = [
    { at: 4, turn: 3, hold: 2, track: 'eros' },
    { at: 12, turn: 3, hold: 2, yawDeg: -25, pitchDeg: 5 },
  ];
  e.chapters[0].moons = [{ id: 'phobos', orbitKm: 9376, sizeKm: [26.8, 22.4, 18.4], phaseDeg: 20, degPerSecond: 2 }];
  e.chapters[0].targets = [{ object: 'eros', at: 8, duration: 6 }, { object: 'jupiter', at: 13, duration: 4 }, { object: 'phobos', at: 16, duration: 3 }];
  e.chapters[0].zooms = [{ object: 'jupiter', at: 13, duration: 6, corner: 'top-left' }, { object: 'phobos', at: 16, duration: 3, corner: 'top-right' }];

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
  e.enlarge.startDiscFraction = 2;
  assert.match(errorsOf(e), /enlarge.startDiscFraction/);
  e = journey();
  e.enlarge.naturalBelowKm = 0;
  assert.match(errorsOf(e), /enlarge.naturalBelowKm/);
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
  e.chapters[0].looks[0].fovDeg = 40;
  assert.match(errorsOf(e), /fovDeg.*lens/);
});

test('a moon needs an id, an orbit, a size and a phase; ids are unique across the chapter', () => {
  for (const [field, value, message] of [['id', 'Bad Id', /id/], ['orbitKm', 0, /orbitKm/], ['sizeKm', [1], /sizeKm/], ['phaseDeg', 'x', /phaseDeg/], ['degPerSecond', null, /degPerSecond/]]) {
    const e = journey();
    e.chapters[0].moons[0][field] = value;
    assert.match(errorsOf(e), message, field);
  }

  const e = journey();
  e.chapters[0].moons[0].id = 'eros';
  assert.match(errorsOf(e), /already used/);
});

test('a zoom screen names an existing object and a top corner, inside the chapter', () => {
  let e = journey();
  e.chapters[0].zooms[0].object = 'pluto';
  assert.match(errorsOf(e), /zooms\[0\].*pluto/);
  e = journey();
  e.chapters[0].zooms[0].corner = 'middle';
  assert.match(errorsOf(e), /corner/);
  e = journey();
  e.chapters[0].zooms[0].at = 999;
  assert.match(errorsOf(e), /zooms\[0\].*at/);
  e = journey();
  e.chapters[0].zooms[1].duration = 0;
  assert.match(errorsOf(e), /zooms\[1\].*duration/);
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

test('an asteroid, a moon or a sky object can name the real model or texture to draw it with, which must be an asset of the episode', () => {
  const e = journey();
  e.assets['eros-shape'] = { url: 'https://example.org/ver128q.tab', license: 'Public domain', credit: 'Shape model: R. Gaskell, NASA PDS.', sha256: '', file: 'eros-shape.tab' };
  e.assets.jupiter = { url: 'https://example.org/Jupiter.jpg', license: 'Public domain', credit: 'Jupiter map: JPL/Caltech.', sha256: '', file: 'jupiter.jpg', convert: { width: 2048, height: 1024 } };
  e.chapters[0].flybys[0].model = 'eros-shape';
  e.chapters[0].moons[0].model = 'eros-shape';
  e.sky.objects[0].texture = 'jupiter';
  assert.deepEqual(validateEpisode(e).errors, [], 'a file that is not an image needs no conversion');
  e.chapters[0].flybys[0].model = 'nope';
  assert.match(errorsOf(e), /flybys\[0\].*model "nope"/);
  e.chapters[0].flybys[0].model = 'eros-shape';
  e.chapters[0].moons[0].model = 'nope';
  assert.match(errorsOf(e), /moons\[0\].*model "nope"/);
  e.chapters[0].moons[0].model = 'eros-shape';
  e.sky.objects[0].texture = 'nope';
  assert.match(errorsOf(e), /sky.objects\[0\].*texture "nope"/);
});
