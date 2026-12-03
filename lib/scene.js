// Everything on the screen that depends on where the camera is and what it looks at, at one moment: the camera and lens (with the
// long-range lens and the looks of gaze.js), the asteroid, the sky objects, and the target brackets. The Remotion layer draws
// what this returns and the tests check it, so they cannot disagree.

import { cameraInChapter } from './camera.js';
import { gazeAt, lensFovDeg, nearPlane, planeFar } from './gaze.js';
import { activeTargets } from './overlays.js';
import { cameraBasis, projectDirection, projectPoint, projectSurfacePoint } from './projection.js';
import { flybyDistanceKm, flybyPosition, shipToScene, skyDirection, trackerFor } from './sky.js';

const OFF = 60; // targets this far past the edge of the picture are dropped

/**
 * @param {object} episode
 * @param {number} chapterIndex
 * @param {number} t local time in the chapter (seconds)
 * @param {{width?: number, height?: number}} [size]
 */
export function sceneAt(episode, chapterIndex, t, { width = episode.video?.width ?? 1920, height = episode.video?.height ?? 1080 } = {}) {
  const chapter = episode.chapters[chapterIndex];
  const radius = episode.body.radiusKm;
  const state = cameraInChapter(chapter, t);
  const gaze = gazeAt(chapter, t, { track: trackerFor(chapter) });
  const base = lensFovDeg(state.altitudeKm, radius, episode.lens, episode.chapters[0].camera.from.altitudeKm);
  // the lens opens in equal steps of magnification (a zoom), reaching the look's lens exactly once fully open
  const fovDeg = gaze.fovDeg ? (gaze.widen >= 1 ? gaze.fovDeg : Math.exp(Math.log(base) + (Math.log(gaze.fovDeg) - Math.log(base)) * gaze.widen)) : base;
  const basis = cameraBasis(state, radius, gaze);
  const view = { bodyRadiusKm: radius, fovDeg, width, height };
  const turned = gaze.yawDeg !== 0 || gaze.pitchDeg !== 0;

  const flybys = (chapter.flybys ?? []).map((flyby) => {
    const position = shipToScene(basis, flybyPosition(flyby, t), radius);

    return { id: flyby.id, flyby, position, distanceKm: flybyDistanceKm(flyby, t), screen: projectPoint(position, basis, { ...view, radiusKm: Math.max(...flyby.sizeKm) / 2 }) };
  });

  const sky = (episode.sky?.objects ?? []).map((object) => ({ ...object, direction: skyDirection(object), screen: projectDirection(skyDirection(object), basis, view) }));

  const targets = activeTargets(chapter, t)
    .map((target) => {
      if (target.object) {
        const found = flybys.find((f) => f.id === target.object) ?? sky.find((s) => s.id === target.object);
        const screen = found?.screen ?? { visible: false, x: 0, y: 0, radiusPx: 0 };

        return { ...target, visible: screen.visible, x: screen.x, y: screen.y, radiusPx: screen.radiusPx ?? 0 };
      }

      return { ...target, ...projectSurfacePoint(target, state, { ...view, gaze }) };
    })
    .filter((target) => target.visible && target.x > -OFF && target.x < width + OFF && target.y > -OFF && target.y < height + OFF);

  return {
    chapter,
    state,
    gaze,
    fovDeg,
    basis,
    near: nearPlane(state, radius, flybys.length > 0),
    far: planeFar(state, radius),
    lookAt: turned ? [0, 1, 2].map((i) => basis.eye[i] + basis.forward[i]) : [0, 0, 0],
    flybys,
    sky,
    targets,
  };
}
