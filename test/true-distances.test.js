import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

// The true-distance rule (owner feedback on the asteroid belt episode): worlds are drawn at their true size and distance, and what is
// adjusted to fit the running time is the speed of the ship, never a size. `enlarge` (drawing a far body nearer than it is) is kept only
// by the episodes that were made before the rule; a new episode must not use it. Remove an episode from this list when it is reworked.
const BEFORE_THE_RULE = ['mars'];

const episodes = fs.readdirSync('episodes').filter((slug) => fs.existsSync(path.join('episodes', slug, 'episode.json')));

test('a new episode keeps true sizes and distances: no `enlarge` anywhere (see "True sizes and distances" in AGENTS.md)', () => {
  assert.ok(episodes.length > 0);

  for (const slug of episodes.filter((s) => !BEFORE_THE_RULE.includes(s))) {
    const text = fs.readFileSync(path.join('episodes', slug, 'episode.json'), 'utf8');
    assert.equal(/"enlarge"/.test(text), false, `${slug}: uses "enlarge". Keep the true size and distance: a far world is a point of light (lib/dots.js) and the ship's speed is what fits the time.`);
  }
});

test('the episodes listed as made before the rule exist (so the list does not rot)', () => {
  for (const slug of BEFORE_THE_RULE) {
    assert.ok(episodes.includes(slug), `${slug} is listed as made before the true-distance rule but has no episode.json`);
  }
});
