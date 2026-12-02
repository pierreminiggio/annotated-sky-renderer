import React from 'react';
import { footprintRects, formatCoords, gpsView, mapPoint, routeBlink, routeProgress, routeStripLayout, shipBetween, side } from '../lib/gps.js';
import { formatDistance } from '../lib/hud.js';
import { FONT, PALETTE, gpsLayout } from '../lib/layout.js';
import { trajectoryPaths } from '../lib/trajectory.js';
import { staticFile } from 'remotion';
import { RouteGlobes } from './RouteGlobes.jsx';

const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const { primary, dim } = PALETTE.text;

/** A small compass: this panel is the navigation. */
const NavIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={dim} strokeWidth="2">
    <circle cx="12" cy="12" r="10.5" />
    <path d="M12 4.5 L16 17.5 L12 14.8 L8 17.5 Z" fill={primary} stroke="none" />
  </svg>
);

// The ship, pointing along `angle` (0 = right). Unit size: it is 2 long, `size` scales it to pixels.
const Ship = ({ x, y, size, angle }) => (
  <g transform={`translate(${x} ${y}) rotate(${(angle * 180) / Math.PI}) scale(${size})`} style={{ paintOrder: 'stroke' }} stroke="#000" strokeWidth={0.22} strokeLinejoin="round" fill={primary}>
    <path d="M -0.55 -0.12 L -1 0 L -0.55 0.12 Z" fill="#ffb27a" />
    <path d="M -0.15 -0.3 L -0.8 -0.85 L -0.55 -0.3 Z M -0.15 0.3 L -0.8 0.85 L -0.55 0.3 Z" />
    <path d="M 1 0 L 0.4 -0.32 L -0.6 -0.32 L -0.6 0.32 L 0.4 0.32 Z" />
    <circle cx="0.18" cy="0" r="0.14" fill="#02100a" stroke="none" />
  </g>
);

const { covered: coveredColor, remaining: remainingColor, outline } = PALETTE.route;

/** A slowly blinking grey line on a black outline: `lines` are [{points: "x,y x,y", colour}] drawn in order. */
const Line = ({ points, colour, blink, width = 5 }) => (
  <>
    <polyline points={points} fill="none" stroke={outline} strokeWidth={width + 4} strokeLinecap="round" strokeLinejoin="round" opacity={0.55 * blink} />
    <polyline points={points} fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" opacity={blink} />
  </>
);

const toPoints = (piece) => piece.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/**
 * Far away: the tiny 3D Earth and Moon with the route between them (dark grey = covered, light grey = what is left,
 * logarithmic axis). The ship is drawn by the GPS, over this and over the map.
 */
const Route = ({ w, h, strip, seconds, textures, quality }) => {
  const { earth, moon, covered, remaining } = strip;
  const blink = routeBlink(seconds);
  const seg = (s) => `${s.x0},${s.y} ${s.x1},${s.y}`;

  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      <RouteGlobes width={w} height={h} strip={strip} seconds={seconds} textures={textures} quality={quality} />
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Line points={seg(remaining)} colour={remainingColor} blink={blink} />
        <Line points={seg(covered)} colour={coveredColor} blink={blink} />
        <g fontSize={FONT.gps} fontFamily={font} fill={dim}>
          <text x={4} y={earth.y + earth.r + 22} textAnchor="start">EARTH</text>
          <text x={w - 4} y={moon.y + earth.r + 22} textAnchor="end">MOON</text>
        </g>
      </svg>
    </div>
  );
};

