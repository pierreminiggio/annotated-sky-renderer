import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { USER_AGENT, fetchAsset } from '../lib/assets.js';
import { validateEpisode } from '../lib/episode.js';
import { MAX_KICKER, PHOTO_SECONDS, activePhoto } from '../lib/overlays.js';

const short = JSON.parse(fs.readFileSync('episodes/moon-lava-seas/episode.json', 'utf8'));
const clone = () => structuredClone(short);
const problems = (episode) => validateEpisode(episode).errors;

test('a photo window opens at its time, fades in and out, and keeps its asset, label and focus', () => {
  const chapter = { photos: [{ at: 2, duration: 4, asset: 'a', label: 'LABEL', focus: { x: 0.3, y: 0.7 } }] };
  assert.equal(activePhoto(chapter, 1.9), null);
  assert.equal(activePhoto(chapter, 6), null, 'closed at the end of its duration');

  const opening = activePhoto(chapter, 2.3);
  assert.equal(opening.asset, 'a');
  assert.equal(opening.label, 'LABEL');
  assert.deepEqual(opening.focus, { x: 0.3, y: 0.7 });
  assert.ok(Math.abs(opening.local - 0.3) < 1e-9);
  assert.ok(opening.open > 0 && opening.open < 1, 'fading in');
  assert.equal(activePhoto(chapter, 4).open, 1, 'fully open in the middle');
  assert.ok(activePhoto(chapter, 5.8).open < 1, 'fading out');
});

test('without a duration a photo window stays up PHOTO_SECONDS, and the focus defaults to the middle of the picture', () => {
  const chapter = { photos: [{ at: 1, asset: 'a', label: 'L' }] };
  assert.deepEqual(activePhoto(chapter, 2).focus, { x: 0.5, y: 0.5 });
  assert.ok(activePhoto(chapter, 1 + PHOTO_SECONDS - 0.1));
  assert.equal(activePhoto(chapter, 1 + PHOTO_SECONDS), null);
  assert.equal(activePhoto({}, 3), null);
});

test('the Short with the 1645 map is valid, and the map is an asset with a licence and a credit', () => {
  assert.deepEqual(problems(short), []);
  assert.equal(short.assets['langren-1645'].license, 'Public domain (published in 1645)');
  assert.match(short.assets['langren-1645'].credit, /van Langren/);
  assert.equal(short.assets['langren-1645'].convert.width / short.assets['langren-1645'].convert.height > 0.77, true, 'it keeps the 5114x6601 proportions of the original');
});

test('a photo must name an asset of the episode that is a picture', () => {
  const unknown = clone();
  unknown.chapters[0].photos[0].asset = 'nope';
  assert.ok(problems(unknown).some((m) => /asset "nope" is not an asset of the episode/.test(m)));

  const notAPicture = clone();
  delete notAPicture.assets['langren-1645'].convert;
  assert.ok(problems(notAPicture).some((m) => /has no convert size/.test(m)));
});

test('a photo needs a label of 44 characters or fewer, a focus inside the picture, and a time inside the chapter', () => {
  const noLabel = clone();
  noLabel.chapters[0].photos[0].label = '';
  assert.ok(problems(noLabel).some((m) => /photos\[0\]: label is required/.test(m)));

  const longLabel = clone();
  longLabel.chapters[0].photos[0].label = 'X'.repeat(45);
  assert.ok(problems(longLabel).some((m) => /label is required \(at most 44/.test(m)));

  const badFocus = clone();
  badFocus.chapters[0].photos[0].focus = { x: 1.2, y: 0.5 };
  assert.ok(problems(badFocus).some((m) => /focus must be/.test(m)));

  const late = clone();
  late.chapters[0].photos[0].at = 11;
  assert.ok(problems(late).some((m) => /still open when the chapter ends/.test(m)));

  const outside = clone();
  outside.chapters[0].photos[0].at = 99;
  assert.ok(problems(outside).some((m) => /at must be inside the chapter/.test(m)));
});

test('photos and the time lens share one slot: never open together', () => {
  const withLens = clone();
  withLens.chapters[1].photos = [{ at: 6, duration: 3, asset: 'langren-1645', label: 'VAN LANGREN, 1645' }]; // the lava lens is open from 4.5 s to 13.5 s
  assert.ok(problems(withLens).some((m) => /while the time lens is open/.test(m)));

  const twoPhotos = clone();
  twoPhotos.chapters[0].photos.push({ at: 3, duration: 3, asset: 'langren-1645', label: 'VAN LANGREN, 1645' });
  assert.ok(problems(twoPhotos).some((m) => /while another photo is open/.test(m)));
});

test('a downloaded asset is requested with a User-Agent that says who is asking (Wikimedia refuses anonymous clients)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'asset-'));
  let seen = null;
  const fetchImpl = async (url, options) => {
    seen = { url, options };

    return new Response('picture', { status: 200 });
  };

  await fetchAsset({ url: 'https://example.org/map.jpg', sha256: '' }, path.join(dir, 'map.jpg'), { fetchImpl });
  assert.equal(seen.options.headers['User-Agent'], USER_AGENT);
  assert.match(USER_AGENT, /annotated-sky/);
  assert.equal(fs.readFileSync(path.join(dir, 'map.jpg'), 'utf8'), 'picture');
});

test('the photo window header says PHOTO unless the episode says what the picture is', () => {
  assert.equal(activePhoto({ photos: [{ at: 0, asset: 'a', label: 'L' }] }, 1).kicker, 'PHOTO');
  assert.equal(activePhoto({ photos: [{ at: 0, asset: 'a', label: 'L', kicker: 'NASA IMAGE' }] }, 1).kicker, 'NASA IMAGE');

  const custom = clone();
  custom.chapters[0].photos[0].kicker = 'MAP';
  assert.deepEqual(problems(custom), []);

  for (const bad of ['', '   ', 'X'.repeat(MAX_KICKER + 1), 7]) {
    const wrong = clone();
    wrong.chapters[0].photos[0].kicker = bad;
    assert.ok(problems(wrong).some((m) => /kicker must be a short text/.test(m)), JSON.stringify(bad));
  }
});
