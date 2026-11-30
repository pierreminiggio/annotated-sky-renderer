// The Moon maps (NASA CGI Moon Kit) are centred on longitude 0. three.js puts the middle of a texture on the +x axis
// of a sphere, while this project looks at longitude 0 along +z (see camera.js): the mesh is turned to match.

export const MESH_ROTATION_Y = -Math.PI / 2;

/** Where three.js's SphereGeometry puts the texture point (u, v), before any rotation. */
export function sphereVertex(u, v) {
  const phi = u * 2 * Math.PI;
  const theta = (1 - v) * Math.PI;

  return [-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)];
}

/** The scene direction of a map point, once the mesh is turned by MESH_ROTATION_Y (rotation about y). */
export function mapDirection(lonDeg, latDeg) {
  const u = 0.5 + lonDeg / 360; // maps run from -180 (left) to +180 (right)
  const v = 0.5 + latDeg / 180;
  const [x, y, z] = sphereVertex(u, v);
  const a = MESH_ROTATION_Y;

  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}
