// What lives in the sky around the ship besides the body: planets seen as points at infinity (Jupiter) and an asteroid that
// passes the ship. Places are given in the ship's frame: x to the right, y up, z towards the body (kilometres).

import { toCartesian } from './camera.js';

/** The direction (unit vector, scene axes) of an object at infinity given as a longitude and latitude. */
export const skyDirection = (object) => toCartesian(1, object.lonDeg, object.latDeg);

/** Position of an asteroid in the ship frame at local time t: it passes at `closestKm` on one side and falls behind the ship. */
export function flybyPosition(flyby, t) {
  const side = flyby.side === 'right' ? 1 : -1;

  return [side * flyby.closestKm, flyby.heightKm ?? 0, -(t - flyby.closestAt) * flyby.speedKmS + 0]; // + 0: no negative zero
}

export const flybyDistanceKm = (flyby, t) => Math.hypot(...flybyPosition(flyby, t));

/** The yaw (to the right) and pitch (up), in degrees, that point the camera at a position of the ship frame. */
export function trackAngles([x, y, z]) {
  return { yawDeg: (Math.atan2(x, z) * 180) / Math.PI, pitchDeg: (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI };
}

/** A position of the ship frame (km) as a point of the scene (body radii): the camera plus the offset along its axes. */
export function shipToScene(basis, [x, y, z], bodyRadiusKm = 1) {
  const { right, up, forward } = basis.ship;

  return [0, 1, 2].map((i) => basis.eye[i] + (right[i] * x + up[i] * y + forward[i] * z) / bodyRadiusKm);
}

/** For `gazeAt`: where each asteroid of a chapter is, as the angles to point the camera at. */
export const trackerFor = (chapter) => (id, t) => {
  const flyby = (chapter.flybys ?? []).find((f) => f.id === id);

  return flyby ? trackAngles(flybyPosition(flyby, t)) : null;
};

/** The longitude and latitude (degrees) of a direction: the inverse of skyDirection (used to place a sky object from a view). */
export function directionLonLat(dir) {
  const [x, y, z] = dir.map((c) => c / Math.hypot(...dir));

  return { lonDeg: (Math.atan2(x, z) * 180) / Math.PI, latDeg: (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI };
}
