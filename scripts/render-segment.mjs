// Renders one segment (a frame range of a chapter) to out/segments/NNN.mp4.
import { DEFAULT_CONCURRENCY, qualityFor } from '../lib/quality.js';
import { segmentFile, splitSegments } from '../lib/segments.js';
import { compile } from '../lib/timeline.js';
import { renderFrames, texturesFor } from './_render.mjs';
import { loadLocalizedEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const { episode, language } = await loadLocalizedEpisode(args); // --language <code>: the texts of the episode in that language (default en)
const segments = splitSegments(compile(episode), Number(args['segment-frames'] ?? 450));
const segment = segments[Number(args.segment)];

if (!segment) {
  console.error(`No segment ${args.segment} (there are ${segments.length}).`);
  process.exit(1);
}

try {
  const textures = texturesFor(episode, args.procedural === true);
  const seconds = await renderFrames({
    episode, chapterIndex: segment.chapterIndex, from: segment.from, to: segment.to,
    output: `out/segments/${segmentFile(segment.index)}`, textures,
    qualityName: qualityFor(args.quality).name, scale: Number(args.scale ?? 1), concurrency: Number(args.concurrency ?? DEFAULT_CONCURRENCY), language,
  });
  console.log(`segment ${segment.index} (chapter ${segment.chapterIndex}, frames ${segment.from}-${segment.to}): ${seconds.toFixed(0)}s`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
