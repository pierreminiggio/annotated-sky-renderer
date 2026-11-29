// Joins out/chapters/*.mp4 (downloaded from the chapter jobs) with the soundtrack; writes the final files to out/final/.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { assembleArgs, concatList, thumbnailArgs } from '../lib/ffmpeg.js';
import { buildMetadata } from '../lib/metadata.js';
import { compile } from '../lib/timeline.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
const timeline = compile(episode);
const dir = args.chapters ?? 'out/chapters';
const files = timeline.chapters.map((_, i) => path.resolve(dir, `${String(i).padStart(2, '0')}.mp4`));
const missing = files.filter((f) => !fs.existsSync(f));

if (missing.length > 0) {
  console.error(`Missing chapter videos:\n${missing.join('\n')}`);
  process.exit(1);
}

const final = 'out/final';
fs.mkdirSync(final, { recursive: true });
fs.writeFileSync('out/list.txt', concatList(files));

const run = (cmd, a) => {
  const r = spawnSync(cmd, a, { stdio: 'inherit' });

  if (r.status !== 0) {
    console.error(`${cmd} failed`);
    process.exit(1);
  }
};

run('ffmpeg', assembleArgs({ listFile: 'out/list.txt', audio: args.audio ?? 'out/soundtrack.wav', output: `${final}/episode.mp4` }));
const metadata = buildMetadata(episode);
run('ffmpeg', thumbnailArgs({ video: `${final}/episode.mp4`, atSeconds: metadata.thumbnailAtSeconds, output: `${final}/thumbnail.jpg` }));
fs.writeFileSync(`${final}/metadata.json`, JSON.stringify({ slug: episode.slug, durationSeconds: timeline.totalSeconds, ...metadata }, null, 2));
console.log('assembled');
