import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { contrastRatio } from '../lib/contrast.js';
import { validateEpisode } from '../lib/episode.js';
import { jpegArgs } from '../lib/ffmpeg.js';
import { ambientFor, infraredFilter } from '../lib/overlays.js';
import { projectSurfacePoint } from '../lib/projection.js';
import { scenePosition } from '../lib/camera.js';
import { buildMetadata } from '../lib/metadata.js';
import { DEFAULT_SUN } from '../lib/bodies.js';
import {
  LIMITS, MAX_CHARS, MAX_THUMBNAILS, MAX_WORDS, QSCALES, STYLE,
  MIN_LIT, badgeZone, fitJpeg, litFraction, missingThumbnails, bodyDisc, strokeWidth, textBackdrop, textLayout, thumbnailBody, thumbnailPlan, thumbnailProblems, thumbnailScene,
} from '../lib/thumbnails.js';
import { extentKm } from '../lib/bodies.js';
import { episode } from './fixtures.js';

const size = { width: 1920, height: 1080 };
const RADIUS = 1737.4;

const thumb = (overrides = {}) => ({
  name: 'far-side',
  camera: { altitudeKm: 3500, lonDeg: 150, latDeg: 5 },
  shift: { x: -0.2, y: 0 },
  infrared: false,
  text: { lines: ["WHAT'S ON", 'THE FAR', 'SIDE?'], side: 'right', vertical: 'middle' },
  ...overrides,
});

const withThumbnails = (list) => {
  const e = episode();
  e.thumbnails = list;

  return e;
};

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

/** Every episode of the project that is a long episode (landscape): the Shorts are portrait and design no thumbnails. */
function landscapeEpisodes() {
  const root = new URL('../episodes/', import.meta.url);

  return fs.readdirSync(root)
    .map((slug) => [slug, JSON.parse(fs.readFileSync(new URL(`${slug}/episode.json`, root), 'utf8'))])
    .filter(([, e]) => e.video.width > e.video.height);
}



test('an episode without thumbnails keeps working: the frame of thumbnailAtSeconds is the only one', () => {
  assert.deepEqual(thumbnailPlan(episode()), []);
  assert.deepEqual(validateEpisode(episode()), { ok: true, errors: [] });
  assert.deepEqual(buildMetadata(episode()).thumbnails, []);
});

test('the plan gives every thumbnail a letter, a file and a still; the first one is the default YouTube shows', () => {
  const plan = thumbnailPlan(withThumbnails([thumb(), thumb({ name: 'plain', text: undefined }), thumb({ name: 'infrared', infrared: true })]));

  assert.deepEqual(plan.map((p) => [p.variant, p.name, p.file, p.still, p.isDefault]), [
    ['a', 'far-side', 'thumbnail-a.jpg', 'thumbnail-a.png', true],
    ['b', 'plain', 'thumbnail-b.jpg', 'thumbnail-b.png', false],
    ['c', 'infrared', 'thumbnail-c.jpg', 'thumbnail-c.png', false],
  ]);
});

test('the metadata lists the thumbnails for the content manager (variant, name, file, default, text)', () => {
  const e = withThumbnails([thumb(), thumb({ name: 'plain', text: undefined })]);

  assert.deepEqual(buildMetadata(e).thumbnails, [
    { variant: 'a', name: 'far-side', file: 'thumbnail-a.jpg', default: true, text: "WHAT'S ON THE FAR SIDE?" },
    { variant: 'b', name: 'plain', file: 'thumbnail-b.jpg', default: false, text: null },
  ]);
  assert.equal(buildMetadata(e).thumbnailAtSeconds, 10, 'the old frame stays as a fallback');
});

test('good thumbnails are valid', () => {
  assert.deepEqual(validateEpisode(withThumbnails([thumb(), thumb({ name: 'plain', text: undefined })])), { ok: true, errors: [] });
});