/** Close up: a flat map of the Moon, the area the camera sees and the trajectory (dark grey behind the ship, light grey ahead). */
const MoonMap = ({ w, h, state, radiusKm, texture, paths, seconds }) => {
  const rects = footprintRects(state.lonDeg, state.latDeg, state.altitudeKm, radiusKm, w, h);
  const blink = routeBlink(seconds);

  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, border: `2px solid ${dim}`, boxSizing: 'border-box', overflow: 'hidden', background: '#101412' }}>
      {texture && <img src={staticFile(texture)} width={w} height={h} style={{ opacity: 0.8, display: 'block', marginLeft: -2, marginTop: -2 }} />}
      <svg width={w} height={h} style={{ position: 'absolute', left: -2, top: -2 }}>
        <path d={`M ${w / 2} 0 L ${w / 2} ${h} M 0 ${h / 2} L ${w} ${h / 2}`} stroke="rgba(255,255,255,0.45)" strokeWidth="1" fill="none" />
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill="rgba(200,255,228,0.18)" stroke={primary} strokeWidth="2.5" />
        ))}
        {paths.remaining.map((piece, i) => <Line key={`r${i}`} points={toPoints(piece)} colour={remainingColor} blink={blink} width={4} />)}
        {paths.covered.map((piece, i) => <Line key={`c${i}`} points={toPoints(piece)} colour={coveredColor} blink={blink} width={4} />)}
      </svg>
    </div>
  );
};

/**
 * The ship's GPS, compact: a nav icon, then the route to the Moon when far or the Moon map when close (they crossfade),
 * then one row: coordinates on the left, altitude on the right. One ship glides from the route line to the trajectory.
 * `path` is trajectorySamples(episode); `seconds` the global time.
 */
export const Gps = ({ rect, state, radiusKm, texture, textures, quality, seconds, path }) => {
  const view = gpsView(state.altitudeKm);
  const g = gpsLayout(rect.w);
  const { w, h } = g.visual;
  const strip = routeStripLayout(w, h, routeProgress(state.altitudeKm, radiusKm));
  const paths = trajectoryPaths(path, seconds, state, w, h);
  const ship = shipBetween(strip.ship, { ...paths.ship, size: 11 }, view.moon);

  return (
    <div style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, fontFamily: font, color: primary }}>
      <div style={{ position: 'absolute', inset: 0, background: PALETTE.panel, opacity: PALETTE.panelAlpha, borderRadius: 6 }} />
      <div style={{ position: 'absolute', left: g.icon.x, top: g.icon.y }}>
        <NavIcon />
      </div>
      <div style={{ position: 'absolute', left: g.visual.x, top: g.visual.y, width: w, height: h }}>
        {view.moon > 0 && (
          <div style={{ position: 'absolute', inset: 0, opacity: view.moon }}>
            <MoonMap w={w} h={h} state={state} radiusKm={radiusKm} texture={texture} paths={paths} seconds={seconds} />
          </div>
        )}
        {view.route > 0 && (
          <div style={{ position: 'absolute', inset: 0, opacity: view.route }}>
            <Route w={w} h={h} strip={strip} seconds={seconds} textures={textures} quality={quality} />
          </div>
        )}
        <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Ship x={ship.x} y={ship.y} size={ship.size} angle={ship.angle} />
        </svg>
      </div>
      <div style={{ position: 'absolute', left: g.coords.x, top: g.coords.y, width: g.coords.w, fontSize: FONT.gps, lineHeight: 1.25, whiteSpace: 'nowrap', opacity: view.moon }}>
        <div>{formatCoords(state.latDeg, state.lonDeg)}</div>
        <div style={{ color: dim }}>{side(state.lonDeg)}</div>
      </div>
      <div style={{ position: 'absolute', left: g.altitude.x, top: g.altitude.y, width: g.altitude.w, textAlign: 'right', whiteSpace: 'nowrap', lineHeight: 1.25, textShadow: '0 0 6px rgba(0,0,0,0.95)' }}>
        <div style={{ fontSize: FONT.altitude }}>{formatDistance(state.altitudeKm)} KM</div>
        <div style={{ fontSize: FONT.altitudeLabel, letterSpacing: 2, color: dim }}>ALTITUDE</div>
      </div>
    </div>
  );
};
