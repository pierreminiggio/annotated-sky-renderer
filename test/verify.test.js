import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameCountArgs, frameProblems, parseFrameCount } from '../lib/verify.js';

test('the frame count is read from ffprobe output', () => {
  assert.equal(parseFrameCount('450\n'), 450);
  assert.equal(parseFrameCount(' 9300 '), 9300);
  assert.throws(() => parseFrameCount('N/A'), /Cannot read a frame count/);
  assert.throws(() => parseFrameCount(''), /Cannot read/);
  assert.ok(frameCountArgs('x.mp4').includes('x.mp4'));
});

test('every wrong segment is reported', () => {
  assert.deepEqual(frameProblems([450, 450, 300], [450, 450, 300]), []);
  assert.deepEqual(frameProblems([450, 450, 300], [450, 449, 301]), ['segment 1: 449 frames instead of 450', 'segment 2: 301 frames instead of 300']);
});