test('YouTube tests three thumbnails at most, with distinct names', () => {
  const four = withThumbnails([1, 2, 3, 4].map((i) => thumb({ name: `t${i}` })));
  assert.match(errorsOf(four), new RegExp(`at most ${MAX_THUMBNAILS}`));
  assert.match(errorsOf(withThumbnails([thumb(), thumb()])), /duplicate name/);
  assert.match(errorsOf(withThumbnails([thumb({ name: 'Bad Name' })])), /thumbnails\[0\]: name/);
  assert.match(errorsOf({ ...episode(), thumbnails: 'nope' }), /thumbnails must be a list/);
});

test('the camera, the shift and the infrared flag are checked', () => {
  assert.match(errorsOf(withThumbnails([thumb({ camera: { altitudeKm: 0, lonDeg: 0, latDeg: 0 } })])), /camera/);
  assert.match(errorsOf(withThumbnails([thumb({ camera: { altitudeKm: 3000, lonDeg: 0, latDeg: 95 } })])), /camera/);
  assert.match(errorsOf(withThumbnails([thumb({ shift: { x: 0.9, y: 0 } })])), /shift/);
  assert.match(errorsOf(withThumbnails([thumb({ infrared: 'yes' })])), /infrared must be true or false/);
});

test('the text is short: at most 3 lines, 5 words and 28 characters, no angle brackets', () => {
  const bad = (lines) => errorsOf(withThumbnails([thumb({ text: { lines, side: 'right' } })]));

  assert.match(bad(['A', 'B', 'C', 'D']), /at most 3 lines/);
  assert.match(bad(['ONE TWO THREE', 'FOUR FIVE SIX']), new RegExp(`at most ${MAX_WORDS} words`));
  assert.match(bad(['ABCDEFGHIJKLMN', 'ABCDEFGHIJKLMN']), new RegExp(`at most ${MAX_CHARS} characters`));
  assert.match(bad(['MOON <b>']), /angle brackets/);
  assert.match(bad(['']), /empty/);
  assert.match(errorsOf(withThumbnails([thumb({ text: { lines: ['MOON'], side: 'middle' } })])), /side must be left or right/);
  assert.match(errorsOf(withThumbnails([thumb({ text: { lines: ['MOON'], side: 'left', vertical: 'under' } })])), /vertical must be/);
});

test('the Moon on the picture: its size follows the altitude (vertical field of view 50 degrees)', () => {
  const disc = bodyDisc(thumb({ shift: { x: 0, y: 0 } }), size, RADIUS);

  assert.ok(Math.abs(disc.r - 407) < 2, `radius ${disc.r}`);
  assert.deepEqual([disc.x, disc.y], [960, 540]);
  assert.deepEqual([bodyDisc(thumb(), size, RADIUS).x, bodyDisc(thumb(), size, RADIUS).y], [960 - 0.2 * 1920, 540]);
});

test('a thumbnail whose Moon is small is refused', () => {
  const small = thumb({ camera: { altitudeKm: 12000, lonDeg: 0, latDeg: 0 }, text: undefined, shift: { x: 0, y: 0 } });
  assert.match(thumbnailProblems(small, { ...size, radiusKm: RADIUS }).join('\n'), /covers only \d+% of the height/);
});

test('the text is as big as its column allows, never below 9% or above 16% of the picture height', () => {
  const layout = textLayout(thumb(), size);

  assert.ok(layout.font >= Math.ceil(0.09 * size.height) && layout.font <= Math.round(0.16 * size.height), `font ${layout.font}`);
  assert.ok(layout.rect.w <= Math.round(size.width * 0.4), 'the block stays inside its column');
  assert.equal(layout.rect.x + layout.rect.w, size.width - Math.round(size.width * 0.04), 'a right-hand block ends on the right margin');

  const short = textLayout(thumb({ text: { lines: ['MOON'], side: 'left', vertical: 'top' } }), size);
  assert.equal(short.font, Math.round(0.16 * size.height), 'a short word is capped, not stretched');
  assert.equal(short.rect.x, Math.round(size.width * 0.04));
  assert.equal(short.rect.y, Math.round(size.width * 0.04));
  assert.equal(textLayout(thumb({ text: undefined }), size), null);
});

