import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { cameraInChapter } from '../lib/camera.js';
import { mapPoint } from '../lib/gps.js';
import { compile } from '../lib/timeline.js';
import { journeyPhase, trajectoryPaths, trajectorySamples } from '../lib/trajectory.js';
import { episode } from './fixtures.js';

// The trajectory on the Moon map is the planned camera path of the whole episode: dark grey where the ship has been,
// light grey where it is going.

const W = 364;
const H = 182;
const flat = (paths) => paths.flat();

/** One chapter, camera going from one spot to another at a steady altitude. */
const flight = (from, to, duration = 20) => {
  const e = episode();
  e.chapters = [{ ...e.chapters[0], duration, camera: { from: { altitudeKm: 1000, ...from }, to: { altitudeKm: 1000, ...to }, ease: 'linear' } }];

  return e;
};

test('the samples follow the camera from the first second to the last, in order', () => {
  const e = episode();
  const timeline = compile(e);
  const samples = trajectorySamples(e, 1);
  assert.equal(samples[0].t, 0);
  assert.ok(Math.abs(samples.at(-1).t - timeline.totalSeconds) < 1e-9);

  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i].t > samples[i - 1].t, 'strictly increasing time');
  }

  const chapter = e.chapters[1];
  const at = timeline.chapters[1].startSec + 4;
  const sample = samples.find((s) => Math.abs(s.t - at) < 1e-9);
  const camera = cameraInChapter(chapter, 4);
  assert.ok(Math.abs(sample.lonDeg - camera.lonDeg) < 1e-9 && Math.abs(sample.latDeg - camera.latDeg) < 1e-9);
});

test('the path is split where the ship is: covered behind it, remaining in front of it, both touching the ship', () => {
  const e = episode();
  const samples = trajectorySamples(e, 1);
  const now = 25.3;
  const here = cameraInChapter(e.chapters[1], now - compile(e).chapters[1].startSec);
  const { covered, remaining, ship } = trajectoryPaths(samples, now, here, W, H);
  const at = mapPoint(here.lonDeg, here.latDeg, W, H);
  assert.ok(Math.abs(ship.x - at.x) < 1e-9 && Math.abs(ship.y - at.y) < 1e-9);
  const c = flat(covered);
  const r = flat(remaining);
  assert.ok(c.length > 3 && r.length > 3);
  assert.deepEqual(c.at(-1), { x: at.x, y: at.y });
  assert.deepEqual(r[0], { x: at.x, y: at.y });
});

test('nothing is covered at the very start and nothing remains at the very end', () => {
  const e = episode();
  const timeline = compile(e);
  const samples = trajectorySamples(e, 1);
  const start = cameraInChapter(e.chapters[0], 0);
  const last = e.chapters.length - 1;
  const end = cameraInChapter(e.chapters[last], e.chapters[last].duration);
  assert.equal(trajectoryPaths(samples, 0, start, W, H).covered.length, 0);
  assert.ok(trajectoryPaths(samples, 0, start, W, H).remaining.length > 0);
  assert.equal(trajectoryPaths(samples, timeline.totalSeconds, end, W, H).remaining.length, 0);
  assert.ok(trajectoryPaths(samples, timeline.totalSeconds, end, W, H).covered.length > 0);
});

test('crossing the 180th meridian cuts the line in two pieces that reach the edges of the map', () => {
  const e = flight({ lonDeg: 170, latDeg: 0 }, { lonDeg: 200, latDeg: 30 });
  const samples = trajectorySamples(e, 1);
  const { remaining } = trajectoryPaths(samples, 0, { lonDeg: 170, latDeg: 0 }, W, H);
  assert.equal(remaining.length, 2);
  assert.ok(Math.abs(remaining[0].at(-1).x - W) < 1e-9, 'the first piece ends at the right edge');
  assert.ok(Math.abs(remaining[1][0].x) < 1e-9, 'the second starts at the left edge');
  assert.ok(Math.abs(remaining[0].at(-1).y - remaining[1][0].y) < 1e-9, 'at the same height');

  for (const piece of remaining) {
    for (let i = 1; i < piece.length; i++) {
      assert.ok(Math.abs(piece[i].x - piece[i - 1].x) < W / 2, 'no line across the whole map');
    }
  }

  const west = flight({ lonDeg: -170, latDeg: 0 }, { lonDeg: -200, latDeg: 0 });
  assert.equal(trajectoryPaths(trajectorySamples(west, 1), 0, { lonDeg: -170, latDeg: 0 }, W, H).remaining.length, 2, 'westwards as well');
});

