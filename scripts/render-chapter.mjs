// Renders one chapter to out/chapters/NN.mp4 with Remotion (software GL, so it works on a runner without a GPU).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
const index = Number(args.chapter);
const textures = { color: null, bump: null };

if (!args.procedural) {
  for (const [name, key] of [['color', 'color'], ['elevation', 'bump']]) {
    const file = episode.assets[name].file;

    if (!fs.existsSync(path.join('public', file))) {
      console.error(`Missing public/${file}: run scripts/fetch-assets.mjs first (or pass --procedural).`);
      process.exit(1);
    }

    textures[key] = file;
  }
}

const output = path.join('out/chapters', `${String(index).padStart(2, '0')}.mp4`);
fs.mkdirSync(path.dirname(output), { recursive: true });
const propsFile = path.join('out', `props-${index}.json`);
fs.writeFileSync(propsFile, JSON.stringify({ episode, chapterIndex: index, textures }));

const cli = ['remotion', 'render', 'remotion/index.js', 'Chapter', output,
  `--props=${propsFile}`, '--gl=swangle', '--codec=h264', '--crf=18', '--pixel-format=yuv420p',
  '--concurrency=' + (args.concurrency ?? '2'), '--timeout=120000'];

if (args.frames) {
  cli.push(`--frames=${args.frames}`);
}

const run = spawnSync('npx', cli, { stdio: 'inherit' });
process.exit(run.status ?? 1);
