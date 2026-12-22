// Jets of ice grains over a world (Enceladus): where they start, how high they go and how they fade, for any moment of the video.
// A drawing aid, not a simulation: the grains rise from each vent in a narrow fan and fade with height, over and over, so the jets never stop.
import { mulberry32, hashSeed } from './prng.js';
import { toCartesian } from './camera.js';

export const JET_CYCLE_SECONDS = 3.2; // how long a grain takes to rise and fade
const FAN = 0.22; // half-angle of the fan, in radians
const MAX_SPREAD = FAN * 1.3; // how far (in radians of the surface) a grain may drift from its vent

/**
 * The particles of every jet at `seconds`.
 * @param {{sources: Array<[number, number]>, count: number, heightKm: number, radiusKm: number, seconds: number, seed?: string}} options
 *   `sources`: [longitude, latitude] of each vent; `count`: grains per vent; `heightKm`: the top of the jet above the surface.
 * @returns {{positions: Float32Array, alpha: Float32Array}} positions in body radii (the centre of the body is the origin), opacity 0 to 1
 */
export function jetParticles({ sources, count, heightKm, radiusKm, seconds, seed = 'jets' }) {
  const positions = new Float32Array(sources.length * count * 3);
  const alpha = new Float32Array(sources.length * count);
  const top = heightKm / radiusKm;

  sources.forEach(([lon, lat], s) => {
    const base = toCartesian(1, lon, lat);
    // two directions across the vent, to spread the fan
    const helper = Math.abs(base[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = normalise(cross(base, helper));
    const v = cross(base, u);
    const random = mulberry32(hashSeed(`${seed}:${s}`));

    for (let k = 0; k < count; k++) {
      const i = s * count + k;
      const offset = random();
      const turn = random() * 2 * Math.PI;
      const lean = Math.sqrt(random()) * FAN; // the angle off the vertical, more grains near the axis than at the edge
      const phase = (seconds / JET_CYCLE_SECONDS + offset) % 1;
      const height = top * Math.pow(phase, 0.65); // fast out of the vent, slower higher up
      const sideways = Math.min(MAX_SPREAD, Math.tan(lean) * height * 0.9);
      const radius = 1 + height;
      const dir = normalise(base.map((c, d) => c + sideways * (Math.cos(turn) * u[d] + Math.sin(turn) * v[d])));

      positions.set([dir[0] * radius, dir[1] * radius, dir[2] * radius], i * 3);
      alpha[i] = Math.pow(1 - phase, 1.6) * (0.55 + 0.45 * (1 - lean / FAN));
    }
  });

  return { positions, alpha };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalise = (a) => {
  const n = Math.hypot(...a);

  return a.map((c) => c / n);
};
