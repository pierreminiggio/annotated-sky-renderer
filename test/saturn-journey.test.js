import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { bodiesOf } from '../lib/bodies.js';
import { validateEpisode } from '../lib/episode.js';
import { discFraction } from '../lib/gaze.js';
import { routeFor } from '../lib/gps.js';
import { ringsOf } from '../lib/rings.js';
import { compile } from '../lib/timeline.js';
import { sceneAt } from '../lib/scene.js';

const saturn = JSON.parse(fs.readFileSync('episodes/saturn/episode.json', 'utf8'));
const index = (id) => saturn.chapters.findIndex((c) => c.id === id);
const facts = saturn.chapters.flatMap((c) => c.lines.filter((l) => l.kind === 'fact').map((l) => ({ chapter: c.id, ...l })));
const textOf = (chapterId) => saturn.chapters[index(chapterId)].lines.map((l) => l.text).join('\n');
const allText = () => saturn.chapters.map((c) => textOf(c.id)).join('\n');

// What NASA's satellite fact sheet says (https://nssdc.gsfc.nasa.gov/planetary/factsheet/saturniansatfact.html): orbit radii in km from Saturn's centre
const ORBIT_KM = { mimas: 185520, enceladus: 238020, tethys: 294660, titan: 1221870, hyperion: 1500930, iapetus: 3560850 };
// Mean radii: JPL SSD planetary satellite physical parameters (IAU 2015)
const RADIUS_KM = { mimas: 198.2, enceladus: 252.1, tethys: 531.1, titan: 2574.76, hyperion: 135, iapetus: 734.3 };

test('the episode is valid and lasts about five minutes', () => {
  assert.deepEqual(validateEpisode(saturn).errors, []);
  const total = compile(saturn).totalSeconds;
  assert.ok(total >= 270 && total <= 330, `${total}s`);
});

test('it starts with Saturn in view, flattened, and the ship above its 1-bar level', () => {
  const scene = sceneAt(saturn, 0, 0);
  assert.equal(scene.body.name, 'Saturn');
  assert.ok(discFraction(scene.eyeState.altitudeKm, saturn.body.radiusKm, scene.fovDeg) > 0.2);
  assert.equal(saturn.body.palette, 'saturn');
  assert.deepEqual(saturn.body.axesKm, [60268, 54364, 60268], 'NASA fact sheet: equatorial 60,268 and polar 54,364 km');
  assert.equal(saturn.body.radiusKm, 58232, 'volumetric mean radius');
});

test('it visits Saturn, then Mimas, Enceladus, Tethys, Titan, Hyperion and Iapetus, each its own body, reached by flying outward', () => {
  assert.deepEqual(bodiesOf(saturn).map((b) => b.name), ['Saturn', 'Mimas', 'Enceladus', 'Tethys', 'Titan', 'Hyperion', 'Iapetus']);
  assert.deepEqual(saturn.chapters.filter((c) => c.ahead).map((c) => c.ahead.body), Object.keys(ORBIT_KM));
  assert.ok(saturn.chapters.every((c) => c.jump === undefined), 'no teleporting');
});

test('the moons keep their true radii and every leg is the difference of two orbit radii', () => {
  let previous = 0;

  for (const [id, orbit] of Object.entries(ORBIT_KM)) {
    assert.equal(saturn.bodies[id].radiusKm, RADIUS_KM[id], id);
    assert.equal(saturn.bodies[id].route.distanceKm, orbit - previous, `${id}: the leg is the difference of two orbit radii`);
    previous = orbit;
  }

  assert.equal(saturn.bodies.mimas.route.from.kind, 'saturn');
  assert.equal(routeFor(saturn).from.kind, 'saturn');
});

test('every handover is seamless: same view direction, same size, same distance to go, and the world ahead is in the middle', () => {
  for (const chapter of saturn.chapters.filter((c) => c.ahead)) {
    const i = index(chapter.id);
    const last = sceneAt(saturn, i, chapter.duration);
    const first = sceneAt(saturn, i + 1, 0);

    for (const axis of ['forward', 'up']) {
      for (let k = 0; k < 3; k++) {
        assert.ok(Math.abs(last.basis[axis][k] - first.basis[axis][k]) < 1e-6, `${chapter.id} ${axis}[${k}]`);
      }
    }

    const dest = saturn.bodies[chapter.ahead.body];
    const seen = (last.ahead.screen.radiusPx * 2) / 1080;
    assert.ok(Math.abs(seen - discFraction(first.eyeState.altitudeKm, dest.radiusKm, first.fovDeg)) < 0.02, `${chapter.id}: the size agrees`);
    assert.ok(Math.abs(last.ahead.screen.x - 960) < 1 && Math.abs(last.ahead.screen.y - 540) < 1, `${chapter.id}: the world ahead is in the middle at the end`);
  }
});

