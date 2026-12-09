// The ship's GPS: it picks the order of magnitude that gives the best context. Far away it is the Earth-Moon route,
// close up it is a map of the Moon showing where the camera is.
import { DEFAULT_LANGUAGE } from './language.js';
import { t } from './i18n.js';

export const EARTH_MOON_KM = 384400; // mean distance between the centres of the Earth and the Moon
export const ROUTE_ABOVE_KM = 4000; // above this altitude only the route is shown...
export const MOON_BELOW_KM = 2800; // ...below this only the Moon map; a crossfade in between

const clamp01 = (x) => Math.min(1, Math.max(0, x));

export const BLINK_PERIOD_S = 3; // the route line blinks slowly (the REC dot blinks twice a second)
export const BLINK_MIN = 0.4; // ...and never goes fully out
export const NEAR_SIDE_TURN = -0.9; // radians about y: the little Moon shows longitude 0 to the viewer, tilted towards the Earth on its left
const EARTH_SPIN_RAD_PER_S = 0.15; // one turn in about 42 s

// The Sun: one light for the 3D Earth and Moon (x right, y up, z towards the viewer) and the Sun icon, so they always agree.
export const SUN_LIGHT = [-150, 120, 250];
export const SUN_ANGLE = Math.atan2(-SUN_LIGHT[1], SUN_LIGHT[0]); // towards the Sun on screen (0 = right, y down): up and to the left

/**
 * How far along the Earth-Moon route the ship is (0 = Earth, 1 = touching the Moon). The axis is logarithmic in the
 * distance to the Moon's centre: on a linear axis the whole approach would be a pixel.
 */
export function routeProgress(altitudeKm, radiusKm, earthMoonKm = EARTH_MOON_KM) {
  const d = Math.max(radiusKm, Math.min(earthMoonKm, altitudeKm + radiusKm));

  return clamp01(Math.log(earthMoonKm / d) / Math.log(earthMoonKm / radiusKm));
}

const MOON_RADIUS_KM = 1737.4;

/**
 * The route the GPS shows: from where the ship set off to the body it approaches. Without `episode.route` it is Earth to Moon;
 * an episode can name another (Moon to Mars) with its length. `sizes` are the drawn radii (pixels) of the two little globes.
 */
export function routeFor(episode, language = DEFAULT_LANGUAGE) {
  const route = episode.route;

  if (!route) {
    return { from: { name: t(language, 'gps.earth'), kind: 'earth' }, to: { name: t(language, 'gps.moon') }, distanceKm: EARTH_MOON_KM, sizes: { from: 24, to: 11 }, sides: true };
  }

  return {
    from: { name: route.from.name, kind: route.from.kind ?? 'moon', body: route.from.body },
    to: { name: route.to.name },
    distanceKm: route.distanceKm,
    sizes: { from: 14, to: 18 }, // the Moon is drawn smaller than Mars, as it is
    sides: false,
  };
}

/** Opacity of the route view and of the map at an altitude (they add up to 1). The switch happens at the same number of body radii as for the Moon. */
export function gpsView(altitudeKm, radiusKm = MOON_RADIUS_KM) {
  const k = radiusKm / MOON_RADIUS_KM;
  const route = clamp01((altitudeKm - MOON_BELOW_KM * k) / ((ROUTE_ABOVE_KM - MOON_BELOW_KM) * k));

  return { route, moon: 1 - route };
}

/** Opacity of the route line at a time: a slow cosine between full and BLINK_MIN. */
export const routeBlink = (seconds) => BLINK_MIN + (1 - BLINK_MIN) * (0.5 + 0.5 * Math.cos((2 * Math.PI * seconds) / BLINK_PERIOD_S));

/** The little Earth's rotation (radians). */
export const earthSpin = (seconds) => seconds * EARTH_SPIN_RAD_PER_S;

/**
 * Zooming a scene of `w` x `areaH` pixels onto `focus` ({x, y, r}, the Moon): it grows by the same factor at each step
 * (geometrically) and drifts to the middle, until at z = 1 its disc covers all the area. Returns the scale and a function
 * that moves a point the same way.
 */
function zoomAbout(w, areaH, focus, z) {
  const centre = { x: w / 2, y: areaH / 2 };
  const scale = ((1.02 * Math.hypot(centre.x, centre.y)) / focus.r) ** z;
  const move = (px, py) => ({ x: focus.x + (centre.x - focus.x) * z + (px - focus.x) * scale, y: focus.y + (centre.y - focus.y) * z + (py - focus.y) * scale });

  return { scale, move };
}

