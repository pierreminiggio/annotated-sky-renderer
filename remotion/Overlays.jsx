import React from 'react';
import { Img, staticFile } from 'remotion';
import { bracketHalf } from '../lib/overlays.js';
import { PALETTE, hudLayout } from '../lib/layout.js';
import { LensMoon } from './LensMoon.jsx';
import { DEFAULT_LANGUAGE } from '../lib/language.js';
import { t } from '../lib/i18n.js';

const GREEN = PALETTE.text.primary;
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Four corner brackets around each target (several at once are fine); they close in when the target is locked. */
export const Targets = ({ targets, width, height, localSeconds }) => (
  <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
    {targets.map((t, i) => {
      const half = bracketHalf(t.radiusPx) * (1 + (1 - t.appear) * 1.1);
      const arm = Math.max(12, half * 0.38);
      const opacity = t.alpha * (0.78 + 0.22 * Math.sin(localSeconds * 7 + i));
      const corner = (sx, sy) => `M ${t.x + sx * half} ${t.y + sy * (half - arm)} L ${t.x + sx * half} ${t.y + sy * half} L ${t.x + sx * (half - arm)} ${t.y + sy * half}`;

      return (
        <g key={i} opacity={opacity} stroke={GREEN} strokeWidth="4" fill="none" style={{ filter: 'drop-shadow(0 0 4px rgba(0,0,0,0.9))' }}>
          <path d={corner(-1, -1)} />
          <path d={corner(1, -1)} />
          <path d={corner(-1, 1)} />
          <path d={corner(1, 1)} />
          <path d={`M ${t.x - 7} ${t.y} L ${t.x + 7} ${t.y} M ${t.x} ${t.y - 7} L ${t.x} ${t.y + 7}`} strokeWidth="2" />
        </g>
      );
    })}
  </svg>
);

/**
 * Planets and moons seen as points of light: a bright core in a soft halo (Jupiter, brighter than the stars around it), or a
 * small grey dot for a moon (too small to show any shape: that is what the zoom screen is for).
 */
const LABEL_FONT = '"DejaVu Sans Mono", "Liberation Mono", monospace';

export const SkyPoints = ({ points, width, height }) => (
  <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
    <defs>
      <radialGradient id="planet-halo">
        <stop offset="0" stopColor="#fff6dc" stopOpacity="0.9" />
        <stop offset="0.25" stopColor="#ffe9b8" stopOpacity="0.45" />
        <stop offset="1" stopColor="#ffe9b8" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="moon-halo">
        <stop offset="0" stopColor="#d9d4cc" stopOpacity="0.6" />
        <stop offset="1" stopColor="#d9d4cc" stopOpacity="0" />
      </radialGradient>
    </defs>
    {points.map((p) =>
      p.kind === 'world' ? (
        <g key={p.id} opacity={p.opacity}>
          <circle cx={p.x} cy={p.y} r={18} fill="url(#planet-halo)" />
          <circle cx={p.x} cy={p.y} r={3} fill="#fffaf0" />
          <text x={p.x + 24} y={p.y + 7} fill={PALETTE.text.primary} fontFamily={LABEL_FONT} fontSize={hudLayout(width, height, 1).font.gps} letterSpacing="2" style={{ paintOrder: 'stroke', stroke: '#000', strokeWidth: 4, strokeLinejoin: 'round' }}>{p.label}</text>
        </g>
      ) : p.kind === 'moon' ? (
        <g key={p.id}>
          <circle cx={p.x} cy={p.y} r={9} fill="url(#moon-halo)" />
          <circle cx={p.x} cy={p.y} r={2.8} fill="#e6e1d8" />
        </g>
      ) : (
        <g key={p.id}>
          <circle cx={p.x} cy={p.y} r={22} fill="url(#planet-halo)" />
          <circle cx={p.x} cy={p.y} r={4.2} fill="#fffaf0" />
        </g>
      ),
    )}
  </svg>
);

const LOOK = {
  lava: { frame: PALETTE.text.lens, filter: 'none' },
  archive: { frame: '#e8e8e0', filter: 'grayscale(1) contrast(1.45) brightness(0.9) blur(0.7px)' },
  molten: { frame: PALETTE.text.lens, filter: 'none' },
};

