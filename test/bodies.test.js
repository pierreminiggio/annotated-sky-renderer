import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SUN, axesOf, bodiesOf, bodyOf, bodyStartAltitudeKm, extentKm, surfacePoint, surfaceNormal, texturesOf } from '../lib/bodies.js';
import { jumpFade, JUMP_FADE_SECONDS } from '../lib/transitions.js';
import { validateEpisode } from '../lib/episode.js';
import { cameraBasis, projectSurfacePoint } from '../lib/projection.js';
import { sceneAt } from '../lib/scene.js';
import { trajectorySamples, journeyPhase } from '../lib/trajectory.js';
import { episode } from './fixtures.js';

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

/** Two bodies: the Moon (default) then Vesta, a flattened world, reached by a jump. */
function stops() {
  const e = episode({
    bodies: {
      vesta: {
        name: 'Vesta',
        radiusKm: 262.5,
        axesKm: [281, 226.5, 281],
        palette: 'rock',
        sun: [-5, -1, 3],
        route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'VESTA' }, distanceKm: 1000000 },
        enlarge: { startDiscFraction: 0.2, naturalBelowKm: 1500 },
      },
    },
  });
  e.chapters[2].camera.to = { altitudeKm: 5000, lonDeg: 90, latDeg: -20 };
  e.chapters.push(
    { id: 'four', title: 'Vesta far', duration: 20, mood: 'wonder', body: 'vesta', jump: true, camera: { from: { altitudeKm: 1000000, lonDeg: 0, latDeg: -30 }, to: { altitudeKm: 20000, lonDeg: 0, latDeg: -40 }, ease: 'linear' }, lines: [] },
    { id: 'five', title: 'Vesta close', duration: 20, mood: 'deep', body: 'vesta', camera: { from: { altitudeKm: 20000, lonDeg: 0, latDeg: -40 }, to: { altitudeKm: 600, lonDeg: 0, latDeg: -70 }, ease: 'linear' }, lines: [] },
  );

  return e;
}

test('a chapter belongs to the default body unless it names one of the episode bodies', () => {
  const e = stops();
  assert.equal(bodyOf(e, e.chapters[0]).id, 'main');
  assert.equal(bodyOf(e, e.chapters[0]).radiusKm, 1737.4);
  const vesta = bodyOf(e, e.chapters[3]);
  assert.equal(vesta.id, 'vesta');
  assert.equal(vesta.radiusKm, 262.5);
  assert.deepEqual(vesta.sun, [-5, -1, 3]);
  assert.deepEqual(bodiesOf(e).map((b) => b.id), ['main', 'vesta']);
});

test('the enlargement of a body starts at the first altitude of its first chapter', () => {
  const e = stops();
  assert.equal(bodyStartAltitudeKm(e, 'vesta'), 1000000);
  assert.equal(bodyStartAltitudeKm(e, 'main'), 100000);
});

test('a world with unequal axes is an ellipsoid: its surface is nearer the centre at the poles', () => {
  const axes = axesOf({ radiusKm: 262.5, axesKm: [281, 226.5, 281] });
  assert.ok(Math.abs(Math.hypot(...surfacePoint([1, 0, 0], axes)) - 281 / 262.5) < 1e-9, 'equator');
  assert.ok(Math.abs(Math.hypot(...surfacePoint([0, 1, 0], axes)) - 226.5 / 262.5) < 1e-9, 'pole');
  assert.equal(axesOf({ radiusKm: 100 }), null, 'no axes: a sphere');
  const n = surfaceNormal(surfacePoint([0, 1, 0], axes), axes);
  assert.ok(n[1] > 0 && Math.abs(n[0]) < 1e-9);
});

test('a spot of an ellipsoid is projected where the ellipsoid really is, and hidden behind its limb', () => {
  const body = { radiusKm: 262.5, axesKm: [281, 226.5, 281] };
  const state = { altitudeKm: 800, lonDeg: 0, latDeg: -80 };
  const view = { bodyRadiusKm: 262.5, width: 1920, height: 1080 };
  const sphere = projectSurfacePoint({ lonDeg: 0, latDeg: -88 }, state, view);
  const flat = projectSurfacePoint({ lonDeg: 0, latDeg: -88 }, state, { ...view, axes: axesOf(body) });
  assert.ok(sphere.visible && flat.visible);
  assert.ok(Math.hypot(sphere.x - flat.x, sphere.y - flat.y) > 5, 'the pole of a flattened world is not where the pole of a sphere is');
  const behind = projectSurfacePoint({ lonDeg: 180, latDeg: 10 }, { altitudeKm: 800, lonDeg: 0, latDeg: 10 }, { ...view, axes: axesOf(body) });
  assert.equal(behind.visible, false);
  assert.ok(cameraBasis(state, 262.5).eye);
});

test('the camera of a chapter is drawn around ITS body: radius, enlargement and sun', () => {
  const e = stops();
  const far = sceneAt(e, 3, 0);
  assert.equal(far.body.id, 'vesta');
  assert.ok(far.eyeState.altitudeKm < 1000000 / 3, 'Vesta is drawn nearer than it is (enlarged)');
  assert.ok(Math.abs(far.state.altitudeKm - 1000000) < 1e-3, 'the readout keeps the true distance');
  const moon = sceneAt(e, 0, 0);
  assert.equal(moon.body.id, 'main');
  assert.equal(moon.eyeState.altitudeKm, moon.state.altitudeKm);
});

