import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { contrastRatio } from '../lib/contrast.js';
import { validateEpisode } from '../lib/episode.js';
import { jpegArgs } from '../lib/ffmpeg.js';
import { buildMetadata } from '../lib/metadata.js';
import {
  LIMITS, MAX_CHARS, MAX_THUMBNAILS, MAX_WORDS, QSCALES, STYLE,
  badgeZone, fitJpeg, moonDisc, textBackdrop, textLayout, thumbnailPlan, thumbnailProblems,
} from '../lib/thumbnails.js';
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
  const disc = moonDisc(thumb({ shift: { x: 0, y: 0 } }), size, RADIUS);

  assert.ok(Math.abs(disc.r - 407) < 2, `radius ${disc.r}`);
  assert.deepEqual([disc.x, disc.y], [960, 540]);
  assert.deepEqual([moonDisc(thumb(), size, RADIUS).x, moonDisc(thumb(), size, RADIUS).y], [960 - 0.2 * 1920, 540]);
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
  assert.match(thumbnailProblems(covering, { ...size, radiusKm: RADIUS }).join('\n'), /covers the Moon/);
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

  assert.ok(moonDisc(plan[0].thumb, moon.video, moon.body.radiusKm).r * 2 >= 0.7 * moon.video.height);
});

test('no number on a thumbnail: a number needs a sourced fact in the video first (nothing from memory)', () => {
  const moon = JSON.parse(fs.readFileSync(new URL('../episodes/moon/episode.json', import.meta.url), 'utf8'));

  for (const p of thumbnailPlan(moon)) {
    const text = p.thumb.text?.lines.join(' ') ?? '';
    assert.ok(!/\d/.test(text), `"${text}" holds a number: numbers on a thumbnail need a source in the video, add the fact to a chapter first`);
  }
});

test('plan.mjs lists the thumbnails of an episode (letter, file, name, text) so a mistake shows before any render', async () => {
  const { spawnSync } = await import('node:child_process');
  const run = spawnSync('node', ['scripts/plan.mjs', '--episode', 'moon'], { encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Thumbnails:\n {2}a \(default\) thumbnail-a\.jpg far-side-question: WHAT'S ON THE FAR SIDE\?\n {2}b thumbnail-b\.jpg far-side-plain: \(no text\)\n {2}c thumbnail-c\.jpg night-side-infrared: SEEN IN INFRARED/);
});
