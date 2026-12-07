import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversionFor } from '../lib/convert.js';
import { validateEpisode } from '../lib/episode.js';
import { episode } from './fixtures.js';

test('by default a map is converted with ffmpeg, as before', () => {
  const { command, args } = conversionFor({ convert: { width: 8192, height: 4096 } }, 'in.tif', 'public/moon.jpg');
  assert.equal(command, 'ffmpeg');
  assert.ok(args.join(' ').includes('scale=8192:4096'));
});

test('a very large or tiled map can be converted with vips, which streams it instead of loading it whole', () => {
  const { command, args } = conversionFor({ convert: { tool: 'vips', width: 8192, height: 4096 } }, 'in.tif', 'public/mars.jpg');
  assert.equal(command, 'vips');
  assert.deepEqual(args, ['thumbnail', 'in.tif', 'public/mars.jpg[Q=92]', '8192', '--height', '4096', '--size', 'force']);
});

test('vips writes a PNG without a quality option, and cannot make a grey map', () => {
  assert.equal(conversionFor({ convert: { tool: 'vips', width: 4, height: 2 } }, 'a.tif', 'a.png').args[2], 'a.png');
  assert.throws(() => conversionFor({ convert: { tool: 'vips', width: 4, height: 2, gray: true } }, 'a.tif', 'a.png'), /gray/);
});

test('the converter of an asset is checked in the episode', () => {
  const e = episode();
  e.assets.color.convert = { tool: 'gimp', width: 8, height: 4 };
  assert.match(validateEpisode(e).errors.join('\n'), /convert.tool/);
  e.assets.color.convert = { tool: 'vips', width: 8, height: 4 };
  assert.deepEqual(validateEpisode(e).errors, []);
});

test('a downloaded file that is not an image (a shape model) is installed as it is', () => {
  assert.deepEqual(conversionFor({}, 'cache/eros.tab', 'public/eros-shape.tab'), { command: 'copy', args: ['cache/eros.tab', 'public/eros-shape.tab'] });
});

test('without a height the picture keeps its proportions, with ffmpeg and with vips', () => {
  assert.ok(conversionFor({ convert: { width: 1000 } }, 'in.jpg', 'public/photo.jpg').args.join(' ').includes('scale=1000:-2'));

  const { args } = conversionFor({ convert: { tool: 'vips', width: 1000 } }, 'in.tif', 'public/photo.jpg');
  assert.deepEqual(args, ['thumbnail', 'in.tif', 'public/photo.jpg[Q=92]', '1000', '--height', '1000000']);
  assert.ok(!args.includes('--size'), 'never forced to a size');
});
