// Where a point of the Moon's surface lands on the screen, for the camera of camera.js (it looks at the centre of the Moon).

import { scenePosition, toCartesian } from './camera.js';

export const FOV_DEG = 50; // vertical field of view of the 3D camera

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(...a);

  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * @param {{lonDeg: number, latDeg: number, radiusKm?: number}} point a spot on the surface (radiusKm: how big it is)
 * @param {{altitudeKm: number, lonDeg: number, latDeg: number}} state the camera
 * @returns {{visible: boolean, x: number, y: number, radiusPx: number}} visible = on the hemisphere facing the camera and in front of it
 */
export function projectSurfacePoint(point, state, { bodyRadiusKm, fovDeg = FOV_DEG, width, height }) {
  const eye = scenePosition(state, bodyRadiusKm);
  const surface = toCartesian(1, point.lonDeg, point.latDeg);
  const forward = norm([-eye[0], -eye[1], -eye[2]]);
  let right = cross(forward, [0, 1, 0]);

  if (Math.hypot(...right) < 1e-6) {
    right = cross(forward, [0, 0, 1]); // looking straight down a pole
  }

  right = norm(right);
  const up = cross(right, forward);
  const toPoint = sub(surface, eye);
  const depth = dot(toPoint, forward);
  const focal = height / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const facing = dot(surface, eye) > 1; // the horizon: the point must be on the camera's side of the sphere

  return {
    visible: facing && depth > 0,
    x: width / 2 + (dot(toPoint, right) / depth) * focal,
    y: height / 2 - (dot(toPoint, up) / depth) * focal,
    radiusPx: ((point.radiusKm ?? 0) / bodyRadiusKm / depth) * focal,
  };
}
