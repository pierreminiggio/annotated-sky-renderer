import React from 'react';
import { clock, cursorOn, logLine, visibleLines } from '../lib/hud.js';
import { PALETTE, hudLayout } from '../lib/layout.js';
import { DEFAULT_LANGUAGE } from '../lib/language.js';
import { t } from '../lib/i18n.js';

const { primary, dim } = PALETTE.text;
const font = '"DejaVu Sans Mono", "Liberation Mono", monospace';

const Bracket = ({ size, style }) => <div style={{ position: 'absolute', width: size, height: size, border: `4px solid ${primary}`, ...style }} />;

// Every block of text sits on a dark panel: readable on the brightest Moon, on a phone as well as on a big screen.
const panelStyle = { background: `rgba(2,16,10,${PALETTE.panelAlpha})`, borderRadius: 6 };

/** Corner brackets, REC clock, chapter title and the typed observation log (the altitude is in the GPS panel). */
export const Hud = ({ chapter, localSeconds, globalSeconds, chapterTitle, width, height, language = DEFAULT_LANGUAGE }) => {
  const lines = visibleLines(chapter, localSeconds, { maxLines: 4 });
  const layout = hudLayout(width, height, Math.max(1, lines.length));
  const { frame, pad, lineH, font: FONT } = layout;
  const edge = { left: frame.x, top: frame.y, right: width - (frame.x + frame.w), bottom: height - (frame.y + frame.h) };
  const last = lines.length - 1;
  const blink = cursorOn(localSeconds);

  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: font, color: primary, textShadow: '0 0 6px rgba(0,0,0,0.95)' }}>
      <Bracket size={layout.bracket} style={{ left: edge.left, top: edge.top, borderRight: 0, borderBottom: 0 }} />
      <Bracket size={layout.bracket} style={{ right: edge.right, top: edge.top, borderLeft: 0, borderBottom: 0 }} />
      <Bracket size={layout.bracket} style={{ left: edge.left, bottom: edge.bottom, borderRight: 0, borderTop: 0 }} />
      <Bracket size={layout.bracket} style={{ right: edge.right, bottom: edge.bottom, borderLeft: 0, borderTop: 0 }} />

      <div style={{ position: 'absolute', left: layout.rec.x, top: layout.rec.y, ...panelStyle, padding: `${pad}px`, fontSize: FONT.rec, letterSpacing: 4, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
        <span style={{ color: PALETTE.recordDot, opacity: blink ? 1 : 0.25 }}>●</span> {t(language, 'hud.rec')} {clock(globalSeconds)}
      </div>

      <div style={{ position: 'absolute', right: width - (layout.title.x + layout.title.w), top: layout.title.y, ...panelStyle, padding: `${pad}px`, fontSize: FONT.title, letterSpacing: 3, color: dim, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
        {chapterTitle.toUpperCase()}
      </div>

      {lines.length > 0 && (
        <div style={{ position: 'absolute', left: layout.log.x, top: layout.log.y, ...panelStyle, padding: `${pad}px`, fontSize: FONT.log, lineHeight: `${lineH}px` }}>
          {lines.map((line, i) => {
            const shown = logLine(line, i === last, blink);

            return (
              <div key={i} style={{ color: line.kind === 'status' ? dim : primary, fontWeight: line.kind === 'title' ? 700 : 400, whiteSpace: 'pre' }}>
                {shown.text}
                {shown.cursor && <span style={{ visibility: shown.cursorVisible ? 'visible' : 'hidden' }}>{shown.cursor}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
