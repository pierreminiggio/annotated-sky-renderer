// Downloads the episode's maps (cached under .cache/assets) and converts them into textures in public/.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fetchAsset } from '../lib/assets.js';
import { textureArgs } from '../lib/ffmpeg.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
fs.mkdirSync('public', { recursive: true });

for (const [name, asset] of Object.entries(episode.assets)) {
  const raw = path.join('.cache/assets', `${episode.slug}-${name}${path.extname(new URL(asset.url).pathname) || '.bin'}`);
  const got = await fetchAsset(asset, raw, { log: console.log });
  console.log(`${name}: sha256 ${got.sha256}${got.pinned ? '' : '  (not pinned yet: put it in episode.json to pin it)'}`);
  const output = path.join('public', asset.file);
  const ff = spawnSync('ffmpeg', textureArgs({ input: raw, output, width: asset.convert.width, height: asset.convert.height, gray: asset.convert.gray === true }), { stdio: 'inherit' });

  if (ff.status !== 0) {
    console.error(`ffmpeg failed on ${raw}`);
    process.exit(1);
  }
}
