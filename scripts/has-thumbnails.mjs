// Says whether an episode designs its own YouTube thumbnails (see "thumbnails" in episode.json), as a line a workflow can append to
// $GITHUB_OUTPUT: `designed=true` or `designed=false`. A Short has none: its job has no `thumbnails-<slug>` artifact to download.
import { thumbnailPlan } from '../lib/thumbnails.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
console.log(`designed=${thumbnailPlan(episode).length > 0}`);
