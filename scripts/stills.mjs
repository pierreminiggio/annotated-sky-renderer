// Renders the preview stills of an episode (see "previews" in episode.json) into out/stills/.
import { previewPlan } from '../lib/previews.js';
import { qualityFor } from '../lib/quality.js';
import { renderStill, texturesFor } from './_render.mjs';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
const textures = texturesFor(episode, args.procedural === true);
const only = typeof args.only === 'string' ? args.only.split(',') : null;
let failed = 0;

for (const still of previewPlan(episode)) {
  if (only && !only.includes(still.name)) {
    continue;
  }

  try {
    const started = Date.now();
    await renderStill({ episode, chapterIndex: still.chapterIndex, frame: still.frame, output: `out/stills/${still.file}`, textures, qualityName: qualityFor(args.quality).name, scale: Number(args.scale ?? 1) });
    console.log(`${still.file} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  } catch (error) {
    failed++;
    console.error(`${still.file}: ${error.message}`);
  }
}

process.exit(failed === 0 ? 0 : 1);
