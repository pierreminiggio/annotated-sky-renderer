import React, { useMemo } from 'react';
import { PALETTE, fontFor, zoomRect } from '../lib/layout.js';
import { routeBlink } from '../lib/gps.js';
import { nextStop, shipAu, solarLayout, solarShip } from '../lib/solarmap.js';

const GREEN = PALETTE.text.primary;
const DIM = PALETTE.text.dim;
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const BACKGROUND = '#030b07';

/**
 * The map of the region (lib/solarmap.js) in the top-right corner, where the zoom screen can sit: the Sun, the orbits at both ends of the
 * trip, the belt as a band of dots, Jupiter's Trojan swarms, the stops along the route and the ship, with the next stop named under the map.
 */
export const SolarMap = ({ episode, chapterIndex, state, map, width, height, seconds }) => {
  const rect = zoomRect(width, height, 'top-right');
  const FONT = fontFor(width, height);
  const cfg = episode.solarMap;
  const size = rect.picture.w;
  const layout = useMemo(() => solarLayout(cfg, size, episode.slug), [cfg, size, episode.slug]);
  const label = Math.round(FONT.gps * 0.8);
  const au = shipAu(episode, chapterIndex, state);
  const ship = solarShip(layout, au, cfg);
  const stop = nextStop(episode, chapterIndex);
  const blink = routeBlink(seconds);
  const line = (a, b, colour, opacity = 1) => (
    <>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={PALETTE.route.outline} strokeWidth={8} strokeLinecap="round" opacity={0.55 * opacity} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colour} strokeWidth={4} strokeLinecap="round" opacity={opacity} />
    </>
  );
  const ring = (r) => `M ${layout.centre.x - r} ${layout.centre.y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  const outline = { paintOrder: 'stroke', stroke: '#000', strokeWidth: 4, strokeLinejoin: 'round' };

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: map.open, fontFamily: font }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill={PALETTE.panel} fillOpacity={0.88} />
        <rect x={rect.picture.x} y={rect.picture.y} width={rect.picture.w} height={rect.picture.h} fill={BACKGROUND} />
        <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill="none" stroke={GREEN} strokeWidth="2" />
        <text x={rect.x + 14} y={rect.y + rect.header.h * 0.72} fill={GREEN} fontFamily={font} fontSize={FONT.lensKicker} letterSpacing="3">{cfg.label ?? 'MAP'}</text>
        <g transform={`translate(${rect.picture.x} ${rect.picture.y})`}>
          <path d={`${ring(layout.belt.outer)} ${ring(layout.belt.inner)}`} fillRule="evenodd" fill="#a6e6c8" fillOpacity={0.07} />
          {layout.belt.dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={1.1} fill="#d9d4c7" opacity={0.75} />)}
          {layout.orbits.map((o) => <circle key={o.name} cx={layout.centre.x} cy={layout.centre.y} r={o.r} fill="none" stroke={DIM} strokeWidth="1" strokeDasharray="3 4" opacity={0.55} />)}
          {layout.swarms.map((s, k) => <g key={k}>{s.dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={1.2} fill="#ffb27a" opacity={0.8} />)}</g>)}
          {line(layout.start, layout.end, PALETTE.route.remaining, blink)}
          {line(layout.start, ship, PALETTE.route.covered, blink)}
          <circle cx={layout.sun.x} cy={layout.sun.y} r={5} fill={PALETTE.sun} />
          {layout.stops.map((s) => <circle key={s.body} cx={s.x} cy={s.y} r={s.body === (episode.chapters[chapterIndex].ahead?.body ?? episode.chapters[chapterIndex].body ?? 'main') ? 4.5 : 2.5} fill="#000" stroke={GREEN} strokeWidth="1.6" />)}
          {layout.orbits.map((o) => <circle key={`d${o.name}`} cx={o.dot.x} cy={o.dot.y} r={o.name === layout.orbits.at(-1).name ? 6 : 4} fill="#000" stroke={GREEN} strokeWidth="2" />)}
          <g transform={`translate(${ship.x} ${ship.y}) rotate(${(ship.angle * 180) / Math.PI}) scale(8)`} style={{ paintOrder: 'stroke' }} stroke="#000" strokeWidth={0.22} strokeLinejoin="round" fill={GREEN}>
            <path d="M 1 0 L -0.7 -0.6 L -0.35 0 L -0.7 0.6 Z" />
          </g>
          <g fontFamily={font} fontSize={label} fill={GREEN} style={outline}>
            <text x={layout.centre.x} y={layout.centre.y - layout.belt.outer - 6} textAnchor="middle">{cfg.belt.name ?? 'BELT'}</text>
            {layout.orbits.map((o) => <text key={`t${o.name}`} x={Math.min(o.dot.x, size - 6 - o.name.length * label * 0.3)} y={o.name === layout.orbits.at(-1).name ? o.dot.y - 12 : o.dot.y + label + 4} textAnchor="middle">{o.name}</text>)}
            {layout.swarms.filter((s) => s.name).map((s) => <text key={s.name} x={s.centre.x} y={s.centre.y - 16} textAnchor="middle" fill="#ffb27a">{s.name}</text>)}
            <text x={8} y={size - 8} fill={GREEN}>{`${stop.name.toUpperCase()} · ${stop.au.toFixed(1)} AU`}</text>
          </g>
        </g>
      </svg>
    </div>
  );
};
