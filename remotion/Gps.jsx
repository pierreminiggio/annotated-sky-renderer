import React from 'react';
import { EARTH_MOON_KM, footprintRects, formatCoords, gpsView, mapPoint, routeBlink, routeProgress, routeStripLayout, side } from '../lib/gps.js';
import { formatDistance } from '../lib/hud.js';
import { FONT, PALETTE, gpsLayout } from '../lib/layout.js';
import { staticFile } from 'remotion';
import { RouteGlobes } from './RouteGlobes.jsx';

const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const { primary, dim } = PALETTE.text;

// The ship, pointing towards the Moon (to the right). Unit size: it is 2 long, `size` scales it to pixels.
const Ship = ({ x, y, size }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`} style={{ paintOrder: 'stroke' }} stroke="#000" strokeWidth={0.22} strokeLinejoin="round" fill={primary}>
    <path d="M -0.55 -0.12 L -1 0 L -0.55 0.12 Z" fill="#ffb27a" />
    <path d="M -0.15 -0.3 L -0.8 -0.85 L -0.55 -0.3 Z M -0.15 0.3 L -0.8 0.85 L -0.55 0.3 Z" />
    <path d="M 1 0 L 0.4 -0.32 L -0.6 -0.32 L -0.6 0.32 L 0.4 0.32 Z" />
    <circle cx="0.18" cy="0" r="0.14" fill="#02100a" stroke="none" />
  </g>
);

/**
 * The Earth-Moon route: the tiny 3D Earth and Moon, a slowly blinking line between them (dark grey = covered, light grey
 * = what is left, logarithmic axis) and the ship on it. Big and centred when far, a compact row on top of the Moon map when close.
 */
const Route = ({ w, h, strip, seconds, textures, quality }) => {
  const { earth, moon, line, covered, remaining, ship, labels } = strip;
  const blink = routeBlink(seconds);
  const { covered: coveredColor, remaining: remainingColor, outline } = PALETTE.route;
  const segment = (s, colour) => (
    <>
      <line x1={s.x0} y1={s.y} x2={s.x1} y2={s.y} stroke={outline} strokeWidth="9" strokeLinecap="round" opacity={0.55 * blink} />
      <line x1={s.x0} y1={s.y} x2={s.x1} y2={s.y} stroke={colour} strokeWidth="5" strokeLinecap="round" opacity={blink} />
    </>
  );

  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      <RouteGlobes width={w} height={h} strip={strip} seconds={seconds} textures={textures} quality={quality} />
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
        {segment(remaining, remainingColor)}
        {segment(covered, coveredColor)}
        <Ship x={ship.x} y={ship.y} size={ship.size} />
        {labels > 0 && (
          <g opacity={labels} fontSize={FONT.gps} fontFamily={font}>
            <text x={4} y={earth.y + earth.r + 22} fill={dim} textAnchor="start">EARTH</text>
            <text x={w - 4} y={moon.y + earth.r + 22} fill={dim} textAnchor="end">MOON</text>
            <text x={ship.x} y={ship.y - ship.size - 10} fill={primary} textAnchor="middle">YOU</text>
          </g>
        )}
      </svg>
    </div>
  );
};

/** Close up: a flat map of the Moon with the spot under the ship and the area it can see. */
const MoonMap = ({ w, h, state, radiusKm, texture }) => {
  const at = mapPoint(state.lonDeg, state.latDeg, w, h);
  const rects = footprintRects(state.lonDeg, state.latDeg, state.altitudeKm, radiusKm, w, h);

  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, border: `2px solid ${dim}`, overflow: 'hidden', background: '#101412' }}>
      {texture && <img src={staticFile(texture)} width={w} height={h} style={{ opacity: 0.8, display: 'block' }} />}
      <svg width={w} height={h} style={{ position: 'absolute', inset: 0 }}>
        <path d={`M ${w / 2} 0 L ${w / 2} ${h} M 0 ${h / 2} L ${w} ${h / 2}`} stroke="rgba(255,255,255,0.45)" strokeWidth="1" fill="none" />
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill="rgba(200,255,228,0.18)" stroke={primary} strokeWidth="2.5" />
        ))}
        <circle cx={at.x} cy={at.y} r="9" fill="none" stroke="#000" strokeWidth="6" />
        <circle cx={at.x} cy={at.y} r="9" fill="none" stroke={primary} strokeWidth="3" />
        <path d={`M ${at.x - 18} ${at.y} L ${at.x + 18} ${at.y} M ${at.x} ${at.y - 18} L ${at.x} ${at.y + 18}`} stroke={primary} strokeWidth="2.5" />
      </svg>
    </div>
  );
};

/**
 * The ship's GPS: the route strip (Earth, Moon, ship) is always there; far away it fills the map area, close up it shrinks
 * to a row on top of the Moon map, which fades in. Under it the coordinates, then the altitude.
 */
export const Gps = ({ rect, state, radiusKm, texture, textures, quality, seconds }) => {
  const view = gpsView(state.altitudeKm);
  const g = gpsLayout(rect.w);
  const strip = routeStripLayout(g.visual.w, g.visual.h, view.moon, routeProgress(state.altitudeKm, radiusKm));
  const title = view.route >= 0.5 ? 'NAV - EARTH TO MOON' : 'NAV - MOON POSITION';

  return (
    <div style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, fontFamily: font, color: primary }}>
      <div style={{ position: 'absolute', inset: 0, background: PALETTE.panel, opacity: PALETTE.panelAlpha, borderRadius: 6 }} />
      <div style={{ position: 'absolute', left: g.title.x, top: g.title.y, fontSize: FONT.gps, letterSpacing: 2, color: dim }}>{title}</div>
      <div style={{ position: 'absolute', left: g.visual.x, top: g.visual.y, width: g.visual.w, height: g.visual.h }}>
        {view.moon > 0 && (
          <div style={{ position: 'absolute', left: 0, top: g.map.y - g.visual.y, width: g.map.w, height: g.map.h, opacity: view.moon }}>
            <MoonMap w={g.map.w} h={g.map.h} state={state} radiusKm={radiusKm} texture={texture} />
          </div>
        )}
        <Route w={g.visual.w} h={g.visual.h} strip={strip} seconds={seconds} textures={textures} quality={quality} />
      </div>
      <div style={{ position: 'absolute', left: g.text.x, top: g.text.y, width: g.text.w, fontSize: FONT.gps, lineHeight: 1.25 }}>
        {view.route >= 0.5 ? (
          <>
            <div>{formatDistance(EARTH_MOON_KM)} KM EARTH-MOON</div>
            <div style={{ color: dim }}>LOG SCALE</div>
          </>
        ) : (
          <>
            <div>{formatCoords(state.latDeg, state.lonDeg)}</div>
            <div style={{ color: dim }}>{side(state.lonDeg)}</div>
          </>
        )}
      </div>
      <div style={{ position: 'absolute', left: g.altitude.x, top: g.altitude.y, width: g.altitude.w, textAlign: 'right', whiteSpace: 'nowrap', textShadow: '0 0 6px rgba(0,0,0,0.95)' }}>
        <div style={{ fontSize: FONT.altitudeLabel, letterSpacing: 4, color: dim, lineHeight: 1.2 }}>ALTITUDE</div>
        <div style={{ fontSize: FONT.altitude, letterSpacing: 2, lineHeight: 1.15 }}>{formatDistance(state.altitudeKm)} KM</div>
      </div>
    </div>
  );
};
