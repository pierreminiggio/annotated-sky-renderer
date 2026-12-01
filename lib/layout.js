// Where the HUD panels sit and how big the text is. One place for the renderer and for the readability tests.

export const FONT = { rec: 34, title: 30, altitudeLabel: 26, altitude: 60, log: 34, gps: 24, lensKicker: 24, lensLabel: 32, badge: 28 };

// Text colours are chosen to stay readable (WCAG AA) on the brightest part of the Moon behind a dark panel.
export const PALETTE = {
  text: { primary: '#c8ffe4', dim: '#a6e6c8', lens: '#ffb27a' },
  recordDot: '#ff6b6b',
  panel: '#02100a',
  panelAlpha: 0.7,
  brightestMoon: '#ecece6',
};

export const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Rectangles (in pixels) of every HUD element for a picture size and a number of log lines. */
export function hudLayout(width, height, logLines) {
  const m = Math.round(width * 0.035);
  const inset = m + 120;
  const pad = 14;
  const textBottom = m + 20;
  const right = width - inset + pad;
  const lineH = Math.round(FONT.log * 1.4);
  const altH = 128;
  const logH = logLines * lineH + 2 * pad;
  const altitude = { x: right - 380, y: height - textBottom + pad - altH, w: 380, h: altH };
  const gpsH = Math.round(height * 0.285);
  const lensSize = Math.round(height * 0.4);
  const lensTop = Math.round(height * 0.4 - lensSize / 2);

  return {
    m,
    inset,
    pad,
    lineH,
    textBottom,
    rec: { x: inset - pad, y: m - 2, w: 330, h: 70 },
    title: { x: right - 640, y: m - 2, w: 640, h: 66 },
    altitude,
    log: { x: inset - pad, y: height - textBottom + pad - logH, w: Math.round(width * 0.61), h: logH },
    gps: { x: right - Math.round(width * 0.2), y: altitude.y - 12 - gpsH, w: Math.round(width * 0.2), h: gpsH },
    lens: { x: Math.round((width - lensSize) / 2), y: lensTop, w: lensSize, h: lensSize },
    lensHeader: { x: Math.round(width / 2 - 500), y: lensTop - 80, w: 1000, h: 76 },
  };
}
