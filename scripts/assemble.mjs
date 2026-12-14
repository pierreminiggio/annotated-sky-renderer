// Joins out/segments/*.mp4 (downloaded from the segment jobs) with the soundtrack; writes the final files to out/final/.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { assembleArgs, concatList, thumbnailArgs } from '../lib/ffmpeg.js';
import { metadataDocument } from '../lib/metadata.js';
import { missingThumbnails, thumbnailPlan } from '../lib/thumbnails.js';
import { frameCountArgs, frameProblems, parseFrameCount } from '../lib/verify.js';
import { segmentFile, splitSegments } from '../lib/segments.js';
import { compile } from '../lib/timeline.js';
import { loadLocalizedEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const { episode, language } = await loadLocalizedEpisode(args); // --language <code> (default en): title and description in that language
const timeline = compile(episode);
const dir = args.segments ?? 'out/segments';
const segments = splitSegments(timeline, Number(args['segment-frames'] ?? 450));
const files = segments.map((s) => path.resolve(dir, segmentFile(s.index)));
const missing = files.filter((f) => !fs.existsSync(f));

if (missing.length > 0) {
  console.error(`Missing segment videos:\n${missing.join('\n')}`);
  process.exit(1);
}

// The designed thumbnails (scripts/thumbnails.mjs, drawn in their own job) must be there before the long assembly starts.
const thumbnailsDir = args.thumbnails ?? 'out/thumbnails';
const absentThumbnails = missingThumbnails(episode, (file) => fs.existsSync(path.join(thumbnailsDir, file)));

if (absentThumbnails.length > 0) {
  console.error(`Missing thumbnails in ${thumbnailsDir}: ${absentThumbnails.join(', ')} (run scripts/thumbnails.mjs, or re-run the thumbnails job).`);
  process.exit(1);
}

const final = 'out/final';
fs.mkdirSync(final, { recursive: true });

const probe = (file) => {
  const r = spawnSync('ffprobe', frameCountArgs(file), { encoding: 'utf8' });

  if (r.status !== 0) {
    console.error(`ffprobe failed on ${file}: ${r.stderr}`);
    process.exit(1);
  }

  return parseFrameCount(r.stdout);
};

// Every segment must have exactly its frames, and is laid end to end with its exact length (frames / fps).
const problems = frameProblems(segments.map((s) => s.frames), files.map(probe));

if (problems.length > 0) {
  console.error(`The segments do not have the frames the plan expects:\n${problems.join('\n')}`);
  process.exit(1);
}

fs.writeFileSync('out/list.txt', concatList(files, segments.map((s) => s.frames / timeline.fps)));

const run = (cmd, a) => {
  const r = spawnSync(cmd, a, { stdio: 'inherit' });

  if (r.status !== 0) {
    console.error(`${cmd} failed`);
    process.exit(1);
  }
};

run('ffmpeg', assembleArgs({ listFile: 'out/list.txt', audio: args.audio ?? 'out/soundtrack.wav', output: `${final}/episode.mp4` }));
const total = probe(`${final}/episode.mp4`);

if (total !== timeline.totalFrames) {
  console.error(`The episode has ${total} frames instead of ${timeline.totalFrames}: sound and picture would not agree.`);
  process.exit(1);
}

const metadata = metadataDocument(episode, { language });
run('ffmpeg', thumbnailArgs({ video: `${final}/episode.mp4`, atSeconds: metadata.thumbnailAtSeconds, output: `${final}/thumbnail.jpg` }));
for (const { file } of thumbnailPlan(episode)) {
  fs.copyFileSync(path.join(thumbnailsDir, file), `${final}/${file}`);
}

fs.writeFileSync(`${final}/metadata.json`, JSON.stringify(metadata, null, 2));
console.log('assembled');
