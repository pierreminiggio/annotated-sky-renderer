// Where the HUD panels sit and how big the text is. One place for the renderer and for the readability tests.
import { DEFAULT_LANGUAGE } from './language.js';
import { t } from './i18n.js';

export const FONT = { rec: 34, title: 30, altitudeLabel: 24, altitude: 24, log: 34, gps: 24, lensKicker: 24, lensLabel: 32, badge: 28 };

// Portrait (YouTube Shorts, 1080x1920): the video fills the short side of the phone instead of its long side, so the same pixel size
// reads about 20% smaller than in landscape. Every text is 25% bigger there.
export const PORTRAIT_FONT_SCALE = 1.25;
export const FONT_PORTRAIT = Object.fromEntries(Object.entries(FONT).map(([name, size]) => [name, Math.round(size * PORTRAIT_FONT_SCALE)]));

export const isPortrait = (width, height) => height > width;
export const fontFor = (width, height) => (isPortrait(width, height) ? FONT_PORTRAIT : FONT);

// Where YouTube draws its own interface over a 1080x1920 Short: search and menu on top, channel, title and sound at the bottom, the
// buttons down the right. Sources disagree (Google's stricter guidance for ads asks for 288 / 672 / 48 / 192; measured on the Shorts app:
// 154 / 461 / 65 / 173). The HUD must be centred, so the two sides share one margin, between the left (65) and the right (173) ones:
// the buttons only touch it a little. Everything the viewer must read stays inside, in pixels at 1080x1920.
export const SHORTS_SAFE = { top: 154, bottom: 461, side: 120 };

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
export function gpsLayout(panelW, font = FONT) {
  const pad = 10;
  const inner = panelW - 2 * pad;
  const visual = { x: pad, y: pad, w: inner, h: Math.round(inner / 2) };
  const icon = { x: visual.x + 6, y: visual.y + 6, w: 30, h: 30 };
  const rowY = visual.y + visual.h + 6;
  const rowH = Math.ceil(2 * font.gps * 1.25);
  const coords = { x: pad, y: rowY, w: Math.ceil(16 * font.gps * 0.602), h: rowH }; // "89.9° S 179.9° W", monospace
  const altitudeW = inner - coords.w - 8;
  const altitude = { x: pad + inner - altitudeW, y: rowY, w: altitudeW, h: rowH };

  return { pad, inner, icon, visual, coords, altitude, height: rowY + rowH + pad };
}

/**
 * Rectangles (in pixels) of every HUD element for a picture size and a number of log lines, with the fonts and the corner frame that
 * go with them. Landscape for the long episodes, portrait for the Shorts.
 */
export function hudLayout(width, height, logLines) {
  return isPortrait(width, height) ? portraitLayout(width, height, logLines) : landscapeLayout(width, height, logLines);
}

/** How many characters fit on the label of the time lens (letter spacing 2, 18 px of padding on each side of the header). */
export const lensLabelColumns = (layout) => Math.floor((layout.lensHeader.w - 36) / (layout.font.lensLabel * 0.602 + 2));

/** The IR imager badge: its text is a dot, a space and "IR IMAGER ON" (in the language), letter spacing 6. */
export const badgeWidth = (layout, language = DEFAULT_LANGUAGE, key = 'hud.irImagerOn') => `● ${t(language, key)}`.length * (layout.font.badge * 0.602 + 6);

/** The font size of a monospace label (letter spacing 1) that must fit on one line of `width` pixels, never above `maxFont`. */
export const fitLabelFont = (width, label, maxFont) => Math.min(maxFont, Math.floor((width / label.length - 1) / 0.602));

/** How many monospace characters fit on one line of the typed log. */
export const logColumns = (layout) => Math.floor((layout.log.w - 2 * layout.pad) / (layout.font.log * 0.602));

function landscapeLayout(width, height, logLines) {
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
    font: FONT,
    frame: { x: m, y: m, w: width - 2 * m, h: height - 2 * m }, // the corner brackets
    bracket: 90,
    center: { x: width / 2, y: height / 2 }, // where the camera looks: the middle of the picture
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
    badge: { x: 0, y: 46, w: width, align: 'center', lineHeight: null }, // the IR imager badge, centred at the top
  };
}

