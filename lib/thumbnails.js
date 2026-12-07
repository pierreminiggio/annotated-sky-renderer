// YouTube thumbnails of an episode (up to three: the first is the default, the others are for YouTube's A/B test in Studio).
// Pure logic only: what is allowed, where the text goes, how big the Moon is on the picture, how a JPEG is fitted under
// YouTube's 2 MB. The picture itself is drawn by remotion/ (a still with the HUD off), and judged by looking at it.

import { DEFAULT_SUN, bodiesOf, extentKm } from './bodies.js';
import { toCartesian } from './camera.js';
import { over } from './contrast.js';
import { nearPlane, planeFar } from './gaze.js';
import { PALETTE, intersects } from './layout.js';
import { ambientFor } from './overlays.js';
import { FOV_DEG, cameraBasis } from './projection.js';

export const MAX_THUMBNAILS = 3; // what YouTube's Test & Compare accepts
export const MAX_LINES = 3;
export const MAX_WORDS = 5;
export const MAX_CHARS = 28; // letters and spaces, all lines together
export const SHIFT_LIMIT = 0.35; // how far the Moon may be moved off the centre, as a fraction of the picture
export const MIN_BODY_HEIGHT = 0.7; // the body's diameter, as a fraction of the picture height
export const MIN_LIT = 0.35; // the share of the visible disc the Sun lights, unless the thumbnail is the infrared night side

// YouTube takes a JPEG/PNG of 2 MB at most and at least 1280x720; a margin is kept under the limit.
export const LIMITS = { maxBytes: 1_900_000, minWidth: 1280, minHeight: 720 };

// ffmpeg's -q:v for JPEG, from the best picture to the smallest file.
export const QSCALES = [2, 3, 4, 6, 8, 11, 15, 20];

export const STYLE = {
  text: '#ffffff',
  outline: '#000000',
  scrim: '#000000', // a dark veil behind the text
  scrimAlpha: 0.55,
  font: 'DejaVu Sans Bold', // installed by the workflows (fonts-dejavu-core)
  advance: 0.8, // width of an upper-case letter in em: a little above the real average, so that a line never overflows
  lineHeight: 1.08,
  marginRatio: 0.04, // of the picture width, on every side
  columnRatio: 0.4, // the text block is at most this wide (of the picture width)
  minFontRatio: 0.09, // of the picture height: still readable in YouTube's small thumbnails
  maxFontRatio: 0.16,
  strokeRatio: 0.07, // thickness of the black outline of the letters, of their size
};

const SIDES = ['left', 'right'];
const VERTICALS = ['top', 'middle', 'bottom'];
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isNumber = (x) => typeof x === 'number' && Number.isFinite(x);

/** The text of a thumbnail on one line of words, or null. */
export const textOf = (thumb) => (thumb?.text?.lines?.length ? thumb.text.lines.join(' ') : null);

/**
 * One entry per thumbnail: a letter (a, b, c), the final JPEG and the still the renderer makes first. The first one is the
 * default: it is the one the content manager sets through the API; the others are for the A/B test.
 */
export function thumbnailPlan(episode) {
  const list = Array.isArray(episode.thumbnails) ? episode.thumbnails : [];

  return list.map((thumb, i) => {
    const variant = String.fromCharCode(97 + i);

    return { variant, name: thumb.name, file: `thumbnail-${variant}.jpg`, still: `thumbnail-${variant}.png`, isDefault: i === 0, thumb };
  });
}

/**
 * Where the body is on the picture: centre and radius in pixels (the camera looks at its centre, `shift` moves it).
 * The altitude counts from the surface of a sphere of `radiusKm`; the disc is that of `extentKm` (the widest part of a flattened or irregular body).
 */
export function bodyDisc(thumb, { width, height }, radiusKm, extent = radiusKm) {
  const r = ((height / 2) * Math.tan(Math.asin(extent / (radiusKm + thumb.camera.altitudeKm)))) / Math.tan((FOV_DEG * Math.PI) / 360);

  return { x: width / 2 + (thumb.shift?.x ?? 0) * width, y: height / 2 + (thumb.shift?.y ?? 0) * height, r };
}

/** The body a thumbnail is about: the one it names (`body`), the episode's default body otherwise. */
export const thumbnailBody = (episode, thumb) => bodiesOf(episode).find((body) => body.id === (thumb.body ?? 'main'));

/**
 * The share of the visible disc that the Sun lights, looking at the body from `camera` (longitude and latitude): 1 when the Sun is
 * behind the camera, 0 when it is behind the body. Longitude 0 faces +z, 90E faces +x (`toCartesian`).
 */
export function litFraction({ lonDeg, latDeg }, sun = DEFAULT_SUN) {
  const view = toCartesian(1, lonDeg, latDeg);
  const length = Math.hypot(...sun);

  return (1 + view.reduce((sum, c, i) => sum + (c * sun[i]) / length, 0)) / 2;
}

