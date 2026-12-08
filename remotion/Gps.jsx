import React from 'react';
import { departureLayout, footprintRects, formatCoords, gpsView, mapTargets, SUN_ANGLE, compassNeedle, routeBlink, routeFor, routeProgress, routeStripLayout, scaleAbout, secondLine, shipBetween, sunMarker, zoomPhases } from '../lib/gps.js';
import { formatDistance } from '../lib/hud.js';
import { FONT as LANDSCAPE_FONT, PALETTE, gpsLayout } from '../lib/layout.js';
import { journeyPhase, trajectoryPaths } from '../lib/trajectory.js';
import { staticFile } from 'remotion';
import { RouteGlobes } from './RouteGlobes.jsx';

const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const { primary, dim } = PALETTE.text;

const iconBack = <circle cx="15" cy="15" r="14.2" fill={`rgba(2,16,10,${PALETTE.panelAlpha})`} stroke={dim} strokeWidth="1.5" />;

/** A compass for the Moon map: the map is fixed, north is up. `headingRad` turns the needle for a view that is turned (later episodes). */
const Compass = ({ headingRad = 0 }) => (
  <svg width="30" height="30" viewBox="0 0 30 30">
    {iconBack}
    {[0, 90, 180, 270].map((a) => (
      <line key={a} x1="15" y1="2.2" x2="15" y2="5" stroke={dim} strokeWidth="1.5" transform={`rotate(${a} 15 15)`} />
    ))}
    <g transform={`rotate(${compassNeedle(headingRad)} 15 15)`}>
      <path d="M 15 5.5 L 19 15 L 11 15 Z" fill={primary} />
      <path d="M 15 24.5 L 19 15 L 11 15 Z" fill={dim} />
      <circle cx="15" cy="15" r="1.4" fill="#02100a" />
    </g>
  </svg>
);

/** For the Earth-Moon route: the Sun, and on a ring around it an arrow where we are, pointing at it. `sunAngle`: direction of the Sun on screen. */
const SunDirection = ({ sunAngle = SUN_ANGLE }) => {
  const marker = sunMarker(sunAngle);

  return (
    <svg width="30" height="30" viewBox="0 0 30 30">
      {iconBack}
      <circle cx="15" cy="15" r="10.5" fill="none" stroke={dim} strokeWidth="1" strokeDasharray="2 2" />
      {Array.from({ length: 8 }, (_, i) => (
        <line key={i} x1="15" y1="8.8" x2="15" y2="10.6" stroke={PALETTE.sun} strokeWidth="1.4" strokeLinecap="round" transform={`rotate(${i * 45} 15 15)`} />
      ))}
      <circle cx="15" cy="15" r="3.4" fill={PALETTE.sun} />
      <g transform={`translate(${marker.x} ${marker.y}) rotate(${(marker.pointing * 180) / Math.PI})`} stroke="#000" strokeWidth="1" strokeLinejoin="round" paintOrder="stroke" fill={primary}>
        <path d="M 3.6 0 L -2.6 -3 L -1.2 0 L -2.6 3 Z" />
      </g>
    </svg>
  );
};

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
 * logarithmic axis). When the ship is leaving there is no destination: `strip` has no Earth and no line, only the Moon.
 * The ship is drawn by the GPS, over this and over the map.
 */
const Route = ({ w, h, strip, seconds, textures, fromTextures, quality, lineOpacity, captionOpacity, route, fontSize }) => {
  const { covered, remaining } = strip;
  const blink = routeBlink(seconds) * lineOpacity;
  const seg = (s) => `${s.x0},${s.y} ${s.x1},${s.y}`;

  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      <RouteGlobes width={w} height={h} strip={strip} seconds={seconds} textures={textures} fromTextures={fromTextures} quality={quality} route={route} />
      <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
        {covered && lineOpacity > 0 && <Line points={seg(remaining)} colour={remainingColor} blink={blink} />}
        {covered && lineOpacity > 0 && <Line points={seg(covered)} colour={coveredColor} blink={blink} />}
        <g fontSize={fontSize} fontFamily={font} fill={dim} opacity={captionOpacity}>
          {strip.earth ? (
            <>
              <text x={4} y={h * 0.42 + Math.max(route.sizes.from, route.sizes.to) + 22} textAnchor="start">{route.from.name}</text>
              <text x={w - 4} y={h * 0.42 + Math.max(route.sizes.from, route.sizes.to) + 22} textAnchor="end">{route.to.name}</text>
            </>
          ) : (
            <text x={4} y={h * 0.42 + route.sizes.to + 22} textAnchor="start">{route.to.name}</text>
          )}
        </g>
      </svg>
    </div>
  );
};

