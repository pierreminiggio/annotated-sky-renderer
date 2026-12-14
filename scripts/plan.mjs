// Validates an episode and prints its plan; with --matrix prints the GitHub Actions matrix of segments (JSON).
// --language <code> (default en) makes it fail when the episode does not exist in that language.
import { validateEpisode } from '../lib/episode.js';
import { checkLanguage } from '../lib/language.js';
import { splitSegments } from '../lib/segments.js';
import { compile } from '../lib/timeline.js';
import { buildMetadata } from '../lib/metadata.js';
import { textOf, thumbnailPlan } from '../lib/thumbnails.js';
import { localize } from '../lib/translation.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);

// --language <code>: no language means English; an episode that does not exist in the language fails here, before any job renders.
const language = checkLanguage(episode, args.language);

if (!language.ok) {
  console.error(language.error);
  process.exit(1);
}

const result = validateEpisode(episode);

if (!result.ok) {
  console.error(result.errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}

const localized = localize(episode, language.language); // the texts in the language asked for (typing time, thumbnails, description)
const timeline = compile(localized);

if (args.matrix) {
  const segments = splitSegments(timeline, Number(args['segment-frames'] ?? 450));
  console.log(JSON.stringify({ include: segments.map((s) => ({ index: s.index, chapter: s.chapterIndex, frames: s.frames })) }));
} else {
  console.log(`${localized.title}: ${timeline.totalSeconds}s, ${timeline.totalFrames} frames, ${timeline.chapters.length} chapters`);
  console.log(buildMetadata(localized, { language: language.language }).description);

  const thumbnails = thumbnailPlan(localized);

  if (thumbnails.length > 0) {
    console.log('\nThumbnails:');
    thumbnails.forEach((t) => console.log(`  ${t.variant}${t.isDefault ? ' (default)' : ''} ${t.file} ${t.name}: ${textOf(t.thumb) ?? '(no text)'}`));
  }
}
