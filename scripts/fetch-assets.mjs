// Downloads the episode's maps (cached under .cache/assets) and converts them into textures in public/.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fetchAsset } from '../lib/assets.js';
import { conversionSteps } from '../lib/convert.js';
import { describeShape } from '../lib/shape.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
fs.mkdirSync('public', { recursive: true });

for (const [name, asset] of Object.entries(episode.assets)) {
  const raw = path.join('.cache/assets', `${episode.slug}-${name}${path.extname(new URL(asset.url).pathname) || '.bin'}`);
  const got = await fetchAsset(asset, raw, { log: console.log });
  console.log(`${name}: sha256 ${got.sha256}${got.pinned ? '' : '  (not pinned yet: put it in episode.json to pin it)'}`);
  const output = path.join('public', asset.file);
  const { steps, temps } = conversionSteps(asset, raw, output);
  const { command, args: commandArgs } = steps[0];

  if (command === 'copy') {
    fs.copyFileSync(raw, output);

    if (output.endsWith('.tab')) {
      try {
        console.log(`${name}: ${describeShape(fs.readFileSync(output, 'utf8'))}`); // fail here, with a clear message, rather than at render time
      } catch (error) {
        console.error(`${name}: ${error.message}`);
        process.exit(1);
      }
    }

    continue;
  }

  for (const step of steps) {
    const converted = spawnSync(step.command, step.args, { stdio: 'inherit' });

    if (converted.status !== 0) {
      console.error(`${step.command} failed on ${raw}${converted.error ? `: ${converted.error.message} (is ${step.command} installed?)` : ''}`);
      process.exit(1);
    }
  }

  for (const temp of temps) {
    fs.rmSync(temp, { force: true });
  }
}
