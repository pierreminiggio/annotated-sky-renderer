import React, { useMemo } from 'react';
import * as THREE from 'three';
import { asteroidRadiusKm, asteroidShade, asteroidShape } from '../lib/asteroid.js';
import { useShapeGeometry } from './shapes.js';

/**
 * The asteroid: a lumpy elongated body built from the seeded shape of lib/asteroid.js (a stylised model, to the published size).
 * `position` is in body radii (the scene's unit), the mesh is in kilometres scaled by `kmToScene`. It tumbles slowly end over end.
 */
export const Asteroid = ({ id, sizeKm, position, kmToScene, seconds, spin = 0.45, brightness = 1, shape = null, fitKm = null, relief = false }) => {
  const real = useShapeGeometry(shape, fitKm, relief); // the real shape model (spacecraft data) when the episode has one, else the stylised stand-in
  const procedural = useMemo(() => {
    if (shape) {
      return null;
    }

    const form = asteroidShape(id, sizeKm);
    const g = new THREE.SphereGeometry(1, 192, 96);
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const dir = new THREE.Vector3();

    for (let i = 0; i < p.count; i++) {
      dir.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const r = asteroidRadiusKm(form, [dir.x, dir.y, dir.z]);
      p.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
      const shade = 0.2 + 0.8 * asteroidShade(form, [dir.x, dir.y, dir.z]);
      colors.set([(0.3 * shade + 0.04) * brightness, (0.26 * shade + 0.03) * brightness, (0.22 * shade + 0.025) * brightness], i * 3);
    }

    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();

    return g;
  }, [id, sizeKm[0], sizeKm[1], sizeKm[2], brightness, shape]);
  const geometry = real ?? procedural;
  const turn = useMemo(() => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.1, 0.3, 1).normalize(), seconds * spin), [seconds, spin]);
  const tilt = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.5, 0.2)), []);
  const quaternion = useMemo(() => turn.clone().multiply(tilt), [turn, tilt]);

  if (!geometry) {
    return null; // the real shape is still loading (the render waits for it)
  }

  return (
    <mesh geometry={geometry} position={position} scale={kmToScene} quaternion={quaternion}>
      <meshStandardMaterial {...(real ? { vertexColors: relief, color: relief ? new THREE.Color(0.15 * brightness, 0.135 * brightness, 0.12 * brightness) : new THREE.Color(0.2 * brightness, 0.175 * brightness, 0.15 * brightness) } : { vertexColors: true })} roughness={1} metalness={0} />
    </mesh>
  );
};
