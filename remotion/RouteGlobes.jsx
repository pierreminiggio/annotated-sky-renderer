import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import * as THREE from 'three';
import { NEAR_SIDE_TURN, earthSpin } from '../lib/gps.js';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { earthTexture, useMoonTextures } from './textures.js';

// Orthographic camera in pixels: a sphere of radius r at pixel (x, y) of the canvas is a disc of radius r there,
// so the globes line up exactly with the SVG line and ship drawn over them.
const toScene = (x, y, w, h) => [x - w / 2, h / 2 - y, 0];

/** The tiny 3D Earth (turning slowly) and Moon (near side towards the Earth) at the two ends of the route. */
export const RouteGlobes = ({ width, height, strip, seconds, textures, quality }) => {
  const maps = useMoonTextures(textures, quality.anisotropy, { bump: false });
  const sphere = useMemo(() => new THREE.SphereGeometry(1, 48, 24), []);
  const earth = useMemo(() => earthTexture(), []);

  if (!maps) {
    return null;
  }

  return (
    <ThreeCanvas orthographic width={width} height={height} camera={{ position: [0, 0, 300], zoom: 1, near: 1, far: 1000 }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[-150, 120, 250]} intensity={2.8} />
      <mesh geometry={sphere} position={toScene(strip.earth.x, strip.earth.y, width, height)} scale={strip.earth.r} rotation={[0.35, earthSpin(seconds), 0]}>
        <meshStandardMaterial map={earth} roughness={0.9} metalness={0} />
      </mesh>
      <mesh geometry={sphere} position={toScene(strip.moon.x, strip.moon.y, width, height)} scale={strip.moon.r} rotation={[0, MESH_ROTATION_Y + NEAR_SIDE_TURN, 0]}>
        <meshStandardMaterial map={maps.color} roughness={1} metalness={0} />
      </mesh>
    </ThreeCanvas>
  );
};
