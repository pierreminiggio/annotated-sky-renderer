import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { parseArgs } from '../scripts/_args.mjs';

test('arguments are parsed as options and flags', () => {
  assert.deepEqual(parseArgs(['--episode', 'moon', '--matrix', '--chapter', '3']), { episode: 'moon', matrix: true, chapter: '3' });
});

test('plan --matrix lists one entry per segment, in order, covering the whole episode', () => {
  const run = spawnSync('node', ['scripts/plan.mjs', '--episode', 'moon', '--matrix'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const matrix = JSON.parse(run.stdout);
  assert.ok(matrix.include.length >= 8 && matrix.include.length <= 40);
  assert.deepEqual(matrix.include.map((s) => s.index), matrix.include.map((_, i) => i));
  const episode = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
  assert.equal(matrix.include.reduce((sum, s) => sum + s.frames, 0), episode.chapters.reduce((sum, c) => sum + Math.round(c.duration * episode.video.fps), 0));
  assert.ok(matrix.include.every((s) => s.frames <= 450));
});

test('plan fails on an unknown episode', () => {
  const run = spawnSync('node', ['scripts/plan.mjs', '--episode', 'nope'], { encoding: 'utf8' });
  assert.notEqual(run.status, 0);
});

test('every script run by a workflow exists', () => {
  for (const workflow of fs.readdirSync('.github/workflows')) {
    const text = fs.readFileSync(`.github/workflows/${workflow}`, 'utf8');

    for (const [, script] of text.matchAll(/node (scripts\/[\w.-]+\.mjs)/g)) {
      assert.ok(fs.existsSync(script), `${workflow} runs ${script}`);
    }
  }
});

test('render-segment refuses an unknown segment', () => {
  const run = spawnSync('node', ['scripts/render-segment.mjs', '--episode', 'moon', '--segment', '999', '--procedural'], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /No segment 999/);
});

test('no job of a workflow can run for hours', () => {
  for (const workflow of fs.readdirSync('.github/workflows')) {
    const text = fs.readFileSync(`.github/workflows/${workflow}`, 'utf8');

    for (const [, minutes] of text.matchAll(/timeout-minutes: (\d+)/g)) {
      assert.ok(Number(minutes) <= 60, `${workflow}: ${minutes} minutes`);
    }
  }
});

test('the render workflow leaves only the episode artifact', () => {
  const text = fs.readFileSync('.github/workflows/render.yml', 'utf8');
  assert.match(text, /select\(\.name != "episode-\$\{\{ inputs\.episode \}\}"\)/);
  assert.match(text, /name: episode-\$\{\{ inputs\.episode \}\}/);
});

test('render-segment explains a missing texture instead of rendering a black Moon', () => {
  const run = spawnSync('node', ['scripts/render-segment.mjs', '--episode', 'moon', '--segment', '0'], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /fetch-assets/);
});

test('every scale of the benchmark matrix gives an encodable size', async () => {
  const { outputSize } = await import('../lib/scale.js');
  const text = fs.readFileSync('.github/workflows/benchmark.yml', 'utf8');

  for (const [, scale] of text.matchAll(/scale: '([\d.]+)'/g)) {
    assert.doesNotThrow(() => outputSize({ width: 1920, height: 1080 }, Number(scale)), `scale ${scale}`);
  }
});