test('text that cannot be big enough is refused, and so is text in the corner the duration badge covers', () => {
  assert.match(thumbnailProblems({ ...thumb(), text: { lines: ['ABCDEFGHIJKLM', 'ABCDEFGHIJKLM'], side: 'right', vertical: 'middle' } }, { ...size, radiusKm: RADIUS }).join('\n'), /text is only \d+% of the height/);

  const badge = badgeZone(size.width, size.height);
  assert.ok(badge.x + badge.w === size.width && badge.y + badge.h === size.height, 'the badge sits in the bottom right corner');

  const bottomRight = thumb({ text: { lines: ['MOON'], side: 'right', vertical: 'bottom' }, shift: { x: -0.2, y: 0 } });
  assert.match(thumbnailProblems(bottomRight, { ...size, radiusKm: RADIUS }).join('\n'), /duration badge/);
});

test('text that would cover the Moon is refused', () => {
  const covering = thumb({ shift: { x: 0.1, y: 0 }, text: { lines: ["WHAT'S ON", 'THE FAR SIDE?'], side: 'right', vertical: 'middle' } });
  assert.match(thumbnailProblems(covering, { ...size, radiusKm: RADIUS }).join('\n'), /covers the body/);
  assert.deepEqual(thumbnailProblems(thumb(), { ...size, radiusKm: RADIUS }), []);
});

test('white text with its scrim reads on the brightest Moon (WCAG AA, 4.5:1) and black outline contrast is maximal', () => {
  assert.ok(contrastRatio(STYLE.text, textBackdrop()) >= 4.5, `only ${contrastRatio(STYLE.text, textBackdrop()).toFixed(2)}:1`);
  assert.ok(contrastRatio(STYLE.text, STYLE.outline) >= 15);
});

test('the JPEG is made as good as the 2 MB YouTube limit allows: the best quality that fits', () => {
  const sizes = { 2: 2500000, 3: 2100000, 4: 1850000, 6: 1500000 };
  const tried = [];
  const result = fitJpeg((q) => { tried.push(q); return sizes[q] ?? 900000; });

  assert.deepEqual(result, { qscale: 4, bytes: 1850000 });
  assert.deepEqual(tried, [2, 3, 4], 'it stops at the first one that fits');
  assert.throws(() => fitJpeg(() => 5000000), /does not fit in \d+ bytes/);
  assert.ok(QSCALES.every((q, i) => i === 0 || q > QSCALES[i - 1]), 'from best to worst');
  assert.ok(LIMITS.maxBytes < 2 * 1024 * 1024, 'a safety margin under YouTube\'s 2 MB');
});

test('the ffmpeg command that makes a JPEG from a still', () => {
  assert.deepEqual(jpegArgs({ input: 'a.png', output: 'a.jpg', qscale: 4 }), ['-y', '-i', 'a.png', '-frames:v', '1', '-q:v', '4', 'a.jpg']);
});

test('the Moon episode has three thumbnails: the default with a hook, the same picture without text, and the night side', () => {
  const moon = JSON.parse(fs.readFileSync(new URL('../episodes/moon/episode.json', import.meta.url), 'utf8'));
  const plan = thumbnailPlan(moon);

  assert.equal(plan.length, 3);
  assert.equal(plan[0].isDefault, true);
  assert.ok(plan[0].thumb.text, 'A has a hook');
  assert.equal(plan[1].thumb.text, undefined, 'B is the same picture without text: the only difference is the text');
  assert.deepEqual({ ...plan[1].thumb, name: '', text: undefined }, { ...plan[0].thumb, name: '', text: undefined });
  assert.equal(plan[2].thumb.infrared, true, 'C is the infrared night side');

  for (const p of plan) {
    assert.deepEqual(thumbnailProblems(p.thumb, { ...moon.video, radiusKm: moon.body.radiusKm }), [], p.name);
  }

  assert.ok(bodyDisc(plan[0].thumb, moon.video, moon.body.radiusKm).r * 2 >= 0.7 * moon.video.height);
});

