import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discFraction } from '../lib/gaze.js';
import { cameraBasis, FOV_DEG } from '../lib/projection.js';
import { sceneAt } from '../lib/scene.js';
import { directionLonLat, skyDirection } from '../lib/sky.js';
import { episode } from './fixtures.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const inFrame = (s) => s.visible && s.x > 0 && s.x < 1920 && s.y > 0 && s.y < 1080;

/** A small journey: enlarged body, an asteroid the camera follows, Jupiter to one side, a moon with a zoom screen. */
function journey() {
  const e = episode({ body: { name: 'Mars', radiusKm: 3389.5 }, enlarge: { startDiscFraction: 0.26, naturalBelowKm: 12000 } });
  e.chapters[0].duration = 40;
  e.chapters[0].camera = { from: { altitudeKm: 2e7, lonDeg: -60, latDeg: 15 }, to: { altitudeKm: 1.5e7, lonDeg: -60, latDeg: 15 }, ease: 'linear' };
  e.chapters[0].flybys = [{ id: 'eros', closestAt: 14, closestKm: 70, speedKmS: 3.5, side: 'right', sizeKm: [34.4, 11.2, 11.2] }];
  e.chapters[0].looks = [{ at: 6, turn: 3, hold: 12, track: 'eros' }, { at: 26, turn: 3, hold: 6, yawDeg: -24, pitchDeg: 5 }];
  e.chapters[0].moons = [{ id: 'phobos', orbitKm: 9376, sizeKm: [26.8, 22.4, 18.4], phaseDeg: 60, degPerSecond: 0 }];
  e.chapters[0].targets = [{ object: 'eros', at: 10, duration: 8, radiusKm: 17 }, { object: 'phobos', at: 30, duration: 4 }];
  e.chapters[0].zooms = [{ object: 'eros', at: 11, duration: 6, corner: 'top-left' }];
  const basis = cameraBasis({ altitudeKm: 8e6, lonDeg: -60, latDeg: 15 }, 3389.5, { yawDeg: -34, pitchDeg: 8 });
  const { lonDeg, latDeg } = directionLonLat(basis.forward);
  e.sky = { stars: 500, objects: [{ id: 'jupiter', lonDeg, latDeg, magnitude: -1.8 }] };

  return e;
}

test('the old camera is unchanged: wide lens, looking at the centre, near and far as before', () => {
  const scene = sceneAt(episode(), 0, 5);
  assert.equal(scene.fovDeg, FOV_DEG);
  assert.deepEqual(scene.lookAt, [0, 0, 0]);
  assert.equal(scene.far, 100);
  assert.equal(scene.near, Math.max(0.00005, (scene.state.altitudeKm / 1737.4) * 0.2));
  assert.deepEqual([scene.flybys, scene.sky, scene.moons, scene.zooms], [[], [], [], []]);
});

test('far away the body is drawn at a readable size while the altitude stays the true one', () => {
  const scene = sceneAt(journey(), 0, 0);
  near(scene.state.altitudeKm, 2e7, 1e-3); // the readout and the GPS keep the true distance
  assert.equal(scene.fovDeg, FOV_DEG);
  const drawnAltitude = Math.hypot(...scene.basis.eye) * 3389.5 - 3389.5;
  assert.ok(drawnAltitude < 1e5, `drawn from ${drawnAltitude} km`);
  assert.ok(discFraction(drawnAltitude, 3389.5, FOV_DEG) > 0.25 && discFraction(drawnAltitude, 3389.5, FOV_DEG) < 0.45);
});

test('turning the camera is turning a head: the lens and the position never change, so the body keeps its size', () => {
  const withLooks = journey();
  const without = journey();
  without.chapters[0].looks = [];

  for (const t of [0, 5, 7.5, 9, 14, 20, 21, 27, 29, 33, 39]) {
    const a = sceneAt(withLooks, 0, t);
    const b = sceneAt(without, 0, t);
    assert.equal(a.fovDeg, FOV_DEG, `lens at ${t}s`);
    assert.deepEqual(a.basis.eye, b.basis.eye, `position at ${t}s`);
  }
});

test('while the camera follows the asteroid, the asteroid is in the middle, big, and the camera comes back to the body afterwards', () => {
  const held = sceneAt(journey(), 0, 14);
  const eros = held.flybys[0];
  near(eros.screen.x, 960, 1e-3);
  near(eros.screen.y, 540, 1e-3);
  assert.ok(eros.screen.radiusPx > 200, `Eros is big at its closest approach: ${eros.screen.radiusPx}px`);
  assert.equal(eros.distanceKm, 70);
  assert.ok(held.near < 0.001, 'tiny near plane while something passes close');
  assert.notDeepEqual(held.lookAt, [0, 0, 0]);
  const after = sceneAt(journey(), 0, 24.5);
  assert.deepEqual(after.lookAt, [0, 0, 0]);
});

test('the body does not have to be in the picture while the camera looks elsewhere, but it is back in the middle afterwards', () => {
  const e = journey();
  const centre = (t) => {
    const s = sceneAt(e, 0, t);
    return inFrame({ visible: true, ...pointOnScreen(s) });
  };

  assert.ok(centre(2) && centre(24.5) && centre(39), 'in the middle outside the looks');
});

