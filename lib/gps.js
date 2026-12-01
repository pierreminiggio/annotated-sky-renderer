// The ship's GPS: it picks the order of magnitude that gives the best context. Far away it is the Earth-Moon route,
// close up it is a map of the Moon showing where the camera is.

export const EARTH_MOON_KM = 384400; // mean distance between the centres of the Earth and the Moon
export const ROUTE_ABOVE_KM = 4000; // above this altitude only the route is shown...
export const MOON_BELOW_KM = 2800; // ...below this only the Moon map; a crossfade in between

const clamp01 = (x) => Math.min(1, Math.max(0, x));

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

/** -180 (excluded) to 180. */
export const wrapLon = (lonDeg) => {
  const l = ((((lonDeg + 180) % 360) + 360) % 360) - 180;

  return l === -180 ? 180 : l;
};

/** The hemisphere that always faces Earth is centred on longitude 0. */
export const side = (lonDeg) => (Math.abs(wrapLon(lonDeg)) <= 90 ? 'NEAR SIDE' : 'FAR SIDE');

/** "12.3° N  45.1° E" */
export function formatCoords(latDeg, lonDeg) {
  const lon = wrapLon(lonDeg);

  return `${Math.abs(latDeg).toFixed(1)}° ${latDeg >= 0 ? 'N' : 'S'}  ${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? 'E' : 'W'}`;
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
