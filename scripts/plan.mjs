// Validates an episode and prints its plan; with --matrix prints the GitHub Actions matrix of segments (JSON).
import { validateEpisode } from '../lib/episode.js';
import { splitSegments } from '../lib/segments.js';
import { compile } from '../lib/timeline.js';
import { buildMetadata } from '../lib/metadata.js';
import { textOf, thumbnailPlan } from '../lib/thumbnails.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
const result = validateEpisode(episode);

if (!result.ok) {
  console.error(result.errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}

const timeline = compile(episode);

if (args.matrix) {
  const segments = splitSegments(timeline, Number(args['segment-frames'] ?? 450));
  console.log(JSON.stringify({ include: segments.map((s) => ({ index: s.index, chapter: s.chapterIndex, frames: s.frames })) }));
} else {
  console.log(`${episode.title}: ${timeline.totalSeconds}s, ${timeline.totalFrames} frames, ${timeline.chapters.length} chapters`);
  console.log(buildMetadata(episode).description);

  const thumbnails = thumbnailPlan(episode);

  if (thumbnails.length > 0) {
    console.log('\nThumbnails:');
    thumbnails.forEach((t) => console.log(`  ${t.variant}${t.isDefault ? ' (default)' : ''} ${t.file} ${t.name}: ${textOf(t.thumb) ?? '(no text)'}`));
  }
}