test('no number on a thumbnail: a number needs a sourced fact in the video first (nothing from memory)', () => {
  for (const [slug, e] of landscapeEpisodes()) {
    for (const p of thumbnailPlan(e)) {
      const text = p.thumb.text?.lines.join(' ') ?? '';
      assert.ok(!/\d/.test(text), `${slug}: "${text}" holds a number: numbers on a thumbnail need a source in the video first, add the fact to a chapter first`);
    }
  }
});

test('plan.mjs lists the thumbnails of an episode (letter, file, name, text) so a mistake shows before any render', async () => {
  const { spawnSync } = await import('node:child_process');
  const run = spawnSync('node', ['scripts/plan.mjs', '--episode', 'moon'], { encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Thumbnails:\n {2}a \(default\) thumbnail-a\.jpg far-side-question: WHAT'S ON THE FAR SIDE\?\n {2}b thumbnail-b\.jpg far-side-plain: \(no text\)\n {2}c thumbnail-c\.jpg night-side-infrared: SEEN IN INFRARED/);
});

// ---- increment 2: the picture (what the Remotion still is given), the files, the workflows ----

const moonEpisode = () => JSON.parse(fs.readFileSync(new URL('../episodes/moon/episode.json', import.meta.url), 'utf8'));

test('the scene of a thumbnail: the wide lens, the HUD off, the Moon moved by a view offset of the camera', () => {
  const e = moonEpisode();
  const [a, b, c] = thumbnailPlan(e);
  const scene = thumbnailScene(e, a.thumb);

  assert.equal(scene.fovDeg, 50);
  assert.deepEqual(scene.lookAt, [0, 0, 0]);
  assert.ok(scene.near > 0 && scene.far > scene.near);
  assert.deepEqual(scene.basis.eye, scenePosition(a.thumb.camera, e.body.radiusKm), 'the camera is at the altitude of the thumbnail');
  assert.equal(scene.ir, 0);
  assert.equal(thumbnailScene(e, c.thumb).ir, 1);
  assert.equal(scene.text.rect.x, textLayout(a.thumb, e.video).rect.x);
  assert.equal(thumbnailScene(e, b.thumb).text, null);
});

test('the view offset puts the Moon exactly where bodyDisc says (the Moon of the picture and of the tests are the same)', () => {
  const e = moonEpisode();

  for (const { thumb } of thumbnailPlan(e)) {
    const scene = thumbnailScene(e, thumb);
    const disc = bodyDisc(thumb, e.video, e.body.radiusKm);
    // a camera with a view offset (x, y) shows the centre of the full picture at (width / 2 - x, height / 2 - y)
    assert.equal(e.video.width / 2 - scene.viewOffset.x, disc.x);
    assert.equal(e.video.height / 2 - scene.viewOffset.y, disc.y);
    // and the centre of the Moon is at the centre of the full picture
    const centre = projectSurfacePoint({ lonDeg: thumb.camera.lonDeg, latDeg: thumb.camera.latDeg }, thumb.camera, { bodyRadiusKm: e.body.radiusKm, width: e.video.width, height: e.video.height });
    assert.ok(Math.abs(centre.x - e.video.width / 2) < 1e-6 && Math.abs(centre.y - e.video.height / 2) < 1e-6);
  }
});

test('the infrared look and the light are the same for the video and for the thumbnail (one function)', () => {
  assert.equal(infraredFilter(0), 'none');
  assert.equal(infraredFilter(1), 'grayscale(1) sepia(1) hue-rotate(85deg) saturate(2.4) brightness(0.75) contrast(1.3)');
  assert.equal(ambientFor(0), 0.12);
  assert.ok(Math.abs(ambientFor(1) - 0.67) < 1e-9);
});

test('the outline of the letters is a fixed share of their size, never thinner than 4 pixels', () => {
  assert.equal(strokeWidth(106), 7);
  assert.equal(strokeWidth(20), 4);
  assert.ok(Math.abs(contrastRatio(STYLE.text, STYLE.outline) - 21) < 0.01);
});

test('the files the assemble step needs are listed, and the missing ones are named', () => {
  const e = moonEpisode();

  assert.deepEqual(missingThumbnails(e, () => true), []);
  assert.deepEqual(missingThumbnails(e, (file) => file !== 'thumbnail-b.jpg'), ['thumbnail-b.jpg']);
  assert.deepEqual(missingThumbnails(episode(), () => false), [], 'an episode without thumbnails needs none');
});

test('the render workflow draws the thumbnails in their own job, hands them to the assemble step, and keeps only the episode artifact', () => {
  const text = fs.readFileSync('.github/workflows/render.yml', 'utf8');

  assert.match(text, /\n {2}thumbnails:\n/);
  assert.match(text, /node scripts\/thumbnails\.mjs --episode "\$\{\{ inputs\.episode \}\}"/);
  assert.match(text, /needs: \[segment, thumbnails\]/);
  assert.match(text, /name: thumbnails-\$\{\{ inputs\.episode \}\}/);
  assert.match(text, /select\(\.name != "episode-\$\{\{ inputs\.episode \}\}"\)/, 'every artifact but the episode is deleted (the caller downloads them all)');
  assert.ok(!/startswith\("segment-"\)/.test(text));
});

test('Preview stills can draw the thumbnails, and CI proves that they render', () => {
  const preview = fs.readFileSync('.github/workflows/preview.yml', 'utf8');
  const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8');

  assert.match(preview, /kind:/);
  assert.match(preview, /node scripts\/thumbnails\.mjs --episode/);
  assert.match(preview, /name: thumbnails-\$\{\{ inputs\.episode \}\}/);
  assert.match(ci, /node scripts\/thumbnails\.mjs --episode moon --procedural/);
});

// ---- thumbnails of any body (Mars, the asteroid belt's worlds), not only the Moon ----

/** The Moon episode fixture with a second, flattened body (Vesta) a thumbnail can be about. */
const withVesta = (list) => {
  const e = withThumbnails(list);
  e.bodies = { vesta: { name: 'Vesta', radiusKm: 262.5, axesKm: [281, 226.5, 281], palette: 'rock', sun: [-3, -2.5, 4], route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'VESTA' }, distanceKm: 1000000 }, enlarge: { startDiscFraction: 0.2, naturalBelowKm: 1500 } } };
  e.chapters.push({ id: 'four', title: 'Vesta far', duration: 20, mood: 'wonder', body: 'vesta', jump: true, camera: { from: { altitudeKm: 1000000, lonDeg: 0, latDeg: -30 }, to: { altitudeKm: 20000, lonDeg: 0, latDeg: -40 }, ease: 'linear' }, lines: [] });

  return e;
};

