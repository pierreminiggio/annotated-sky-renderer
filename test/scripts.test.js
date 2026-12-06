import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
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

test('metadata.mjs writes the metadata.json of an episode, without rendering, with the call to action it is given', () => {
  const out = fs.mkdtempSync(`${os.tmpdir()}/metadata-`);
  const text = 'Next stop, Mars: https://www.youtube.com/watch?v=abc&list=PL1';
  const run = spawnSync('node', ['scripts/metadata.mjs', '--episode', 'moon', '--call-to-action', text, '--out', out], { encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  const data = JSON.parse(fs.readFileSync(`${out}/metadata.json`, 'utf8'));
  assert.equal(data.slug, 'moon');
  assert.equal(data.title, 'Approaching the Moon');
  assert.ok(data.description.split('\n\n').includes(text));
  assert.ok(!data.description.includes('Where should we go next?'));
  assert.ok(data.chapters.length >= 3 && data.chapters[0].time === '0:00');
  assert.ok(data.durationSeconds > 0);
  fs.rmSync(out, { recursive: true });
});

test('metadata.mjs keeps the default call to action when none is given (an empty one is none)', () => {
  const out = fs.mkdtempSync(`${os.tmpdir()}/metadata-`);

  for (const extra of [[], ['--call-to-action', '']]) {
    const run = spawnSync('node', ['scripts/metadata.mjs', '--episode', 'moon', '--out', out, ...extra], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(JSON.parse(fs.readFileSync(`${out}/metadata.json`, 'utf8')).description.includes('Where should we go next? Tell us in the comments!'));
  }

  fs.rmSync(out, { recursive: true });
});

test('metadata.mjs refuses an unknown episode and a call to action YouTube would refuse', () => {
  const out = fs.mkdtempSync(`${os.tmpdir()}/metadata-`);
  const unknown = spawnSync('node', ['scripts/metadata.mjs', '--episode', 'nope', '--out', out], { encoding: 'utf8' });
  const bad = spawnSync('node', ['scripts/metadata.mjs', '--episode', 'moon', '--call-to-action', 'a <b> tag', '--out', out], { encoding: 'utf8' });

  assert.notEqual(unknown.status, 0);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /must not contain/);
  assert.ok(!fs.existsSync(`${out}/metadata.json`));
  fs.rmSync(out, { recursive: true });
});

test('the metadata workflow builds metadata.json only (no render) and never puts free text inside a shell command', () => {
  const text = fs.readFileSync('.github/workflows/metadata.yml', 'utf8');

  assert.match(text, /workflow_dispatch/);
  assert.match(text, /call_to_action:/);
  assert.match(text, /name: metadata-\$\{\{ inputs\.episode \}\}/);
  assert.match(text, /node scripts\/metadata\.mjs --episode "\$EPISODE" --call-to-action "\$CALL_TO_ACTION"/);
  assert.ok(!/ffmpeg|remotion|fetch-assets/i.test(text.replace(/^#.*$/gm, '')), 'a metadata run needs no renderer tooling');

  for (const line of text.split('\n')) {
    if (/^\s*(?:-\s+)?run:/.test(line)) {
      assert.ok(!line.includes('${{'), `an input is interpolated into a shell command: ${line.trim()}`);
    }
  }
});

test('has-thumbnails says whether an episode designs thumbnails: the long episodes do, a Short does not', () => {
  const says = (slug) => spawnSync('node', ['scripts/has-thumbnails.mjs', '--episode', slug], { encoding: 'utf8' });

  assert.equal(says('moon').stdout.trim(), 'designed=true');
  assert.equal(says('moon-lava-seas').stdout.trim(), 'designed=false');
  assert.equal(says('moon-temperature').stdout.trim(), 'designed=false');
  assert.notEqual(says('nope').status, 0);
});