/** Close up: a flat map of the Moon, the area the camera sees and the trajectory (dark grey behind the ship, light grey ahead). */
const MoonMap = ({ w, h, state, radiusKm, texture, paths, seconds, targets }) => {
  const marks = mapTargets(targets, w, h, radiusKm);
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
        {marks.map((m, i) => {
          const corner = (sx, sy) => `M ${m.x + sx * m.half} ${m.y + sy * (m.half - m.arm)} L ${m.x + sx * m.half} ${m.y + sy * m.half} L ${m.x + sx * (m.half - m.arm)} ${m.y + sy * m.half}`;

          return (
            <g key={`t${i}`} opacity={m.opacity} stroke={primary} strokeWidth="2.5" fill="none" style={{ filter: 'drop-shadow(0 0 2px rgba(0,0,0,0.95))' }}>
              <path d={corner(-1, -1)} />
              <path d={corner(1, -1)} />
              <path d={corner(-1, 1)} />
              <path d={corner(1, 1)} />
              <circle cx={m.x} cy={m.y} r="1.4" fill={primary} stroke="none" />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/**
 * The ship's GPS, compact: the visual area (with the Sun direction on the route, a compass on the map, in its top left corner), then one row (coordinates left, altitude right). The visual area
 * goes from the Earth-Moon route to the Moon map as a zoom (see zoomPhases): the view zooms onto the Moon, the map comes in
 * over it; going back is the same zoom out. One ship glides between its place on the route and on the trajectory.
 * Once the closest approach is over the ship is leaving: the far view is then only the Moon and the ship moving away from it.
 * `path` is trajectorySamples(episode); `seconds` the global time; `targets` the targets shown on the Moon right now, which are marked on the map too.
 */
export const Gps = ({ rect, font: FONT = LANDSCAPE_FONT, state, radiusKm, texture, textures, fromTextures = null, quality, seconds, path, targets = [], route = routeFor({}), hop = null }) => {
  const view = gpsView(state.altitudeKm, radiusKm);
  const phase = zoomPhases(view.moon);
  const g = gpsLayout(rect.w, FONT);
  const { w, h } = g.visual;
  // leaving the body with no destination: no route. A ship on its way to the next world (`hop`: how far it still has to go) keeps the route
  // of that leg, the world it leaves at the left end, and its progress is measured to the destination: it carries on into the next chapter.
  const departing = journeyPhase(path, seconds) === 'departing' && !hop;
  const progress = hop ? routeProgress(hop.remainingKm - hop.radiusKm, hop.radiusKm, route.distanceKm) : routeProgress(state.altitudeKm, radiusKm, route.distanceKm);
  const focus = hop ? 'from' : 'to';
  const strip = departing ? departureLayout(w, h, state.altitudeKm, radiusKm, phase.zoom, route.sizes.to) : routeStripLayout(w, h, progress, phase.zoom, route.sizes, focus);
  const paths = trajectoryPaths(path, seconds, state, w, h);
  const onMap = { ...scaleAbout(paths.ship, { x: w / 2, y: h / 2 }, phase.mapScale), size: 11 }; // stays on the line of the enlarged map
  const farShip = departing ? departureLayout(w, h, state.altitudeKm, radiusKm, 0, route.sizes.to).ship : routeStripLayout(w, h, progress, 0, route.sizes, focus).ship;
  const ship = shipBetween(farShip, onMap, phase.shipT);

  return (
    <div style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, fontFamily: font, color: primary }}>
      <div style={{ position: 'absolute', inset: 0, background: PALETTE.panel, opacity: PALETTE.panelAlpha, borderRadius: 6 }} />
      <div style={{ position: 'absolute', left: g.visual.x, top: g.visual.y, width: w, height: h, overflow: 'hidden' }}>
        {view.moon < 1 && (
          <div style={{ position: 'absolute', inset: 0 }}>
            <Route w={w} h={h} strip={strip} seconds={seconds} textures={textures} fromTextures={fromTextures} quality={quality} lineOpacity={phase.lineOpacity} captionOpacity={phase.captionOpacity} route={route} fontSize={FONT.gps} />
          </div>
        )}
        {phase.mapOpacity > 0 && (
          <div style={{ position: 'absolute', inset: 0, opacity: phase.mapOpacity, transform: `scale(${phase.mapScale})`, transformOrigin: '50% 50%' }}>
            <MoonMap w={w} h={h} state={state} radiusKm={radiusKm} texture={texture} paths={paths} seconds={seconds} targets={targets} />
          </div>
        )}
        <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Ship x={ship.x} y={ship.y} size={ship.size} angle={ship.angle} />
        </svg>
        <div style={{ position: 'absolute', left: g.icon.x - g.visual.x, top: g.icon.y - g.visual.y, width: g.icon.w, height: g.icon.h }}>
          <div style={{ position: 'absolute', inset: 0, opacity: 1 - phase.mapOpacity }}><SunDirection /></div>
          <div style={{ position: 'absolute', inset: 0, opacity: phase.mapOpacity }}><Compass /></div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: g.coords.x, top: g.coords.y, width: g.coords.w, fontSize: FONT.gps, lineHeight: 1.25, whiteSpace: 'nowrap', opacity: phase.mapOpacity }}>
        <div>{formatCoords(state.latDeg, state.lonDeg)}</div>
        <div style={{ color: dim }}>{secondLine(route, state.lonDeg, state.latDeg)}</div>
      </div>
      <div style={{ position: 'absolute', left: g.altitude.x, top: g.altitude.y, width: g.altitude.w, textAlign: 'right', whiteSpace: 'nowrap', lineHeight: 1.25, textShadow: '0 0 6px rgba(0,0,0,0.95)' }}>
        <div style={{ fontSize: FONT.altitude }}>{formatDistance(state.altitudeKm)} KM</div>
        <div style={{ fontSize: FONT.altitudeLabel, letterSpacing: 2, color: dim }}>ALTITUDE</div>
      </div>
    </div>
  );
};
