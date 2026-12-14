// Draws the YouTube thumbnails of an episode (see "thumbnails" in episode.json): a PNG still of each, then the JPEG that YouTube gets,
// at the best quality that stays under its 2 MB. Files go to out/thumbnails/ (thumbnail-a.png, thumbnail-a.jpg, ...).
//   --only a,b      only these letters       --procedural   no textures (a stand-in Moon)
//   --language es   the texts of the thumbnails in that language (default en)
//   --quality NAME  rendering quality (default baseline: a few stills can afford it)       --scale 0.5   half-size (tests)
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { jpegArgs } from '../lib/ffmpeg.js';
import { qualityFor } from '../lib/quality.js';
import { fitJpeg, textOf, thumbnailPlan } from '../lib/thumbnails.js';
import { renderThumbnail, texturesFor } from './_render.mjs';
import { loadLocalizedEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const { episode } = await loadLocalizedEpisode(args); // --language <code> (default en): the text of the thumbnails in that language
const plan = thumbnailPlan(episode);
const only = typeof args.only === 'string' ? args.only.split(',') : null;
const dir = 'out/thumbnails';

if (plan.length === 0) {
  console.log(`${args.episode} has no thumbnails: the frame at thumbnailAtSeconds stays the only one.`);
  process.exit(0);
}

const textures = texturesFor(episode, args.procedural === true);
const quality = qualityFor(typeof args.quality === 'string' ? args.quality : 'baseline').name;
const report = [];
let failed = 0;

for (const item of plan) {
  if (only && !only.includes(item.variant)) {
    continue;
  }

  try {
    const started = Date.now();
    await renderThumbnail({ episode, thumbnailIndex: plan.indexOf(item), output: `${dir}/${item.still}`, textures, qualityName: quality, scale: Number(args.scale ?? 1) });
    const { qscale, bytes } = fitJpeg((q) => {
      const run = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...jpegArgs({ input: `${dir}/${item.still}`, output: `${dir}/${item.file}`, qscale: q })], { encoding: 'utf8' });

      if (run.status !== 0) {
        throw new Error(`ffmpeg failed: ${run.stderr}`);
      }

      return fs.statSync(`${dir}/${item.file}`).size;
    });
    const line = `${item.file} (${item.name}${item.isDefault ? ', default' : ''}): ${textOf(item.thumb) ?? 'no text'}, JPEG quality ${qscale}, ${(bytes / 1024).toFixed(0)} KB, ${((Date.now() - started) / 1000).toFixed(0)}s`;
    report.push(line);
    console.log(line);
  } catch (error) {
    failed++;
    console.error(`${item.file}: ${error.message}`);
  }
}

fs.writeFileSync(`${dir}/report.txt`, `${report.join('\n')}\n`);
process.exit(failed === 0 ? 0 : 1);
