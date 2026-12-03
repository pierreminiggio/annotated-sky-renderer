// The shape of the asteroid the ship passes: a seeded, lumpy, elongated body with a waist and a few craters, scaled to a
// published size (Eros: 34.4 x 11.2 x 11.2 km). It is a stylised stand-in, not a model built from spacecraft data.
// Directions are in the body's own axes: x is along its length.

import { hashSeed, mulberry32 } from './prng.js';

const norm = (v) => {
  const l = Math.hypot(...v);

  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/**
 * @param {string} seed
 * @param {[number, number, number]} sizeKm full length, width and height
 * @param {{lumps?: number, craters?: number, waist?: number}} [options] counts and amount; 0 switches a feature off
 */
export function asteroidShape(seed, sizeKm, { lumps = 7, craters = 9, waist = 0.2 } = {}) {
  const random = mulberry32(hashSeed(`asteroid:${seed}`));
  const randomDir = () => norm([random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]);

  return {
    axes: sizeKm.map((s) => s / 2),
    waist,
    lumps: Array.from({ length: lumps }, () => ({ dir: randomDir(), frequency: 1.5 + random() * 3.5, phase: random() * 2 * Math.PI, amplitude: 0.035 + random() * 0.035 })),
    craters: Array.from({ length: craters }, () => ({ dir: randomDir(), angular: 0.16 + random() * 0.3, depth: 0.05 + random() * 0.1 })),
  };
}

/** Distance from the centre to the surface (km) along a unit direction. */
export function asteroidRadiusKm(shape, dir) {
  const [a, b, c] = shape.axes;
  let r = 1 / Math.sqrt((dir[0] / a) ** 2 + (dir[1] / b) ** 2 + (dir[2] / c) ** 2);
  r *= 1 - shape.waist * Math.exp(-((dir[0] / 0.25) ** 2)) * (1 - Math.abs(dir[0])); // a saddle across the middle

  let bumps = 0;

  for (const lump of shape.lumps) {
    bumps += lump.amplitude * Math.sin(lump.frequency * Math.PI * dot(dir, lump.dir) + lump.phase);
  }

  let dents = 0;

  for (const crater of shape.craters) {
    const angle = Math.acos(Math.min(1, Math.max(-1, dot(dir, crater.dir))));
    const inside = clamp01(1 - angle / crater.angular);

    dents += crater.depth * smooth(inside) - 0.35 * crater.depth * smooth(clamp01(1 - Math.abs(angle - crater.angular * 1.05) / (crater.angular * 0.25))); // a bowl with a low rim
  }

  return r * (1 + bumps - dents);
}

/** Brightness of the surface (0 dark, 1 bright): bright blotches, dark crater floors. */
export function asteroidShade(shape, dir) {
  let shade = 0.55;

  for (const lump of shape.lumps) {
    shade += 0.5 * lump.amplitude * Math.sin(lump.frequency * 2.3 * Math.PI * dot(dir, lump.dir) + lump.phase * 2) * 4;
  }

  for (const crater of shape.craters) {
    const angle = Math.acos(Math.min(1, Math.max(-1, dot(dir, crater.dir))));
    shade -= 0.3 * smooth(clamp01(1 - angle / crater.angular));
    shade += 0.12 * smooth(clamp01(1 - Math.abs(angle - crater.angular * 1.05) / (crater.angular * 0.25)));
  }

  return clamp01(shade);
}
