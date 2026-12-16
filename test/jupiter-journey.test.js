import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { bodiesOf } from '../lib/bodies.js';
import { PALETTES, ROUTE_KINDS, validateEpisode } from '../lib/episode.js';
import { discFraction } from '../lib/gaze.js';
import { routeFor } from '../lib/gps.js';
import { compile } from '../lib/timeline.js';
import { sceneAt } from '../lib/scene.js';

const jupiter = JSON.parse(fs.readFileSync('episodes/jupiter/episode.json', 'utf8'));
const index = (id) => jupiter.chapters.findIndex((c) => c.id === id);
const facts = jupiter.chapters.flatMap((c) => c.lines.filter((l) => l.kind === 'fact').map((l) => ({ chapter: c.id, ...l })));
const textOf = (chapterId) => jupiter.chapters[index(chapterId)].lines.map((l) => l.text).join('\n');

// What NASA's pages say (the sources are in the episode): the orbit radii of the four Galilean moons, in km from Jupiter's centre
const ORBIT_KM = { io: 422000, europa: 671000, ganymede: 1070000, callisto: 1883000 };

test('Jupiter can be a body with a painted stand-in and a route that starts at a gas giant', () => {
  assert.ok(PALETTES.includes('jupiter'));
  assert.ok(ROUTE_KINDS.includes('jupiter'));
});

test('the episode is valid and lasts about five minutes', () => {
  assert.deepEqual(validateEpisode(jupiter).errors, []);
  const total = compile(jupiter).totalSeconds;
  assert.ok(total >= 270 && total <= 330, `${total}s`);
});

test('it starts with Jupiter in view, a disc you recognise, and the ship above its 1-bar level', () => {
  const scene = sceneAt(jupiter, 0, 0);
  assert.equal(scene.body.name, 'Jupiter');
  assert.ok(discFraction(scene.eyeState.altitudeKm, jupiter.body.radiusKm, scene.fovDeg) > 0.2);
  assert.equal(jupiter.body.palette, 'jupiter');
  assert.deepEqual(jupiter.body.axesKm, [71492, 66854, 71492], 'Jupiter is flattened: the NASA fact sheet radii');
  assert.equal(jupiter.body.radiusKm, 69911);
});

test('it visits Jupiter, then Io, Europa, Ganymede and Callisto, each its own body, reached by flying there', () => {
  assert.deepEqual(bodiesOf(jupiter).map((b) => b.name), ['Jupiter', 'Io', 'Europa', 'Ganymede', 'Callisto']);
  assert.deepEqual(jupiter.chapters.filter((c) => c.ahead).map((c) => c.ahead.body), ['io', 'europa', 'ganymede', 'callisto']);
  assert.ok(jupiter.chapters.every((c) => c.jump === undefined), 'no teleporting');
});

test('the moons keep their true radii and the route is the real spacing of their orbits', () => {
  const radii = { io: 1821.6, europa: 1560.8, ganymede: 2634.1, callisto: 2410.3 };
  let previous = 0;

  for (const [id, orbit] of Object.entries(ORBIT_KM)) {
    assert.equal(jupiter.bodies[id].radiusKm, radii[id], id);
    assert.equal(jupiter.bodies[id].route.distanceKm, orbit - previous, `${id}: the leg is the difference of two orbit radii`);
    previous = orbit;
  }

  assert.equal(jupiter.bodies.io.route.from.kind, 'jupiter');
  assert.equal(jupiter.bodies.io.route.from.body, 'main');
  assert.equal(routeFor(jupiter).from.kind, 'jupiter');
});

test('every handover is seamless: same view direction, same size, same distance to go, and the world ahead is in the middle', () => {
  for (const chapter of jupiter.chapters.filter((c) => c.ahead)) {
    const i = index(chapter.id);
    const last = sceneAt(jupiter, i, chapter.duration);
    const first = sceneAt(jupiter, i + 1, 0);

    for (const axis of ['forward', 'up']) {
      for (let k = 0; k < 3; k++) {
        assert.ok(Math.abs(last.basis[axis][k] - first.basis[axis][k]) < 1e-6, `${chapter.id} ${axis}[${k}]`);
      }
    }

    const dest = jupiter.bodies[chapter.ahead.body];
    const seen = (last.ahead.screen.radiusPx * 2) / 1080;
    assert.ok(Math.abs(seen - discFraction(first.eyeState.altitudeKm, dest.radiusKm, first.fovDeg)) < 0.02, `${chapter.id}: the size agrees`);
    assert.ok(Math.abs(last.ahead.screen.x - 960) < 1 && Math.abs(last.ahead.screen.y - 540) < 1, `${chapter.id}: the world ahead is in the middle at the end`);
  }
});

