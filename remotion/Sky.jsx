import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { starField } from '../lib/stars.js';

const vertex = `
  attribute float size;
  attribute vec3 tint;
  uniform float scale;
  varying vec3 vTint;
  void main() {
    vTint = tint;
    gl_PointSize = size * scale;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = `
  varying vec3 vTint;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float a = smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(vTint * a, a);
  }
`;

/**
 * The stars: points at infinity. The group follows the camera (so the stars never get closer) and is drawn first, without depth,
 * so the body always covers them. `near` and `far` keep them inside the camera's depth range.
 */
export const Stars = ({ seed, count, cameraPosition, near, far }) => {
  const dpr = useThree((state) => state.viewport.dpr);
  const radius = Math.sqrt(near * far);

  const geometry = useMemo(() => {
    const stars = starField(seed, count);
    const positions = new Float32Array(stars.length * 3);
    const sizes = new Float32Array(stars.length);
    const tints = new Float32Array(stars.length * 3);

    stars.forEach((s, i) => {
      positions.set([s.x, s.y, s.z], i * 3);
      sizes[i] = s.size;
      tints.set(s.tint.map((c) => c * (0.45 + 0.55 * s.brightness)), i * 3);
    });

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(tints, 3));

    return g;
  }, [seed, count]);

  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { scale: { value: dpr } } }), [dpr]);

  return (
    <group position={cameraPosition} scale={radius}>
      <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-10} />
    </group>
  );
};
