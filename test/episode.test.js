import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateEpisode } from '../lib/episode.js';
import { episode } from './fixtures.js';

const errorsOf = (e) => validateEpisode(e).errors.join('\n');

test('a good episode is valid', () => {
  assert.deepEqual(validateEpisode(episode()), { ok: true, errors: [] });
});

test('the Moon episode of this repository is valid', () => {
  const real = JSON.parse(fs.readFileSync(new URL('../episodes/moon/episode.json', import.meta.url), 'utf8'));
  const result = validateEpisode(real);

  assert.deepEqual(result.errors, []);
});

test('the basics are checked', () => {
  assert.match(errorsOf(null), /JSON object/);
  assert.match(errorsOf(episode({ schema: 2 })), /schema must be 1/);
  assert.match(errorsOf(episode({ slug: 'Bad Slug' })), /slug/);
  assert.match(errorsOf(episode({ title: '' })), /title/);
  assert.match(errorsOf(episode({ title: 'x'.repeat(101) })), /title/);
  assert.match(errorsOf(episode({ video: { width: 100, height: 100, fps: 30 } })), /video.width/);
  assert.match(errorsOf(episode({ video: { width: 1920, height: 1080, fps: 120 } })), /fps/);
  assert.match(errorsOf(episode({ body: { radiusKm: -1 } })), /radiusKm/);
});

test('the description must carry the keywords paragraph and valid hashtags', () => {
  const e = episode();
  e.description.keywordsParagraph = '';
  e.description.hashtags = ['moon'];

  assert.match(errorsOf(e), /keywordsParagraph/);
  assert.match(errorsOf(e), /hashtags/);
});

test('every asset needs an https URL, a credit and a licence; a checksum is optional but well formed', () => {
  const e = episode();
  e.assets.color = { url: 'http://x', license: '', credit: '', sha256: 'abc' };

  const text = errorsOf(e);

  assert.match(text, /assets.color.url/);
  assert.match(text, /assets.color.credit/);
  assert.match(text, /assets.color.license/);
  assert.match(text, /sha256/);
});

test('chapters: at least 3, unique ids, at least 10 seconds, a known mood', () => {
  const e = episode();
  e.chapters = e.chapters.slice(0, 2);
  assert.match(errorsOf(e), /At least 3 chapters/);

  const dup = episode();
  dup.chapters[1].id = 'one';
  assert.match(errorsOf(dup), /duplicate id/);

  const short = episode();
  short.chapters[0].duration = 5;
  assert.match(errorsOf(short), /at least 10 seconds/);

  const mood = episode();
  mood.chapters[0].mood = 'angry';
  assert.match(errorsOf(mood), /mood must be/);
});

test('the camera needs complete, sensible ends and a known ease', () => {
  const e = episode();
  e.chapters[0].camera.from.latDeg = 120;
  e.chapters[0].camera.ease = 'wobble';

  assert.match(errorsOf(e), /camera.from/);
  assert.match(errorsOf(e), /unknown camera.ease/);
});

test('the camera may not jump between chapters', () => {
  const e = episode();
  e.chapters[1].camera.from.altitudeKm = 5000;

  assert.match(errorsOf(e), /camera jumps between "one" and "two"/);

  const angle = episode();
  angle.chapters[1].camera.from.lonDeg = 25;
  assert.match(errorsOf(angle), /camera jumps/);
});

test('lines: inside the chapter, known kind, facts have a source, no overlap while typing, finished before the end', () => {
  const e = episode();
  e.chapters[0].lines = [
    { at: 1, text: '> A LONG ENOUGH LINE TO TAKE TIME TYPING', kind: 'status' },
    { at: 1.5, text: '> OVERLAPS', kind: 'status' },
    { at: 3, text: '> FACT WITHOUT SOURCE', kind: 'fact' },
    { at: 25, text: '> LATE', kind: 'status' },
    { at: 6, text: '> ODD', kind: 'poem' },
    { at: 19.9, text: '> STILL TYPING AT THE END OF THE CHAPTER', kind: 'status' },
  ];

  const text = errorsOf(e);

  assert.match(text, /lines\[1\]: starts at 1.5s but the previous line is typed until/);
  assert.match(text, /lines\[2\]: a fact needs a source/);
  assert.match(text, /lines\[3\]: starts at 25s, outside the chapter/);
  assert.match(text, /lines\[4\]: kind must be/);
  assert.match(text, /lines\[5\]: is still being typed when the chapter ends/);
});

test('an episode longer than an hour is refused', () => {
  const e = episode();
  e.chapters = Array.from({ length: 4 }, (_, i) => ({ ...structuredClone(e.chapters[0]), id: `c${i}`, duration: 1000, lines: [], camera: structuredClone(e.chapters[0].camera) }));
  e.chapters.forEach((c) => { c.camera.from = { altitudeKm: 1000, lonDeg: 0, latDeg: 0 }; c.camera.to = { altitudeKm: 1000, lonDeg: 0, latDeg: 0 }; });

  assert.match(errorsOf(e), /more than one hour/);
});
