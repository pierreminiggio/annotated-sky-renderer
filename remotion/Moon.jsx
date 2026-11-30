import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { FOV_DEG } from '../lib/projection.js';
import { useMoonTextures } from './textures.js';

// Places the camera at every frame (the canvas only reads its camera props when it is created).
export function Rig({ position, lookAt, near }) {
  const camera = useThree((state) => state.camera);
  camera.position.set(...position);
  camera.up.set(0, 1, 0);
  camera.near = near;
  camera.far = 100;
  camera.lookAt(...lookAt);
  camera.updateProjectionMatrix();

  return null;
}

function MoonMesh({ textures, quality, bumpScale }) {
  const maps = useMoonTextures(textures, quality.anisotropy, { bump: quality.bump });
  const sphere = useMemo(() => new THREE.SphereGeometry(1, quality.sphere[0], quality.sphere[1]), [quality.sphere[0], quality.sphere[1]]);

  if (!maps) {
    return null;
  }

  return (
    <mesh geometry={sphere} rotation={[0, MESH_ROTATION_Y, 0]}>
      {quality.bump ? (
        <meshStandardMaterial map={maps.color} bumpMap={maps.bump} bumpScale={bumpScale} roughness={1} metalness={0} />
      ) : (
        <meshStandardMaterial map={maps.color} roughness={1} metalness={0} />
      )}
    </mesh>
  );
}

/** The Moon and its Sun. Radius 1; the camera is placed by the parent. `ambient` lights the night side (the infrared imager raises it). */
export const Moon = ({ textures, quality, cameraPosition, lookAt, near, ambient }) => {
  const { width, height } = useVideoConfig();

  return (
    <ThreeCanvas width={width} height={height} camera={{ position: cameraPosition, fov: FOV_DEG, near, far: 100 }} gl={{ antialias: quality.antialias }}>
      <Rig position={cameraPosition} lookAt={lookAt} near={near} />
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={ambient} />
      <directionalLight position={[6, 1.5, 4]} intensity={3.2} />
      <MoonMesh textures={textures} quality={quality} bumpScale={0.012} />
    </ThreeCanvas>
  );
};
