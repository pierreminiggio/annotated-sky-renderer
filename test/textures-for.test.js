import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { texturesFor } from '../scripts/_render.mjs';

test('the Saturn episode can be rendered with its real maps: the planet has no colour map, only the moons do', () => {
  const episode = JSON.parse(fs.readFileSync(new URL('../episodes/saturn/episode.json', import.meta.url), 'utf8'));
  const textures = texturesFor(episode, false, () => true);
  assert.equal(textures.color, null);
  assert.equal(textures.palette, 'saturn');
  assert.ok(textures.bodies.titan.color);
});
