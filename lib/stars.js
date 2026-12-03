// A seeded star field: directions on the unit sphere with a brightness, a size in pixels and a tint. Pure, so a render is repeatable.

import { hashSeed, mulberry32 } from './prng.js';

/**
 * Stars are uniform over the sphere; a third of them gather along a faint band (a Milky Way) for a bit of structure.
 * Brightness follows a steep curve: many faint stars, a few bright ones.
 * @returns {{x: number, y: number, z: number, brightness: number, size: number, tint: [number, number, number]}[]}
 */
export function starField(seed, count) {
  const random = mulberry32(hashSeed(`stars:${seed}`));
  const stars = [];
  const tilt = 1.05; // the band is a great circle tilted by this angle

  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let z;

    if (i % 3 === 0) {
      const lon = random() * 2 * Math.PI;
      const lat = (random() + random() + random() - 1.5) * 0.28; // about +-8 degrees, thicker in the middle
      const bx = Math.cos(lat) * Math.cos(lon);
      const by = Math.sin(lat);
      const bz = Math.cos(lat) * Math.sin(lon);
      x = bx;
      y = by * Math.cos(tilt) - bz * Math.sin(tilt);
      z = by * Math.sin(tilt) + bz * Math.cos(tilt);
    } else {
      z = random() * 2 - 1;
      const phi = random() * 2 * Math.PI;
      const ring = Math.sqrt(1 - z * z);
      x = ring * Math.cos(phi);
      y = ring * Math.sin(phi);
    }

    const brightness = Math.min(1, 0.22 + random() ** 4 * 0.78);
    const warm = random();

    stars.push({
      x,
      y,
      z,
      brightness,
      size: 1.4 + Math.round(brightness * 2.6 * 10) / 10,
      tint: warm < 0.25 ? [1, 0.86, 0.72] : warm > 0.75 ? [0.78, 0.86, 1] : [1, 1, 1],
    });
  }

  return stars;
}
