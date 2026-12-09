// The map of the region the ship crosses (the asteroid belt between Mars and Jupiter), used as the GPS while the ship travels from one
// world to the next. It is a top-down chart zoomed on the leg being flown, not on the whole ring around the Sun: the origin at the left
// of the panel, the destination at the right, the ship between them, the arcs of the orbits and the belt as a band of dots behind.
//
// The stops are drawn lined up on one ray from the Sun, at the distances of their orbits: that is how the journey is flown (outwards,
// from stop to stop) and the legs add up to the route lengths of the GPS. Real planets and asteroids are at other places on their
// orbits: the map shows the distances from the Sun, not where each one is on that day.

import { MAIN_BODY, bodyOf } from './bodies.js';
import { hashSeed, mulberry32 } from './prng.js';
import { aheadAltitudeKm } from './transit.js';

export const AU_KM = 149597870.7;
export const BELT_FILL = 0.7; // the leg takes this fraction of the width of the map (room for the names and for the ship's nose)
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const FADE_S = 0.6;

/**
 * The window in which the map is the GPS at local time t of a chapter ({at, duration} or none). It fades in unless it starts with the
 * chapter (the ship was already on the map in the chapter before) and fades out unless it lasts until the chapter ends (the next
 * chapter carries on with the map): at a handover nothing blinks.
 */
export function activeSolarMap(chapter, t) {
  const window = chapter.solarMap;

  if (!window) {
    return null;
  }

  const at = window.at ?? 0;
  const end = at + (window.duration ?? chapter.duration - at);

  if (t < at || t >= end) {
    return null;
  }

  const fadeIn = at > 0 ? (t - at) / FADE_S : 1;
  const fadeOut = end < chapter.duration - 1e-9 ? (end - t) / FADE_S : 1;

  return { open: clamp01(Math.min(fadeIn, fadeOut)), local: t - at };
}

const stopOf = (cfg, id) => cfg.stops.find((s) => s.body === id);
const nameOf = (episode, id) => (id === MAIN_BODY ? episode.body.name : episode.bodies[id].name).toUpperCase();
const isArriving = (chapter) => chapter.camera.to.altitudeKm < chapter.camera.from.altitudeKm;

/**
 * The leg the ship is flying in a chapter: from the world it left to the one it is flying to, as {from, to} = {name, au}.
 * A chapter that leaves a world for another (`ahead`) and one that arrives at a world (the approach) fly the leg between two stops;
 * the last chapter, leaving the last stop, flies on to the last orbit of the map (Jupiter).
 */
export function legOf(episode, chapterIndex) {
  const cfg = episode.solarMap;
  const chapter = episode.chapters[chapterIndex];
  const id = chapter.body ?? MAIN_BODY;
  const index = cfg.stops.findIndex((s) => s.body === id);
  const stop = (stopId) => ({ name: nameOf(episode, stopId), au: stopOf(cfg, stopId).au });

  if (chapter.ahead) {
    return { from: stop(id), to: stop(chapter.ahead.body) };
  }

  if (isArriving(chapter) && index > 0) {
    return { from: stop(cfg.stops[index - 1].body), to: stop(id) };
  }

  const end = cfg.orbits.at(-1);

  return { from: stop(id), to: { name: end.name, au: end.au } };
}

/** How far from the Sun the ship is (AU), on the ray of the stops, at the true camera state of a chapter. */
export function shipAu(episode, chapterIndex, state) {
  const cfg = episode.solarMap;
  const chapter = episode.chapters[chapterIndex];
  const body = bodyOf(episode, chapter);
  const index = cfg.stops.findIndex((s) => s.body === (chapter.body ?? MAIN_BODY));
  const stop = cfg.stops[index];
  const distance = body.radiusKm + state.altitudeKm;

  if (chapter.ahead) {
    const dest = episode.bodies[chapter.ahead.body];
    const there = stopOf(cfg, chapter.ahead.body);

    return stop.au + (there.au - stop.au) * clamp01(distance / dest.route.distanceKm);
  }

  if (isArriving(chapter) && index > 0 && body.route) {
    return stop.au - (stop.au - cfg.stops[index - 1].au) * clamp01(distance / body.route.distanceKm);
  }

  return stop.au + distance / AU_KM; // leaving with the destination too far to count: it drifts outwards along the ray
}