/**
 * Where everything of the route strip sits, in pixels of the visual area (`w` x `areaH`, the same area the Moon map takes
 * when close). `progress` is routeProgress. The line runs from the Earth to the Moon; the ship rides on it, the part behind
 * the ship is the covered distance and the part in front of it what is left.
 *
 * `zoom` (0..1, see zoomPhases) zooms the whole scene onto the Moon: it grows steadily (geometrically) and drifts to the middle
 * of the area, until its disc covers all of it and the Earth is far off screen. The ship does not zoom: it is the viewer.
 * `focus` 'from' zooms onto the world the ship is leaving instead (the left end), for the chapters of a hop that start at a map.
 */
export function routeStripLayout(w, areaH, progress, zoom = 0, sizes = { from: 24, to: 11 }, focus = 'to') {
  const y = areaH * 0.42;
  const margin = 4;
  const gap = 5;
  const earth = { r: sizes.from, y }; // the slots keep their old names: `earth` is where the route starts, `moon` where it ends
  const moon = { r: sizes.to, y };
  earth.x = margin + earth.r;
  moon.x = w - margin - moon.r;
  const line = { x0: earth.x + earth.r + gap, x1: moon.x - moon.r - gap, y };
  const size = 16; // half the length of the ship
  const x = line.x0 + size + (line.x1 - line.x0 - 2 * size) * clamp01(progress);
  const z = clamp01(zoom);
  const ship = { x, y, size, angle: 0 };

  if (z === 0) {
    return { earth, moon, line, covered: { x0: line.x0, x1: x, y }, remaining: { x0: x, x1: line.x1, y }, ship, zoom: 0 };
  }

  const { scale, move } = zoomAbout(w, areaH, focus === 'from' ? earth : moon, z); // 'from': a ship leaving the world at the left end of the strip
  const segment = (x0, x1) => ({ x0: move(x0, y).x, x1: move(x1, y).x, y: move(x0, y).y });

  return {
    earth: { ...move(earth.x, earth.y), r: earth.r * scale },
    moon: { ...move(moon.x, moon.y), r: moon.r * scale },
    line: segment(line.x0, line.x1),
    covered: segment(line.x0, x),
    remaining: segment(x, line.x1),
    ship,
    zoom: z,
  };
}

export const DEPARTURE_RANGE_KM = 10000; // the altitude at the far end of the departure track

/** How far from the Moon (0..1, log scale) the departing ship is drawn: more room for the first kilometres. */
export const departureProgress = (altitudeKm, radiusKm) => clamp01(Math.log(1 + Math.max(0, altitudeKm) / radiusKm) / Math.log(1 + DEPARTURE_RANGE_KM / radiusKm));

/**
 * The scene when the ship is LEAVING the Moon: no destination, so no Earth, no route line. Only the Moon at the left of the
 * area and the ship in space to its right, pointing away from it, further away the higher it is. Zooms like routeStripLayout.
 */
export function departureLayout(w, areaH, altitudeKm, radiusKm, zoom = 0, bodyR = 11) {
  const y = areaH * 0.42;
  const margin = 4;
  const moon = { r: bodyR, y }; // `bodyR`: the drawn radius of the body being left (a route gives it: Mars is drawn bigger than the Moon)
  moon.x = margin + moon.r;
  const size = 16;
  const start = moon.x + moon.r + 5 + size;
  const x = start + (w - margin - size - start) * departureProgress(altitudeKm, radiusKm);
  const ship = { x, y, size, angle: 0 };
  const z = clamp01(zoom);

  if (z === 0) {
    return { moon, ship, zoom: 0 };
  }

  const { scale, move } = zoomAbout(w, areaH, moon, z);

  return { moon: { ...move(moon.x, moon.y), r: moon.r * scale }, ship, zoom: z };
}

const smooth = (x) => x * x * (3 - 2 * x);

/**
 * The transition between the route (t = 0) and the Moon map (t = 1, gpsView(...).moon) as a zoom: first the scene zooms onto the
 * Moon (`zoom`, which also makes the line and captions fade out), then, once the Moon nearly fills the area, the flat map comes in
 * over it, a bit enlarged (`mapScale`) and settling to its size, like the zoom carrying on. Everything depends on t alone,
 * so going from the map back to the route is the same zoom backwards.
 */
