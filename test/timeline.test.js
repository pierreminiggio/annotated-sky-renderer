import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterAt, compile } from '../lib/timeline.js';
import { episode } from './fixtures.js';

test('chapters follow each other in seconds and frames', () => {
  const timeline = compile(episode());

  assert.equal(timeline.fps, 30);
  assert.equal(timeline.totalSeconds, 60);
  assert.equal(timeline.totalFrames, 1800);
  assert.deepEqual(timeline.chapters.map((c) => [c.id, c.startSec, c.startFrame, c.frames]), [
    ['one', 0, 0, 600],
    ['two', 20, 600, 600],
    ['three', 40, 1200, 600],
  ]);
});

test('a duration that is not a whole number of frames is rounded to frames', () => {
  const e = episode();
  e.chapters[0].duration = 20.01;

  const timeline = compile(e);

  assert.equal(timeline.chapters[0].frames, 600);
  assert.equal(timeline.totalFrames, 1800);
});

test('the chapter playing at a time, and the time since it started', () => {
  const timeline = compile(episode());

  assert.deepEqual([chapterAt(timeline, 0).chapter.id, chapterAt(timeline, 0).localSeconds], ['one', 0]);
  assert.deepEqual([chapterAt(timeline, 25).chapter.id, chapterAt(timeline, 25).localSeconds], ['two', 5]);
  assert.equal(chapterAt(timeline, 999).chapter.id, 'three');
});