/** The corner YouTube covers with the duration badge. */
export function badgeZone(width, height) {
  const x = Math.round(width * 0.8);
  const y = Math.round(height * 0.84);

  return { x, y, w: width - x, h: height - y };
}

/** The thickness of the outline of the letters, in pixels. */
export const strokeWidth = (font) => Math.max(4, Math.round(font * STYLE.strokeRatio));

/** The colour behind the text where the Moon is brightest: the scrim over the brightest Moon. */
export const textBackdrop = () => over(STYLE.scrim, PALETTE.brightestMoon, STYLE.scrimAlpha);

/**
 * The size and place of the text block, or null when the thumbnail has no text. `fits` is false when the longest line
 * would have to be smaller than the minimum to stay in its column.
 * @returns {{font: number, minFont: number, lineHeightPx: number, margin: number, rect: {x: number, y: number, w: number, h: number}, fits: boolean} | null}
 */
export function textLayout(thumb, { width, height }) {
  const lines = thumb?.text?.lines;

  if (!Array.isArray(lines) || lines.length === 0) {
    return null;
  }

  const margin = Math.round(width * STYLE.marginRatio);
  const column = Math.round(width * STYLE.columnRatio);
  const longest = Math.max(...lines.map((line) => line.length));
  const fit = Math.floor(column / (longest * STYLE.advance));
  const font = Math.min(Math.round(height * STYLE.maxFontRatio), fit);
  const lineHeightPx = Math.round(font * STYLE.lineHeight);
  const w = Math.ceil(longest * font * STYLE.advance);
  const h = lines.length * lineHeightPx;
  const x = (thumb.text.side ?? 'right') === 'left' ? margin : width - margin - w;
  const vertical = thumb.text.vertical ?? 'middle';
  const y = vertical === 'top' ? margin : vertical === 'bottom' ? height - margin - h : Math.round((height - h) / 2);
  const minFont = Math.ceil(height * STYLE.minFontRatio);

  return { font, minFont, lineHeightPx, margin, rect: { x, y, w, h }, fits: font >= minFont };
}

