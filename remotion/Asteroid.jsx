import React, { useMemo } from 'react';
import * as THREE from 'three';
import { asteroidRadiusKm, asteroidShade, asteroidShape } from '../lib/asteroid.js';
import { useShapeGeometry } from './shapes.js';

/**
 * The asteroid: a lumpy elongated body built from the seeded shape of lib/asteroid.js (a stylised model, to the published size).
 * `position` is in body radii (the scene's unit), the mesh is in kilometres scaled by `kmToScene`. It tumbles slowly end over end.
 */
/**
 * Fine detail for a shape model that is coarser than the picture (Hyperion's plates are about 3 km, a pixel is about 0.3 km): a noise normal and a
 * little grain on the albedo, in object space (kilometres) so it sticks to the surface as the body turns. It is texture, not terrain: it adds no feature.
 */
function surfaceDetail(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDetailPos;\nvarying vec3 vAxisX;\nvarying vec3 vAxisY;\nvarying vec3 vAxisZ;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetailPos = position;\nvAxisX = normalMatrix[0];\nvAxisY = normalMatrix[1];\nvAxisZ = normalMatrix[2];');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
varying vec3 vDetailPos;
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec3 vAxisZ;
float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float dHeight(vec3 p) { return 0.55 * dNoise(p / 14.0) + 0.3 * dNoise(p / 5.0 + 11.0) + 0.17 * dNoise(p / 1.6 + 23.0) + 0.08 * dNoise(p / 0.55 + 41.0); }`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
  {
    vec3 p = vDetailPos;
    float e = 0.35;
    vec3 grad = vec3(dHeight(p + vec3(e,0,0)) - dHeight(p - vec3(e,0,0)), dHeight(p + vec3(0,e,0)) - dHeight(p - vec3(0,e,0)), dHeight(p + vec3(0,0,e)) - dHeight(p - vec3(0,0,e))) / (2.0 * e);
    vec3 gView = grad.x * vAxisX + grad.y * vAxisY + grad.z * vAxisZ;
    normal = normalize(normal - 2.0 * (gView - dot(gView, normal) * normal));
  }`,
    )
    .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.78 + 0.44 * dHeight(vDetailPos * 1.7 + 5.0);');
}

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
      <meshStandardMaterial onBeforeCompile={relief ? surfaceDetail : undefined} customProgramCacheKey={() => (relief ? 'surface-detail-v1' : 'plain')} {...(real ? { vertexColors: relief, color: relief ? new THREE.Color(0.15 * brightness, 0.135 * brightness, 0.12 * brightness) : new THREE.Color(0.2 * brightness, 0.175 * brightness, 0.15 * brightness) } : { vertexColors: true })} roughness={1} metalness={0} />
    </mesh>
  );
};
