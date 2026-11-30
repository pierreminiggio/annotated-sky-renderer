import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { previewPlan } from '../lib/previews.js';
import { episode } from './fixtures.js';

test('previews become numbered stills on the right frame of the right chapter', () => {
  const e = episode();
  e.previews = [{ name: 'start', chapter: 'one', at: 0 }, { name: 'later', chapter: 'two', at: 2.5 }];
  assert.deepEqual(previewPlan(e), [
    { name: 'start', chapterIndex: 0, frame: 0, file: '01-start.png' },
    { name: 'later', chapterIndex: 1, frame: 75, file: '02-later.png' },
  ]);
  assert.deepEqual(previewPlan(episode()), []);
});

test('bad previews are explained', () => {
  const e = episode();
  e.previews = [{ name: 'Bad Name', chapter: 'one', at: 0 }, { name: 'x', chapter: 'nope', at: 0 }, { name: 'y', chapter: 'one', at: 99 }];
  const errors = validateEpisode(e).errors.join('\n');
  assert.match(errors, /previews\[0\].*name/);
  assert.match(errors, /unknown chapter "nope"/);
  assert.match(errors, /previews\[2\].*inside the chapter/);
});

test('the Moon episode previews its first frame and shows every new tool at least once', () => {
  const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
  const plan = previewPlan(moon);
  assert.equal(plan[0].name, 'first-frame');
  assert.equal(plan[0].frame, 0);
  const names = plan.map((p) => p.name).join(' ');
  assert.match(names, /targets/);
  assert.match(names, /lens-lava/);
  assert.match(names, /lens-archive/);
  assert.match(names, /infrared/);
});
