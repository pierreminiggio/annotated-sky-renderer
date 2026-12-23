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

test('it leaves Saturn for Iapetus, then comes back in through Hyperion, Titan, Tethys, Enceladus and Mimas to Saturn: each stop is seen from outside its orbit, Saturn behind it', () => {
  assert.deepEqual(bodiesOf(saturn).map((b) => b.name), ['Saturn', 'Iapetus', 'Hyperion', 'Titan', 'Tethys', 'Enceladus', 'Mimas', 'Saturn']);
  assert.deepEqual(saturn.chapters.filter((c) => c.ahead).map((c) => c.ahead.body), ['iapetus', 'hyperion', 'titan', 'tethys', 'enceladus', 'mimas', 'saturn']);
  assert.ok(saturn.chapters.every((c) => c.jump === undefined), 'no teleporting');
});

test('the moons keep their true radii and every leg is the difference of two orbit radii', () => {
  let previous = 0; // Saturn itself

  for (const id of ['iapetus', 'hyperion', 'titan', 'tethys', 'enceladus', 'mimas']) {
    const orbit = ORBIT_KM[id];
    assert.equal(saturn.bodies[id].radiusKm, RADIUS_KM[id], id);
    assert.equal(saturn.bodies[id].route.distanceKm, Math.abs(orbit - previous), `${id}: the leg is the difference of two orbit radii`);
    assert.deepEqual(saturn.bodies[id].parent, { body: 'saturn', distanceKm: orbit }, `${id}: Saturn is drawn behind it at its orbit radius`);
    previous = orbit;
  }

  assert.equal(saturn.bodies.saturn.route.distanceKm, ORBIT_KM.mimas, 'the last leg: Mimas to Saturn');
  assert.equal(saturn.bodies.iapetus.route.from.kind, 'saturn');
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
    const real = discFraction(first.eyeState.altitudeKm, dest.radiusKm, first.fovDeg);
    assert.ok(Math.abs(seen - real) < Math.max(0.02, 0.1 * real), `${chapter.id}: the size agrees (the marker's radius is r/d: a big near disc is a few percent smaller than its true tan(asin(r/d)))`);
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
    [['c', 74658, 91975], ['b', 91975, 117507], ['cassini-division', 117507, 122340], ['a', 122340, 136780], ['f', 139826, 140612]],
  );
  // opacity = 1 - exp(-tau) at the middle of the optical depths of the same page (C 0.05-0.35, B 0.4-2.5, Cassini Division 0-0.1, A 0.4-1.0)
  const tauMid = { c: 0.2, b: 1.45, 'cassini-division': 0.05, a: 0.7, f: 0.105 }; // the F ring: PDS Rings Node, optical depth 0.01-0.2

  for (const band of rings.bands) {
    assert.ok(Math.abs(band.opacity - (1 - Math.exp(-tauMid[band.id]))) < 0.03, `${band.id}: ${band.opacity}`);
  }

  const division = rings.bands.find((b) => b.id === 'cassini-division');
  assert.ok(division.opacity < 0.2 && rings.bands.find((b) => b.id === 'b').opacity > 0.7, 'the division is a near-empty gap between the dense B ring and the A ring');
  assert.equal(ringsOf(saturn.body).bands.length, 5);
  assert.match(saturn.description.note, /rings/i);
});

test('the episode opens on Saturn, arriving; it leaves only after the rings: the leaving chapter starts above the ring plane and ends in it', () => {
  const first = saturn.chapters[0];
  assert.equal(first.id, 'saturn');
  assert.ok(first.camera.to.altitudeKm < first.camera.from.altitudeKm, 'the opening is an arrival, not a departure');

  const leaving = saturn.chapters[index('saturn-leaving')];
  assert.equal(leaving.camera.to.latDeg, 0);
  assert.ok(leaving.camera.from.latDeg > 15, 'it starts above the ring plane so the rings show as an ellipse');
  const sizes = [0, 0.25, 0.5, 0.75, 1].map((k) => discFraction(sceneAt(saturn, index('saturn-leaving'), leaving.duration * k).eyeState.altitudeKm, saturn.body.radiusKm, 50));

  for (let k = 1; k < sizes.length; k++) {
    assert.ok(sizes[k] < sizes[k - 1], `${sizes}`);
  }
});

test('the ship stays with a world until everything about it is said: only a leaving chapter climbs, and it says nothing but the next stop', () => {
  for (const chapter of saturn.chapters) {
    if (chapter.ahead) {
      assert.ok(chapter.id.endsWith('-leaving'), chapter.id);
      assert.ok(chapter.lines.every((l) => l.kind === 'status' && /NEXT/.test(l.text)), `${chapter.id}: a leaving chapter holds only its NEXT STOP line`);
      assert.equal((chapter.photos ?? []).length + (chapter.targets ?? []).length + (chapter.zooms ?? []).length, 0, `${chapter.id}: nothing is shown while leaving`);
    } else if (chapter.id !== 'saturn-farewell') {
      assert.ok(chapter.camera.to.altitudeKm <= chapter.camera.from.altitudeKm, `${chapter.id}: it does not climb away while it is being talked about`);
    }
  }

  // every world that has a next stop has its own leaving chapter, straight after its commentary
  for (const id of ['saturn', 'iapetus', 'hyperion', 'titan', 'tethys', 'enceladus', 'mimas']) {
    const leaving = index(`${id}-leaving`);
    assert.ok(leaving > 0 && saturn.chapters[leaving].ahead, id);
    assert.ok(saturn.chapters[leaving - 1].lines.length > 0, `${id}: commentary comes right before the leaving`);
  }
});