const circleHitsRect = (disc, rect) => {
  const nx = Math.max(rect.x, Math.min(disc.x, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(disc.y, rect.y + rect.h));

  return Math.hypot(disc.x - nx, disc.y - ny) < disc.r;
};

/**
 * What is wrong with the picture itself (as opposed to the JSON): a body too small to be recognised in a small thumbnail, a visible side that is mostly night,
 * text too small, in the duration badge's corner, or over the Moon.
 * @returns {string[]}
 */
export function thumbnailProblems(thumb, { width, height, radiusKm, extentKm: extent = radiusKm, sun = DEFAULT_SUN }) {
  const problems = [];
  const disc = bodyDisc(thumb, { width, height }, radiusKm, extent);
  const covered = (disc.r * 2) / height;

  if (covered < MIN_BODY_HEIGHT) {
    problems.push(`the body covers only ${Math.round(covered * 100)}% of the height (at least ${Math.round(MIN_BODY_HEIGHT * 100)}%): lower the altitude.`);
  }

  const lit = litFraction(thumb.camera, sun);

  if (!thumb.infrared && lit < MIN_LIT) {
    problems.push(`the visible side is only ${Math.round(lit * 100)}% lit (at least ${Math.round(MIN_LIT * 100)}%): aim the camera nearer the longitude the Sun lights, or use the infrared imager.`);
  }

  const layout = textLayout(thumb, { width, height });

  if (layout === null) {
    return problems;
  }

  if (!layout.fits) {
    problems.push(`the text is only ${Math.round((layout.font / height) * 100)}% of the height (at least ${Math.round(STYLE.minFontRatio * 100)}%): fewer letters on the longest line, or more lines.`);
  }

  if (intersects(layout.rect, badgeZone(width, height))) {
    problems.push('the text is in the bottom right corner, where YouTube draws the duration badge.');
  }

  if (circleHitsRect(disc, layout.rect)) {
    problems.push('the text covers the body: move it with shift, or put the text on the other side.');
  }

  return problems;
}

/**
 * Finds the best JPEG quality whose file fits under the limit.
 * @param {(qscale: number) => number} encode makes the file with this quality and returns its size in bytes
 * @returns {{qscale: number, bytes: number}}
 */
export function fitJpeg(encode, { steps = QSCALES, maxBytes = LIMITS.maxBytes } = {}) {
  for (const qscale of steps) {
    const bytes = encode(qscale);

    if (bytes <= maxBytes) {
      return { qscale, bytes };
    }
  }

  throw new Error(`The thumbnail does not fit in ${maxBytes} bytes even at the lowest quality.`);
}

/**
 * Everything the Remotion still needs to draw one thumbnail: the camera (the wide lens, looking at the centre of the body), the
 * light, the infrared look, the view offset that moves the body off the centre, and the text block. No HUD.
 * The view offset (pixels) is what a camera with `setViewOffset` needs: it shows the centre of the full picture at (width / 2 - x, height / 2 - y).
 */
export function thumbnailScene(episode, thumb, { width = episode.video.width, height = episode.video.height } = {}) {
  const body = thumbnailBody(episode, thumb);
  const radius = body.radiusKm;
  const state = thumb.camera;
  const ir = thumb.infrared ? 1 : 0;

  return {
    width,
    height,
    body,
    state,
    basis: cameraBasis(state, radius),
    fovDeg: FOV_DEG,
    near: nearPlane(state, radius, false),
    far: planeFar(state, radius),
    lookAt: [0, 0, 0],
    ir,
    ambient: ambientFor(ir),
    sun: body.sun, // undefined: the renderer's default Sun
    viewOffset: { x: -(thumb.shift?.x ?? 0) * width, y: -(thumb.shift?.y ?? 0) * height },
    text: textLayout(thumb, { width, height }),
  };
}

/** The thumbnail files that the assemble step needs and does not find (`exists` tells whether a file name is there). */
export const missingThumbnails = (episode, exists) => thumbnailPlan(episode).map((p) => p.file).filter((file) => !exists(file));

/** Validation of `episode.thumbnails` (called by validateEpisode). */
export function validateThumbnails(episode, fail) {
  const list = episode.thumbnails;

  if (list === undefined) {
    return;
  }

  if (!Array.isArray(list)) {
    fail('thumbnails must be a list.');

    return;
  }

  if (list.length > MAX_THUMBNAILS) {
    fail(`thumbnails: at most ${MAX_THUMBNAILS} (what YouTube's A/B test accepts).`);
  }

  const names = new Set();
  const ids = bodiesOf(episode).map((body) => body.id);

  list.forEach((thumb, i) => {
    const at = `thumbnails[${i}]`;
    let sound = true;
    const bad = (message) => {
      sound = false;
      fail(`${at}: ${message}`);
    };

    if (typeof thumb?.name !== 'string' || !NAME.test(thumb.name)) {
      bad('name must be lowercase words joined by dashes.');
    } else if (names.has(thumb.name)) {
      bad(`duplicate name "${thumb.name}".`);
    } else {
      names.add(thumb.name);
    }

    let body = null;

    if (thumb?.body !== undefined && typeof thumb.body !== 'string') {
      bad('body must be the id of one of episode.bodies (or "main").');
    } else if (!ids.includes(thumb?.body ?? 'main')) {
      bad(`body "${thumb.body}" is not one of episode.bodies.`);
    } else {
      body = thumbnailBody(episode, thumb);
    }

    const camera = thumb?.camera;

    if (!isNumber(camera?.altitudeKm) || camera.altitudeKm <= 0 || !isNumber(camera?.lonDeg) || !isNumber(camera?.latDeg) || Math.abs(camera.latDeg) > 90) {
      bad('camera needs altitudeKm > 0, lonDeg and latDeg (-90 to 90).');
    }

    if (thumb?.shift !== undefined) {
      const { x, y } = thumb.shift ?? {};

      if (!isNumber(x) || !isNumber(y) || Math.abs(x) > SHIFT_LIMIT || Math.abs(y) > SHIFT_LIMIT) {
        bad(`shift needs x and y between -${SHIFT_LIMIT} and ${SHIFT_LIMIT} (fractions of the picture).`);
      }
    }

    if (thumb?.infrared !== undefined && typeof thumb.infrared !== 'boolean') {
      bad('infrared must be true or false.');
    }

    if (thumb?.text !== undefined) {
      validateText(thumb.text, bad);
    }

    const size = { width: episode.video?.width, height: episode.video?.height, radiusKm: body?.radiusKm };

    if (sound && body && isNumber(size.width) && isNumber(size.height) && isNumber(size.radiusKm) && size.radiusKm > 0) {
      for (const problem of thumbnailProblems(thumb, { ...size, extentKm: extentKm(body), sun: body.sun ?? DEFAULT_SUN })) {
        fail(`${at}: ${problem}`);
      }
    }
  });
}

function validateText(text, bad) {
  const lines = text?.lines;

  if (!Array.isArray(lines) || lines.length === 0 || lines.some((line) => typeof line !== 'string')) {
    bad('text.lines must be a list of strings.');

    return;
  }

  if (lines.some((line) => line.trim() === '')) {
    bad('text.lines must not hold an empty line.');
  }

  if (lines.length > MAX_LINES) {
    bad(`text has at most ${MAX_LINES} lines.`);
  }

  const joined = lines.join(' ');

  if (/[<>]/.test(joined)) {
    bad('text must not contain angle brackets.');
  }

  if (joined.split(/\s+/).filter(Boolean).length > MAX_WORDS) {
    bad(`text has at most ${MAX_WORDS} words: a thumbnail is read in a glance.`);
  }

  if (joined.length > MAX_CHARS) {
    bad(`text has at most ${MAX_CHARS} characters.`);
  }

  if (text.side !== undefined && !SIDES.includes(text.side)) {
    bad(`text.side must be left or right.`);
  }

  if (text.vertical !== undefined && !VERTICALS.includes(text.vertical)) {
    bad(`text.vertical must be ${VERTICALS.join(', ')}.`);
  }
}
