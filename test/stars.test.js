import assert from 'node:assert/strict';
import { test } from 'node:test';
import { starField } from '../lib/stars.js';

test('a star field is deterministic: same seed, same sky', () => {
  assert.deepEqual(starField('mars', 300), starField('mars', 300));
  assert.notDeepEqual(starField('mars', 300), starField('moon', 300));
});

test('stars are unit vectors spread over the whole sphere, with a size and a brightness', () => {
  const stars = starField('mars', 2000);
  assert.equal(stars.length, 2000);
  let above = 0;
  let right = 0;

  for (const s of stars) {
    assert.ok(Math.abs(Math.hypot(s.x, s.y, s.z) - 1) < 1e-9);
    assert.ok(s.brightness > 0 && s.brightness <= 1, `brightness ${s.brightness}`);
    assert.ok(s.size >= 1 && s.size <= 4, `size ${s.size}`);
    assert.equal(s.tint.length, 3);
    above += s.y > 0 ? 1 : 0;
    right += s.x > 0 ? 1 : 0;
  }

  assert.ok(above > 800 && above < 1200 && right > 800 && right < 1200, `${above} above, ${right} to the right`);
});

test('most stars are faint, a few are bright', () => {
  const stars = starField('mars', 2000);
  const bright = stars.filter((s) => s.brightness > 0.8).length;
  const faint = stars.filter((s) => s.brightness < 0.35).length;
  assert.ok(bright > 5 && bright < 200, `${bright} bright`);
  assert.ok(faint > 1000, `${faint} faint`);
});

test('no stars: an empty list', () => {
  assert.deepEqual(starField('x', 0), []);
});