test('the opening is Saturn and the chapter list shows one entry per world (the visits and the leavings are part of it)', () => {
  const listed = saturn.chapters.filter((c) => c.inChapterList !== false).map((c) => c.id);
  assert.deepEqual(listed, ['saturn', 'iapetus-approach', 'hyperion-approach', 'titan-approach', 'tethys-approach', 'enceladus-approach', 'mimas-approach', 'saturn-return']);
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

  for (const [chapter, asset] of [['saturn-rings', 'rings-mosaic'], ['saturn-rings', 'ring-spokes'], ['saturn-rings', 'shepherd-moons'], ['mimas', 'mimas-herschel'], ['enceladus', 'enceladus-plumes'], ['tethys', 'tethys-odysseus'], ['titan-surface', 'titan-lakes'], ['titan', 'titan-haze'], ['hyperion', 'hyperion-sponge'], ['iapetus', 'iapetus-ridge'], ['saturn-return', 'rhea'], ['saturn-return', 'dione'], ['saturn-return', 'phoebe']]) {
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

test('Hyperion is drawn from the Cassini shape model (PDS), scaled to NASA\'s longest side, with its relief shaded, and the description says what is a stand-in', () => {
  const hyperion = saturn.bodies.hyperion;
  assert.notEqual(hyperion.stylised, true, 'no more invented rock');
  assert.equal(hyperion.model, 'hyperion-shape');
  assert.equal(hyperion.relief, true);
  assert.deepEqual(hyperion.sizeKm, [410, 260, 220]);
  const asset = saturn.assets['hyperion-shape'];
  assert.match(asset.url, /^https:\/\/.*hyperion.*\.tab$/i);
  assert.ok(asset.fallbackUrls.length >= 1 && asset.fallbackUrls.every((u) => /^https:\/\/.*hyperion.*\.tab$/i.test(u)));
  assert.match(asset.credit, /Gaskell/);
  assert.match(saturn.description.note, /Hyperion/);
  assert.match(saturn.description.note, /no map|plain|not photograph|shape model/i);
});

test('the farewell: the ship climbs away from Saturn while it signs off, so Saturn is a little smaller at the last frame', () => {
  const last = saturn.chapters.at(-1);
  assert.equal(last.id, 'saturn-farewell');
  assert.equal(last.inChapterList, false, 'it is part of the last listed chapter');
  assert.ok(last.camera.to.altitudeKm > last.camera.from.altitudeKm * 1.3, 'a visible climb');
  assert.ok(last.camera.to.altitudeKm < 150000, 'still a close Saturn at the end');
  assert.ok(last.lines.some((l) => l.text === '> END OF TRANSMISSION') && last.lines.some((l) => l.text === '> ANNOTATED SKY'));
  assert.ok(last.lines.every((l) => l.kind === 'status' || l.kind === 'title'), 'the commentary was done before');
  const before = saturn.chapters.at(-2);
  assert.equal(before.id, 'saturn-return');
  assert.ok(before.lines.some((l) => /PHOEBE/.test(l.text)), 'the last commentary comes before the climb');
  const start = discFraction(sceneAt(saturn, saturn.chapters.length - 1, 0).eyeState.altitudeKm, saturn.body.radiusKm, 50);
  const end = discFraction(sceneAt(saturn, saturn.chapters.length - 1, last.duration - 0.05).eyeState.altitudeKm, saturn.body.radiusKm, 50);
  assert.ok(end < start * 0.8, `Saturn shrinks on screen: ${start} -> ${end}`);
});

test('the maps are put on the sphere the right way round: the Cassini maps are drawn as seen from outside, so only the 0 to 360 ones are rolled, and none is mirrored', () => {
  // USGS and JPL maps are drawn as seen from outside (east to the right) even when their longitudes count west: a mirror would put every bracket on the wrong side
  assert.deepEqual(saturn.assets['titan-color'].convert.longitude, { positive: 'east', leftEdgeDeg: 0 });
  // the USGS Tethys mosaic is centred on 180 W (Roatsch et al.): its left edge is 0 W (a left edge of -180 put the Odysseus bracket on Ithaca Chasma)
  assert.deepEqual(saturn.assets['tethys-color'].convert.longitude, { positive: 'east', leftEdgeDeg: -180 });
  assert.deepEqual(saturn.assets['mimas-color'].convert, { width: 4096, height: 2048, gray: true, longitude: { positive: 'east', leftEdgeDeg: -180 } });
  assert.deepEqual(saturn.assets['iapetus-color'].convert.longitude, { positive: 'east', leftEdgeDeg: -180 });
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
  assert.ok(saturn.thumbnails.some((t) => (t.text?.lines ?? []).join(' ').includes('RINGS')), 'the hook is paid off by the first chapter, the rings');
});

test('Spanish: the same episode, with the same numbers, in its own words', () => {
  const es = saturn.translations.es;
  assert.ok(es.title.length > 0);
  assert.equal(es.bodies.iapetus.route.from.name, 'SATURNO');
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

test('Saturn is where it really is: straight behind each moon seen from outside its orbit, behind the camera when the ship is between the moon and Saturn', () => {
  for (const id of ['hyperion', 'titan', 'tethys', 'enceladus', 'mimas']) {
    const approach = index(`${id}-approach`);
    const scene = sceneAt(saturn, approach, 0.01); // the ship arrives from outside the orbit (longitude 180)
    assert.ok(scene.parent.screen.visible, `${id}: Saturn is in the sky behind it`);
    assert.ok(Math.hypot(scene.parent.screen.x - 960, scene.parent.screen.y - 540) < 15, `${id}: straight behind (it is on the line through the moon)`);
    assert.ok(scene.parent.screen.radiusPx > 20, `${id}: Saturn is big in the sky (size is checked against the true distance in parent-backdrop.test.js)`);
  }

  const iapetus = sceneAt(saturn, index('iapetus-approach'), 0.01); // reached from the Saturn side: Saturn is behind the ship
  assert.equal(iapetus.parent.screen.visible, false);
});

test('the rings are lit from one side of the ring plane for the whole system, and the ship sees the lit face when it shows them off', () => {
  const sunY = (b) => b.sun[1] / Math.hypot(...b.sun);
  for (const b of [saturn.body, ...Object.values(saturn.bodies)]) {
    assert.ok(Math.abs(sunY(b) - Math.sin((12 * Math.PI) / 180)) < 0.01, `${b.name}: the Sun is 12 degrees above the ring plane`);
  }

  assert.ok(saturn.chapters[0].camera.from.latDeg > 0, 'the opening view is from the lit (north) side');
  assert.ok(saturn.chapters.at(-1).camera.to.latDeg > 0);
});

const chapterById = (id) => saturn.chapters.find((c) => c.id === id);
const sensorOn = (chapter, mode, t) => (chapter.sensors ?? []).some((s) => s.mode === mode && t >= s.from && (s.to === undefined || t <= s.to));

test('Titan: the 938 nm imager is on, with its badge, from before the line that names it until Titan is left behind', () => {
  const titan = chapterById('titan');
  const line = titan.lines.find((l) => /938 NM IMAGER/.test(l.text));
  assert.ok(line, 'the line');
  assert.ok(sensorOn(titan, 'nearinfrared', line.at - 0.5), 'the imager is switched on before the line is typed');
  assert.ok(titan.sensors.every((s) => s.mode === 'nearinfrared' && (s.to === undefined || s.to >= titan.duration)), 'it stays on to the end of the chapter');
  assert.ok(chapterById('titan').haze.at >= titan.sensors[0].from, 'the haze lifts when the imager is on');
  assert.ok(sensorOn(chapterById('titan-surface'), 'nearinfrared', 0) && sensorOn(chapterById('titan-surface'), 'nearinfrared', 17));
  const leaving = chapterById('titan-leaving');
  assert.ok(sensorOn(leaving, 'nearinfrared', 0) && !sensorOn(leaving, 'nearinfrared', leaving.duration - 0.5), 'it fades out while the ship leaves');
  assert.ok(chapterById('titan-approach').sensors === undefined, 'and not before: the eye sees the orange ball first');
});

test('Enceladus: the south pole is seen with the infrared imager, and its jets are drawn from the four fractures that carry brackets', () => {
  const enceladus = chapterById('enceladus');
  const first = Math.min(...enceladus.targets.map((t) => t.at));
  assert.ok(sensorOn(enceladus, 'infrared', first), 'the brackets appear on the infrared picture');
  assert.ok(sensorOn(enceladus, 'infrared', 0.5 + enceladus.lines.find((l) => /JETS ERUPT/.test(l.text)).at), 'the jet line is typed with the imager on');
  assert.ok(enceladus.sensors.every((s) => s.to === undefined || s.to >= enceladus.duration), 'it stays on to the end of the chapter');
  const leaving = chapterById('enceladus-leaving');
  assert.ok(sensorOn(leaving, 'infrared', 0) && !sensorOn(leaving, 'infrared', leaving.duration - 0.5), 'it fades out while the ship leaves');
  const jets = saturn.bodies.enceladus.jets;
  assert.equal(jets.sources.length, 4);
  assert.ok(jets.heightKm > 0 && jets.heightKm < 200);

  for (const [lon, lat] of jets.sources) {
    assert.ok(enceladus.targets.some((t) => t.lonDeg === lon && t.latDeg === lat), `a jet at ${lon}, ${lat} sits under a bracket`);
  }

  assert.match(saturn.description.note, /jets/i, 'the description says the jets are drawn');
});
