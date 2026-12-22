import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jetParticles } from '../lib/jets.js';
import { toCartesian } from '../lib/camera.js';

const options = { sources: [[-137.56, -75.63], [74.13, -80.59]], count: 40, heightKm: 90, radiusKm: 252.1, seed: 'enceladus' };

test('jets: every particle starts on the surface at a source and rises to at most the jet height', () => {
  const sourceDirs = options.sources.map(([lon, lat]) => toCartesian(1, lon, lat));
  const maxRadius = 1 + options.heightKm / options.radiusKm + 1e-9;

  for (const seconds of [0, 0.37, 1.9, 7.2]) {
    const { positions, alpha } = jetParticles({ ...options, seconds });
    assert.equal(positions.length, options.sources.length * options.count * 3);
    assert.equal(alpha.length, options.sources.length * options.count);

    for (let i = 0; i < alpha.length; i++) {
      const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
      const r = Math.hypot(...p);
      assert.ok(r >= 1 - 1e-6 && r <= maxRadius, `radius ${r}`);
      assert.ok(alpha[i] >= 0 && alpha[i] <= 1);
      const dir = p.map((c) => c / r);
      const source = sourceDirs[Math.floor(i / options.count)];
      const angle = Math.acos(Math.min(1, dir.reduce((s, c, k) => s + c * source[k], 0)));
      assert.ok(angle < 0.5, `a particle strays ${angle} rad from its source`);
    }
  }
});

test('jets: the same time gives the same picture, a later time a different one, and they are periodic so the jet never runs out', () => {
  const a = jetParticles({ ...options, seconds: 3 });
  const b = jetParticles({ ...options, seconds: 3 });
  const c = jetParticles({ ...options, seconds: 3.4 });
  assert.deepEqual(Array.from(a.positions), Array.from(b.positions));
  assert.notDeepEqual(Array.from(a.positions), Array.from(c.positions));
  const early = jetParticles({ ...options, seconds: 0.1 }).alpha;
  const late = jetParticles({ ...options, seconds: 90.1 }).alpha;
  assert.ok(Math.abs(early.reduce((s, x) => s + x, 0) - late.reduce((s, x) => s + x, 0)) / early.length < 0.15, 'the jet is as full after a minute as at the start');
});

test('jets: a fan is brightest near the vent and fades with height, and the jet is visibly taller than a few percent of the radius', () => {
  const { positions, alpha } = jetParticles({ ...options, seconds: 5 });
  let high = 0;

  for (let i = 0; i < alpha.length; i++) {
    const r = Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    high = Math.max(high, r - 1);

    if (r - 1 > 0.8 * (options.heightKm / options.radiusKm)) {
      assert.ok(alpha[i] < 0.35, 'particles near the top of the jet are faint');
    }
  }

  assert.ok(high > 0.5 * (options.heightKm / options.radiusKm), 'some particles reach well up');
});
