// Everything on the screen that depends on where the camera is and what it looks at, at one moment: the camera (drawn at an
// apparent altitude when the episode enlarges a far body, and turned by the looks of gaze.js), the asteroid, the moons, the sky
// objects, the target brackets and the zoom screens. The Remotion layer draws what this returns and the tests check it, so they
// cannot disagree. The lens never changes: a turn is a head turning, what is too small to see goes to a zoom screen.

import { DEFAULT_SUN, axesOf, bodiesOf, bodyOf, surfaceNormal, surfacePoint } from './bodies.js';
import { cameraInChapter, toCartesian } from './camera.js';
import { apparentAltitudeKm, gazeAt, nearPlane } from './gaze.js';
import { hazeOf } from './haze.js';
import { hudLayout, zoomRect } from './layout.js';
import { activeTargets, activeZooms } from './overlays.js';
import { cameraBasis, fovFor, projectDirection, projectPoint, projectSurfacePoint } from './projection.js';
import { aheadBodyOf, aheadDistanceKm, blendSun, enlargementOf } from './transit.js';
import { DOT_BELOW_PX, dotOpacity } from './dots.js';
import { flybyDistanceKm, flybyPosition, hiddenByBody, moonPosition, shipToScene, skyDirection, trackerFor } from './sky.js';

const OFF = 60; // targets this far past the edge of the picture are dropped
const FAR = 100; // far plane in body radii (the camera is never drawn further than a few radii)

/**
 * @param {object} episode
 * @param {number} chapterIndex
 * @param {number} t local time in the chapter (seconds)
 * @param {{width?: number, height?: number}} [size]
 */
