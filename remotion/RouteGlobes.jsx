import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import * as THREE from 'three';
import { SUN_LIGHT, earthSpin, moonTurn } from '../lib/gps.js';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { earthTexture, useMoonTextures } from './textures.js';

// Orthographic camera in pixels: a sphere of radius r at pixel (x, y) of the canvas is a disc of radius r there,
// so the globes line up exactly with the SVG line and ship drawn over them.
const ORIGIN_PALETTE = { moon: 'moon', mars: 'mars', rock: 'rock', jupiter: 'jupiter', saturn: 'saturn' }; // the stand-in painting of the world the route starts from (earth has its own)
const toScene = (x, y, w, h) => [x - w / 2, h / 2 - y, 0];

/**
 * The 3D Earth (turning slowly, absent when the ship is leaving) and Moon (near side towards the Earth) at the two ends of the route: tiny on the route, and
 * growing as the view zooms onto the Moon (the layout gives their sizes), which turns to face the viewer.
 */
export const RouteGlobes = ({ width, height, strip, seconds, textures, fromTextures = null, quality, route }) => {
  const maps = useMoonTextures(textures, quality.anisotropy, { bump: false });
  const originMoon = useMoonTextures(fromTextures ?? { color: null, bump: null, palette: ORIGIN_PALETTE[route.from.kind] ?? 'moon' }, quality.anisotropy, { bump: false }); // the real map of the world the route starts from when the episode has it // a route can start at the Moon, Mars or an asteroid
  const sphere = useMemo(() => new THREE.SphereGeometry(1, 128, 64), []);
  const earth = useMemo(() => earthTexture(), []);

  if (!maps || !originMoon) {
    return null;
  }

  return (
    <ThreeCanvas orthographic width={width} height={height} camera={{ position: [0, 0, 300], zoom: 1, near: 1, far: 1000 }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.55} />
      <directionalLight position={SUN_LIGHT} intensity={2.8} />
      {strip.earth && (
        <mesh geometry={sphere} position={toScene(strip.earth.x, strip.earth.y, width, height)} scale={strip.earth.r} rotation={route.from.kind !== 'earth' ? [0, MESH_ROTATION_Y + 0.6 + earthSpin(seconds) * 0.5, 0] : [0.35, earthSpin(seconds), 0]}>
          {route.from.kind !== 'earth' ? <meshStandardMaterial map={originMoon.color} roughness={1} metalness={0} /> : <meshStandardMaterial map={earth} roughness={0.9} metalness={0} />}
        </mesh>
      )}
      <mesh geometry={sphere} position={toScene(strip.moon.x, strip.moon.y, width, height)} scale={strip.moon.r} rotation={[0, MESH_ROTATION_Y + (route.sides ? moonTurn(strip.zoom) : 0), 0]}>
        <meshStandardMaterial map={maps.color} roughness={1} metalness={0} />
      </mesh>
    </ThreeCanvas>
  );
};