const vestaThumb = (overrides = {}) => thumb({ name: 'vesta-basin', body: 'vesta', camera: { altitudeKm: 590, lonDeg: -20, latDeg: -60 }, ...overrides });

test('a thumbnail is about the default body unless it names one of the episode bodies', () => {
  const e = withVesta([thumb(), vestaThumb()]);

  assert.equal(thumbnailBody(e, e.thumbnails[0]).id, 'main');
  assert.equal(thumbnailBody(e, e.thumbnails[0]).radiusKm, 1737.4);
  assert.equal(thumbnailBody(e, e.thumbnails[1]).id, 'vesta');
  assert.equal(thumbnailBody(e, e.thumbnails[1]).radiusKm, 262.5);
});

test('a thumbnail of another body is sized with THAT body (590 km over Vesta is a big Vesta, over the Moon it would be tiny)', () => {
  assert.deepEqual(validateEpisode(withVesta([vestaThumb()])), { ok: true, errors: [] });
  assert.match(errorsOf(withVesta([vestaThumb({ body: 'nope' })])), /thumbnails\[0\]: body "nope" is not one of episode.bodies/);
  assert.match(errorsOf(withVesta([vestaThumb({ body: 3 })])), /thumbnails\[0\]: body must be/);
  assert.match(errorsOf(withThumbnails([vestaThumb()])), /body "vesta" is not one of episode.bodies/, 'an episode without that body refuses it');
});

