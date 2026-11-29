// Synthesises the soundtrack of an episode into out/soundtrack.wav.
import fs from 'node:fs';
import { soundtrackBlocks } from '../lib/audio/soundtrack.js';
import { WavWriter } from '../lib/audio/wav.js';
import { compile } from '../lib/timeline.js';
import { loadEpisode, parseArgs } from './_args.mjs';

const args = parseArgs(process.argv.slice(2));
const episode = await loadEpisode(args.episode);
const timeline = compile(episode);
fs.mkdirSync('out', { recursive: true });
const writer = new WavWriter('out/soundtrack.wav');

for (const block of soundtrackBlocks(episode, timeline)) {
  writer.write(block);
}

writer.close();
console.log(`soundtrack: ${timeline.totalSeconds}s`);
