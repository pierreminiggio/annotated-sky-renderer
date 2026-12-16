import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { DEFAULT_SUN, axesOf, surfaceNormal, surfacePoint } from '../lib/bodies.js';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { FOV_DEG } from '../lib/projection.js';
import { Asteroid } from './Asteroid.jsx';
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

/** A sphere, or the ellipsoid of a flattened world (Vesta, Ceres): every vertex pushed to the surface in its direction, with the true normals. */
function bodyGeometry(quality, body) {
  const geometry = new THREE.SphereGeometry(1, quality.sphere[0], quality.sphere[1]);
  const axes = axesOf(body);

  if (!axes) {
    return geometry;
  }

  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;

  for (let i = 0; i < position.count; i++) {
    const p = surfacePoint([position.getX(i), position.getY(i), position.getZ(i)], axes);
    const n = surfaceNormal(p, axes);
    const length = Math.hypot(...n);
    position.setXYZ(i, ...p);
    normal.setXYZ(i, n[0] / length, n[1] / length, n[2] / length);
  }

  return geometry;
}

/** A world: the one the camera flies around (at the centre, radius 1) or the one that is ahead (`position`, in the radii of the scene's own body: `unitKm`). */
function MoonMesh({ textures, quality, bumpScale, body, seconds, position = [0, 0, 0], unitKm = body?.radiusKm ?? 1 }) {
  const maps = useMoonTextures(textures, quality.anisotropy, { bump: quality.bump });
  const sphere = useMemo(() => bodyGeometry(quality, body), [quality.sphere[0], quality.sphere[1], body?.radiusKm, ...(body?.axesKm ?? [])]);

  if (!maps) {
    return null;
  }

  if (textures.model || body?.stylised) {
    // a body with a real shape model (Psyche, from lightcurves and radar): the model turns slowly, there is no map to wrap
    return <Asteroid id={body.name} sizeKm={body.sizeKm} position={position} kmToScene={1 / unitKm} seconds={seconds} spin={body.spinRadPerSecond ?? 0.05} brightness={body.brightness ?? 1.1} shape={textures.model ?? null} fitKm={Math.max(...body.sizeKm)} />;
  }

  return (
    <mesh geometry={sphere} position={position} scale={(body?.radiusKm ?? unitKm) / unitKm} rotation={[0, MESH_ROTATION_Y, 0]}>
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
export const Moon = ({ textures, quality, cameraPosition, lookAt, near, far = 100, fovDeg = FOV_DEG, sun = DEFAULT_SUN, ambient, viewOffset = null, body = null, seconds = 0, ahead = null, children }) => {
  const { width, height } = useVideoConfig();

  return (
    <ThreeCanvas width={width} height={height} camera={{ position: cameraPosition, fov: fovDeg, near, far }} gl={{ antialias: quality.antialias }}>
      <Rig position={cameraPosition} lookAt={lookAt} near={near} far={far} fov={fovDeg} viewOffset={viewOffset} />
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={ambient} />
      <directionalLight position={sun} intensity={3.2} />
      {children}
      <MoonMesh textures={textures} quality={quality} bumpScale={0.012} body={body} seconds={seconds} />
      {ahead && <MoonMesh key={ahead.body.id} textures={ahead.textures} quality={quality} bumpScale={0.012} body={ahead.body} seconds={seconds} position={ahead.position} unitKm={body.radiusKm} />}
    </ThreeCanvas>
  );
};