test('the ship points along its path: east is 0, north is straight up on the map', () => {
  const east = flight({ lonDeg: 0, latDeg: 0 }, { lonDeg: 40, latDeg: 0 });
  const north = flight({ lonDeg: 0, latDeg: 0 }, { lonDeg: 0, latDeg: 40 });
  const west = flight({ lonDeg: 40, latDeg: 0 }, { lonDeg: 0, latDeg: 0 });
  const angle = (e, here) => trajectoryPaths(trajectorySamples(e, 1), 10, here, W, H).ship.angle;
  assert.ok(Math.abs(angle(east, { lonDeg: 20, latDeg: 0 })) < 1e-6);
  assert.ok(Math.abs(angle(north, { lonDeg: 0, latDeg: 20 }) + Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(Math.abs(angle(west, { lonDeg: 20, latDeg: 0 })) - Math.PI) < 1e-6);
});

test('a ship that stands still keeps the heading of where it is going, and never gets a NaN', () => {
  const e = flight({ lonDeg: 10, latDeg: 10 }, { lonDeg: 10, latDeg: 10 });
  const { ship } = trajectoryPaths(trajectorySamples(e, 1), 5, { lonDeg: 10, latDeg: 10 }, W, H);
  assert.equal(ship.angle, 0);
});

test('the Moon episode has a smooth trajectory: the ship never jumps more than 45 degrees in a second', () => {
  const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
  const samples = trajectorySamples(moon, 1);
  assert.ok(samples.length > 250);

  for (let i = 1; i < samples.length; i++) {
    const dLon = Math.abs(((((samples[i].lonDeg - samples[i - 1].lonDeg + 180) % 360) + 360) % 360) - 180);
    assert.ok(dLon < 45 && Math.abs(samples[i].latDeg - samples[i - 1].latDeg) < 45, `jump at ${samples[i].t}s`);
  }

  const { remaining } = trajectoryPaths(samples, 0, samples[0], W, H);
  assert.ok(remaining.length >= 2, 'the real path goes round the far side: it crosses the 180th meridian');
});

test('the samples carry the altitude of the camera too', () => {
  const e = episode();
  const timeline = compile(e);
  const samples = trajectorySamples(e, 1);
  const at = timeline.chapters[1].startSec + 3;
  const sample = samples.find((x) => Math.abs(x.t - at) < 1e-9);
  assert.ok(Math.abs(sample.altitudeKm - cameraInChapter(e.chapters[1], 3).altitudeKm) < 1e-9);
});

test('the ship is arriving until its closest approach to the Moon is over, and leaving after it', () => {
  const alt = [7000, 2000, 300, 300, 5000, 8000];
  const samples = alt.map((altitudeKm, i) => ({ t: i * 10, lonDeg: 0, latDeg: 0, altitudeKm }));
  assert.equal(journeyPhase(samples, 0), 'arriving');
  assert.equal(journeyPhase(samples, 15), 'arriving');
  assert.equal(journeyPhase(samples, 25), 'arriving', 'still on the closest stretch');
  assert.equal(journeyPhase(samples, 30), 'arriving', 'the last sample of the closest stretch');
  assert.equal(journeyPhase(samples, 31), 'departing');
  assert.equal(journeyPhase(samples, 50), 'departing');
  assert.equal(journeyPhase([], 12), 'arriving');
});

test('a ship that only moves away from the body is leaving from the very first frame', () => {
  const samples = [500, 800, 3000, 9000].map((altitudeKm, i) => ({ t: i * 10, lonDeg: 0, latDeg: 0, altitudeKm }));
  assert.equal(journeyPhase(samples, 0), 'departing', 'the first frame must not show a ship heading to the body');
  assert.equal(journeyPhase(samples, 12), 'departing');
});

test('in the Moon episode the ship arrives at the start and leaves in the last chapter', () => {
  const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
  const timeline = compile(moon);
  const samples = trajectorySamples(moon, 1);
  const last = timeline.chapters.at(-1);
  assert.equal(journeyPhase(samples, 5), 'arriving');
  assert.equal(journeyPhase(samples, timeline.chapters[1].startSec + 10), 'arriving', 'coming down to the Moon');
  assert.equal(journeyPhase(samples, last.startSec + 5), 'departing');
  assert.equal(journeyPhase(samples, timeline.totalSeconds), 'departing');
});
