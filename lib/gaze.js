// Where the camera looks, and with which lens. The camera always sits on a sphere around the body (camera.js) and looks at
// its centre; this file adds two things on top of that, both off by default (so the Moon episode is unchanged):
//   - a long-range lens: far away a telephoto frames the body at a readable size, and widens as the ship closes in;
//   - looks: short excursions where the lens widens and the camera turns aside (towards Jupiter, towards an asteroid)
//     before turning back to face the body.

import { FOV_DEG } from './projection.js';

const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);

export const DEFAULT_TURN_SECONDS = 3;
export const DEFAULT_HOLD_SECONDS = 4;
export const LONG_RANGE_NEAR = 0.0001; // near plane (body radii) when something passes close to the ship: about 340 m at Mars

/** How much of the picture height the body's disc covers (diameter / height) with a lens of `fovDeg`. */
export const discFraction = (altitudeKm, radiusKm, fovDeg) => Math.tan(Math.asin(radiusKm / (radiusKm + altitudeKm))) / Math.tan(rad(fovDeg) / 2);

/**
 * The vertical field of view at an altitude. `lens` = { startDiscFraction, wideBelowKm }: at the start altitude the disc covers
 * `startDiscFraction` of the height; the disc then grows steadily (equal steps in "how many times closer") until `wideBelowKm`,
 * where the lens reaches the wide one and the natural view takes over. No lens: always the wide lens.
 */
export function lensFovDeg(altitudeKm, radiusKm, lens, startAltitudeKm) {
  if (!lens || altitudeKm <= lens.wideBelowKm) {
    return FOV_DEG;
  }

  const first = lens.startDiscFraction;
  const last = discFraction(lens.wideBelowKm, radiusKm, FOV_DEG);
  const s = clamp01(Math.log(startAltitudeKm / altitudeKm) / Math.log(startAltitudeKm / lens.wideBelowKm));
  const fraction = first * (last / first) ** s;
  const fov = deg(2 * Math.atan(Math.tan(Math.asin(radiusKm / (radiusKm + altitudeKm))) / fraction));

  return Math.min(FOV_DEG, fov);
}

/** Seconds a look lasts: out, held, back. */
export const lookSeconds = (look) => 2 * (look.turn ?? DEFAULT_TURN_SECONDS) + (look.hold ?? DEFAULT_HOLD_SECONDS);

/** 0 = facing the body, 1 = fully turned aside; rises over `turn` seconds, holds, and falls over `turn` seconds. */
export function lookEnvelope(look, t) {
  const turn = look.turn ?? DEFAULT_TURN_SECONDS;
  const hold = look.hold ?? DEFAULT_HOLD_SECONDS;
  const u = t - look.at;

  if (u <= 0 || u >= 2 * turn + hold) {
    return 0;
  }

  if (u < turn) {
    return u / turn;
  }

  return u < turn + hold ? 1 : 1 - (u - turn - hold) / turn;
}

const IDLE = { yawDeg: 0, pitchDeg: 0, fovDeg: null, widen: 0, swing: 0, look: null };

/**
 * The turn of the camera away from the body at local time t, in the ship's frame (yaw to the right, pitch up), the lens the look
 * wants and how far the lens has widened towards it (`widen`, 0 to 1). The lens widens first and the camera swings after, so the
 * body is not lost in a blur; coming back it is the other way round.
 * @param {{looks?: object[]}} chapter
 * @param {number} t
 * @param {{track?: (id: string, t: number) => {yawDeg: number, pitchDeg: number}|null}} [options] where a tracked object is
 */
export function gazeAt(chapter, t, { track } = {}) {
  for (const look of chapter.looks ?? []) {
    const p = lookEnvelope(look, t);

    if (p <= 0) {
      continue;
    }

    const widen = smooth(clamp01(p / 0.5));
    const swing = smooth(clamp01((p - 0.25) / 0.75));
    const aim = look.track ? track?.(look.track, t) ?? { yawDeg: 0, pitchDeg: 0 } : { yawDeg: look.yawDeg ?? 0, pitchDeg: look.pitchDeg ?? 0 };

    return { yawDeg: aim.yawDeg * swing + 0, pitchDeg: aim.pitchDeg * swing + 0, fovDeg: look.fovDeg ?? null, widen, swing, look };
  }

  return { ...IDLE };
}

/** Near plane in body radii: a body far away may start far from the lens, a passing asteroid needs a tiny one. */
export const nearPlane = (state, radiusKm, closeObject) => (closeObject ? LONG_RANGE_NEAR : Math.max(0.00005, (state.altitudeKm / radiusKm) * 0.2));

/** Far plane in body radii: 100 as before, further when the ship is far enough for the body to lie beyond it. */
export const planeFar = (state, radiusKm) => Math.max(100, ((radiusKm + state.altitudeKm) / radiusKm) * 1.5 + 10);
