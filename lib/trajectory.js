// The trajectory the ship is going to fly around the Moon, drawn on the GPS map: the planned camera path of the whole
// episode. Where the ship has been is "covered", where it is going is "remaining".

import { MAIN_BODY } from './bodies.js';
import { cameraInChapter } from './camera.js';
import { mapPoint, wrapLon } from './gps.js';
import { compile } from './timeline.js';

/**
 * The camera position of the whole episode, one sample every `stepSeconds` (and one at the very end), in global seconds.
 * With `bodyId`, only the chapters that fly around that body: the map of a world shows the path around that world.
 * @returns {{t: number, lonDeg: number, latDeg: number, altitudeKm: number}[]}
 */
export function trajectorySamples(episode, stepSeconds = 1, bodyId = null) {
  const timeline = compile(episode);
  const samples = [];

  episode.chapters.forEach((chapter, i) => {
    if (bodyId !== null && (chapter.body ?? MAIN_BODY) !== bodyId) {
      return;
    }

    const { startSec, endSec } = timeline.chapters[i];
    const length = endSec - startSec;
    const sample = (local) => {
      const { lonDeg, latDeg, altitudeKm } = cameraInChapter(chapter, local);
      samples.push({ t: startSec + local, lonDeg, latDeg, altitudeKm });
    };

    for (let k = samples.length === 0 ? 0 : 1; k * stepSeconds < length - 1e-9; k++) {
      sample(k * stepSeconds);
    }

    sample(length);
  });

  return samples;
}

/** Cuts a path of {lonDeg, latDeg} into pieces at the 180th meridian, which reach the map edges there. Pieces of one point are dropped. */
function pieces(points, w, h) {
  const result = [];
  let current = [];

  points.forEach((p, i) => {
    if (i > 0) {
      const a = points[i - 1];
      const from = wrapLon(a.lonDeg);
      const step = wrapLon(p.lonDeg - a.lonDeg);
      const to = from + step;

      if (to > 180 || to < -180) {
        const east = to > 180;
        const y = ((90 - (a.latDeg + (p.latDeg - a.latDeg) * ((east ? 180 - from : -180 - from) / step))) / 180) * h;
        current.push({ x: east ? w : 0, y });
        result.push(current);
        current = [{ x: east ? 0 : w, y }];
      }
    }

    current.push(mapPoint(p.lonDeg, p.latDeg, w, h));
  });

  result.push(current);

  return result.filter((piece) => piece.length >= 2);
}

/** Direction of travel on the map (radians, screen axes: 0 = east, -PI/2 = north). Looks ahead when the ship stands still. */
function heading(samples, now, w, h) {
  const at = Math.max(0, samples.findLastIndex((s) => s.t <= now));
  const angle = (a, b) => {
    const dx = (wrapLon(b.lonDeg - a.lonDeg) / 360) * w;
    const dy = (-(b.latDeg - a.latDeg) / 180) * h;

    return Math.hypot(dx, dy) > 1e-6 ? Math.atan2(dy, dx) : null;
  };

  for (let j = at; j < samples.length - 1; j++) {
    const found = angle(samples[j], samples[j + 1]);

    if (found !== null) {
      return found;
    }
  }

  for (let j = Math.min(at, samples.length - 1); j > 0; j--) {
    const found = angle(samples[j - 1], samples[j]);

    if (found !== null) {
      return found;
    }
  }

  return 0;
}

/**
 * The trajectory on a map of w x h pixels at global time `now`, `here` being where the ship is.
 * @returns {{covered: {x: number, y: number}[][], remaining: {x: number, y: number}[][], ship: {x: number, y: number, angle: number}}}
 */
export function trajectoryPaths(samples, now, here, w, h) {
  const behind = [...samples.filter((s) => s.t < now), here];
  const ahead = [here, ...samples.filter((s) => s.t > now)];

  return {
    covered: pieces(behind, w, h),
    remaining: pieces(ahead, w, h),
    ship: { ...mapPoint(here.lonDeg, here.latDeg, w, h), angle: heading(samples, now, w, h) },
  };
}

/**
 * 'arriving' until the closest approach to the Moon is over (the end of the lowest stretch of the camera path), 'departing'
 * after it. A ship that is leaving has no destination, so the GPS shows it differently. Needs no mention in the episode file.
 */
export function journeyPhase(samples, now) {
  if (samples.length === 0) {
    return 'arriving';
  }

  const lowest = Math.min(...samples.map((s) => s.altitudeKm));
  const last = samples.findLastIndex((s) => s.altitudeKm <= lowest + 1e-6);

  if (last === 0 && samples.length > 1) {
    return 'departing'; // the lowest point is the very start: the path only climbs, so the ship is leaving from the first frame
  }

  return now > samples[last].t ? 'departing' : 'arriving';
}