export function sceneAt(episode, chapterIndex, t, { width = episode.video?.width ?? 1920, height = episode.video?.height ?? 1080 } = {}) {
  const chapter = episode.chapters[chapterIndex];
  const body = bodyOf(episode, chapter); // a journey with several stops flies each chapter around its own body
  const radius = body.radiusKm;
  const axes = axesOf(body);
  const state = cameraInChapter(chapter, t); // the true state: what the HUD and the GPS show
  const gaze = gazeAt(chapter, t, { track: trackerFor(chapter) });
  const { enlarge, startAltitudeKm } = enlargementOf(episode, chapter);
  const eyeState = { ...state, altitudeKm: apparentAltitudeKm(state.altitudeKm, radius, enlarge, startAltitudeKm) };
  const basis = cameraBasis(eyeState, radius, gaze);
  const fovDeg = fovFor(width, height);
  const center = hudLayout(width, height, 1).center;
  const view = { bodyRadiusKm: radius, fovDeg, width, height, center };
  const turned = gaze.yawDeg !== 0 || gaze.pitchDeg !== 0;
  const inPicture = (s) => s.visible && s.x > -OFF && s.x < width + OFF && s.y > -OFF && s.y < height + OFF;

  const flybys = (chapter.flybys ?? []).map((flyby) => {
    const position = shipToScene(basis, flybyPosition(flyby, t), radius);

    return { id: flyby.id, flyby, position, distanceKm: flybyDistanceKm(flyby, t), screen: projectPoint(position, basis, { ...view, radiusKm: Math.max(...flyby.sizeKm) / 2 }) };
  });

  // the world the ship is flying to, drawn behind it until it turns round (see lib/transit.js)
  const destination = aheadBodyOf(episode, chapter);
  const aheadKm = destination ? aheadDistanceKm(episode, chapter, state) : 0;
  const ahead = destination ? (() => {
    const position = shipToScene(basis, [0, 0, -aheadKm], radius);

    return { body: destination, position, distanceKm: aheadKm, screen: projectPoint(position, basis, { ...view, radiusKm: destination.radiusKm }) };
  })() : null;
  // the world this one orbits, tidally locked: longitude 0 faces it, so it lies on the +z axis at its true distance (a moon seen from outside its orbit has it straight behind)
  const parentBody = body.parent ? bodiesOf(episode).find((b) => b.id === body.parent.body) : null;
  const parent = parentBody ? (() => {
    const position = [0, 0, body.parent.distanceKm / radius];

    return { body: parentBody, position, distanceKm: body.parent.distanceKm, screen: projectPoint(position, basis, { ...view, radiusKm: parentBody.radiusKm }) };
  })() : null;
  const sun = ahead ? blendSun(body.sun ?? DEFAULT_SUN, destination.sun ?? DEFAULT_SUN, gaze.swing) : body.sun ?? DEFAULT_SUN;

  // a world too far to show a disc is a point of light, like a bright star: the one the ship looks at (or flies from) and the one it flies to
  const dots = [
    { id: body.id, name: body.name, screen: projectPoint([0, 0, 0], basis, { ...view, radiusKm: radius }) },
    ...(ahead ? [{ id: destination.id, name: destination.name, screen: ahead.screen }] : []),
  ]
    .map((d) => ({ id: d.id, name: d.name, x: d.screen.x, y: d.screen.y, radiusPx: d.screen.radiusPx, opacity: d.screen.visible ? dotOpacity(d.screen.radiusPx) : 0 }))
    .filter((d) => d.opacity > 0 && d.radiusPx < DOT_BELOW_PX && inPicture({ visible: true, x: d.x, y: d.y }));

  const moons = (chapter.moons ?? []).map((moon) => {
    const position = moonPosition(moon, radius, t);
    const screen = projectPoint(position, basis, { ...view, radiusKm: Math.max(...moon.sizeKm) / 2 });
    const hidden = hiddenByBody(basis.eye, position);

    return { id: moon.id, moon, position, hidden, screen: { ...screen, visible: screen.visible && !hidden } };
  });

  const sky = (episode.sky?.objects ?? []).map((object) => ({ ...object, direction: skyDirection(object), screen: projectDirection(skyDirection(object), basis, view) }));
  const screenOf = (id) => (flybys.find((f) => f.id === id) ?? moons.find((m) => m.id === id) ?? sky.find((s) => s.id === id))?.screen ?? { visible: false, x: 0, y: 0, radiusPx: 0 };

  const targets = activeTargets(chapter, t)
    .map((target) => {
      if (target.object) {
        const screen = screenOf(target.object);

        return { ...target, visible: screen.visible, x: screen.x, y: screen.y, radiusPx: screen.radiusPx ?? 0 };
      }

      // mu: how face-on the spot is (1 in the middle of the disc, 0 on the limb): near the limb it is squashed and half in space
      const surface = surfacePoint(toCartesian(1, target.lonDeg, target.latDeg), axes);
      const normal = surfaceNormal(surface, axes);
      const unit = normal.map((c) => c / Math.hypot(...normal));
      const toCamera = [0, 1, 2].map((i) => basis.eye[i] - surface[i]);
      const mu = (unit[0] * toCamera[0] + unit[1] * toCamera[1] + unit[2] * toCamera[2]) / Math.hypot(...toCamera);

      return { ...target, ...projectSurfacePoint(target, eyeState, { ...view, gaze, axes }), mu };
    })
    .filter(inPicture);

  const zooms = activeZooms(chapter, t)
    .map((zoom) => ({ ...zoom, from: screenOf(zoom.object), rect: zoomRect(width, height, zoom.corner) }))
    .filter((zoom) => inPicture(zoom.from) && zoom.from.x > 0 && zoom.from.x < width && zoom.from.y > 0 && zoom.from.y < height)
    .map((zoom) => ({ ...zoom, from: { x: zoom.from.x, y: zoom.from.y, radiusPx: zoom.from.radiusPx ?? 0 } }));

  return {
    chapter,
    body,
    state,
    eyeState,
    gaze,
    fovDeg,
    center,
    // the view is shifted so that the camera's axis lands on `center` (null when it is the middle of the picture: landscape)
    viewOffset: center.x === width / 2 && center.y === height / 2 ? null : { x: width / 2 - center.x, y: height / 2 - center.y },
    basis,
    near: ahead ? Math.max(0.00005, Math.min(nearPlane(eyeState, radius, false), (0.5 * (aheadKm - destination.radiusKm)) / radius)) : nearPlane(eyeState, radius, flybys.length > 0),
    far: Math.max(FAR, ((radius + eyeState.altitudeKm) / radius) * 1.5 + 10, ahead ? (aheadKm / radius) * 1.5 + 10 : 0, parent ? ((parent.distanceKm + parentBody.radiusKm * 1.1) / radius) * 1.5 + 10 : 0), // the true distances of a journey are far beyond a few radii
    sun,
    ahead,
    parent,
    haze: hazeOf(body, chapter, t),
    dots,
    lookAt: turned ? [0, 1, 2].map((i) => basis.eye[i] + basis.forward[i]) : [0, 0, 0],
    flybys,
    moons,
    sky,
    targets,
    zooms,
  };
}

/** The world ahead as the picture draws it: null when it is the world the parent already draws behind the moon (the ship heads for Saturn, which it sees: one Saturn, not two). */
export function drawnAhead(scene) {
  return scene.ahead && !(scene.parent && scene.parent.body.id === scene.ahead.body.id) ? scene.ahead : null;
}