test('the size of a flattened or irregular body on the picture is its widest extent, not its mean radius', () => {
  const sphere = bodyDisc(vestaThumb({ shift: { x: 0, y: 0 } }), size, 262.5);
  const flattened = bodyDisc(vestaThumb({ shift: { x: 0, y: 0 } }), size, 262.5, 281);

  assert.ok(flattened.r > sphere.r, 'the widest axis is wider than the mean radius');
  assert.ok(Math.abs(bodyDisc(thumb(), size, RADIUS, RADIUS).r - bodyDisc(thumb(), size, RADIUS).r) < 1e-9, 'a sphere is unchanged');
  assert.ok(Math.abs(flattened.r - ((size.height / 2) * Math.tan(Math.asin(281 / (262.5 + 590)))) / Math.tan((50 * Math.PI) / 360)) < 1e-9);
});

test('the scene of a thumbnail of another body: its radius, its Sun, its own shape', () => {
  const e = withVesta([thumb(), vestaThumb()]);
  const main = thumbnailScene(e, e.thumbnails[0]);
  const vesta = thumbnailScene(e, e.thumbnails[1]);

  assert.equal(main.body.id, 'main');
  assert.equal(vesta.body.id, 'vesta');
  assert.deepEqual(vesta.body.axesKm, [281, 226.5, 281]);
  assert.deepEqual(vesta.sun, [-3, -2.5, 4]);
  assert.deepEqual(vesta.basis.eye, scenePosition(e.thumbnails[1].camera, 262.5), 'the camera is at the altitude above Vesta');
  assert.equal(main.sun, undefined, 'the Moon keeps the default Sun of the renderer');
});

test('the lit side: a thumbnail whose camera sees mostly night is refused, unless it is the infrared night side', () => {
  const night = thumb({ camera: { altitudeKm: 3500, lonDeg: 236, latDeg: 0 }, shift: { x: -0.2, y: 0 }, text: undefined });
  const view = { ...size, radiusKm: RADIUS };

  assert.ok(Math.abs(litFraction({ lonDeg: 56.31, latDeg: 11.6 }, DEFAULT_SUN) - 1) < 1e-3, 'looking at the lit centre: all lit');
  assert.ok(litFraction({ lonDeg: 56.31 + 180, latDeg: -11.6 }, DEFAULT_SUN) < 1e-3, 'looking at the middle of the night: none');
  assert.ok(Math.abs(litFraction({ lonDeg: 56.31 + 90, latDeg: 0 }, DEFAULT_SUN) - 0.5) < 0.1, 'half and half at the terminator');
  assert.match(thumbnailProblems(night, view).join('\n'), /only \d+% lit \(at least \d+%\)/);
  assert.deepEqual(thumbnailProblems({ ...night, infrared: true }, view), [], 'the infrared imager is made for the night side');
  assert.ok(MIN_LIT > 0 && MIN_LIT < 0.5);
});

test('the view offset puts the body where bodyDisc says, for the thumbnails of every episode', () => {
  for (const [slug, e] of landscapeEpisodes()) {
    for (const p of thumbnailPlan(e)) {
      const body = thumbnailBody(e, p.thumb);
      const scene = thumbnailScene(e, p.thumb);
      const disc = bodyDisc(p.thumb, e.video, body.radiusKm, extentKm(body));

      assert.equal(e.video.width / 2 - scene.viewOffset.x, disc.x, `${slug} ${p.name}`);
      assert.equal(e.video.height / 2 - scene.viewOffset.y, disc.y, `${slug} ${p.name}`);
    }
  }
});

