// Where a point lands on the screen, for the camera of camera.js: it sits on a sphere around the body and looks at its centre,
// optionally turned aside by a gaze (yaw to the right, pitch up, in the ship's frame: see gaze.js).

import { scenePosition, toCartesian } from './camera.js';
import { surfaceNormal, surfacePoint } from './bodies.js';

export const FOV_DEG = 50; // vertical field of view of the wide lens
export const PORTRAIT_FOV_DEG = 65; // the same lens in a portrait picture (Shorts): a taller frame is 56% as wide, so it needs a wider view

/** The vertical field of view of a picture of this size. The lens never changes inside an episode. */
export const fovFor = (width, height) => (height > width ? PORTRAIT_FOV_DEG : FOV_DEG);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(...a);

  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Unit "right" for a viewing direction, with y up; looking straight down a pole it falls back to z. */
function rightOf(forward) {
  let right = cross(forward, [0, 1, 0]);

  if (Math.hypot(...right) < 1e-6) {
    right = cross(forward, [0, 0, 1]);
  }

  return norm(right);
}

/**
 * The camera: its position `eye` (body radii), the direction it looks (`forward`, which is the ship's own forward turned by the
 * gaze), `right` and `up`, and the `ship` frame (before the gaze) used to place things relative to the ship.
 * @param {{altitudeKm: number, lonDeg: number, latDeg: number}} state
 * @param {{yawDeg?: number, pitchDeg?: number}} [gaze]
 */
export function cameraBasis(state, bodyRadiusKm, gaze = {}) {
  const eye = scenePosition(state, bodyRadiusKm);
  const shipForward = norm([-eye[0], -eye[1], -eye[2]]);
  const shipRight = rightOf(shipForward);
  const shipUp = cross(shipRight, shipForward);
  const yaw = ((gaze.yawDeg ?? 0) * Math.PI) / 180;
  const pitch = ((gaze.pitchDeg ?? 0) * Math.PI) / 180;
  let forward = shipForward;

  if (yaw !== 0 || pitch !== 0) {
    forward = norm(add(add(scale(shipForward, Math.cos(yaw) * Math.cos(pitch)), scale(shipRight, Math.sin(yaw) * Math.cos(pitch))), scale(shipUp, Math.sin(pitch))));
  }

  const right = rightOf(forward);
  const up = cross(right, forward);

  return { eye, forward, right, up, ship: { forward: shipForward, right: shipRight, up: shipUp } };
}

const focalOf = (height, fovDeg) => height / 2 / Math.tan((fovDeg * Math.PI) / 360);

/**
 * A point of the scene (body radii) on the screen. `center` (optional) is where the camera's axis lands, the middle of the picture by default. `radiusKm` (optional) is the size of the thing, returned in pixels.
 * @returns {{visible: boolean, x: number, y: number, radiusPx: number, depth: number}} visible = in front of the camera
 */
export function projectPoint(point, basis, { bodyRadiusKm, fovDeg = FOV_DEG, width, height, center, radiusKm = 0 }) {
  const toPoint = sub(point, basis.eye);
  const depth = dot(toPoint, basis.forward);
  const focal = focalOf(height, fovDeg);

  return {
    visible: depth > 0,
    x: (center?.x ?? width / 2) + (dot(toPoint, basis.right) / depth) * focal,
    y: (center?.y ?? height / 2) - (dot(toPoint, basis.up) / depth) * focal,
    radiusPx: (radiusKm / bodyRadiusKm / depth) * focal,
    depth,
  };
}

/** A direction at infinity (a star, a planet seen as a point) on the screen. */
export function projectDirection(direction, basis, { fovDeg = FOV_DEG, width, height, center }) {
  const depth = dot(direction, basis.forward);
  const focal = focalOf(height, fovDeg);

  return {
    visible: depth > 0,
    x: (center?.x ?? width / 2) + (dot(direction, basis.right) / depth) * focal,
    y: (center?.y ?? height / 2) - (dot(direction, basis.up) / depth) * focal,
    depth,
  };
}

/**
 * @param {{lonDeg: number, latDeg: number, radiusKm?: number}} point a spot on the surface (radiusKm: how big it is)
 * @param {{altitudeKm: number, lonDeg: number, latDeg: number}} state the camera
 * @returns {{visible: boolean, x: number, y: number, radiusPx: number}} visible = on the hemisphere facing the camera and in front of it
 */
export function projectSurfacePoint(point, state, { bodyRadiusKm, fovDeg = FOV_DEG, width, height, center, gaze, axes = null }) {
  const basis = cameraBasis(state, bodyRadiusKm, gaze);
  const surface = surfacePoint(toCartesian(1, point.lonDeg, point.latDeg), axes); // an ellipsoid (a flattened asteroid) is not a unit sphere
  const shown = projectPoint(surface, basis, { bodyRadiusKm, fovDeg, width, height, center, radiusKm: point.radiusKm ?? 0 });
  const normal = surfaceNormal(surface, axes);
  const facing = normal[0] * (basis.eye[0] - surface[0]) + normal[1] * (basis.eye[1] - surface[1]) + normal[2] * (basis.eye[2] - surface[2]) > 0; // the horizon: the point must be on the camera's side of the body

  return { visible: facing && shown.visible, x: shown.x, y: shown.y, radiusPx: shown.radiusPx };
}
