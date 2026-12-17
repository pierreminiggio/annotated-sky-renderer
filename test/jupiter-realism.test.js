import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { bodiesOf, detailOf } from '../lib/bodies.js';
import { validateEpisode } from '../lib/episode.js';
import { ringProfile, ringsOf } from '../lib/rings.js';

const jupiter = JSON.parse(fs.readFileSync('episodes/jupiter/episode.json', 'utf8'));
const main = bodiesOf(jupiter)[0];
const chapter = (id) => jupiter.chapters.find((c) => c.id === id);
const es = jupiter.translations.es;

// What NASA's ring fact sheet states (nssdc.gsfc.nasa.gov/planetary/factsheet/jupringfact.html), in km from Jupiter's centre
const NSSDC_RINGS = [
  ['halo', 89400, 123000],
  ['main', 123000, 128940],
  ['amalthea', 128940, 181350],
  ['thebe', 181350, 221900],
];

test('Jupiter has its rings as data: the four NASA bands, from the NASA ring fact sheet', () => {
  assert.equal(main.rings.source, 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupringfact.html');
  assert.deepEqual(
    main.rings.bands.map((b) => [b.id, b.innerKm, b.outerKm]),
    NSSDC_RINGS,
  );
});

test('the ring bands touch one another, lie outside the planet and stay dim (they are faint in real life)', () => {
  const { bands } = main.rings;

  bands.forEach((band, i) => {
    assert.ok(band.innerKm < band.outerKm);
    assert.ok(band.opacity > 0 && band.opacity <= 0.5, `${band.id}: ${band.opacity}`);

    if (i > 0) {
      assert.equal(band.innerKm, bands[i - 1].outerKm);
    }
  });

  assert.ok(bands[0].innerKm > Math.max(...main.axesKm));
});

test('ringsOf gives the bands in body radii (the unit of the scene); a body without rings gives null', () => {
  const rings = ringsOf(main);
  assert.equal(rings.bands.length, 4);
  assert.ok(Math.abs(rings.bands[1].innerRadii - 123000 / main.radiusKm) < 1e-9);
  assert.ok(Math.abs(rings.outerRadii - 221900 / main.radiusKm) < 1e-9);
  assert.ok(Math.abs(rings.innerRadii - 89400 / main.radiusKm) < 1e-9);
  assert.equal(ringsOf(bodiesOf(jupiter).find((b) => b.id === 'io')), null);
});

test('ringProfile: opaque in a band, nothing outside, softened edges, never above the band opacity', () => {
  const rings = ringsOf(main);
  const profile = ringProfile(rings, 512);
  assert.equal(profile.length, 512);
  assert.ok(profile.every((a) => a >= 0 && a <= 0.5));
  assert.ok(profile[0] < 0.2 * Math.max(...profile), 'the inner edge fades in');
  assert.ok(profile[511] < 0.2 * Math.max(...profile), 'the outer edge fades out');
  const at = (km) => profile[Math.round(((km - 89400) / (221900 - 89400)) * 511)];
  assert.ok(at(126000) > at(150000) * 0.9, 'the main ring is at least as bright as the Amalthea ring');
  assert.ok(Math.max(...profile) > 0.05, 'the rings can be seen');
});

test('the episode says the rings are drawn brighter than they are, in both languages, and no longer says they are not drawn', () => {
  const lines = chapter('rings').lines.map((l) => l.text).join('\n');
  assert.match(lines, /BRIGHTER THAN (REAL|LIFE)/);
  assert.match(es.chapters.rings.lines.join('\n'), /MÁS BRILLANTES|MÁS BRILLANTE/);
  assert.ok(!/rings, the auroras and the radiation belts are not drawn/.test(jupiter.description.note));
  assert.match(jupiter.description.note, /rings are drawn/i);
  assert.match(jupiter.description.note, /brighter/i);
});

test('the rings are in the picture while the ship leaves: the chapter ends in the plane of the rings, so the ship passes it', () => {
  const rings = chapter('rings');
  assert.equal(rings.camera.to.latDeg, 0);
  assert.ok(rings.camera.from.latDeg > 20, 'it starts above the ring plane so the rings show as an ellipse');
});

test('validation: rings need a source, bands in order, and a positive opacity', () => {
  const broken = (patch) => {
    const copy = JSON.parse(JSON.stringify(jupiter));
    patch(copy.body.rings);

    return validateEpisode(copy).errors;
  };

  assert.deepEqual(validateEpisode(jupiter).errors, []);
  assert.ok(broken((r) => delete r.source).some((e) => /rings\.source/.test(e)));
  assert.ok(broken((r) => (r.bands[0].innerKm = 999999)).some((e) => /rings\.bands/.test(e)));
  assert.ok(broken((r) => (r.bands[1].opacity = 0)).some((e) => /rings\.bands/.test(e)));
  assert.ok(broken((r) => (r.bands = [])).some((e) => /rings\.bands/.test(e)));
});

test('Jupiter is drawn from NASA/JPL/SSI Cassini global map (PIA07782), sharp enough for the close views', () => {
  const color = jupiter.assets.color;
  assert.match(color.url, /jpegPIA07782\.jpg$/);
  assert.ok(color.convert.width >= 4096 && color.convert.height * 2 === color.convert.width);
  assert.match(color.credit, /Cassini/);
  assert.match(color.credit, /PIA07782/);
  assert.match(color.license, /NASA/);
  assert.match(es.assets.color.credit, /Cassini/);
  assert.ok(!/Voyager images/.test(jupiter.description.note), 'the description names the Cassini map');
  assert.match(jupiter.description.note, /Cassini/);
});

test('a gas giant gets two fine cloud-detail layers on top of its map (a coarse and a fine one); no other body does', () => {
  const detail = detailOf(main);
  assert.ok(detail.amount > 0 && detail.amount <= 0.25, 'subtle: it sharpens the map, it does not repaint it');
  assert.ok(detail.fineAmount > 0 && detail.fineAmount <= 0.25);
  assert.ok(detail.repeatU >= 2 && detail.repeatV >= 1);
  assert.ok(detail.repeatU > detail.repeatV, 'streaks run along the bands (east-west), so the pattern is stretched that way');
  assert.ok(Number.isInteger(detail.fineRepeatU), 'whole repeats around the planet, or the seam shows');
  assert.ok(detail.fineRepeatU >= 3 * detail.repeatU && detail.fineRepeatV >= 3 * detail.repeatV, 'the fine layer is much finer');
  assert.notEqual(detail.fineRepeatU % detail.repeatU, 0, 'not a multiple of the coarse repeat, or the two layers line up in a grid');
  assert.notEqual(detail.fineRepeatV % detail.repeatV, 0);
  assert.ok(detail.sharpen > 0 && detail.sharpen <= 1.5, 'the map is sharpened on screen (unsharp mask)');
  assert.equal(detailOf(bodiesOf(jupiter).find((b) => b.id === 'io')), null);
  assert.equal(detailOf({ palette: 'moon' }), null);
  assert.match(jupiter.description.note, /procedural/i, 'the description says the fine cloud texture is procedural');
});

test('the ship stays high enough over Jupiter for the map to hold: the best global maps are about 120 km a pixel', () => {
  // at 20,000 km the picture showed 17 km a pixel, a map stretched seven times and blurred: keep it at 32,000 km or more (about 25 km a pixel)
  const upToRings = jupiter.chapters.slice(0, jupiter.chapters.findIndex((c) => c.id === 'rings') + 1);

  for (const c of upToRings) {
    assert.ok(c.camera.from.altitudeKm >= 32000, `${c.id} starts at ${c.camera.from.altitudeKm} km`);
    assert.ok(c.camera.to.altitudeKm >= 32000, `${c.id} ends at ${c.camera.to.altitudeKm} km`);
  }
});

test('Ganymede is drawn from a complete mosaic with no printed names, not the labelled PIA03781 map', () => {
  const asset = jupiter.assets['ganymede-color'];
  assert.ok(!/PIA03781|astropedia|gany_simp/.test(asset.url), asset.url);
  assert.match(asset.url, /Jupiter%20-%20Ganymede\.jpg$/);
  assert.match(asset.credit, /USGS/);
  assert.ok(!/PIA03781/.test(asset.credit + asset.license));
  assert.ok(!/PIA03781/.test(es.assets['ganymede-color'].credit));
  assert.match(es.assets['ganymede-color'].credit, /USGS/);
});