function pointOnScreen(scene) {
  const { eye, forward, right, up } = scene.basis;
  const to = [-eye[0], -eye[1], -eye[2]];
  const depth = to[0] * forward[0] + to[1] * forward[1] + to[2] * forward[2];
  const focal = 540 / Math.tan((scene.fovDeg * Math.PI) / 360);

  return { x: 960 + ((to[0] * right[0] + to[1] * right[1] + to[2] * right[2]) / depth) * focal, y: 540 - ((to[0] * up[0] + to[1] * up[1] + to[2] * up[2]) / depth) * focal };
}

test('the body moves across the picture at a constant size when the camera turns', () => {
  const e = journey();
  e.chapters[0].looks = [{ at: 6, turn: 3, hold: 12, yawDeg: 20, pitchDeg: 0 }];
  e.chapters[0].flybys = [];
  e.chapters[0].targets = [];
  e.chapters[0].zooms = [];
  const before = pointOnScreen(sceneAt(e, 0, 2));
  const held = pointOnScreen(sceneAt(e, 0, 14));
  assert.ok(held.x < before.x - 300, 'turned to the right: the body slides to the left');
  assert.ok(held.x > -200, 'and is still (partly) in the picture');
});

test('Jupiter is a point of the sky: off to one side while the camera is turned towards it, absent before', () => {
  const e = journey();
  const before = sceneAt(e, 0, 20).sky[0].screen;
  const held = sceneAt(e, 0, 30).sky[0].screen;
  assert.ok(!inFrame(before), `not in the picture before the look: ${before.x}, ${before.y}`);
  assert.ok(inFrame(held) && Math.abs(held.x - 960) > 40, `${held.x}, ${held.y}`);
});

test('a moon is placed on its orbit, projected, and hidden when the body is in front of it', () => {
  const e = journey();
  const m = sceneAt(e, 0, 2).moons[0];
  assert.equal(m.id, 'phobos');
  assert.ok(m.screen.visible);
  assert.equal(typeof m.hidden, 'boolean');
  e.chapters[0].moons[0].phaseDeg = 180; // the far side of the body, seen from the camera at longitude -60
  e.chapters[0].moons[0].orbitKm = 3500;
  assert.ok(sceneAt(e, 0, 2).moons[0].hidden || !sceneAt(e, 0, 2).moons[0].screen.visible);
});

test('a target on an object (the asteroid, a moon, Jupiter) is projected like the object', () => {
  const scene = sceneAt(journey(), 0, 14);
  assert.equal(scene.targets.length, 1);
  assert.equal(scene.targets[0].object, 'eros');
  near(scene.targets[0].x, 960, 1e-3);
  assert.equal(sceneAt(journey(), 0, 22).targets.length, 0);
});

test('a zoom screen is shown while its object is in the picture, with a line to where the object is', () => {
  const scene = sceneAt(journey(), 0, 14);
  assert.equal(scene.zooms.length, 1);
  const zoom = scene.zooms[0];
  assert.equal(zoom.object, 'eros');
  assert.equal(zoom.corner, 'top-left');
  near(zoom.from.x, 960, 1e-3);
  assert.ok(zoom.rect.w > 200 && zoom.rect.x < 960);
  assert.equal(sceneAt(journey(), 0, 22).zooms.length, 0, 'not up after its time');
  const e = journey();
  e.chapters[0].zooms = [{ object: 'eros', at: 2, duration: 4 }]; // the camera faces Mars then: the asteroid is off to the side, outside the picture
  assert.equal(sceneAt(e, 0, 3).zooms.length, 0, 'nothing to magnify if the object is not in the picture');
});

test('directionLonLat undoes skyDirection', () => {
  for (const [lon, lat] of [[0, 0], [120, 40], [-75, -33], [10, 89]]) {
    const back = directionLonLat(skyDirection({ lonDeg: lon, latDeg: lat }));
    near(back.lonDeg, lon, 1e-9);
    near(back.latDeg, lat, 1e-9);
  }
});

test('a spot on the surface is projected with the drawn camera', () => {
  const e = journey();
  e.chapters[0].looks = [];
  e.chapters[0].flybys = [];
  e.chapters[0].zooms = [];
  e.chapters[0].moons = [];
  e.chapters[0].targets = [{ lonDeg: -60, latDeg: 15, radiusKm: 100, at: 3, duration: 6 }];
  const scene = sceneAt(e, 0, 4);
  assert.equal(scene.targets.length, 1);
  near(scene.targets[0].x, 960, 1);
  near(scene.targets[0].y, 540, 1);
});

test('a spot on the surface knows how face-on it is: 1 at the middle of the disc, 0 on the limb', () => {
  const e = journey();
  e.chapters[0].looks = [];
  e.chapters[0].flybys = [];
  e.chapters[0].zooms = [];
  e.chapters[0].moons = [];
  e.chapters[0].targets = [
    { lonDeg: -60, latDeg: 15, radiusKm: 100, at: 3, duration: 6 }, // straight below the camera
    { lonDeg: 20, latDeg: 15, radiusKm: 100, at: 3, duration: 6 }, // 80 degrees away in longitude: near the limb
  ];
  const [centre, edge] = sceneAt(e, 0, 4).targets;
  assert.ok(centre.mu > 0.99, `${centre.mu}`);
  assert.ok(edge.mu > 0 && edge.mu < 0.25, `${edge.mu}`);
});
