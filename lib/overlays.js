// What the observation HUD adds on top of the picture at a given time: target brackets, the time lens, the infrared imager.
import { DEFAULT_LANGUAGE } from './language.js';
import { t as tr } from './i18n.js'; // `t` is a time in this file

export const TARGET_SECONDS = 6;
export const LENS_SECONDS = 8;
export const PHOTO_SECONDS = 8; // how long a photo window stays up by default
export const MAX_KICKER = 14; // the small line above the label of a photo window ("PHOTO" by default)
export const ZOOM_SECONDS = 8; // how long a zoom screen stays up by default
export const SKY_WORLDS = ['jupiter', 'earth']; // what a sky object can be on the zoom screen: a banded giant planet or the Earth
export const SENSOR_FADE = 1.5;
export const EPOCHS = ['lava', 'archive', 'molten'];
export const SENSOR_MODES = ['infrared', 'nearinfrared']; // the infrared imager (the night side) and the 938 nm imager (through a haze: Titan)

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** The infrared imager: the night side is lit up and the picture goes dark green with bright features, like an image intensifier. */
export const infraredFilter = (level) => (level > 0 ? `grayscale(${level}) sepia(${level}) hue-rotate(${85 * level}deg) saturate(${1 + 1.4 * level}) brightness(${1 - 0.25 * level}) contrast(${1 + 0.3 * level})` : 'none');

/** The 938 nm imager: a single grey channel, a little more contrast (the haze itself is lifted by the body's `haze` setting). */
export const nearInfraredFilter = (level) => (level > 0 ? `grayscale(${0.9 * level}) contrast(${1 + 0.18 * level}) brightness(${1 + 0.05 * level})` : 'none');

/** The light on the night side: a little always, much more with the infrared imager. */
export const ambientFor = (infraredLevel) => 0.12 + 0.55 * infraredLevel;

/** Half the side of the brackets around a target: a marker, not an outline (a whole sea would not fit on screen). */
export const bracketHalf = (radiusPx) => Math.min(120, Math.max(30, radiusPx * 0.6));

/** Targets on screen at local time t, each with `appear` (0 to 1, the brackets close in) and `alpha`. */
export function activeTargets(chapter, t) {
  return (chapter.targets ?? [])
    .map((target) => ({ ...target, end: target.at + (target.duration ?? TARGET_SECONDS) }))
    .filter((target) => t >= target.at && t < target.end)
    .map((target) => ({
      lonDeg: target.lonDeg,
      latDeg: target.latDeg,
      object: target.object, // a target can follow a sky object or an asteroid instead of a spot on the surface
      radiusKm: target.radiusKm,
      appear: clamp01((t - target.at) / 0.7),
      alpha: Math.min(1, (t - target.at) / 0.25, (target.end - t) / 0.5),
    }));
}

/** The time lens, if one is open at local time t: epoch, label, where it looks, and how far it is open (0 to 1). */
/**
 * The zoom screens up at time t: a screen showing a magnified view of something too small to see in the main picture (Jupiter,
 * a moon of Mars). It names the object it magnifies and the top corner it sits in; `alpha` fades it in and out.
 */
export function activeZooms(chapter, t) {
  return (chapter.zooms ?? [])
    .map((zoom) => ({ ...zoom, end: zoom.at + (zoom.duration ?? ZOOM_SECONDS) }))
    .filter((zoom) => t >= zoom.at && t < zoom.end)
    .map((zoom) => ({ object: zoom.object, corner: zoom.corner ?? 'top-left', alpha: Math.min(1, (t - zoom.at) / 0.6, (zoom.end - t) / 0.6) }));
}

export function activeLens(chapter, t) {
  for (const lens of chapter.lens ?? []) {
    const end = lens.at + (lens.duration ?? LENS_SECONDS);

    if (t >= lens.at && t < end) {
      return {
        epoch: lens.epoch,
        label: lens.label,
        lonDeg: lens.lonDeg,
        latDeg: lens.latDeg,
        local: t - lens.at,
        open: Math.min(1, (t - lens.at) / 0.6, (end - t) / 0.6),
      };
    }
  }

  return null;
}

/**
 * The photo window, if one is open at local time t: a real picture (an archive map, a photograph) in the slot of the time lens.
 * `asset` names an asset of the episode, `focus` is the point of the picture kept when it is cropped to the square window.
 */
export function activePhoto(chapter, t, language = DEFAULT_LANGUAGE) {
  for (const photo of chapter.photos ?? []) {
    const end = photo.at + (photo.duration ?? PHOTO_SECONDS);

    if (t >= photo.at && t < end) {
      return {
        asset: photo.asset,
        label: photo.label,
        kicker: photo.kicker ?? tr(language, 'hud.photo'),
        focus: photo.focus ?? { x: 0.5, y: 0.5 },
        local: t - photo.at,
        open: Math.min(1, (t - photo.at) / 0.6, (end - t) / 0.6),
      };
    }
  }

  return null;
}

/**
 * How strongly an imager (`mode`: the infrared one by default) is on at local time t (0 to 1). It fades in unless it was already on when the chapter
 * began (from <= 0), and fades out unless it stays on until the chapter ends.
 */
export function sensorLevel(chapter, t, mode = 'infrared') {
  let level = 0;

  for (const sensor of (chapter.sensors ?? []).filter((x) => x.mode === mode)) {
    const to = sensor.to ?? Infinity;
    const fadeIn = sensor.from <= 0 ? 1 : clamp01((t - sensor.from) / SENSOR_FADE);
    const fadeOut = to >= chapter.duration ? 1 : clamp01((to - t) / SENSOR_FADE);

    if (t >= sensor.from && t <= to) {
      level = Math.max(level, Math.min(fadeIn, fadeOut));
    }
  }

  return level;
}
