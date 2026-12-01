import React from 'react';
import { clock, cursorOn, formatDistance, visibleLines } from '../lib/hud.js';

const GREEN = '#9fffd0';
const DIM = 'rgba(159,255,208,0.55)';
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';

const Bracket = ({ style }) => <div style={{ position: 'absolute', width: 90, height: 90, border: `3px solid ${GREEN}`, ...style }} />;

/** Corner brackets, REC clock, altitude counter and the typed observation log. */
export const Hud = ({ chapter, localSeconds, globalSeconds, altitudeKm, chapterTitle, width, height }) => {
  const m = Math.round(width * 0.035);
  const lines = visibleLines(chapter, localSeconds, { maxLines: 4 });
  const last = lines.length - 1;
  const blink = cursorOn(localSeconds);

  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: font, color: GREEN, textShadow: '0 0 10px rgba(0,0,0,0.9)' }}>
      <Bracket style={{ left: m, top: m, borderRight: 0, borderBottom: 0 }} />
      <Bracket style={{ right: m, top: m, borderLeft: 0, borderBottom: 0 }} />
      <Bracket style={{ left: m, bottom: m, borderRight: 0, borderTop: 0 }} />
      <Bracket style={{ right: m, bottom: m, borderLeft: 0, borderTop: 0 }} />

      <div style={{ position: 'absolute', left: m + 120, top: m + 12, fontSize: 30, letterSpacing: 4 }}>
        <span style={{ color: '#ff5a5a', opacity: blink ? 1 : 0.2 }}>●</span> REC {clock(globalSeconds)}
      </div>
      <div style={{ position: 'absolute', right: m + 120, top: m + 12, fontSize: 26, letterSpacing: 3, color: DIM }}>{chapterTitle.toUpperCase()}</div>

      <div style={{ position: 'absolute', right: m + 120, bottom: m + 12, textAlign: 'right' }}>
        <div style={{ fontSize: 22, letterSpacing: 4, color: DIM }}>ALTITUDE</div>
        <div style={{ fontSize: 54, letterSpacing: 2 }}>{formatDistance(altitudeKm)} KM</div>
      </div>

      <div style={{ position: 'absolute', left: m + 120, bottom: m + 12, width: width * 0.5, fontSize: 30, lineHeight: 1.45 }}>
        {lines.map((line, i) => (
          <div key={i} style={{ opacity: line.kind === 'status' ? 0.7 : 1, fontWeight: line.kind === 'title' ? 700 : 400, whiteSpace: 'pre' }}>
            {line.text}
            {i === last && (!line.complete || blink) ? '▌' : ''}
          </div>
        ))}
      </div>
    </div>
  );
};
