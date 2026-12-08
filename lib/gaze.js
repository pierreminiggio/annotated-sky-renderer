// Where the camera looks, and how big the body is drawn. The camera always sits on a sphere around the body (camera.js) and looks at
// its centre; this file adds two things on top of that, both off by default (so the Moon episode is unchanged):
//   - an enlargement: a body millions of km away cannot be seen with a normal lens, so the camera is *drawn* nearer than the
//     altitude says (the readout and the GPS keep the true distance), the body growing steadily as the ship closes in;
//   - looks: short excursions where the camera turns aside (towards Jupiter, an asteroid) and back, like a head turning:
//     the lens and the position do not change, so the body keeps its size and just moves in the picture.
// What is too small to see from where we are is shown on a zoom screen (overlays.js, remotion/ZoomScreen.jsx), never by zooming the camera.

import { FOV_DEG } from './projection.js';

const rad = (deg) => (deg * Math.PI) / 180;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);

export const DEFAULT_TURN_SECONDS = 3;
export const DEFAULT_HOLD_SECONDS = 4;
export const LONG_RANGE_NEAR = 0.0001; // near plane (body radii) when something passes close to the ship: about 340 m at Mars

/** How much of the picture height the body's disc covers (diameter / height) seen from `altitudeKm` with a lens of `fovDeg`. */
export const discFraction = (altitudeKm, radiusKm, fovDeg) => Math.tan(Math.asin(radiusKm / (radiusKm + altitudeKm))) / Math.tan(rad(fovDeg) / 2);

/**
 * The altitude the camera is drawn at. `enlarge` = { startDiscFraction, naturalBelowKm }: at the start altitude the disc covers
 * `startDiscFraction` of the picture height; the disc then grows steadily (equal steps in "how many times closer") until
 * `naturalBelowKm`, below which the true altitude is used (no jump). Without `enlarge` it is the true altitude.
 */
export function apparentAltitudeKm(altitudeKm, radiusKm, enlarge, startAltitudeKm) {
  if (!enlarge || altitudeKm <= enlarge.naturalBelowKm) {
    return altitudeKm;
  }

  const first = enlarge.startDiscFraction;
  const last = discFraction(enlarge.naturalBelowKm, radiusKm, FOV_DEG);
  const s = clamp01(Math.log(startAltitudeKm / altitudeKm) / Math.log(startAltitudeKm / enlarge.naturalBelowKm));
  const fraction = first * (last / first) ** s;
  const angularRadius = Math.atan(fraction * Math.tan(rad(FOV_DEG) / 2));

  return radiusKm / Math.sin(angularRadius) - radiusKm;
}

/** Seconds a look lasts: out, held, back. A look that stays (the ship turns to face where it is going) is only the turn: it never comes back. */
export const lookSeconds = (look) => (look.stay ? (look.turn ?? DEFAULT_TURN_SECONDS) : 2 * (look.turn ?? DEFAULT_TURN_SECONDS) + (look.hold ?? DEFAULT_HOLD_SECONDS));

/** 0 = facing the body, 1 = fully turned aside; rises over `turn` seconds, holds, and falls over `turn` seconds. */
export function lookEnvelope(look, t) {
  const turn = look.turn ?? DEFAULT_TURN_SECONDS;
  const hold = look.hold ?? DEFAULT_HOLD_SECONDS;
  const u = t - look.at;

  if (look.stay) {
    return u <= 0 ? 0 : Math.min(1, u / turn);
  }

  if (u <= 0 || u >= 2 * turn + hold) {
    return 0;
  }

  if (u < turn) {
    return u / turn;
  }

  return u < turn + hold ? 1 : 1 - (u - turn - hold) / turn;
}

const IDLE = { yawDeg: 0, pitchDeg: 0, swing: 0, look: null };

/**
 * The turn of the camera away from the body at local time t, in the ship's frame (yaw to the right, pitch up), eased like a head.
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

    const swing = smooth(clamp01(p));
    const aim = look.track ? track?.(look.track, t) ?? { yawDeg: 0, pitchDeg: 0 } : { yawDeg: look.yawDeg ?? 0, pitchDeg: look.pitchDeg ?? 0 };

    return { yawDeg: aim.yawDeg * swing + 0, pitchDeg: aim.pitchDeg * swing + 0, swing, look };
  }

  return { ...IDLE };
}

/** Near plane in body radii: a body far away may start far from the lens, a passing asteroid needs a tiny one. */
export const nearPlane = (state, radiusKm, closeObject) => (closeObject ? LONG_RANGE_NEAR : Math.max(0.00005, (state.altitudeKm / radiusKm) * 0.2));

/** Far plane in body radii: 100, further when the camera is far enough for the body to lie beyond it (used by the thumbnails). */
export const planeFar = (state, radiusKm) => Math.max(100, ((radiusKm + state.altitudeKm) / radiusKm) * 1.5 + 10);