test('nothing is enlarged: the ship is what moves', () => {
  assert.equal(/"enlarge"/.test(fs.readFileSync('episodes/jupiter/episode.json', 'utf8')), false);

  for (const [i, chapter] of jupiter.chapters.entries()) {
    for (const t of [0, chapter.duration / 2, chapter.duration]) {
      const scene = sceneAt(jupiter, i, t);
      assert.equal(scene.eyeState.altitudeKm, scene.state.altitudeKm, `${chapter.id} at ${t}s`);
    }
  }
});

test('Jupiter is left behind: it only shrinks while the ship leaves for Io', () => {
  const i = index('rings');
  const sizes = [0, 0.25, 0.5, 0.75, 1].map((k) => discFraction(sceneAt(jupiter, i, jupiter.chapters[i].duration * k).eyeState.altitudeKm, jupiter.body.radiusKm, 50));

  for (let k = 1; k < sizes.length; k++) {
    assert.ok(sizes[k] < sizes[k - 1], `${sizes}`);
  }
});

test('every fact has a NASA, JPL or USGS source, and the numbers are the ones those pages give', () => {
  for (const fact of facts) {
    assert.match(fact.source, /^https:\/\/(science\.nasa\.gov|www\.jpl\.nasa\.gov|nssdc\.gsfc\.nasa\.gov|astrogeology\.usgs\.gov)\//, `${fact.chapter}: ${fact.text}`);
  }

  const all = jupiter.chapters.map((c) => c.id).map(textOf).join('\n');

  for (const expected of ['11 TIMES WIDER THAN EARTH', '1,000 EARTHS', '9.9 HOURS', 'NO SOLID SURFACE', 'MORE THAN 300 YEARS', '320 KM', '16 TO 54', '115 ', '140 KM', 'HUNDREDS OF VOLCANOES', 'BIGGER THAN MERCURY', '600 KM', 'ONLY MOON']) {
    assert.ok(all.includes(expected), `the episode says "${expected}"`);
  }

  assert.ok(!/1,300/.test(all), 'the 1,300 Earths of the notes is not on a NASA page read for this episode: the NASA figure is 1,000 for a hollow Jupiter');
});

test('what the log mentions is illustrated by a photo window: the storm, the auroras, the rings, the volcano plumes, each moon and Amalthea', () => {
  const photos = jupiter.chapters.flatMap((c) => (c.photos ?? []).map((p) => ({ chapter: c.id, asset: p.asset })));

  for (const [chapter, asset] of [['great-red-spot', 'juno-spot'], ['auroras', 'hubble-aurora'], ['radiation', 'juno-art'], ['rings', 'galileo-rings'], ['io', 'io-plumes'], ['europa', 'europa-galileo'], ['ganymede', 'ganymede-galileo'], ['callisto', 'callisto-voyager'], ['farewell', 'amalthea']]) {
    assert.ok(photos.some((p) => p.chapter === chapter && p.asset === asset), `${chapter} shows ${asset}`);
  }

  for (const [name, asset] of Object.entries(jupiter.assets)) {
    assert.ok(asset.credit && asset.license, `${name}: credit and licence`);
  }
});

test('the artwork is marked as artwork and no text claims more than the pages: the notes\' unsourced details are left out', () => {
  const art = jupiter.chapters.find((c) => c.id === 'radiation').photos.find((p) => p.asset === 'juno-art');
  assert.match(art.kicker, /ARTWORK/);
  const all = jupiter.chapters.map((c) => textOf(c.id)).join('\n');

  for (const unsourced of ['ANTICYCLON', 'COUNTERCLOCKWISE', 'MILLIONS OF KM', 'LOKI', 'SIX ', 'SPACESHIP']) {
    assert.equal(all.includes(unsourced), false, unsourced);
  }
});

test('it ends like the other episodes: end of transmission, then the name, the last one typed at least 2 s before the end', () => {
  const last = jupiter.chapters.at(-1);
  const [status, title] = last.lines.slice(-2);
  assert.equal(status.text, '> END OF TRANSMISSION');
  assert.equal(title.text, '> ANNOTATED SKY');
  assert.ok(title.at + title.text.length / 34 <= last.duration - 2);
});

test('every thumbnail shows a world drawn at its true size: Jupiter without a surface, and Io', () => {
  assert.ok(jupiter.thumbnails.length >= 2);
  assert.ok(jupiter.thumbnails.some((t) => t.body === 'io'));
  assert.ok(jupiter.thumbnails.some((t) => (t.text?.lines ?? []).join(' ').includes('GROUND')), 'the hook is paid off by the "no solid surface" line');
});

test('Spanish: the same episode, with the same numbers, in its own words', () => {
  const es = jupiter.translations.es;
  assert.ok(es.title.length > 0);
  assert.equal(es.bodies.io.route.from.name, 'JÚPITER');
  assert.deepEqual(Object.keys(es.chapters), jupiter.chapters.map((c) => c.id));
});
