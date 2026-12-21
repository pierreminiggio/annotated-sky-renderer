import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hazeLevel, hazeOf } from '../lib/haze.js';

test('a chapter without a haze setting keeps the whole haze', () => {
  assert.equal(hazeLevel({}, 5), 1);
});

test('the haze lifts smoothly between `at` and `at + duration`', () => {
  const chapter = { haze: { to: 0, at: 4, duration: 4 } };
  assert.equal(hazeLevel(chapter, 3), 1);
  assert.equal(hazeLevel(chapter, 8), 0);
  assert.ok(Math.abs(hazeLevel(chapter, 6) - 0.5) < 1e-9);
  assert.ok(hazeLevel(chapter, 5) > hazeLevel(chapter, 7));
});

test('it can start lifted and come back (from 0 to 1)', () => {
  const chapter = { haze: { from: 0, to: 1, at: 0, duration: 2 } };
  assert.equal(hazeLevel(chapter, 0), 0);
  assert.equal(hazeLevel(chapter, 2), 1);
});

test('hazeOf scales the body opacity by the level, and is null without a body haze', () => {
  const body = { haze: { color: '#d9822b', opacity: 0.9 } };
  assert.equal(hazeOf({}, {}, 0), null);
  assert.equal(hazeOf(body, {}, 0).opacity, 0.9);
  assert.equal(hazeOf(body, { haze: { to: 0, at: 0, duration: 2 } }, 2).opacity, 0);
});

import { validateEpisode } from '../lib/episode.js';
import { episode } from './fixtures.js';
import { sceneAt } from '../lib/scene.js';

test('a body haze and a chapter haze are validated and reach the scene', () => {
  const e = episode();
  e.body.haze = { color: '#d9822b', opacity: 0.9 };
  e.chapters[0].haze = { to: 0, at: 1, duration: 2 };
  assert.deepEqual(validateEpisode(e).errors, []);
  assert.equal(sceneAt(e, 0, 0).haze.opacity, 0.9);
  assert.equal(sceneAt(e, 0, 3).haze.opacity, 0);

  const bad = episode();
  bad.body.haze = { color: 'orange', opacity: 2 };
  bad.chapters[0].haze = { to: 3 };
  const text = validateEpisode(bad).errors.join('\n');
  assert.match(text, /body\.haze|haze must be/);
  assert.match(text, /chapters\[0\] \(.*\)\.haze/);
});
