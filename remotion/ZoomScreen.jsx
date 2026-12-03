import React from 'react';
import { ThreeCanvas } from '@remotion/three';
import { Asteroid } from './Asteroid.jsx';
import { FONT, PALETTE } from '../lib/layout.js';

const GREEN = PALETTE.text.primary;
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const BACKGROUND = '#030b07';

/** A planet with bands, a red spot and its big moons in a line, drawn for the zoom screen (stylised, not an image of Jupiter). */
const JupiterZoom = ({ w, h, seconds }) => {
  const r = w * 0.2;
  const cx = w / 2;
  const cy = h / 2;
  const bands = [
    ['#e9d2b0', -0.95, 0.12], ['#b98a5e', -0.8, 0.1], ['#e6cfa9', -0.62, 0.14], ['#a8704a', -0.42, 0.09], ['#ecdcbc', -0.28, 0.12],
    ['#c79a6c', -0.1, 0.1], ['#efe0c0', 0.04, 0.14], ['#b3825a', 0.24, 0.1], ['#e8d3ae', 0.4, 0.13], ['#a9744d', 0.6, 0.1], ['#e5cfaa', 0.74, 0.12], ['#b88b62', 0.9, 0.1],
  ];
  const moons = [[-2.25, 0.015, 4.6], [-1.5, -0.01, 4], [1.7, 0.01, 4.8], [2.3, -0.02, 4.2]]; // x in radii, y in radii, dot radius (pixels)

  return (
    <svg width={w} height={h}>
      <defs>
        <clipPath id="jup-disc"><circle cx={cx} cy={cy} r={r} /></clipPath>
        <radialGradient id="jup-limb" cx="0.4" cy="0.45" r="0.65">
          <stop offset="0" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.62" />
        </radialGradient>
        <filter id="jup-blur"><feGaussianBlur stdDeviation={r * 0.018} /></filter>
      </defs>
      <circle cx={cx} cy={cy} r={r} fill="#d8b98f" />
      <g clipPath="url(#jup-disc)" filter="url(#jup-blur)">
        {bands.map(([color, y, thickness], i) => (
          <rect key={i} x={cx - r} y={cy + y * r - (thickness * r) / 2} width={2 * r} height={thickness * r} fill={color} />
        ))}
        <ellipse cx={cx + r * 0.32} cy={cy + r * 0.34} rx={r * 0.2} ry={r * 0.11} fill="#b5523a" opacity="0.9" />
      </g>
      <circle cx={cx} cy={cy} r={r} fill="url(#jup-limb)" />
      {moons.map(([x, y, dot], i) => (
        <circle key={i} cx={cx + x * r + Math.sin(seconds * 0.35 + i * 1.7) * r * 0.05} cy={cy + y * r} r={dot} fill="#f1ede4" />
      ))}
    </svg>
  );
};

/** A moon (a small rock) tumbling, lit from the same side as the main picture. */
const RockZoom = ({ moon, w, h, seconds, light, quality }) => {
  const longest = Math.max(...moon.sizeKm);

  return (
    <ThreeCanvas width={w} height={h} camera={{ position: [0, 0, 3], fov: 30, near: 0.1, far: 20 }} gl={{ antialias: quality.antialias }}>
      <color attach="background" args={[BACKGROUND]} />
      <ambientLight intensity={0.16} />
      <directionalLight position={light.map((x) => x * 5)} intensity={3.2} />
      <Asteroid id={moon.id} sizeKm={moon.sizeKm} position={[0, 0, 0]} kmToScene={1.3 / longest} seconds={seconds} spin={0.5} brightness={moon.brightness ?? 0.55} />
    </ThreeCanvas>
  );
};

/**
 * The zoom screen: a HUD panel with a magnified view of something too small to see in the main picture, joined by a line to where
 * it is in that picture. The camera itself never zooms: it turns like a head, and this screen is the tool for small things.
 */
export const ZoomScreen = ({ zoom, scene, seconds, light, quality, width, height }) => {
  const { rect, alpha, from } = zoom;
  const moon = scene.moons.find((m) => m.id === zoom.object);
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
        <text x={rect.x + 14} y={rect.y + rect.header.h * 0.72} fill={GREEN} fontFamily={font} fontSize={FONT.lensKicker} letterSpacing="3">ZOOM</text>
        {length > 60 && <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={GREEN} strokeWidth="2" strokeDasharray="10 7" opacity="0.8" />}
      </svg>
      <div style={{ position: 'absolute', left: rect.picture.x, top: rect.picture.y, width: rect.picture.w, height: rect.picture.h, overflow: 'hidden' }}>
        {moon ? <RockZoom moon={moon.moon} w={rect.picture.w} h={rect.picture.h} seconds={seconds} light={light} quality={quality} /> : <JupiterZoom w={rect.picture.w} h={rect.picture.h} seconds={seconds} />}
      </div>
    </div>
  );
};
