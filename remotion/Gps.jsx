import React from 'react';
import { EARTH_MOON_KM, footprintRects, formatCoords, gpsView, mapPoint, routeProgress, side } from '../lib/gps.js';
import { formatDistance } from '../lib/hud.js';
import { FONT, PALETTE } from '../lib/layout.js';
import { staticFile } from 'remotion';

const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const { primary, dim } = PALETTE.text;

/** Far away: the Earth-Moon route with the ship on it (logarithmic axis). */
const Route = ({ w, h, altitudeKm, radiusKm }) => {
  const p = routeProgress(altitudeKm, radiusKm);
  const x0 = 34;
  const x1 = w - 34;
  const y = h * 0.42;
  const x = x0 + (x1 - x0) * p;

  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <line x1={x0} y1={y} x2={x1} y2={y} stroke={dim} strokeWidth="2" strokeDasharray="3 9" />
      <line x1={x0} y1={y} x2={x} y2={y} stroke={primary} strokeWidth="4" />
      <circle cx={x0} cy={y} r="15" fill="#4a90e2" stroke={primary} strokeWidth="2" />
      <circle cx={x1} cy={y} r="9" fill="#cfcfc8" stroke={primary} strokeWidth="2" />
      <path d={`M ${x} ${y - 20} L ${x + 12} ${y + 8} L ${x - 12} ${y + 8} Z`} fill={primary} />
      <text x={x0} y={y + 44} fill={dim} fontSize={FONT.gps} fontFamily={font} textAnchor="start">EARTH</text>
      <text x={x1} y={y + 44} fill={dim} fontSize={FONT.gps} fontFamily={font} textAnchor="end">MOON</text>
      <text x={w / 2} y={y + 44} fill={primary} fontSize={FONT.gps} fontFamily={font} textAnchor="middle">YOU</text>
    </svg>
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

/** The ship's GPS: route to the Moon when far, map of the Moon when close, crossfading in between. */
export const Gps = ({ rect, state, radiusKm, texture }) => {
  const view = gpsView(state.altitudeKm);
  const pad = 14;
  const innerW = rect.w - 2 * pad;
  const mapH = Math.round(innerW / 2);
  const title = view.route >= 0.5 ? 'NAV - EARTH TO MOON' : 'NAV - MOON POSITION';

  return (
    <div style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, fontFamily: font, color: primary }}>
      <div style={{ position: 'absolute', inset: 0, background: PALETTE.panel, opacity: PALETTE.panelAlpha, borderRadius: 6 }} />
      <div style={{ position: 'absolute', left: pad, top: 10, fontSize: FONT.gps, letterSpacing: 2, color: dim }}>{title}</div>
      <div style={{ position: 'absolute', left: pad, top: 46, width: innerW, height: mapH }}>
        {view.route > 0 && (
          <div style={{ position: 'absolute', inset: 0, opacity: view.route }}>
            <Route w={innerW} h={mapH} altitudeKm={state.altitudeKm} radiusKm={radiusKm} />
          </div>
        )}
        {view.moon > 0 && (
          <div style={{ position: 'absolute', inset: 0, opacity: view.moon }}>
            <MoonMap w={innerW} h={mapH} state={state} radiusKm={radiusKm} texture={texture} />
          </div>
        )}
      </div>
      <div style={{ position: 'absolute', left: pad, top: 46 + mapH + 8, width: innerW, fontSize: FONT.gps, lineHeight: 1.25 }}>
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
    </div>
  );
};
