import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import * as THREE from 'three';
import { toCartesian } from '../lib/camera.js';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { Rig } from './Moon.jsx';
import { useMoonTextures } from './textures.js';

// How the Moon is lit and tinted for each epoch the time lens can show.
const EPOCH_LOOK = {
  // The dark plains glow like fresh lava on a dimmed crust.
  lava: { ambient: 0.4, tint: '#8a8a8a', emissive: '#ff5a10', intensity: 2.4, useMask: true },
  archive: { ambient: 1.1, tint: '#ffffff', emissive: null, intensity: 0, useMask: false },
  // A hot, glowing surface: the plains the hottest, the highlands a cooler red.
  molten: { ambient: 0.4, tint: '#4a2a1a', emissive: '#ff8a20', intensity: 2.2, useMask: false, useHeat: true },
};

const SunlessSky = () => <color attach="background" args={['#020403']} />;

/** A small, separate view of the Moon for the time lens (it does not have to match the main picture: it is a past state). */
export const LensMoon = ({ textures, anisotropy, epoch, lonDeg, latDeg, local, size }) => {
  const look = EPOCH_LOOK[epoch];
  const maps = useMoonTextures(textures, anisotropy, { bump: false, mask: look.useMask, heat: look.useHeat === true });
  const sphere = useMemo(() => new THREE.SphereGeometry(1, 96, 48), []);
  const pulse = 1 + 0.25 * Math.sin(local * 3);

  if (!maps) {
    return null;
  }

  const emissiveMap = look.useMask ? maps.mask : look.useHeat ? maps.heat : null;

  return (
    <ThreeCanvas width={size} height={size} camera={{ position: toCartesian(3.7, lonDeg + 4 * local, latDeg), fov: 36, near: 0.1, far: 50 }}>
      <Rig position={toCartesian(3.7, lonDeg + 4 * local, latDeg)} lookAt={[0, 0, 0]} near={0.1} />
      <SunlessSky />
      <ambientLight intensity={look.ambient} />
      <directionalLight position={[6, 1.5, 4]} intensity={2.4} />
      <mesh geometry={sphere} rotation={[0, MESH_ROTATION_Y, 0]}>
        <meshStandardMaterial
          map={maps.color}
          color={look.tint}
          roughness={1}
          metalness={0}
          emissive={look.emissive ?? '#000000'}
          emissiveMap={emissiveMap}
          emissiveIntensity={look.intensity * pulse}
        />
      </mesh>
    </ThreeCanvas>
  );
};