/**
 * The "distance to destination" of the GPS (km): the altitude above the world ahead, the same number the next chapter will show as its
 * altitude. Flying on to the last orbit of the map (no world there) it is the distance to that orbit on the ray.
 */
export function beltDistanceKm(episode, chapterIndex, state) {
  const chapter = episode.chapters[chapterIndex];

  if (chapter.ahead) {
    return aheadAltitudeKm(episode, chapter, state);
  }

  const leg = legOf(episode, chapterIndex);

  if (isArriving(chapter)) {
    return state.altitudeKm;
  }

  return Math.max(0, (leg.to.au - shipAu(episode, chapterIndex, state)) * AU_KM);
}

/**
 * Where everything goes on a map of `w` x `h` pixels (the visual area of the GPS) for a leg: the ray of the journey is horizontal, the
 * origin and the destination are placed so that the leg fills BELT_FILL of the width, and everything else follows at the same scale.
 * `at(au, angleDeg)` is a point on the orbit of that radius, the angle counted from the ray (counter-clockwise, as seen from above).
 */
export function beltLayout(cfg, leg, w, h, seed = 'belt') {
  const pxPerAu = (BELT_FILL * w) / (leg.to.au - leg.from.au);
  const mid = (leg.from.au + leg.to.au) / 2;
  const rayY = Math.round(h * 0.58);
  const sun = { x: w / 2 - mid * pxPerAu, y: rayY };
  const at = (au, angleDeg = 0) => {
    const a = (angleDeg * Math.PI) / 180;

    return { x: sun.x + au * pxPerAu * Math.cos(a), y: sun.y - au * pxPerAu * Math.sin(a) };
  };
  // an arc is worth drawing when its circle crosses the picture: between the nearest and the farthest points of the picture from the Sun
  const nearest = Math.hypot(Math.max(0, -sun.x, sun.x - w), Math.max(0, -sun.y, sun.y - h));
  const farthest = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - sun.x, y - sun.y)));
  const arc = (au) => (au * pxPerAu >= nearest && au * pxPerAu <= farthest ? { au, r: au * pxPerAu } : null);

  const inner = cfg.belt.innerAu * pxPerAu;
  const outer = cfg.belt.outerAu * pxPerAu;
  const random = mulberry32(hashSeed(`${seed}:${leg.from.name}:${leg.to.name}`));
  const dots = [];

  for (let i = 0; i < Math.round((w * h) / (cfg.beltDotPx ?? 380)); i++) {
    const p = { x: 4 + random() * (w - 8), y: 4 + random() * (h - 8) };
    const r = Math.hypot(p.x - sun.x, p.y - sun.y);

    if (r >= inner && r <= outer) {
      dots.push(p);
    }
  }

  const arcs = [...cfg.stops.map((s) => s.au), ...cfg.orbits.map((o) => o.au)].map(arc).filter(Boolean);
  const named = [...cfg.orbits.map((o) => ({ name: o.name, au: o.au }))];
  const marks = [leg.from, leg.to].map((s, i) => ({ ...s, ...at(s.au), role: i === 0 ? 'from' : 'to' }));
  // a swarm out of the picture (Jupiter's Trojans are 60 degrees away on the orbit, far off a map of the leg) is flagged where its orbit leaves the picture
  const flags = (cfg.swarms ?? []).filter((s) => s.name).map((swarm) => {
    const p = at(swarm.au, swarm.angleDeg);

    if (p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h) {
      return { name: swarm.name, ...p, up: swarm.angleDeg > 0, inside: true };
    }

    const edge = swarm.angleDeg > 0 ? 0 : h;
    const x = sun.x + Math.sqrt(Math.max(0, (swarm.au * pxPerAu) ** 2 - (sun.y - edge) ** 2));

    return x > 8 && x < w - 8 ? { name: swarm.name, x, y: edge, up: swarm.angleDeg > 0, inside: false } : null;
  }).filter(Boolean);

  return { w, h, pxPerAu, sun, at, rayY, belt: { inner, outer, dots }, arcs, marks, flags, start: at(leg.from.au), end: at(leg.to.au), named };
}

/** The ship on the map: on the ray, pointing outwards (to the right). */
export function beltShip(layout, au, size = 12) {
  return { ...layout.at(au), size, angle: 0 };
}