/**
 * The portrait HUD, inside the Shorts safe box. From the top: REC, then the chapter title (right aligned); from the bottom: the typed
 * log (full width, grows upwards), the GPS above it on the right, then the time lens above the GPS. The GPS and the lens are placed
 * for a log of 4 lines, so they never move while the log types.
 */
function portraitLayout(width, height, logLines) {
  const font = FONT_PORTRAIT;
  const kx = width / 1080;
  const ky = height / 1920;
  const safe = { x: Math.round(SHORTS_SAFE.side * kx), y: Math.round(SHORTS_SAFE.top * ky) };
  safe.w = width - 2 * safe.x;
  safe.h = height - safe.y - Math.round(SHORTS_SAFE.bottom * ky);
  const right = safe.x + safe.w;
  const bottom = safe.y + safe.h;
  const pad = 14;
  const gap = 14;
  const lineH = Math.round(font.log * 1.4);
  const logH = logLines * lineH + 2 * pad;
  const fullLogH = 4 * lineH + 2 * pad;
  const gpsW = Math.round(480 * kx);
  const gpsH = gpsLayout(gpsW, font).height;
  const gpsY = bottom - fullLogH - gap - gpsH;
  const lensSize = Math.round(width * 0.35);
  const lensTop = gpsY - 20 - lensSize;
  const lensHeaderH = Math.ceil(12 + font.lensKicker * 1.2 + font.lensLabel * 1.2); // padding 6 + 6, a kicker line and a label line
  const rec = { x: safe.x, y: safe.y, w: Math.round(390 * kx), h: Math.round(font.rec * 1.2 + 2 * pad) };
  const title = { x: safe.x, y: rec.y + rec.h + 10, w: safe.w, h: Math.round(font.title * 1.1 + 2 * pad) };

  return {
    font,
    frame: { x: safe.x - 24, y: safe.y - 24, w: safe.w + 48, h: safe.h + 48 }, // the corner brackets, just outside the safe box
    bracket: 60,
    center: { x: width / 2, y: Math.round(safe.y + safe.h / 2) }, // the camera looks at the middle of the safe box, not of the picture
    safe,
    m: safe.x,
    inset: safe.x + pad,
    pad,
    lineH,
    textBottom: height - bottom,
    rec,
    title,
    log: { x: safe.x, y: bottom - logH, w: safe.w, h: logH },
    gps: { x: right - gpsW, y: gpsY, w: gpsW, h: gpsH },
    lens: { x: Math.round((width - lensSize) / 2), y: lensTop, w: lensSize, h: lensSize },
    lensHeader: { x: safe.x, y: lensTop - lensHeaderH - 12, w: safe.w, h: lensHeaderH }, // 12 px clear of the lens corner marks
    badge: { x: rec.x + rec.w + 10, y: rec.y, w: right - (rec.x + rec.w + 10), h: rec.h, align: 'right', lineHeight: rec.h }, // on the REC row, right aligned
  };
}

/**
 * The zoom screen: a square magnified picture under a one-line header, in a top corner under the REC / title panels (in portrait: in
 * the slot of the time lens).
 * `picture` is the square inside.
 */
export function zoomRect(width, height, corner = 'top-left') {
  const layout = hudLayout(width, height, 1);

  if (isPortrait(width, height)) {
    // portrait: the zoom screen takes the slot of the time lens and of the photo window (one window at a time): its picture is
    // the lens square, its header the strip above it. There is no room for a top corner, so `corner` does not matter.
    const header = Math.ceil(layout.font.lensKicker * 1.2 + 16);
    const { x, y, w } = layout.lens;

    return { x, y: y - header, w, h: w + header, header: { x, y: y - header, w, h: header }, picture: { x, y, w, h: w } };
  }

  const size = Math.round(height * 0.3);
  const header = Math.round(height * 0.045);
  const y = layout.rec.y + layout.rec.h + 20;
  const x = corner === 'top-right' ? layout.title.x + layout.title.w - size : layout.rec.x;

  return { x, y, w: size, h: size + header, header: { x, y, w: size, h: header }, picture: { x, y: y + header, w: size, h: size } };
}
