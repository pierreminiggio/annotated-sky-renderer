import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleArgs, concatList, textureArgs, thumbnailArgs } from '../lib/ffmpeg.js';

test('the concat list quotes the files', () => {
  assert.equal(concatList(['/a/one.mp4', "/a/it's.mp4"]), "file '/a/one.mp4'\nfile '/a/it'\\''s.mp4'\n");
});

test('the episode is assembled without re-encoding the video, with the already levelled soundtrack (no second loudness pass)', () => {
  const args = assembleArgs({ listFile: 'list.txt', audio: 'sound.wav', output: 'episode.mp4' });

  assert.deepEqual(args.slice(0, 7), ['-y', '-f', 'concat', '-safe', '0', '-i', 'list.txt']);
  assert.ok(args.join(' ').includes('-c:v copy'));
  assert.ok(!args.join(' ').includes('loudnorm'), 'the loudness is set once, by scripts/audio.mjs');
  assert.ok(args.join(' ').includes('-movflags +faststart'));
  assert.equal(args[args.length - 1], 'episode.mp4');
});

test('thumbnail and texture commands', () => {
  assert.deepEqual(thumbnailArgs({ video: 'v.mp4', atSeconds: 12.5, output: 't.jpg' }), ['-y', '-ss', '12.5', '-i', 'v.mp4', '-frames:v', '1', '-q:v', '2', 't.jpg']);
  assert.ok(textureArgs({ input: 'a.tif', output: 'a.jpg', width: 4096, height: 2048 }).join(' ').includes('scale=4096:2048'));
  assert.ok(textureArgs({ input: 'a.tif', output: 'a.png', width: 8, height: 4, gray: true }).join(' ').includes('format=gray'));
  assert.ok(!textureArgs({ input: 'a.tif', output: 'a.png', width: 8, height: 4 }).includes('-q:v'));
  assert.ok(textureArgs({ input: 'a.jpg', output: 'b.jpg', width: 1000 }).join(' ').includes('scale=1000:-2:'), 'no height: the picture keeps its proportions');
});

test('segments can be laid end to end with their exact length', () => {
  assert.equal(concatList(['/a/0.mp4', '/a/1.mp4'], [15, 14.966667]), "file '/a/0.mp4'\nduration 15.000000\nfile '/a/1.mp4'\nduration 14.966667\n");
});

test('the stems are measured and mixed with separate gains for the balance and for the loudness', async () => {
  const { measureArgs, mixArgs } = await import('../lib/ffmpeg.js');
  assert.ok(measureArgs('a.wav').join(' ').includes('ebur128=peak=true:framelog=info'));
  const mix = mixArgs({ music: 'm.wav', sfx: 's.wav', musicDb: 0, sfxDb: -4.5, gainDb: 2.25, ceilingDb: -1.5, output: 'o.wav' }).join(' ');
  assert.ok(mix.includes('[1:a]volume=-4.500dB'));
  assert.ok(mix.includes('volume=2.250dB,alimiter=limit=0.8414'));
  assert.ok(mix.includes('amix=inputs=2:normalize=0'));
  assert.ok(mix.includes('-ac 2'), 'the soundtrack is stereo');
});
