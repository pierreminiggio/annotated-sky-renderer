import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { FOV_DEG } from '../lib/projection.js';
import { useMoonTextures } from './textures.js';

// Places the camera at every frame (the canvas only reads its camera props when it is created).
export function Rig({ position, lookAt, near, far = 100, fov = FOV_DEG, viewOffset = null }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  camera.position.set(...position);
  camera.up.set(0, 1, 0);
  camera.near = near;
  camera.far = far;
  camera.fov = fov;
  camera.lookAt(...lookAt);

  if (viewOffset) {
    // moves the body off the centre of the picture (thumbnails): the camera shows a window of a bigger, shifted picture
    camera.setViewOffset(size.width, size.height, viewOffset.x, viewOffset.y, size.width, size.height);
  } else {
    camera.clearViewOffset();
  }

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
      {quality.bump && maps.bump ? (
        <meshStandardMaterial map={maps.color} bumpMap={maps.bump} bumpScale={bumpScale} roughness={1} metalness={0} />
      ) : (
        <meshStandardMaterial map={maps.color} roughness={1} metalness={0} />
      )}
    </mesh>
  );
}

/**
 * The body and its Sun. Radius 1; the camera is placed by the parent. `ambient` lights the night side (the infrared imager raises it).
 * A journey passes the lens (`fovDeg`), the depth range, the Sun's direction and `children` (stars, an asteroid).
 */
export const Moon = ({ textures, quality, cameraPosition, lookAt, near, far = 100, fovDeg = FOV_DEG, sun = [6, 1.5, 4], ambient, viewOffset = null, children }) => {
  const { width, height } = useVideoConfig();

  return (
    <ThreeCanvas width={width} height={height} camera={{ position: cameraPosition, fov: fovDeg, near, far }} gl={{ antialias: quality.antialias }}>
      <Rig position={cameraPosition} lookAt={lookAt} near={near} far={far} fov={fovDeg} viewOffset={viewOffset} />
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={ambient} />
      <directionalLight position={sun} intensity={3.2} />
      {children}
      <MoonMesh textures={textures} quality={quality} bumpScale={0.012} />
    </ThreeCanvas>
  );
};