/** The time lens: a square window in the middle of the HUD showing a past state of the Moon. */
export const TimeLens = ({ lens, textures, anisotropy, width, height, frame, language = DEFAULT_LANGUAGE }) => {
  const layout = hudLayout(width, height, 4);
  const FONT = layout.font;
  const size = layout.lens.w;
  const look = LOOK[lens.epoch];
  const { x: left, y: top } = layout.lens;
  const headerTop = layout.lensHeader.y - top;
  const sweep = ((lens.local * 0.55) % 1) * size;
  const corner = (extra) => ({ position: 'absolute', width: 34, height: 34, border: `4px solid ${look.frame}`, ...extra });

  return (
    <div style={{ position: 'absolute', left, top, width: size, height: size, opacity: lens.open, transform: `scale(${0.92 + 0.08 * lens.open})`, fontFamily: font }}>
      <div style={{ position: 'absolute', left: '50%', top: headerTop, transform: 'translateX(-50%)', padding: '6px 18px', background: `rgba(2,16,10,${PALETTE.panelAlpha})`, borderRadius: 6, textAlign: 'center', whiteSpace: 'nowrap', color: look.frame, textShadow: '0 0 6px #000' }}>
        <div style={{ fontSize: FONT.lensKicker, letterSpacing: 6, lineHeight: 1.2 }}>{t(language, 'hud.timeLens')}</div>
        <div style={{ fontSize: FONT.lensLabel, letterSpacing: 2, lineHeight: 1.2 }}>{lens.label}</div>
      </div>
      <div style={{ position: 'absolute', inset: 0, border: `2px solid ${look.frame}`, background: '#020403', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, filter: look.filter }}>
          <LensMoon textures={textures} anisotropy={anisotropy} epoch={lens.epoch} lonDeg={lens.lonDeg} latDeg={lens.latDeg} local={lens.local} size={size} />
        </div>
        {lens.epoch === 'archive' && (
          <svg width={size} height={size} style={{ position: 'absolute', inset: 0, mixBlendMode: 'overlay', opacity: 0.5 }}>
            <filter id="grain">
              <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={frame % 40} />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter="url(#grain)" />
          </svg>
        )}
        <div style={{ position: 'absolute', left: 0, right: 0, top: sweep, height: 3, background: look.frame, opacity: 0.35 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 1px, transparent 1px, transparent 3px)' }} />
      </div>
      <div style={corner({ left: -8, top: -8, borderRight: 0, borderBottom: 0 })} />
      <div style={corner({ right: -8, top: -8, borderLeft: 0, borderBottom: 0 })} />
      <div style={corner({ left: -8, bottom: -8, borderRight: 0, borderTop: 0 })} />
      <div style={corner({ right: -8, bottom: -8, borderLeft: 0, borderTop: 0 })} />
    </div>
  );
};

const PHOTO_FRAME = '#e8e8e0'; // bone white: not the lens orange nor the HUD green

/**
 * The photo window: the slot of the time lens (same square, same header) showing a real picture, an archive map or a photograph.
 * The picture fills the square and is cropped around `focus`. `file` is null when the real picture is not there (stills with
 * --procedural): a hatched stand-in is drawn instead.
 */
export const PhotoWindow = ({ photo, file, width, height }) => {
  const layout = hudLayout(width, height, 4);
  const FONT = layout.font;
  const size = layout.lens.w;
  const { x: left, y: top } = layout.lens;
  const headerTop = layout.lensHeader.y - top;
  const corner = (extra) => ({ position: 'absolute', width: 34, height: 34, border: `4px solid ${PHOTO_FRAME}`, ...extra });

  return (
    <div style={{ position: 'absolute', left, top, width: size, height: size, opacity: photo.open, transform: `scale(${0.92 + 0.08 * photo.open})`, fontFamily: font }}>
      <div style={{ position: 'absolute', left: '50%', top: headerTop, transform: 'translateX(-50%)', padding: '6px 18px', background: `rgba(2,16,10,${PALETTE.panelAlpha})`, borderRadius: 6, textAlign: 'center', whiteSpace: 'nowrap', color: PHOTO_FRAME, textShadow: '0 0 6px #000' }}>
        <div style={{ fontSize: FONT.lensKicker, letterSpacing: 6, lineHeight: 1.2 }}>{photo.kicker}</div>
        <div style={{ fontSize: FONT.lensLabel, letterSpacing: 2, lineHeight: 1.2 }}>{photo.label}</div>
      </div>
      <div style={{ position: 'absolute', inset: 0, border: `2px solid ${PHOTO_FRAME}`, background: '#101210', overflow: 'hidden' }}>
        {file ? (
          <Img src={staticFile(file)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${photo.focus.x * 100}% ${photo.focus.y * 100}%` }} />
        ) : (
          <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(45deg, #1d211e 0px, #1d211e 14px, #262b27 14px, #262b27 28px)' }} />
        )}
        <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.14) 0px, rgba(0,0,0,0.14) 1px, transparent 1px, transparent 3px)' }} />
      </div>
      <div style={corner({ left: -8, top: -8, borderRight: 0, borderBottom: 0 })} />
      <div style={corner({ right: -8, top: -8, borderLeft: 0, borderBottom: 0 })} />
      <div style={corner({ left: -8, bottom: -8, borderRight: 0, borderTop: 0 })} />
      <div style={corner({ right: -8, bottom: -8, borderLeft: 0, borderTop: 0 })} />
    </div>
  );
};

/** What the infrared imager adds to the HUD: its badge and faint scanlines. */
export const InfraredHud = ({ level, width, height, localSeconds, language = DEFAULT_LANGUAGE, labelKey = 'hud.irImagerOn' }) => {
  const layout = hudLayout(width, height, 4);
  const b = layout.badge;

  return (
  <>
    <div style={{ position: 'absolute', inset: 0, opacity: level * 0.18, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.6) 0px, rgba(0,0,0,0.6) 1px, transparent 1px, transparent 4px)' }} />
    <div style={{ position: 'absolute', left: b.x, width: b.w, top: b.y, textAlign: b.align, lineHeight: b.lineHeight ? `${b.lineHeight}px` : undefined, fontFamily: font, fontSize: layout.font.badge, letterSpacing: 6, color: GREEN, opacity: level, textShadow: '0 0 6px #000' }}>
      <span style={{ opacity: Math.floor(localSeconds * 2) % 2 === 0 ? 1 : 0.35 }}>●</span> {t(language, labelKey)}
    </div>
  </>
  );
};
