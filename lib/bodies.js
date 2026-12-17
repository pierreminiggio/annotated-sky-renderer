// The bodies an episode visits. The Moon and Mars episodes have one (`episode.body`, id "main"); a journey that stops at several
// worlds (the asteroid belt: Vesta, Ceres, Psyche) lists the others in `episode.bodies` and a chapter names the one its camera
// flies around (`chapter.body`, the default body when absent). The camera of a chapter is always drawn around ITS body.

export const MAIN_BODY = 'main';
export const DEFAULT_SUN = [6, 1.5, 4]; // the Sun of a body that does not set its own: it lights longitude ~56 degrees east

/** The default body first, then the others in the order of the file. */
export function bodiesOf(episode) {
  return [{ id: MAIN_BODY, ...episode.body, route: episode.route, enlarge: episode.enlarge }, ...Object.entries(episode.bodies ?? {}).map(([id, body]) => ({ id, ...body }))];
}

/** The body a chapter flies around. */
export function bodyOf(episode, chapter) {
  const id = chapter?.body ?? MAIN_BODY;

  return bodiesOf(episode).find((body) => body.id === id);
}

/** The altitude at which the camera first meets a body (the start of its first chapter): the enlargement of a far body counts from there. */
export function bodyStartAltitudeKm(episode, id) {
  const chapter = episode.chapters.find((c) => (c.body ?? MAIN_BODY) === id);

  return chapter.camera.from.altitudeKm;
}

/** Semi-axes in body radii (the unit of the scene), or null for a sphere. `axesKm` = [towards longitude 90, towards the pole, towards longitude 0], semi-axes. */
export const axesOf = (body) => (Array.isArray(body?.axesKm) ? body.axesKm.map((a) => a / body.radiusKm) : null);

/** The point of the surface in the direction `dir` (a unit vector from the centre), in body radii. */
export function surfacePoint(dir, axes) {
  if (!axes) {
    return [...dir];
  }

  const r = 1 / Math.sqrt((dir[0] / axes[0]) ** 2 + (dir[1] / axes[1]) ** 2 + (dir[2] / axes[2]) ** 2);

  return dir.map((c) => c * r);
}

/** The direction the surface faces at `point` (not normalised; it points outwards). */
export const surfaceNormal = (point, axes) => (axes ? point.map((c, i) => c / axes[i] ** 2) : [...point]);

/** The radius of the smallest sphere around the centre that holds the body: the widest semi-axis of a flattened world, half the longest side of an irregular one. */
export function extentKm(body) {
  if (Array.isArray(body?.axesKm)) {
    return Math.max(...body.axesKm);
  }

  if (Array.isArray(body?.sizeKm)) {
    return Math.max(...body.sizeKm) / 2;
  }

  return body.radiusKm;
}

/** The maps (or the shape model) of a body: its own when the episode lists them per body (`textures.bodies`), the episode ones otherwise. */
export const texturesOf = (textures, id) => textures.bodies?.[id] ?? textures;

/**
 * A gas giant's map is only as sharp as the best spacecraft map (about 100 km a pixel), so close up the planet looks soft. A fine layer of
 * cloud streaks (drawn by the renderer, procedural, not data) is laid over it, kept subtle so the real map stays the picture. Other bodies: null.
 * `repeatU` / `repeatV`: how many times the layer tiles around the planet and from pole to pole; the streaks themselves run east-west.
 */
export function detailOf(body) {
  return body?.palette === 'jupiter' ? { amount: 0.16, repeatU: 8, repeatV: 4 } : null;
}
