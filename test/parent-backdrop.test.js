import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { sceneAt } from '../lib/scene.js';
import { episode } from './fixtures.js';

// A small moon, tidally locked to a big ringed planet 185,520 km away: longitude 0 faces the planet.
const PLANET_R = 58232;
const D = 185520;

function system() {
  const e = episode({
    bodies: {
      planet: { name: 'Planet', radiusKm: PLANET_R, axesKm: [60268, 54364, 60268], palette: 'saturn' },
      moon: { name: 'Moon', radiusKm: 198.2, palette: 'rock', parent: { body: 'planet', distanceKm: D } },
    },
  });
  const visit = (id, from, to) => ({ id, title: id, duration: 20, mood: 'calm', body: 'moon', camera: { from: { altitudeKm: 800, lonDeg: from, latDeg: 0 }, to: { altitudeKm: 800, lonDeg: to, latDeg: 0 }, ease: 'linear' }, lines: [] });
  e.chapters = [visit('visit', -180, 0), visit('b', 0, 90), visit('c', 90, 180)];

  return e;
}

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

test('a body may name the world it orbits: it must be a body of the episode, not itself, at a distance that clears both radii', () => {
  assert.equal(errorsOf(system()), '');

  const unknown = system();
  unknown.bodies.moon.parent.body = 'nowhere';
  assert.match(errorsOf(unknown), /parent\.body/);

  const itself = system();
  itself.bodies.moon.parent.body = 'moon';
  assert.match(errorsOf(itself), /parent\.body/);

  const close = system();
  close.bodies.moon.parent.distanceKm = 1000;
  assert.match(errorsOf(close), /parent\.distanceKm/);
});

test('the parent sits on the +z axis of its moon at the true distance, drawn at its true size', () => {
  const scene = sceneAt(system(), 0, 0);
  assert.ok(scene.parent);
  assert.equal(scene.parent.body.id, 'planet');
  assert.deepEqual(scene.parent.position.map((c) => Math.round(c * 1000) / 1000), [0, 0, Math.round((D / 198.2) * 1000) / 1000]);
  assert.equal(scene.parent.distanceKm, D);
});

test('from the far side of the moon the planet is straight behind it, huge; from the near side it is behind the camera', () => {
  const far = sceneAt(system(), 0, 0); // longitude -180: the camera is outside the moon's orbit, looking in
  assert.equal(far.parent.screen.visible, true);
  assert.ok(Math.abs(far.parent.screen.x - 960) < 1 && Math.abs(far.parent.screen.y - 540) < 1);
  const expected = (Math.tan(Math.asin(60268 / (D + 198.2 + 800))) / Math.tan((50 * Math.PI) / 360)) * 540;
  assert.ok(far.parent.screen.radiusPx > expected * 0.9 && far.parent.screen.radiusPx < expected * 1.15, `${far.parent.screen.radiusPx} vs ${expected}`);

  const near = sceneAt(system(), 0, 20); // longitude 0: the camera is between the moon and the planet
  assert.equal(near.parent.screen.visible, false);
});

test('the camera planes reach the parent', () => {
  const scene = sceneAt(system(), 0, 0);
  assert.ok(scene.far >= ((D + 60268) / 198.2) * 1.2);
});

test('a body without a parent has none', () => {
  const e = system();
  delete e.bodies.moon.parent;
  assert.equal(sceneAt(e, 0, 0).parent, null);
});

test('the world ahead is not drawn twice when it is the parent already drawn behind the moon', async () => {
  const { drawnAhead } = await import('../lib/scene.js');
  const saturn = { id: 'saturn' };
  assert.equal(drawnAhead({ ahead: { body: saturn }, parent: { body: saturn } }), null);
  assert.deepEqual(drawnAhead({ ahead: { body: { id: 'titan' } }, parent: { body: saturn } }).body, { id: 'titan' });
  assert.equal(drawnAhead({ ahead: null, parent: { body: saturn } }), null);
});