test('every long episode designs its own thumbnails: a default and at least one variant for the A/B test', () => {
  for (const [slug, e] of landscapeEpisodes()) {
    const plan = thumbnailPlan(e);

    assert.ok(plan.length >= 2, `${slug} designs ${plan.length} thumbnail(s): a long episode needs a default and at least one variant (up to ${MAX_THUMBNAILS})`);
    assert.ok(plan[0].thumb.text, `${slug}: the default thumbnail (a) carries the hook`);
    assert.deepEqual(validateEpisode(e), { ok: true, errors: [] }, slug);

    for (const p of plan) {
      const body = thumbnailBody(e, p.thumb);
      assert.deepEqual(thumbnailProblems(p.thumb, { ...e.video, radiusKm: body.radiusKm, extentKm: extentKm(body), sun: body.sun }), [], `${slug} ${p.name}`);
    }
  }
});

test('the Mars episode: a hook, the same picture without text, and the other face of Mars', () => {
  const mars = JSON.parse(fs.readFileSync(new URL('../episodes/mars/episode.json', import.meta.url), 'utf8'));
  const plan = thumbnailPlan(mars);

  assert.equal(plan.length, 3);
  assert.equal(plan[1].thumb.text, undefined, 'B is the same picture without text');
  assert.deepEqual({ ...plan[1].thumb, name: '', text: undefined }, { ...plan[0].thumb, name: '', text: undefined });
  assert.ok(plan[2].thumb.text, 'C has its own hook');
  assert.notEqual(plan[2].thumb.camera.lonDeg, plan[0].thumb.camera.lonDeg, 'C looks at another side of the planet');
});

test('the asteroid belt episode: Ceres with a hook, Ceres without, and Vesta; each drawn with its own radius, axes and Sun', () => {
  const belt = JSON.parse(fs.readFileSync(new URL('../episodes/asteroid-belt/episode.json', import.meta.url), 'utf8'));
  const plan = thumbnailPlan(belt);

  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map((p) => thumbnailBody(belt, p.thumb).id), ['ceres', 'ceres', 'vesta']);
  assert.deepEqual({ ...plan[1].thumb, name: '', text: undefined }, { ...plan[0].thumb, name: '', text: undefined });
  assert.equal(plan[1].thumb.text, undefined);
  assert.deepEqual(thumbnailScene(belt, plan[2].thumb).sun, belt.bodies.vesta.sun);
});

test('plan.mjs lists the thumbnails of the Mars and asteroid belt episodes too', async () => {
  const { spawnSync } = await import('node:child_process');

  for (const slug of ['mars', 'asteroid-belt']) {
    const run = spawnSync('node', ['scripts/plan.mjs', '--episode', slug], { encoding: 'utf8' });

    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /Thumbnails:\n {2}a \(default\) thumbnail-a\.jpg /, slug);
  }
});

test('the picture draws the body of its thumbnail with that body\'s own textures', () => {
  const picture = fs.readFileSync('remotion/Thumbnail.jsx', 'utf8');
  const chapter = fs.readFileSync('remotion/ChapterVideo.jsx', 'utf8');

  assert.match(picture, /texturesOf\(textures, scene\.body\.id\)/);
  assert.match(picture, /body=\{scene\.body\}/);
  assert.match(chapter, /texturesOf\(textures, body\.id\)/, 'the video and the thumbnails pick the maps of a body the same way');
});

test('CI proves that the thumbnails of every episode that designs them render (procedural textures)', () => {
  const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8');

  for (const slug of ['moon', 'mars', 'asteroid-belt']) {
    assert.match(ci, new RegExp(`node scripts/thumbnails\\.mjs --episode ${slug} --procedural`), slug);
  }
});
