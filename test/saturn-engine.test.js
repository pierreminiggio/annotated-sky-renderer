import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversionFor, longitudeRoll } from '../lib/convert.js';
import { PALETTES, ROUTE_KINDS, validateEpisode } from '../lib/episode.js';
import { detailOf } from '../lib/bodies.js';
import { ringsOf } from '../lib/rings.js';
import { episode } from './fixtures.js';

// The engine pieces the Saturn episode needs: a banded palette and route globe, rings that are real (not drawn brighter), and maps that
// are not centred on longitude 0 with east positive (the USGS Cassini maps of Titan, Iapetus and Tethys are west-positive).

test('Saturn can be a body with a painted stand-in, and a route can start from it', () => {
  assert.ok(PALETTES.includes('saturn'));
  assert.ok(ROUTE_KINDS.includes('saturn'));
  assert.ok(detailOf({ palette: 'saturn' }), 'a gas giant gets the cloud-detail layers');
  assert.equal(detailOf({ palette: 'rock' }), null);
});

const withRings = (patch) => {
  const e = episode();
  e.body.palette = 'saturn';
  e.body.rings = { source: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html', bands: [{ id: 'c', innerKm: 74658, outerKm: 91975, opacity: 0.2 }, { id: 'b', innerKm: 91975, outerKm: 117507, opacity: 0.45 }] };
  patch?.(e.body.rings);

  return validateEpisode(e).errors;
};

test('rings above 0.5 opacity are only for rings that are not drawn brighter than real: they must say so with measured: true', () => {
  assert.deepEqual(withRings(), []);
  assert.ok(withRings((r) => (r.bands[1].opacity = 0.9)).some((m) => /opacity/.test(m)));
  assert.deepEqual(withRings((r) => { r.measured = true; r.bands[1].opacity = 0.9; }), []);
  assert.ok(withRings((r) => { r.measured = true; r.bands[1].opacity = 1.2; }).some((m) => /opacity/.test(m)), 'never above 1');
  assert.ok(withRings((r) => (r.measured = 'yes')).some((m) => /measured/.test(m)));
});

test('a ring system can have its own colour, which must be a hex colour', () => {
  assert.deepEqual(withRings((r) => (r.color = '#e8d9b8')), []);
  assert.ok(withRings((r) => (r.color = 'tan')).some((m) => /rings\.color/.test(m)));
  const rings = ringsOf({ radiusKm: 58232, rings: { source: 'https://x.org/', color: '#e8d9b8', measured: true, bands: [{ id: 'a', innerKm: 100000, outerKm: 130000, opacity: 0.6 }] } });
  assert.equal(rings.color, '#e8d9b8');
  assert.equal(rings.measured, true);
});

test('longitudeRoll: what a map must undergo to be centred on longitude 0 with east positive', () => {
  assert.deepEqual(longitudeRoll({ positive: 'east', leftEdgeDeg: -180 }, 1000), { flip: false, shift: 0 }, 'already right');
  assert.deepEqual(longitudeRoll({ positive: 'east', leftEdgeDeg: 0 }, 1000), { flip: false, shift: 500 }, 'a 0 to 360 east map (Enceladus) is rolled by half');
  assert.deepEqual(longitudeRoll({ positive: 'west', leftEdgeDeg: -180 }, 1000), { flip: true, shift: 0 }, 'a -180 to 180 west map (Iapetus, Tethys) is only mirrored');
  assert.deepEqual(longitudeRoll({ positive: 'west', leftEdgeDeg: 0 }, 1000), { flip: true, shift: 500 }, 'a 0 to 360 west map (Titan) is mirrored and rolled');
  assert.deepEqual(longitudeRoll({ positive: 'east', leftEdgeDeg: 90 }, 1000), { flip: false, shift: 250 }, 'left edge 90 east: output starts a quarter of the way in');
});

test('the ffmpeg command mirrors and rolls a west-positive map in one filter graph', () => {
  const titan = conversionFor({ convert: { width: 4000, height: 2000, longitude: { positive: 'west', leftEdgeDeg: 0 } } }, 'in.tif', 'public/titan.jpg');
  assert.equal(titan.command, 'ffmpeg');
  const vf = titan.args[titan.args.indexOf('-vf') + 1];
  assert.match(vf, /^scale=4000:2000:flags=lanczos,hflip,split\[a\]\[b\];\[a\]crop=2000:ih:2000:0\[r\];\[b\]crop=2000:ih:0:0\[l\];\[r\]\[l\]hstack$/);

  const iapetus = conversionFor({ convert: { width: 4000, height: 2000, longitude: { positive: 'west', leftEdgeDeg: -180 } } }, 'in.tif', 'public/iapetus.jpg');
  assert.equal(iapetus.args[iapetus.args.indexOf('-vf') + 1], 'scale=4000:2000:flags=lanczos,hflip');

  const plain = conversionFor({ convert: { width: 4000, height: 2000, longitude: { positive: 'east', leftEdgeDeg: -180 } } }, 'in.tif', 'public/x.jpg');
  assert.equal(plain.args[plain.args.indexOf('-vf') + 1], 'scale=4000:2000:flags=lanczos');
});

test('a grey map keeps format=gray after the roll', () => {
  const { args } = conversionFor({ convert: { width: 4000, height: 2000, gray: true, longitude: { positive: 'west', leftEdgeDeg: 0 } } }, 'in.tif', 'public/titan.jpg');
  assert.ok(args[args.indexOf('-vf') + 1].endsWith('hstack,format=gray'));
});

test('the shape of convert.longitude is validated', () => {

  const check = (longitude) => {
    const e = episode();
    e.assets.color.convert = { width: 8, height: 4, longitude };

    return validateEpisode(e).errors.join('\n');
  };

  assert.equal(check({ positive: 'west', leftEdgeDeg: 0 }), '');
  assert.match(check({ positive: 'north', leftEdgeDeg: 0 }), /convert\.longitude\.positive/);
  assert.match(check({ positive: 'west' }), /convert\.longitude\.leftEdgeDeg/);
  assert.match(check({ positive: 'west', leftEdgeDeg: 400 }), /convert\.longitude\.leftEdgeDeg/);
});

test('Saturn gets a softer cloud detail than Jupiter: its real clouds are low in contrast, and strong swirls read as marble', () => {
  const saturn = detailOf({ palette: 'saturn' });
  const jupiter = detailOf({ palette: 'jupiter' });
  assert.ok(saturn.amount < jupiter.amount / 1.8 && saturn.fineAmount < jupiter.fineAmount / 1.8);
});

test('an asset may list fallback addresses (https only), and a body with a shape model may ask for its relief to be shaded', () => {
  const e = episode();
  const name = Object.keys(e.assets)[0];
  e.assets[name].fallbackUrls = ['https://example.org/a.tab'];
  assert.deepEqual(validateEpisode(e).errors, []);

  e.assets[name].fallbackUrls = ['http://example.org/a.tab'];
  assert.match(validateEpisode(e).errors.join('\n'), /fallbackUrls/);
  e.assets[name].fallbackUrls = 'https://example.org/a.tab';
  assert.match(validateEpisode(e).errors.join('\n'), /fallbackUrls/);
  delete e.assets[name].fallbackUrls;

  e.body.relief = 'yes';
  assert.match(validateEpisode(e).errors.join('\n'), /relief/);
});

test('the 938 nm imager is a sensor mode, and a body may have jets (sources on the surface and a height)', () => {
  const e = episode();
  e.chapters[0].sensors = [{ mode: 'nearinfrared', from: 1 }];
  assert.deepEqual(validateEpisode(e).errors, []);
  e.chapters[0].sensors = [{ mode: 'ultraviolet', from: 1 }];
  assert.match(validateEpisode(e).errors.join('\n'), /mode must be one of/);
  e.chapters[0].sensors = undefined;

  e.body.jets = { sources: [[10, -80], [20, -85]], heightKm: 90 };
  assert.deepEqual(validateEpisode(e).errors, []);
  e.body.jets = { sources: [[10, -95]], heightKm: 90 };
  assert.match(validateEpisode(e).errors.join('\n'), /jets/);
  e.body.jets = { sources: [], heightKm: 90 };
  assert.match(validateEpisode(e).errors.join('\n'), /jets/);
  e.body.jets = { sources: [[10, -80]], heightKm: -1 };
  assert.match(validateEpisode(e).errors.join('\n'), /jets/);
});
