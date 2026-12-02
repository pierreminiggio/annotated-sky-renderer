// The little Earth of the GPS has no photo map: continents and clouds are drawn from a seed (so every render is identical).
// This file only decides where the blobs go; remotion/textures.js paints them on a canvas.

import { hashSeed, mulberry32 } from './prng.js';

/**
 * Blobs on an equirectangular map, all in 0..1: `u` across (longitude), `v` down (0 = north pole), `rx`/`ry` the radii,
 * `tone` 0..1 (picks a shade). Land comes in clusters (continents); it stays away from the poles, which are ice caps.
 * @returns {{kind: 'land'|'cloud', u: number, v: number, rx: number, ry: number, tone: number}[]}
 */
export function earthFeatures(seed = 'earth', { continents = 7, blobsPerContinent = 6, clouds = 24 } = {}) {
  const random = mulberry32(hashSeed(seed));
  const features = [];
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  for (let c = 0; c < continents; c++) {
    const cu = random();
    const cv = 0.22 + random() * 0.56;
    const size = 0.05 + random() * 0.07;

    for (let b = 0; b < blobsPerContinent; b++) {
      const rx = size * (0.5 + random() * 0.7);
      const ry = Math.min(0.1, rx * (0.5 + random() * 0.5));
      features.push({
        kind: 'land',
        u: (((cu + (random() - 0.5) * size * 2.4) % 1) + 1) % 1,
        v: clamp(cv + (random() - 0.5) * size * 2, 0.09 + ry / 2, 0.91 - ry / 2),
        rx,
        ry,
        tone: random(),
      });
    }
  }

  for (let i = 0; i < clouds; i++) {
    features.push({ kind: 'cloud', u: random(), v: 0.1 + random() * 0.8, rx: 0.03 + random() * 0.07, ry: 0.008 + random() * 0.015, tone: random() });
  }

  return features;
}
