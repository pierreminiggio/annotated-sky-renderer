// The ship's GPS: it picks the order of magnitude that gives the best context. Far away it is the Earth-Moon route,
// close up it is a map of the Moon showing where the camera is.

export const EARTH_MOON_KM = 384400; // mean distance between the centres of the Earth and the Moon
export const ROUTE_ABOVE_KM = 4000; // above this altitude only the route is shown...
export const MOON_BELOW_KM = 2800; // ...below this only the Moon map; a crossfade in between

const clamp01 = (x) => Math.min(1, Math.max(0, x));

export const BLINK_PERIOD_S = 3; // the route line blinks slowly (the REC dot blinks twice a second)
export const BLINK_MIN = 0.4; // ...and never goes fully out
export const NEAR_SIDE_TURN = -0.9; // radians about y: the little Moon shows longitude 0 to the viewer, tilted towards the Earth on its left
const EARTH_SPIN_RAD_PER_S = 0.15; // one turn in about 42 s

/**
 * How far along the Earth-Moon route the ship is (0 = Earth, 1 = touching the Moon). The axis is logarithmic in the
 * distance to the Moon's centre: on a linear axis the whole approach would be a pixel.
 */
export function routeProgress(altitudeKm, radiusKm, earthMoonKm = EARTH_MOON_KM) {
  const d = Math.max(radiusKm, Math.min(earthMoonKm, altitudeKm + radiusKm));

  return clamp01(Math.log(earthMoonKm / d) / Math.log(earthMoonKm / radiusKm));
}

/** Opacity of the route view and of the Moon map at an altitude (they add up to 1). */
export function gpsView(altitudeKm) {
  const route = clamp01((altitudeKm - MOON_BELOW_KM) / (ROUTE_ABOVE_KM - MOON_BELOW_KM));

  return { route, moon: 1 - route };
}

/** Opacity of the route line at a time: a slow cosine between full and BLINK_MIN. */
export const routeBlink = (seconds) => BLINK_MIN + (1 - BLINK_MIN) * (0.5 + 0.5 * Math.cos((2 * Math.PI * seconds) / BLINK_PERIOD_S));

/** The little Earth's rotation (radians). */
export const earthSpin = (seconds) => seconds * EARTH_SPIN_RAD_PER_S;

/**
 * Where everything of the route strip sits, in pixels of the visual area (`w` x `areaH`, the same area the Moon map takes
 * when close). `progress` is routeProgress. The line runs from the Earth to the Moon; the ship rides on it, the part behind
 * the ship is the covered distance and the part in front of it what is left.
 */
export function routeStripLayout(w, areaH, progress) {
  const y = areaH * 0.42;
  const margin = 4;
  const gap = 5;
  const earth = { r: 24, y };
  const moon = { r: 11, y };
  earth.x = margin + earth.r;
  moon.x = w - margin - moon.r;
  const line = { x0: earth.x + earth.r + gap, x1: moon.x - moon.r - gap, y };
  const size = 16; // half the length of the ship
  const x = line.x0 + size + (line.x1 - line.x0 - 2 * size) * clamp01(progress);

  return {
    earth,
    moon,
    line,
    covered: { x0: line.x0, x1: x, y },
    remaining: { x0: x, x1: line.x1, y },
    ship: { x, y, size, angle: 0 },
  };
}

const wrapPi = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/**
 * The one ship, between its place on the route line (t = 0) and on the Moon map (t = 1), turning the short way round.
 * Ships are {x, y, size, angle}; `t` is gpsView(...).moon.
 */
export function shipBetween(onRoute, onMap, t) {
  if (t <= 0) {
    return { ...onRoute };
  }

  if (t >= 1) {
    return { ...onMap };
  }

  return {
    x: onRoute.x + (onMap.x - onRoute.x) * t,
    y: onRoute.y + (onMap.y - onRoute.y) * t,
    size: onRoute.size + (onMap.size - onRoute.size) * t,
    angle: onRoute.angle + wrapPi(onMap.angle - onRoute.angle) * t,
  };
}

/** -180 (excluded) to 180. */
export const wrapLon = (lonDeg) => {
  const l = ((((lonDeg + 180) % 360) + 360) % 360) - 180;

  return l === -180 ? 180 : l;
};

/** The hemisphere that always faces Earth is centred on longitude 0. */
export const side = (lonDeg) => (Math.abs(wrapLon(lonDeg)) <= 90 ? 'NEAR SIDE' : 'FAR SIDE');

/** "12.3° N 45.1° E" */
export function formatCoords(latDeg, lonDeg) {
  const lon = wrapLon(lonDeg);

  return `${Math.abs(latDeg).toFixed(1)}° ${latDeg >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? 'E' : 'W'}`;
}

/** A point on a flat equirectangular map of the given size (longitude 0 in the middle). */
export function mapPoint(lonDeg, latDeg, w, h) {
  return { x: ((wrapLon(lonDeg) + 180) / 360) * w, y: ((90 - latDeg) / 180) * h };
}

/**
 * What the camera can see on the map, as one or two rectangles (two when it crosses the 180° meridian):
 * a square of the angular radius of the horizon, stretched in longitude near the poles, cut at the map edges.
 */
export function footprintRects(lonDeg, latDeg, altitudeKm, radiusKm, w, h) {
  const half = (Math.acos(radiusKm / (radiusKm + altitudeKm)) * 180) / Math.PI;
  const lonHalf = Math.min(180, half / Math.max(0.05, Math.cos((latDeg * Math.PI) / 180)));
  const top = Math.max(-90, Math.min(90, latDeg + half));
  const bottom = Math.max(-90, Math.min(90, latDeg - half));
  const y = ((90 - top) / 180) * h;
  const rh = ((top - bottom) / 180) * h;
  const centre = wrapLon(lonDeg);
  const left = centre - lonHalf;
  const right = centre + lonHalf;
  const rect = (a, b) => ({ x: ((a + 180) / 360) * w, y, w: ((b - a) / 360) * w, h: rh });

  if (left < -180) {
    return [rect(-180, right), rect(left + 360, 180)];
  }

  if (right > 180) {
    return [rect(left, 180), rect(-180, right - 360)];
  }

  return [rect(left, right)];
}
