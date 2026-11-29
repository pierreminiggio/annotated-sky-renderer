import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { parseArgs } from '../scripts/_args.mjs';

test('arguments are parsed as options and flags', () => {
  assert.deepEqual(parseArgs(['--episode', 'moon', '--matrix', '--chapter', '3']), { episode: 'moon', matrix: true, chapter: '3' });
});

test('plan --matrix lists one entry per chapter', () => {
  const run = spawnSync('node', ['scripts/plan.mjs', '--episode', 'moon', '--matrix'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const matrix = JSON.parse(run.stdout);
  assert.equal(matrix.include.length, 8);
  assert.deepEqual(matrix.include[2], { index: 2, id: 'near-side' });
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

test('the render workflow leaves only the episode artifact', () => {
  const text = fs.readFileSync('.github/workflows/render.yml', 'utf8');
  assert.match(text, /startswith\("chapter-"\)/);
  assert.match(text, /name: episode-\$\{\{ inputs\.episode \}\}/);
});

test('render-chapter explains a missing texture instead of rendering a black Moon', () => {
  const run = spawnSync('node', ['scripts/render-chapter.mjs', '--episode', 'moon', '--chapter', '0'], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /fetch-assets/);
});
