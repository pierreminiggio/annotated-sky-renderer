// Measures the cost of one frame of a close-up (the end of the "craters" chapter) for a quality / scale / concurrency.
// Two renders (2 frames, then 14) so that the start-up of Chrome and the texture loading cancel out.
import { DEFAULT_CONCURRENCY, qualityFor } from '../lib/quality.js';
import { renderFrames, texturesFor } from './_render.mjs';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode ?? 'moon');
const chapterIndex = episode.chapters.findIndex((c) => c.id === 'craters');
const last = Math.round(episode.chapters[chapterIndex].duration * episode.video.fps) - 1;
const textures = texturesFor(episode, false);
const options = { episode, chapterIndex, textures, qualityName: qualityFor(args.quality).name, scale: Number(args.scale ?? 1), concurrency: Number(args.concurrency ?? DEFAULT_CONCURRENCY), quiet: true };

const short = await renderFrames({ ...options, from: last - 1, to: last, output: 'out/bench/a.mp4' });
const long = await renderFrames({ ...options, from: last - 13, to: last, output: 'out/bench/b.mp4' });
const perFrame = (long - short) / 12;
const total = Math.round(episode.chapters.reduce((s, c) => s + c.duration, 0) * episode.video.fps);
const line = `BENCH quality=${options.qualityName} scale=${options.scale} concurrency=${options.concurrency}: ${perFrame.toFixed(2)} s/frame, whole episode ~ ${((perFrame * total) / 3600).toFixed(1)} runner-hours (start-up ${short.toFixed(0)}s)`;
console.log(line);

if (process.env.GITHUB_STEP_SUMMARY) {
  const fs = await import('node:fs');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n\n`);
}
