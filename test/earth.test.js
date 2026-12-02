import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earthFeatures } from '../lib/earth.js';

// The little Earth of the GPS has no photo map: its continents and clouds are drawn from a seed, so every render is identical.

test('the Earth map is the same every time for the same seed, and differs for another', () => {
  assert.deepEqual(earthFeatures('earth'), earthFeatures('earth'));
  assert.notDeepEqual(earthFeatures('earth'), earthFeatures('other'));
});

test('it has enough land and clouds to read as a planet, all inside the map', () => {
  const features = earthFeatures('earth');
  const land = features.filter((f) => f.kind === 'land');
  const clouds = features.filter((f) => f.kind === 'cloud');
  assert.ok(land.length >= 30 && clouds.length >= 15);
  assert.equal(land.length + clouds.length, features.length);

  for (const f of features) {
    assert.ok(f.u >= 0 && f.u <= 1 && f.v >= 0 && f.v <= 1 && f.rx > 0 && f.ry > 0, JSON.stringify(f));
    assert.ok(f.tone >= 0 && f.tone <= 1);
  }
});

test('land keeps away from the poles (they are ice caps), so the globe looks right from any side', () => {
  for (const f of earthFeatures('earth').filter((x) => x.kind === 'land')) {
    assert.ok(f.v - f.ry / 2 >= 0.08 && f.v + f.ry / 2 <= 0.92, `a land blob touches a pole: ${JSON.stringify(f)}`);
  }
});