export function zoomPhases(t) {
  const x = clamp01(t);
  const zoom = smooth(clamp01(x / 0.7));
  const mapOpacity = smooth(clamp01((x - 0.55) / 0.45));

  return {
    zoom,
    mapOpacity,
    mapScale: 1 + 0.6 * (1 - mapOpacity),
    lineOpacity: clamp01(1 - 4 * zoom),
    captionOpacity: clamp01(1 - 8 * zoom),
    shipT: smooth(x),
  };
}

/** The little Moon's turn about y: tilted towards the Earth on the route, facing the viewer once the zoom has arrived. */
export const moonTurn = (zoom) => NEAR_SIDE_TURN * (1 - clamp01(zoom)) + 0;

/** A point (or ship) moved away from `centre` by `k`: where it lands on a map that is enlarged by `k` about its centre. */
export const scaleAbout = (p, centre, k) => ({ ...p, x: centre.x + (p.x - centre.x) * k, y: centre.y + (p.y - centre.y) * k });

const ICON_CENTRE = 15; // the corner icons are drawn in 30 x 30 px
const ICON_RING = 10.5; // radius of the ring the Sun marker runs on

/**
 * The marker of the Sun icon: where we are on a ring around the Sun (opposite to the direction of the Sun) and the way its
 * arrow points (at the Sun). `sunAngle` is the direction of the Sun on screen; an episode that travels far can change it.
 */
export function sunMarker(sunAngle = SUN_ANGLE) {
  let angle = (((sunAngle + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

  if (angle > Math.PI) {
    angle -= 2 * Math.PI;
  }

  return { angle, x: ICON_CENTRE + ICON_RING * Math.cos(angle), y: ICON_CENTRE + ICON_RING * Math.sin(angle), pointing: sunAngle };
}

/**
 * Rotation (degrees, clockwise) of the compass needle. The Moon map is fixed with north up, so 0; in a view turned to a heading
 * (radians clockwise from north at the top of the screen) north is that far anticlockwise.
 */
export const compassNeedle = (headingRad = 0) => (-headingRad * 180) / Math.PI + 0;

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

/** North or south of the equator (for a world without a near side). */
export const hemisphere = (latDeg, language = DEFAULT_LANGUAGE) => t(language, Math.abs(latDeg) < 1 ? 'gps.equator' : latDeg > 0 ? 'gps.north' : 'gps.south');

/** Second line under the coordinates: the side that faces Earth for the Moon, the hemisphere otherwise. */
export const secondLine = (route, lonDeg, latDeg, language = DEFAULT_LANGUAGE) => (route.sides ? side(lonDeg, language) : hemisphere(latDeg, language));
/**
 * The marks of the targets shown on the Moon, for the Moon map (`w` x `h` pixels): a bracket at the target's longitude and latitude,
 * sized by the target's radius (6 to 14 px: a marker, like on the Moon), closing in while the target locks on (`appear`)
 * and fading like it does (`alpha`). `targets` are the active targets, as lib/overlays.js gives them.
 */
export function mapTargets(targets, w, h, bodyRadiusKm) {
  const pxPerKm = w / (2 * Math.PI * bodyRadiusKm);

  return targets.filter((t) => Number.isFinite(t.lonDeg) && Number.isFinite(t.latDeg)).map((t) => { // a target that follows Jupiter or an asteroid is not on the surface
    const { x, y } = mapPoint(t.lonDeg, t.latDeg, w, h);
    const half = Math.min(14, Math.max(6, t.radiusKm * pxPerKm * 0.6)) * (1 + (1 - t.appear) * 1.1);

    return { x, y, half, arm: Math.max(4, half * 0.4), opacity: t.alpha };
  });
}

/** -180 (excluded) to 180. */
export const wrapLon = (lonDeg) => {
  const l = ((((lonDeg + 180) % 360) + 360) % 360) - 180;

  return l === -180 ? 180 : l;
};

/** The hemisphere that always faces Earth is centred on longitude 0. */
export const side = (lonDeg, language = DEFAULT_LANGUAGE) => t(language, Math.abs(wrapLon(lonDeg)) <= 90 ? 'gps.nearSide' : 'gps.farSide');

/** "12.3° N 45.1° E" */
export function formatCoords(latDeg, lonDeg, language = DEFAULT_LANGUAGE) {
  const lon = wrapLon(lonDeg);
  const number = (x) => Math.abs(x).toFixed(1).replace('.', t(language, 'number.decimal'));

  return `${number(latDeg)}° ${t(language, latDeg >= 0 ? 'compass.north' : 'compass.south')} ${number(lon)}° ${t(language, lon >= 0 ? 'compass.east' : 'compass.west')}`;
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
