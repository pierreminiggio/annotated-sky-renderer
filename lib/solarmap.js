// The map of the whole region the ship crosses (the asteroid belt between Mars and Jupiter): the Sun at the middle, the orbits of
// the planets at the two ends of the trip, the belt as a band, the swarms of Jupiter's Trojans, and the stops of the journey with the
// ship on its way. It is a top-down chart, drawn like the other HUD panels (the corner opposite the zoom screen), so that the viewer
// sees where the ship is going and how much room there is around it.
//
// The stops are drawn lined up on one ray from the Sun, at the distances of their orbits: that is how the journey is flown (outwards,
// from stop to stop) and the legs add up to the route lengths of the GPS. Real planets and asteroids are at other places on their
// orbits: the map shows the distances from the Sun, not where each one is on that day.

import { MAIN_BODY, bodyOf } from './bodies.js';
import { hashSeed, mulberry32 } from './prng.js';

export const AU_KM = 149597870.7;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** The map window open at local time t of a chapter ({at, duration} or none); it fades in and out like the other windows. */
export function activeSolarMap(chapter, t) {
  const window = chapter.solarMap;

  if (!window) {
    return null;
  }

  const end = window.at + (window.duration ?? chapter.duration - window.at);

  if (t < window.at || t >= end) {
    return null;
  }

  return { open: Math.min(1, (t - window.at) / 0.6, (end - t) / 0.6), local: t - window.at };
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
    const there = cfg.stops.find((s) => s.body === chapter.ahead.body);

    return stop.au + (there.au - stop.au) * clamp01(distance / dest.route.distanceKm);
  }

  const arriving = chapter.camera.to.altitudeKm < chapter.camera.from.altitudeKm;

  if (arriving && index > 0 && body.route) {
    return stop.au - (stop.au - cfg.stops[index - 1].au) * clamp01(distance / body.route.distanceKm);
  }

  return stop.au + distance / AU_KM; // orbiting or leaving with nowhere to go yet: it drifts outwards along the ray
}

/** The next stop of the ship at a chapter: the world it is flying to, or the one it is around. */
export function nextStop(episode, chapterIndex) {
  const chapter = episode.chapters[chapterIndex];
  const id = chapter.ahead?.body ?? chapter.body ?? MAIN_BODY;
  const stop = episode.solarMap.stops.find((s) => s.body === id);

  return { ...stop, name: id === MAIN_BODY ? episode.body.name : episode.bodies[id].name };
}

/**
 * Where everything goes on a square picture of `size` pixels. The Sun is at the middle, `ray` (degrees, 0 = to the right, counter-clockwise)
 * is the direction of the journey; the scale makes `maxAu` reach the edge.
 */
export function solarLayout(cfg, size, seed = 'solar') {
  const centre = { x: size / 2, y: size / 2 };
  const pxPerAu = (size / 2 - 8) / cfg.maxAu;
  const ray = ((cfg.rayDeg ?? 0) * Math.PI) / 180;
  const at = (au, angleDeg = 0) => {
    const a = ray + (angleDeg * Math.PI) / 180;

    return { x: centre.x + au * pxPerAu * Math.cos(a), y: centre.y - au * pxPerAu * Math.sin(a) };
  };
  const random = mulberry32(hashSeed(seed));
  const dots = (count, spread) => Array.from({ length: count }, () => spread(random));
  const belt = dots(cfg.beltDots ?? 700, (r) => at(cfg.belt.innerAu + (cfg.belt.outerAu - cfg.belt.innerAu) * r(), r() * 360));
  const swarms = (cfg.swarms ?? []).map((swarm) => ({
    name: swarm.name,
    centre: at(swarm.au, swarm.angleDeg),
    // a swarm is a long cloud along the orbit of Jupiter, a bit thicker in the middle
    dots: dots(cfg.swarmDots ?? 90, (r) => at(swarm.au + (r() + r() + r() - 1.5) * 0.28, swarm.angleDeg + (r() + r() - 1) * 16)),
  }));

  return {
    size,
    centre,
    pxPerAu,
    at,
    sun: centre,
    orbits: cfg.orbits.map((orbit) => ({ name: orbit.name, r: orbit.au * pxPerAu, dot: at(orbit.au, orbit.angleDeg ?? 0) })),
    belt: { inner: cfg.belt.innerAu * pxPerAu, outer: cfg.belt.outerAu * pxPerAu, dots: belt },
    swarms,
    stops: cfg.stops.map((stop) => ({ ...stop, ...at(stop.au) })),
    end: at(cfg.orbits.at(-1).au), // the ray ends on the orbit of Jupiter
    start: at(cfg.stops[0].au),
  };
}

/** The ship on the map: its place on the ray and the way it points (outwards). */
export function solarShip(layout, au, cfg) {
  const p = layout.at(au);

  return { ...p, angle: -(((cfg.rayDeg ?? 0) * Math.PI) / 180) };
}
