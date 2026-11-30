import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CONCURRENCY, DEFAULT_QUALITY, QUALITIES, qualityFor } from '../lib/quality.js';
import { progressFilter } from '../lib/progress.js';
import { segmentFile, splitSegments } from '../lib/segments.js';

test('the default quality exists and unknown ones are refused', () => {
  assert.ok(QUALITIES[DEFAULT_QUALITY]);
  assert.equal(qualityFor('lean').bump, false);
  assert.equal(qualityFor().name, DEFAULT_QUALITY);
  assert.throws(() => qualityFor('ultra'), /Unknown quality/);
});

test('the default quality is cheaper than the baseline', () => {
  const fast = qualityFor('fast');
  const baseline = qualityFor('baseline');
  assert.equal(fast.antialias, false);
  assert.ok(fast.anisotropy < baseline.anisotropy);
  assert.ok(fast.sphere[0] * fast.sphere[1] < baseline.sphere[0] * baseline.sphere[1]);
});

const timeline = { chapters: [{ frames: 1800 }, { frames: 300 }, { frames: 301 }] };

test('segments cover every frame of every chapter exactly once, in order', () => {
  const segments = splitSegments(timeline, 450);
  assert.deepEqual(segments.map((s) => s.index), segments.map((_, i) => i));
  assert.equal(segments.reduce((sum, s) => sum + s.frames, 0), 2401);

  for (const [chapterIndex, chapter] of timeline.chapters.entries()) {
    const own = segments.filter((s) => s.chapterIndex === chapterIndex);
    assert.equal(own[0].from, 0);
    assert.equal(own.at(-1).to, chapter.frames - 1);

    for (let i = 1; i < own.length; i++) {
      assert.equal(own[i].from, own[i - 1].to + 1);
    }

    assert.ok(own.every((s) => s.frames <= 450));
  }
});

test('segments of a chapter are nearly equal and a short chapter is one segment', () => {
  const segments = splitSegments(timeline, 450);
  assert.deepEqual(segments.filter((s) => s.chapterIndex === 0).map((s) => s.frames), [450, 450, 450, 450]);
  assert.deepEqual(segments.filter((s) => s.chapterIndex === 2).map((s) => s.frames), [301]);
  assert.deepEqual(splitSegments({ chapters: [{ frames: 10 }] }, 4).map((s) => s.frames), [4, 3, 3]);
});

test('segment size must be a positive integer', () => {
  assert.throws(() => splitSegments(timeline, 0), /positive integer/);
  assert.throws(() => splitSegments(timeline, 1.5), /positive integer/);
});

test('segment files sort in playing order', () => {
  assert.equal(segmentFile(7), '007.mp4');
  assert.ok(segmentFile(9) < segmentFile(10));
});

test('the progress filter shows non-progress lines and one progress line in fifty', () => {
  const keep = progressFilter(50);
  assert.equal(keep('Bundled code'), true);
  assert.equal(keep(''), false);
  assert.equal(keep('Rendered 1/1800, time remaining: 1h'), false);
  assert.equal(keep('Rendered 50/1800, time remaining: 1h'), true);
  assert.equal(keep('Rendered 50/1800, time remaining: 1h'), false);
  assert.equal(keep('Rendered 51/1800, time remaining: 1h'), false);
  assert.equal(keep('Rendered 1800/1800, time remaining: 0s'), true);
});

test('the default concurrency is the measured one and the 4 vCPUs of a runner', () => {
  assert.equal(DEFAULT_CONCURRENCY, 4);
});
