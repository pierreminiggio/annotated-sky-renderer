// Travelling from one world to the next without a cut. The chapter that leaves a world says `ahead: {body}`: the destination is
// drawn in the same scene, behind the ship, and the ship turns to face it (a look with `stay: true`); the next chapter then
// starts with the same view, the same size, the same Sun and the same distance to go. Everything is drawn at the "apparent"
// distances of lib/gaze.js (the true ones are on the GPS), so the origin can shrink to a speck while the destination waits at
// the size the next chapter starts with.

import { bodyOf, bodyStartAltitudeKm } from './bodies.js';
import { apparentAltitudeKm } from './gaze.js';

/** The body a chapter is flying towards (its `ahead`), or null. */
export function aheadBodyOf(episode, chapter) {
  const id = chapter?.ahead?.body;

  return id !== undefined && episode.bodies?.[id] ? { id, ...episode.bodies[id] } : null;
}

/** The enlargement in force in a chapter and the altitude it counts from: the chapter's own (a ship climbing away), else the body's. */
export function enlargementOf(episode, chapter) {
  const body = bodyOf(episode, chapter);

  if (chapter.enlarge) {
    return { enlarge: chapter.enlarge, startAltitudeKm: chapter.enlarge.startAltitudeKm };
  }

  return { enlarge: body.enlarge, startAltitudeKm: body.enlarge ? bodyStartAltitudeKm(episode, body.id) : undefined };
}

/** Centre-to-centre distance (km) from the camera to the destination of an `ahead` chapter: the length of the route minus what the ship has climbed. */
export function hopRemainingKm(episode, chapter, state) {
  const dest = aheadBodyOf(episode, chapter);

  return dest.route.distanceKm - bodyOf(episode, chapter).radiusKm - state.altitudeKm;
}

/** The true altitude above the destination. */
export const aheadAltitudeKm = (episode, chapter, state) => hopRemainingKm(episode, chapter, state) - aheadBodyOf(episode, chapter).radiusKm;

/** How far the destination is drawn from the camera (centre to centre, km): the true altitude, enlarged as the next chapter will enlarge it. */
export function aheadDistanceKm(episode, chapter, state) {
  const dest = aheadBodyOf(episode, chapter);
  const altitude = Math.max(1, aheadAltitudeKm(episode, chapter, state));

  return dest.radiusKm + apparentAltitudeKm(altitude, dest.radiusKm, dest.enlarge, bodyStartAltitudeKm(episode, dest.id));
}

const unit = (v) => v.map((c) => c / Math.hypot(...v));

/** The Sun while the ship turns towards its destination: from the Sun of the world it leaves to the Sun of the one it reaches. */
export function blendSun(from, to, k) {
  if (k <= 0) {
    return from;
  }

  if (k >= 1) {
    return to;
  }

  const a = unit(from);
  const b = unit(to);

  return unit([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k)).map((c) => c * Math.hypot(...from));
}

