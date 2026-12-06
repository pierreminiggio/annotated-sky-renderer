// Writes the metadata.json of an episode without rendering anything (it only needs episodes/<slug>/episode.json), the one the assembly
// would write. Used by the `Episode metadata` workflow, so that the content manager can give an episode that is already on YouTube a
// new description (e.g. "Next stop, Mars: <link>" once the next episode is published).
//
//   node scripts/metadata.mjs --episode moon [--call-to-action "Next stop, Mars: https://..."] [--out out/metadata]
import fs from 'node:fs';
import { validateEpisode } from '../lib/episode.js';
import { metadataDocument } from '../lib/metadata.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));

if (typeof args.episode !== 'string') {
  console.error('--episode <slug> is required.');
  process.exit(1);
}

let episode;

try {
  episode = await loadEpisode(args.episode);
} catch (error) {
  console.error(`Unknown episode "${args.episode}": ${error.message}`);
  process.exit(1);
}

const result = validateEpisode(episode);

if (!result.ok) {
  console.error(result.errors.map((e) => `- ${e}`).join('\n'));
  process.exit(1);
}

let document;

try {
  document = metadataDocument(episode, { callToAction: typeof args['call-to-action'] === 'string' ? args['call-to-action'] : undefined });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const out = typeof args.out === 'string' ? args.out : 'out/metadata';
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(`${out}/metadata.json`, JSON.stringify(document, null, 2));
console.log(`${out}/metadata.json: ${document.title}, ${document.chapters.length} chapters, ${Buffer.byteLength(document.description)} bytes of description`);
