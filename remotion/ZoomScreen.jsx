import React from 'react';
import { ThreeCanvas } from '@remotion/three';
import { Asteroid } from './Asteroid.jsx';
import { PALETTE, hudLayout } from '../lib/layout.js';
import { useColorMap } from './textures.js';
import { DEFAULT_LANGUAGE } from '../lib/language.js';
import { t } from '../lib/i18n.js';

const GREEN = PALETTE.text.primary;
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const BACKGROUND = '#030b07';

/**
 * A planet as a lit, turning sphere wearing its map (or the procedural stand-in when there is no map): Jupiter, slightly flattened,
 * with its cloud bands; the Earth, tilted like the real one, with its continents and oceans.
 */
const PlanetZoom = ({ world, w, h, seconds, light, quality, file }) => {
  const map = useColorMap(file, world, quality.anisotropy);
  const earth = world === 'earth';

  return (
    <ThreeCanvas width={w} height={h} camera={{ position: [0, 0, 3], fov: 30, near: 0.1, far: 20 }} gl={{ antialias: quality.antialias }}>
      <color attach="background" args={[BACKGROUND]} />
      <ambientLight intensity={earth ? 0.12 : 0.1} />
      <directionalLight position={light.map((x) => x * 5)} intensity={3.4} />
      {map && (
        <group rotation={[0, 0, earth ? 0.41 : 0.05]} scale={earth ? [0.68, 0.68, 0.68] : [0.68, 0.68 * 0.935, 0.68]}>
          <mesh rotation={[0, earth ? 1.2 + seconds * 0.12 : 3.6 + seconds * 0.09, 0]}>
            <sphereGeometry args={[1, 128, 64]} />
            <meshStandardMaterial map={map} roughness={1} metalness={0} />
          </mesh>
        </group>
      )}
    </ThreeCanvas>
  );
};

/** A moon (a small rock) tumbling, lit from the same side as the main picture. */
const RockZoom = ({ moon, w, h, seconds, light, quality, shape }) => {
  const longest = Math.max(...moon.sizeKm);

  return (
    <ThreeCanvas width={w} height={h} camera={{ position: [0, 0, 3], fov: 30, near: 0.1, far: 20 }} gl={{ antialias: quality.antialias }}>
      <color attach="background" args={[BACKGROUND]} />
      <ambientLight intensity={0.16} />
      <directionalLight position={light.map((x) => x * 5)} intensity={3.2} />
      <Asteroid id={moon.id} sizeKm={moon.sizeKm} position={[0, 0, 0]} kmToScene={1.3 / longest} seconds={seconds} spin={0.5} brightness={moon.brightness ?? 0.55} shape={shape} />
    </ThreeCanvas>
  );
};

/**
 * The zoom screen: a HUD panel with a magnified view of something too small to see in the main picture, joined by a line to where
 * it is in that picture. The camera itself never zooms: it turns like a head, and this screen is the tool for small things.
 */
export const ZoomScreen = ({ zoom, scene, seconds, light, quality, width, height, textures, language = DEFAULT_LANGUAGE }) => {
  const { rect, alpha, from } = zoom;
  const FONT = hudLayout(width, height, 1).font;
  const moon = scene.moons.find((m) => m.id === zoom.object);
  const planet = scene.sky.find((o) => o.id === zoom.object);
  const end = { x: clamp(from.x, rect.x, rect.x + rect.w), y: clamp(from.y, rect.y, rect.y + rect.h) };
  const dx = end.x - from.x;
  const dy = end.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const start = { x: from.x + (dx / length) * 34, y: from.y + (dy / length) * 34 }; // leave the brackets clear

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: alpha }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill={PALETTE.panel} fillOpacity={0.88} />
        <rect x={rect.picture.x} y={rect.picture.y} width={rect.picture.w} height={rect.picture.h} fill={BACKGROUND} />
        <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill="none" stroke={GREEN} strokeWidth="2" />
        <text x={rect.x + 14} y={rect.y + rect.header.h * 0.72} fill={GREEN} fontFamily={font} fontSize={FONT.lensKicker} letterSpacing="3">{t(language, 'hud.zoom')}</text>
        {length > 60 && <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={GREEN} strokeWidth="2" strokeDasharray="10 7" opacity="0.8" />}
      </svg>
      <div style={{ position: 'absolute', left: rect.picture.x, top: rect.picture.y, width: rect.picture.w, height: rect.picture.h, overflow: 'hidden' }}>
        {moon ? <RockZoom moon={moon.moon} w={rect.picture.w} h={rect.picture.h} seconds={seconds} light={light} quality={quality} shape={textures?.files?.[moon.moon.model] ?? null} /> : <PlanetZoom world={planet?.world ?? 'jupiter'} w={rect.picture.w} h={rect.picture.h} seconds={seconds} light={light} quality={quality} file={textures?.files?.[planet?.texture] ?? null} />}
      </div>
    </div>
  );
};
