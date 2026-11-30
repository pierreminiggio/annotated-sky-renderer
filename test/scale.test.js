import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outputSize } from '../lib/scale.js';

const video = { width: 1920, height: 1080 };

test('good scales give the output size', () => {
  assert.deepEqual(outputSize(video, 1), { width: 1920, height: 1080 });
  assert.deepEqual(outputSize(video, 0.75), { width: 1440, height: 810 });
  assert.deepEqual(outputSize(video, 0.5), { width: 960, height: 540 });
});

test('a scale that gives a fractional or odd size is refused with the numbers', () => {
  assert.throws(() => outputSize(video, 0.667), /width of 1280\.64px/);
  assert.throws(() => outputSize({ width: 1002, height: 1080 }, 0.5), /width of 501px/);
  assert.throws(() => outputSize(video, 0), /Invalid scale/);
  assert.throws(() => outputSize(video, Number('abc')), /Invalid scale/);
});
