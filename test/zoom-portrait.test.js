import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { hudLayout, intersects, isPortrait, zoomRect } from '../lib/layout.js';
import { SKY_WORLDS } from '../lib/overlays.js';
import { sceneAt } from '../lib/scene.js';

const episodes = fs.readdirSync('episodes').map((slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8')));
const leaving = episodes.find((e) => e.slug === 'moon-leaving');
const clone = () => structuredClone(leaving);
const problems = (episode) => validateEpisode(episode).errors;

test('in portrait the zoom screen takes the slot of the time lens: its picture is the lens square, its header the strip above it', () => {
  const layout = hudLayout(1080, 1920, 4);

  for (const corner of ['top-left', 'top-right']) {
    const zoom = zoomRect(1080, 1920, corner);
    assert.deepEqual(zoom.picture, layout.lens, `${corner}: the picture is the lens`);
    assert.equal(zoom.header.x, layout.lens.x);
    assert.equal(zoom.header.y + zoom.header.h, layout.lens.y, 'the header ends where the picture starts');
    assert.equal(zoom.y, zoom.header.y);
    assert.equal(zoom.h, zoom.header.h + zoom.picture.h);
    assert.ok(zoom.header.y >= layout.title.y + layout.title.h, 'under the title');
    assert.ok(!intersects(zoom, layout.gps) && !intersects(zoom, layout.log) && !intersects(zoom, layout.rec), 'clear of the other panels');
    assert.ok(zoom.header.h >= layout.font.lensKicker * 1.2, 'room for its one-line header');
  }
});

test('the landscape zoom screens did not move', () => {
  const zoom = zoomRect(1920, 1080, 'top-left');
  assert.equal(zoom.picture.w, 324);
  assert.ok(zoom.picture.x < 960 && zoomRect(1920, 1080, 'top-right').picture.x > 960);
});

test('a sky object is drawn as a giant planet or as the Earth, and says so with `world`', () => {
  assert.deepEqual(SKY_WORLDS, ['jupiter', 'earth']);
  assert.deepEqual(problems(leaving), []);

  const wrong = clone();
  wrong.sky.objects[0].world = 'saturn';
  assert.ok(problems(wrong).some((m) => /world must be one of jupiter, earth/.test(m)));
});

test('in portrait a zoom screen and a photo window or a time lens never share the slot: one window at a time', () => {
  const withPhoto = clone();
  withPhoto.chapters[1].photos = [{ at: 5, duration: 3, asset: 'apollo-reflector', label: 'APOLLO 14 REFLECTOR' }]; // the Earth zoom is up from 3.8 s to 9 s
  assert.ok(problems(withPhoto).some((m) => /while a zoom screen is open/.test(m)), problems(withPhoto).join(' | '));

  const landscape = clone();
  landscape.video = { width: 1920, height: 1080, fps: 30 };
  landscape.chapters[1].photos = withPhoto.chapters[1].photos;
  assert.ok(!problems(landscape).some((m) => /while a zoom screen is open/.test(m)), 'a landscape picture has room for both');
});

test('while a zoom screen is up in a portrait episode, the object it magnifies is not hidden behind it nor behind a HUD panel', () => {
  let checked = 0;

  for (const episode of episodes.filter((e) => isPortrait(e.video.width, e.video.height))) {
    episode.chapters.forEach((chapter, chapterIndex) => {
      for (const zoomDef of chapter.zooms ?? []) {
        for (let t = zoomDef.at + 0.7; t < zoomDef.at + (zoomDef.duration ?? 8) - 0.7; t += 0.5) {
          const scene = sceneAt(episode, chapterIndex, t);
          const zoom = scene.zooms.find((z) => z.object === zoomDef.object);

          if (!zoom) {
            continue; // the object is not in the picture: no zoom screen
          }

          const layout = hudLayout(episode.video.width, episode.video.height, 4);
          const sky = scene.sky.find((o) => o.id === zoomDef.object).screen;
          const dot = { x: sky.x - 40, y: sky.y - 40, w: 80, h: 80 };
          checked++;

          for (const [name, rect] of Object.entries({ zoom: zoom.rect, log: layout.log, gps: layout.gps, rec: layout.rec, title: layout.title })) {
            assert.ok(!intersects(dot, rect), `${episode.slug}/${chapter.id}: ${zoomDef.object} is behind ${name} at ${t}s`);
          }
        }
      }
    });
  }

  assert.ok(checked > 0, 'the Earth zoom of moon-leaving was checked');
});
