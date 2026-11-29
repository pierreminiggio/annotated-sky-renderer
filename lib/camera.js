// The camera of an episode: it flies around a body (the Moon) described by spherical coordinates.
// Altitude is interpolated in log space, so the approach feels steady (equal steps in "how many times closer").

export const EASES = {
  linear: (x) => x,
  inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  outCubic: (x) => 1 - Math.pow(1 - x, 3),
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/**
 * The camera state at a time inside a chapter.
 * @param {{camera: {from: object, to: object, ease?: string}, duration: number}} chapter
 * @param {number} localSeconds seconds since the chapter started (clamped to the chapter)
 * @returns {{altitudeKm: number, lonDeg: number, latDeg: number}}
 */
export function cameraInChapter(chapter, localSeconds) {
  const { from, to, ease = 'inOutSine' } = chapter.camera;
  const easing = EASES[ease];

  if (!easing) {
    throw new Error(`Unknown ease "${ease}"`);
  }

  const e = easing(clamp01(localSeconds / chapter.duration));

  return {
    altitudeKm: Math.exp(Math.log(from.altitudeKm) + (Math.log(to.altitudeKm) - Math.log(from.altitudeKm)) * e),
    lonDeg: from.lonDeg + (to.lonDeg - from.lonDeg) * e,
    latDeg: from.latDeg + (to.latDeg - from.latDeg) * e,
  };
}

/**
 * Moon-centred position of the camera: y is up, longitude 0 faces +z, longitude grows towards +x.
 * @returns {[number, number, number]} in the unit of the radius given (kilometres by default)
 */
export function toCartesian(distanceFromCentre, lonDeg, latDeg) {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;

  return [
    distanceFromCentre * Math.cos(lat) * Math.sin(lon),
    distanceFromCentre * Math.sin(lat),
    distanceFromCentre * Math.cos(lat) * Math.cos(lon),
  ];
}

/**
 * Camera position in "Moon radii" (the Moon has radius 1 in the 3D scene).
 * @returns {[number, number, number]}
 */
export function scenePosition(state, radiusKm) {
  return toCartesian((radiusKm + state.altitudeKm) / radiusKm, state.lonDeg, state.latDeg);
}
