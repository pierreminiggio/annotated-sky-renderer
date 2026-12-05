import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { cameraInChapter } from '../lib/camera.js';
import { visibleLines } from '../lib/hud.js';
import { LENS_SECONDS, TARGET_SECONDS, bracketHalf } from '../lib/overlays.js';
import { hudLayout, intersects } from '../lib/layout.js';
import { projectSurfacePoint } from '../lib/projection.js';
import { sceneAt } from '../lib/scene.js';

const load = (slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'));
const moon = load('moon');
const episodes = fs.readdirSync('episodes').map(load);
const view = { bodyRadiusKm: moon.body.radiusKm, width: moon.video.width, height: moon.video.height };

// A target nobody can see is a bug the stills used to reveal: here it is caught by arithmetic. Every episode, with the real camera
// (lens, looks, asteroid and sky included: lib/scene.js).
test('every target of every episode is on screen during (nearly) its whole time', () => {
  for (const episode of episodes) {
    const { width, height } = episode.video;

    episode.chapters.forEach((chapter, chapterIndex) => {
      for (const target of chapter.targets ?? []) {
        const duration = target.duration ?? TARGET_SECONDS;
        const name = target.object ?? `(${target.lonDeg}, ${target.latDeg})`;
        let seen = 0;
        const samples = 20;

        for (let i = 0; i < samples; i++) {
          const t = target.at + 0.7 + ((duration - 1.4) * i) / (samples - 1); // the middle of the window, after it closed in
          const scene = sceneAt(episode, chapterIndex, t);
          const p = scene.targets.find((x) => (target.object ? x.object === target.object : x.lonDeg === target.lonDeg && x.latDeg === target.latDeg));

          if (!p) {
            continue;
          }

          const half = bracketHalf(p.radiusPx);
          const lines = visibleLines(chapter, t, { maxLines: 4 }).length;
          const layout = hudLayout(width, height, lines);
          const box = { x: p.x - half - 8, y: p.y - half - 8, w: 2 * half + 16, h: 2 * half + 16 };
          const faceOn = p.mu === undefined || p.mu >= 0.3; // a surface target near the limb is foreshortened, half in space: not shown
          // landscape: 150 px from the sides and the bottom, 130 from the top; portrait: the Shorts safe box (what YouTube does not cover)
          const edge = layout.safe ? { left: layout.safe.x, right: layout.safe.x + layout.safe.w, top: layout.safe.y, bottom: layout.safe.y + layout.safe.h } : { left: 150, right: width - 150, top: 130, bottom: height - 150 };
          const onScreen = faceOn && box.x > edge.left && box.x + box.w < edge.right && box.y > edge.top && box.y + box.h < edge.bottom;
          const overLog = [layout.log, layout.gps, layout.rec, layout.title, ...scene.zooms.map((z) => z.rect)].some((panel) => intersects(box, panel)); // the HUD panels, and the zoom screens

          if (onScreen && !overLog) {
            seen++;
          }
        }

        assert.ok(seen / samples >= 0.8, `${episode.slug}/${chapter.id}: target ${name} at ${target.at}s is clear of the screen edges and of the HUD panels (log, GPS) in only ${Math.round((100 * seen) / samples)}% of its window`);
      }
    });
  }
});

test('the time lens never covers the typed log nor the brackets of the HUD', () => {
  const size = Math.round(view.height * 0.4);
  const top = Math.round(view.height * 0.4 - size / 2);
  const bottom = top + size;
  assert.ok(bottom < view.height - 330, 'the lens ends above the log (6 lines at the bottom)');
  assert.ok(top > 150, 'room above for its two-line header');
  assert.ok(LENS_SECONDS > 0);
});

test('a target does not close in on the lens: they are never open together on the same spot of the screen', () => {
  for (const episode of episodes) {
    const { width, height } = episode.video;
    const lensBox = hudLayout(width, height, 4).lens;
    const zone = { x: lensBox.x - 44, y: lensBox.y - 44, w: lensBox.w + 88, h: lensBox.h + 88 }; // the lens and a margin of 44 px

    episode.chapters.forEach((chapter, chapterIndex) => {
      for (const lens of [...(chapter.lens ?? []), ...(chapter.photos ?? [])]) { // the photo window sits in the slot of the lens
        const end = lens.at + (lens.duration ?? LENS_SECONDS);

        for (const target of chapter.targets ?? []) {
          const overlap = target.at < end && lens.at < target.at + (target.duration ?? TARGET_SECONDS);

          if (!overlap) {
            continue;
          }

          for (let t = Math.max(lens.at, target.at); t < Math.min(end, target.at + (target.duration ?? TARGET_SECONDS)); t += 0.5) {
            const scene = sceneAt(episode, chapterIndex, t);
            const p = projectSurfacePoint(target, cameraInChapter(chapter, t), { bodyRadiusKm: episode.body.radiusKm, fovDeg: scene.fovDeg, width, height, center: scene.center });
            const insideLens = p.visible && p.x > zone.x && p.x < zone.x + zone.w && p.y > zone.y && p.y < zone.y + zone.h;
            assert.ok(!insideLens, `${episode.slug}/${chapter.id}: a target hides behind the lens at ${t}s`);
          }
        }
      }
    });
  }
});
