import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

// three.js draws every transparent material after every opaque one, whatever its renderOrder. The stars must be behind the body,
// so their material must stay in the opaque list (blending still works there with a non-normal blending): with
// `transparent: true` the stars were painted over the dark side of Mars, as if the planet were see-through.
const source = fs.readFileSync('remotion/Sky.jsx', 'utf8');

test('the stars are drawn first and never over the body: opaque list, negative render order, no depth write', () => {
  const material = source.match(/new THREE\.ShaderMaterial\(\{[^}]*\}[^)]*\)/s)?.[0] ?? '';
  assert.ok(material.length > 0, 'the star material is found');
  assert.match(material, /transparent:\s*false/, 'transparent: true would draw the stars after (over) the planet');
  assert.match(material, /depthWrite:\s*false/);
  assert.match(source, /renderOrder=\{-\d+\}/, 'drawn before everything else');
  assert.match(material, /AdditiveBlending/, 'additive blending needs a non-normal blending to stay active when not transparent');
});