test('nothing is enlarged: the ship is what moves', () => {
  assert.equal(/"enlarge"/.test(fs.readFileSync('episodes/saturn/episode.json', 'utf8')), false);

  for (const [i, chapter] of saturn.chapters.entries()) {
    for (const t of [0, chapter.duration / 2, chapter.duration]) {
      const scene = sceneAt(saturn, i, t);
      assert.equal(scene.eyeState.altitudeKm, scene.state.altitudeKm, `${chapter.id} at ${t}s`);
    }
  }
});

test('the rings are NASA\'s: bands from the ring fact sheet, drawn at their real brightness (measured), in a ring colour', () => {
  const { rings } = saturn.body;
  assert.equal(rings.source, 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html');
  assert.equal(rings.measured, true, 'Saturn\'s rings are bright: they are not drawn brighter than real');
  assert.deepEqual(
    rings.bands.map((b) => [b.id, b.innerKm, b.outerKm]),
    [['c', 74658, 91975], ['b', 91975, 117507], ['cassini-division', 117507, 122340], ['a', 122340, 136780]],
  );
  const division = rings.bands.find((b) => b.id === 'cassini-division');
  assert.ok(division.opacity < 0.2 && rings.bands.find((b) => b.id === 'b').opacity > 0.7, 'the division is a near-empty gap between the dense B ring and the A ring');
  assert.equal(ringsOf(saturn.body).bands.length, 4);
  assert.match(saturn.description.note, /rings/i);
});

test('Saturn leaves its rings behind: the leaving chapter starts above the ring plane and ends in it', () => {
  const rings = saturn.chapters[index('rings')];
  assert.equal(rings.camera.to.latDeg, 0);
  assert.ok(rings.camera.from.latDeg > 15, 'it starts above the ring plane so the rings show as an ellipse');
  const sizes = [0, 0.25, 0.5, 0.75, 1].map((k) => discFraction(sceneAt(saturn, index('rings'), rings.duration * k).eyeState.altitudeKm, saturn.body.radiusKm, 50));

  for (let k = 1; k < sizes.length; k++) {
    assert.ok(sizes[k] < sizes[k - 1], `${sizes}`);
  }
});

test('every fact has a NASA, JPL or USGS source, and the numbers are the ones those pages give', () => {
  for (const fact of facts) {
    assert.match(fact.source, /^https:\/\/(science\.nasa\.gov|www\.jpl\.nasa\.gov|nssdc\.gsfc\.nasa\.gov|planetarynames\.wr\.usgs\.gov)\//, `${fact.chapter}: ${fact.text}`);
  }

  const all = allText();

  for (const expected of ['1.4 BILLION KM', '282,000 KM', '10 M THICK', '4,700 KM', '274 CONFIRMED MOONS', 'ABOUT 394 KM', '130 KM', 'DEATH STAR', 'SALTWATER OCEAN', '400 KM', '1,170 KM', 'LARGER THAN THE PLANET MERCURY', 'ONLY MOON WITH A SUBSTANTIAL ATMOSPHERE', 'METHANE AND ETHANE', 'WASP NEST', 'AS DARK AS COAL', '20 KM WIDE']) {
    assert.ok(all.includes(expected), `the episode says "${expected}"`);
  }

  // the owner's notes say 396 km and 139 km for Mimas and Herschel: NASA's Mimas page says 394 km and 130 km, and the page wins
  assert.ok(!/396 KM|139 KM/.test(all));
  // the notes say the spokes are "dust", the A and B rings "the brightest", the Titan lakes "stable": no NASA page read for this episode says so
  for (const unsourced of ['SPOKES: DUST', 'BRIGHTEST', 'STABLE', 'DEATH STAR MOON FLIES']) {
    assert.equal(all.includes(unsourced), false, unsourced);
  }
});

test('what the log mentions is illustrated by a photo window; each stop has its own', () => {
  const photos = saturn.chapters.flatMap((c) => (c.photos ?? []).map((p) => ({ chapter: c.id, asset: p.asset })));

  for (const [chapter, asset] of [['rings', 'rings-mosaic'], ['rings', 'ring-spokes'], ['rings', 'shepherd-moons'], ['mimas', 'mimas-herschel'], ['enceladus', 'enceladus-plumes'], ['tethys', 'tethys-odysseus'], ['titan-leaving', 'titan-lakes'], ['titan-surface', 'titan-haze'], ['hyperion', 'hyperion-sponge'], ['iapetus', 'iapetus-ridge'], ['farewell', 'rhea'], ['farewell', 'dione'], ['farewell', 'phoebe']]) {
    assert.ok(photos.some((p) => p.chapter === chapter && p.asset === asset), `${chapter} shows ${asset}`);
  }

  for (const [name, asset] of Object.entries(saturn.assets)) {
    assert.ok(asset.credit && asset.license, `${name}: credit and licence`);
  }
});

test('the targets sit on named features at the coordinates of the IAU gazetteer (east positive: 360 minus the west longitude)', () => {
  const targets = (id) => saturn.chapters[index(id)].targets ?? [];
  const near = (list, lon, lat) => list.some((t) => Math.abs(t.lonDeg - lon) < 0.01 && Math.abs(t.latDeg - lat) < 0.01);

  assert.ok(near(targets('mimas'), -111.76, -1.38), 'Herschel');
  for (const [lon, lat] of [[-137.56, -75.63], [129.46, -86.91], [-154.48, -81.62], [74.13, -80.59]]) {
    assert.ok(near(targets('enceladus'), lon, lat), `Alexandria, Baghdad, Cairo and Damascus Sulci: ${lon} ${lat}`);
  }
  assert.ok(near(targets('tethys'), -128.89, 32.82), 'Odysseus');
  for (const [lon, lat] of [[50, 68], [112.1, 79.7], [20.3, 85.1]]) {
    assert.ok(near(targets('titan'), lon, lat), `Kraken, Ligeia and Punga Mare: ${lon} ${lat}`);
  }
  assert.ok(near(targets('titan-surface'), 105, -5), 'Belet, the dune sea');
  assert.ok(near(targets('iapetus'), -64.7, 0), 'Tortelosa Montes, on the equatorial ridge');
  assert.ok(near(targets('iapetus'), -90, 0), 'the dark leading hemisphere, centred on the equator at 90 degrees west (NASA PIA06166)');
  assert.ok(saturn.chapters.filter((c) => (c.targets ?? []).length > 0).length >= 5, 'brackets on five stops at least');
});

test('Hyperion is a stylised rock with NASA\'s three sizes, and the description says so', () => {
  assert.equal(saturn.bodies.hyperion.stylised, true);
  assert.deepEqual(saturn.bodies.hyperion.sizeKm, [410, 260, 220]);
  assert.match(saturn.description.note, /Hyperion/);
  assert.match(saturn.description.note, /not data|stand-in|stylised/i);
});

test('the maps are put on the sphere the right way round: the USGS Cassini maps are west positive and are flipped', () => {
  assert.deepEqual(saturn.assets['titan-color'].convert.longitude, { positive: 'west', leftEdgeDeg: 0 });
  assert.deepEqual(saturn.assets['tethys-color'].convert.longitude, { positive: 'west', leftEdgeDeg: -180 });
  assert.deepEqual(saturn.assets['iapetus-color'].convert.longitude, { positive: 'west', leftEdgeDeg: -180 });
  assert.deepEqual(saturn.assets['enceladus-color'].convert.longitude, { positive: 'east', leftEdgeDeg: 0 });
});

test('the owner\'s notes are not repeated where no page backs them', () => {
  assert.equal(/"enlarge"/.test(JSON.stringify(saturn)), false);
  assert.equal(allText().includes('UNKNOWN'), false);
});

test('it ends like the other episodes: end of transmission, then the name, the last one typed at least 2 s before the end', () => {
  const last = saturn.chapters.at(-1);
  const [status, title] = last.lines.slice(-2);
  assert.equal(status.text, '> END OF TRANSMISSION');
  assert.equal(title.text, '> ANNOTATED SKY');
  assert.ok(title.at + title.text.length / 34 <= last.duration - 2);
});

test('every thumbnail shows a world drawn at its true size: Saturn with its rings, and Titan', () => {
  assert.ok(saturn.thumbnails.length >= 2);
  assert.ok(saturn.thumbnails.some((t) => t.body === 'titan'));
  assert.ok(saturn.thumbnails.some((t) => (t.text?.lines ?? []).join(' ').includes('RINGS')), 'the hook is paid off by the rings chapter');
});

test('Spanish: the same episode, with the same numbers, in its own words', () => {
  const es = saturn.translations.es;
  assert.ok(es.title.length > 0);
  assert.equal(es.bodies.mimas.route.from.name, 'SATURNO');
  assert.deepEqual(Object.keys(es.chapters), saturn.chapters.map((c) => c.id));
});

test('the USGS TIFF maps are 8-bit grey files ffmpeg cannot decode: they go through vips', async () => {
  const { default: fs } = await import('node:fs');
  const e = JSON.parse(fs.readFileSync(new URL('../episodes/saturn/episode.json', import.meta.url), 'utf8'));

  for (const name of ['titan-color', 'enceladus-color', 'tethys-color', 'iapetus-color']) {
    assert.equal(e.assets[name].convert.tool, 'vips', name);
  }
});

test('the YouTube description fits in both languages (18 photo credits and sources make it long)', async () => {
  const { default: fs } = await import('node:fs');
  const { buildMetadata } = await import('../lib/metadata.js');
  const { localize } = await import('../lib/translation.js');
  const e = JSON.parse(fs.readFileSync(new URL('../episodes/saturn/episode.json', import.meta.url), 'utf8'));

  for (const language of ['en', 'es']) {
    const { description } = buildMetadata(language === 'en' ? e : localize(e, language), { language });
    assert.ok(Buffer.byteLength(description) <= 5000, `${language}: ${Buffer.byteLength(description)} bytes`);
  }
});
