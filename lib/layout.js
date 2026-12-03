// Where the HUD panels sit and how big the text is. One place for the renderer and for the readability tests.

export const FONT = { rec: 34, title: 30, altitudeLabel: 24, altitude: 24, log: 34, gps: 24, lensKicker: 24, lensLabel: 32, badge: 28 };

// Text colours are chosen to stay readable (WCAG AA) on the brightest part of the Moon behind a dark panel.
export const PALETTE = {
  text: { primary: '#c8ffe4', dim: '#a6e6c8', lens: '#ffb27a' },
  recordDot: '#ff6b6b',
  panel: '#02100a',
  panelAlpha: 0.7,
  brightestMoon: '#ecece6',
  // The route line of the GPS: what is behind the ship is dark grey, what is left is light grey (drawn on a black outline).
  sun: '#ffd36e', // the Sun icon on the route
  route: { covered: '#757b81', remaining: '#dfe3e6', outline: '#000000' },
};

export const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Inside the GPS panel (pixels, from its top left corner): the visual area (route strip far away, Moon map close up: the same
 * rectangle) with the corner icon (compass / Sun) in its top left corner, then one row of text: the coordinates on the left, the altitude on the right.
 * `height` is what the panel needs.
 */
export function gpsLayout(panelW) {
  const pad = 10;
  const inner = panelW - 2 * pad;
  const visual = { x: pad, y: pad, w: inner, h: Math.round(inner / 2) };
  const icon = { x: visual.x + 6, y: visual.y + 6, w: 30, h: 30 };
  const rowY = visual.y + visual.h + 6;
  const rowH = Math.ceil(2 * FONT.gps * 1.25);
  const coords = { x: pad, y: rowY, w: Math.ceil(16 * FONT.gps * 0.602), h: rowH }; // "89.9° S 179.9° W", monospace
  const altitudeW = inner - coords.w - 8;
  const altitude = { x: pad + inner - altitudeW, y: rowY, w: altitudeW, h: rowH };

  return { pad, inner, icon, visual, coords, altitude, height: rowY + rowH + pad };
}

/** Rectangles (in pixels) of every HUD element for a picture size and a number of log lines. */
export function hudLayout(width, height, logLines) {
  const m = Math.round(width * 0.035);
  const inset = m + 120;
  const pad = 14;
  const textBottom = m + 20;
  const right = width - inset + pad;
  const lineH = Math.round(FONT.log * 1.4);
  const logH = logLines * lineH + 2 * pad;
  const gpsW = Math.round(width * 0.2);
  const gpsH = gpsLayout(gpsW).height;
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
    log: { x: inset - pad, y: height - textBottom + pad - logH, w: Math.round(width * 0.61), h: logH },
    gps: { x: right - gpsW, y: height - textBottom + pad - gpsH, w: gpsW, h: gpsH }, // bottom right; it shows the altitude too
    lens: { x: Math.round((width - lensSize) / 2), y: lensTop, w: lensSize, h: lensSize },
    lensHeader: { x: Math.round(width / 2 - 500), y: lensTop - 80, w: 1000, h: 76 },
  };
}

/**
 * The zoom screen: a square magnified picture under a one-line header, in a top corner under the REC / title panels.
 * `picture` is the square inside.
 */
export function zoomRect(width, height, corner = 'top-left') {
  const layout = hudLayout(width, height, 1);
  const size = Math.round(height * 0.3);
  const header = Math.round(height * 0.045);
  const y = layout.rec.y + layout.rec.h + 20;
  const x = corner === 'top-right' ? layout.title.x + layout.title.w - size : layout.rec.x;

  return { x, y, w: size, h: size + header, header: { x, y, w: size, h: header }, picture: { x, y: y + header, w: size, h: size } };
}