test('a jump to another body is allowed only when the chapter says so, and the camera of the new body may start anywhere', () => {
  assert.deepEqual(validateEpisode(stops()), { ok: true, errors: [] });
  const noJump = stops();
  delete noJump.chapters[3].jump;
  assert.match(errorsOf(noJump), /four.*another body.*jump/);
  const pointless = stops();
  pointless.chapters[4].jump = true;
  assert.match(errorsOf(pointless), /five.*jump.*same body/);
  const jumpy = stops();
  jumpy.chapters[4].camera.from.altitudeKm = 50000;
  assert.match(errorsOf(jumpy), /camera jumps between "four" and "five"/);
});

test('bodies are checked: name, radius, axes, palette, sun, route, enlargement, a chapter naming a body that does not exist', () => {
  for (const [field, value, message] of [['radiusKm', 0, /bodies.vesta.radiusKm/], ['axesKm', [1, 2], /bodies.vesta.axesKm/], ['palette', 'cheese', /bodies.vesta.palette/], ['sun', [0, 0, 0], /bodies.vesta.sun/], ['name', '', /bodies.vesta.name/], ['enlarge', { startDiscFraction: 5, naturalBelowKm: 10 }, /bodies.vesta.enlarge/], ['route', { from: { name: 'X' }, to: { name: 'Y' }, distanceKm: 10 }, /bodies.vesta.route/]]) {
    const e = stops();
    e.bodies.vesta[field] = value;
    assert.match(errorsOf(e), message, field);
  }

  const e = stops();
  e.chapters[3].body = 'nope';
  assert.match(errorsOf(e), /four.*body "nope"/);
});

test('a body can be drawn from a colour map and a shape model, which must be assets of the episode', () => {
  const e = stops();
  e.assets['vesta-color'] = { url: 'https://example.org/v.tif', license: 'Public domain', credit: 'NASA', sha256: '', file: 'vesta-color.jpg', convert: { tool: 'vips', width: 8192, height: 4096 } };
  e.bodies.vesta.color = 'vesta-color';
  assert.deepEqual(validateEpisode(e).errors, []);
  e.bodies.vesta.color = 'nope';
  assert.match(errorsOf(e), /bodies.vesta.color "nope"/);
  e.bodies.vesta.color = 'vesta-color';
  e.bodies.vesta.model = 'nope';
  assert.match(errorsOf(e), /bodies.vesta.model "nope"/);
});

test('the picture fades to black into a jump and back from black out of it, and is otherwise untouched', () => {
  const e = stops();
  assert.equal(jumpFade(e, 2, 5), 1, 'middle of a chapter');
  assert.ok(Math.abs(jumpFade(e, 2, e.chapters[2].duration) - 0) < 1e-9, 'black at the very end of the chapter before a jump');
  assert.ok(jumpFade(e, 2, e.chapters[2].duration - JUMP_FADE_SECONDS / 2) < 1);
  assert.ok(Math.abs(jumpFade(e, 3, 0)) < 1e-9, 'black at the very start after the jump');
  assert.equal(jumpFade(e, 3, JUMP_FADE_SECONDS + 0.1), 1);
  assert.equal(jumpFade(e, 0, 0), 1, 'the first chapter of the episode starts with the body in view, not black');
  assert.equal(jumpFade(e, 4, 0), 1, 'no jump, no fade');
});

test('the trajectory and the phase of the GPS are those of the chapters around one body', () => {
  const e = stops();
  const vesta = trajectorySamples(e, 1, 'vesta');
  assert.ok(vesta.every((s) => s.altitudeKm <= 1000000));
  assert.equal(vesta[0].t, 60);
  assert.equal(journeyPhase(vesta, 70), 'arriving');
  const main = trajectorySamples(e, 1, 'main');
  assert.equal(main.at(-1).t, 60);
  assert.equal(trajectorySamples(e, 1).length > main.length, true, 'without a body: all of them (the Moon episode)');
});

test('the extent of a body is the radius of the smallest sphere that holds it (what a thumbnail must keep clear of text)', () => {
  assert.equal(extentKm({ radiusKm: 1737.4 }), 1737.4, 'a sphere');
  assert.equal(extentKm({ radiusKm: 262.5, axesKm: [281, 226.5, 281] }), 281, 'a flattened world: its widest semi-axis');
  assert.equal(extentKm({ radiusKm: 110, sizeKm: [280, 232, 189] }), 140, 'an irregular body: half its longest side');
});

test('the maps of a body: its own when the episode lists them per body, the episode ones otherwise', () => {
  const textures = { color: 'mars.jpg', bump: null, bodies: { vesta: { color: 'vesta.jpg' } } };

  assert.deepEqual(texturesOf(textures, 'vesta'), { color: 'vesta.jpg' });
  assert.equal(texturesOf(textures, 'main'), textures);
  assert.equal(texturesOf({ color: 'moon.jpg' }, 'main').color, 'moon.jpg');
});

test('the default Sun is the Moon one (lit centre about 56 degrees east)', () => {
  assert.deepEqual(DEFAULT_SUN, [6, 1.5, 4]);
});
