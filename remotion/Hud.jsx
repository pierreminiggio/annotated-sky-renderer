import React from 'react';
import { clock, cursorOn, formatDistance, visibleLines } from '../lib/hud.js';
import { FONT, PALETTE, hudLayout } from '../lib/layout.js';

const { primary, dim } = PALETTE.text;
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';

const Bracket = ({ style }) => <div style={{ position: 'absolute', width: 90, height: 90, border: `4px solid ${primary}`, ...style }} />;

// Every block of text sits on a dark panel: readable on the brightest Moon, on a phone as well as on a big screen.
const panelStyle = { background: `rgba(2,16,10,${PALETTE.panelAlpha})`, borderRadius: 6 };

/** Corner brackets, REC clock, altitude counter and the typed observation log. */
export const Hud = ({ chapter, localSeconds, globalSeconds, altitudeKm, chapterTitle, width, height }) => {
  const lines = visibleLines(chapter, localSeconds, { maxLines: 4 });
  const layout = hudLayout(width, height, Math.max(1, lines.length));
  const { m, pad, lineH } = layout;
  const last = lines.length - 1;
  const blink = cursorOn(localSeconds);

  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: font, color: primary, textShadow: '0 0 6px rgba(0,0,0,0.95)' }}>
      <Bracket style={{ left: m, top: m, borderRight: 0, borderBottom: 0 }} />
      <Bracket style={{ right: m, top: m, borderLeft: 0, borderBottom: 0 }} />
      <Bracket style={{ left: m, bottom: m, borderRight: 0, borderTop: 0 }} />
      <Bracket style={{ right: m, bottom: m, borderLeft: 0, borderTop: 0 }} />

      <div style={{ position: 'absolute', left: layout.rec.x, top: layout.rec.y, ...panelStyle, padding: `${pad}px`, fontSize: FONT.rec, letterSpacing: 4, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
        <span style={{ color: PALETTE.recordDot, opacity: blink ? 1 : 0.25 }}>●</span> REC {clock(globalSeconds)}
      </div>

      <div style={{ position: 'absolute', right: width - (layout.title.x + layout.title.w), top: layout.title.y, ...panelStyle, padding: `${pad}px`, fontSize: FONT.title, letterSpacing: 3, color: dim, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
        {chapterTitle.toUpperCase()}
      </div>

      <div style={{ position: 'absolute', right: width - (layout.altitude.x + layout.altitude.w), top: layout.altitude.y, ...panelStyle, padding: `${pad}px`, textAlign: 'right', whiteSpace: 'nowrap' }}>
        <div style={{ fontSize: FONT.altitudeLabel, letterSpacing: 4, color: dim, lineHeight: 1.2 }}>ALTITUDE</div>
        <div style={{ fontSize: FONT.altitude, letterSpacing: 2, lineHeight: 1.15 }}>{formatDistance(altitudeKm)} KM</div>
      </div>

      {lines.length > 0 && (
        <div style={{ position: 'absolute', left: layout.log.x, top: layout.log.y, ...panelStyle, padding: `${pad}px`, fontSize: FONT.log, lineHeight: `${lineH}px` }}>
          {lines.map((line, i) => (
            <div key={i} style={{ color: line.kind === 'status' ? dim : primary, fontWeight: line.kind === 'title' ? 700 : 400, whiteSpace: 'pre' }}>
              {line.text}
              {i === last && (!line.complete || blink) ? '▌' : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
