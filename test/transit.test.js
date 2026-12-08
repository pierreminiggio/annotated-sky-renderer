import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discFraction, lookEnvelope, lookSeconds } from '../lib/gaze.js';
import { validateEpisode } from '../lib/episode.js';
import { sceneAt } from '../lib/scene.js';
import { aheadAltitudeKm, hopRemainingKm } from '../lib/transit.js';
import { episode } from './fixtures.js';

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

// The Moon (main body) is left for Vesta: 1,000,000 km away, centre to centre. Vesta first meets the camera at 600,000 km.
const D = 1000000;
const E = 600000;
const MOON_R = 1737.4;
const VESTA_R = 262.5;
const HANDOVER = D - MOON_R - E - VESTA_R; // the Moon-centred altitude at which the Vesta chapter takes over

/** A ship that leaves the Moon, turns to face Vesta and arrives at it with no cut: three chapters. */
function hop() {
  const e = episode({
    bodies: {
      vesta: {
        name: 'Vesta',
        radiusKm: VESTA_R,
        axesKm: [281, 226.5, 281],
        palette: 'rock',
        sun: [-5, -1, 3],
        route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'VESTA' }, distanceKm: D },
        enlarge: { startDiscFraction: 0.2, naturalBelowKm: 1500 },
      },
    },
  });
  e.chapters = [
    { id: 'low', title: 'Low', duration: 20, mood: 'calm', camera: { from: { altitudeKm: 300, lonDeg: 10, latDeg: 20 }, to: { altitudeKm: 800, lonDeg: 30, latDeg: 10 }, ease: 'linear' }, lines: [] },
    {
      id: 'leave', title: 'Leaving', duration: 30, mood: 'calm', ahead: { body: 'vesta' },
      enlarge: { startDiscFraction: 0.04, naturalBelowKm: 1500, startAltitudeKm: HANDOVER },
      camera: { from: { altitudeKm: 800, lonDeg: 30, latDeg: 10 }, to: { altitudeKm: HANDOVER, lonDeg: 40, latDeg: 0 }, ease: 'inOutSine' },
      looks: [{ at: 18, turn: 8, yawDeg: 180, stay: true }],
      lines: [],
    },
    { id: 'arrive', title: 'Arriving', duration: 20, mood: 'wonder', body: 'vesta', camera: { from: { altitudeKm: E, lonDeg: -140, latDeg: 0 }, to: { altitudeKm: 3000, lonDeg: -140, latDeg: -30 }, ease: 'linear' }, lines: [] },
    { id: 'orbit', title: 'Orbit', duration: 20, mood: 'deep', body: 'vesta', camera: { from: { altitudeKm: 3000, lonDeg: -140, latDeg: -30 }, to: { altitudeKm: 400, lonDeg: 0, latDeg: -60 }, ease: 'linear' }, lines: [] },
  ];

  return e;
}

test('a look that stays holds the turn until the chapter ends', () => {
  const look = { at: 18, turn: 8, yawDeg: 180, stay: true };
  assert.equal(lookSeconds(look), 8);
  assert.equal(lookEnvelope(look, 18), 0);
  assert.equal(lookEnvelope(look, 22), 0.5);
  assert.equal(lookEnvelope(look, 26), 1);
  assert.equal(lookEnvelope(look, 29.9), 1);
});

test('a leaving chapter can have its own enlargement: the body shrinks as the ship climbs away', () => {
  const e = hop();
  const fraction = (t) => {
    const s = sceneAt(e, 1, t);

    return discFraction(s.eyeState.altitudeKm, MOON_R, s.fovDeg);
  };
  assert.ok(Math.abs(fraction(0) - discFraction(800, MOON_R, 50)) < 1e-6, 'near the Moon the true altitude is used: no jump from the chapter before');
  assert.ok(fraction(10) < fraction(0) && fraction(20) < fraction(10), 'smaller and smaller');
  assert.ok(Math.abs(fraction(30) - 0.04) < 0.002, 'a speck at the end (the starting fraction of the override, anchored at the far altitude)');
});

test('the destination is drawn ahead (behind the ship, until it turns) at the size the next chapter starts with', () => {
  const e = hop();
  const before = sceneAt(e, 1, 5);
  assert.equal(before.ahead.body.id, 'vesta');
  assert.ok(before.ahead.screen.depth < 0, 'behind the camera while it looks at the Moon');
  const end = sceneAt(e, 1, 30);
  assert.ok(end.ahead.screen.visible);
  assert.ok(Math.abs(end.ahead.screen.x - 960) < 1 && Math.abs(end.ahead.screen.y - 540) < 1, 'in the middle of the picture once the ship has turned');
  const next = sceneAt(e, 2, 0);
  const apparent = (s) => discFraction(s.eyeState.altitudeKm, VESTA_R, s.fovDeg);
  assert.ok(Math.abs(apparent(next) - 0.2) < 1e-6);
  const seen = (end.ahead.screen.radiusPx * 2) / 1080; // the disc's diameter over the height
  assert.ok(Math.abs(seen - 0.2) < 0.02, `${seen}`);
});

test('the handover is seamless: same view direction, same up, same Sun, same distance travelled', () => {
  const e = hop();
  const last = sceneAt(e, 1, 30);
  const first = sceneAt(e, 2, 0);

  for (const axis of ['forward', 'up', 'right']) {
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(last.basis[axis][i] - first.basis[axis][i]) < 1e-6, `${axis}[${i}]: ${last.basis[axis][i]} vs ${first.basis[axis][i]}`);
    }
  }

  const unit = (v) => v.map((c) => c / Math.hypot(...v));
  unit(last.sun).forEach((c, i) => assert.ok(Math.abs(c - unit(first.sun)[i]) < 1e-6, `sun ${i}`));
  assert.ok(Math.abs(hopRemainingKm(e, e.chapters[1], last.state) - (E + VESTA_R)) < 1, 'the distance still to go is the first distance of the next chapter');
  assert.ok(Math.abs(aheadAltitudeKm(e, e.chapters[1], last.state) - E) < 1);
});

test('the Sun turns with the ship: the Moon is lit as before at the start, Vesta as it will be at the end', () => {
  const e = hop();
  const start = sceneAt(e, 1, 0);
  assert.deepEqual(start.sun, e.body.sun ?? [6, 1.5, 4]);
});

test('a chapter that reaches another body must follow a chapter that says it is ahead', () => {
  const e = hop();
  delete e.chapters[1].ahead;
  assert.match(errorsOf(e), /ahead/);
  const ok = hop();
  assert.equal(errorsOf(ok), '', errorsOf(ok));
});

test('ahead must name the next chapter body, with the camera on the line between the two worlds', () => {
  const wrong = hop();
  wrong.chapters[1].ahead = { body: 'nowhere' };
  assert.match(errorsOf(wrong), /ahead.*nowhere|nowhere/);
  const lon = hop();
  lon.chapters[2].camera.from.lonDeg = -120;
  assert.match(errorsOf(lon), /opposite|180/);
  const lat = hop();
  lat.chapters[2].camera.from.latDeg = 10;
  assert.match(errorsOf(lat), /equator|latitude/);
  const far = hop();
  far.chapters[1].camera.to.altitudeKm = HANDOVER * 0.5;
  assert.match(errorsOf(far), /distance/);
});

test('a chapter ending on an ahead look must keep it to the end (the next chapter starts facing the body)', () => {
  const e = hop();
  delete e.chapters[1].looks[0].stay;
  assert.match(errorsOf(e), /stay|ahead/);
});

test('a chapter enlargement needs a far altitude anchor above the natural one', () => {
  const e = hop();
  e.chapters[1].enlarge.startAltitudeKm = 100;
  assert.match(errorsOf(e), /enlarge/);
});
