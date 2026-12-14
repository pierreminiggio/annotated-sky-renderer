// Synthesises the soundtrack of an episode into out/soundtrack.wav: two stems (music, interface sounds) are measured and mixed
// with two separate controls (lib/audio/mix.js): the balance (effects N LU under the music, in momentary loudness) and the
// loudness of the whole (target LUFS). Three measurements, no trial and error.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { gainsToMix, momentaryLevel, parseIntegrated, parseMomentary } from '../lib/audio/loudness.js';
import { MIX } from '../lib/audio/mix.js';
import { octaveBands } from '../lib/audio/spectrum.js';
import { waveforms } from '../lib/audio/sfx.js';
import { soundtrackStems } from '../lib/audio/soundtrack.js';
import { WavWriter } from '../lib/audio/wav.js';
import { measureArgs, mixArgs } from '../lib/ffmpeg.js';
import { compile } from '../lib/timeline.js';
import { loadLocalizedEpisode, parseArgs } from './_args.mjs';

const ffmpeg = (args) => {
  const result = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

  if (result.status !== 0) {
    throw new Error(`ffmpeg failed: ${result.stderr.slice(-800)}`);
  }

  return result.stderr;
};
const measure = (file) => ffmpeg(measureArgs(file));

export async function buildSoundtrack({ episode, outDir = 'out', output = `${outDir}/soundtrack.wav`, mix = MIX }) {
  const timeline = compile(episode);
  fs.mkdirSync(`${outDir}/stems`, { recursive: true });
  const music = `${outDir}/stems/music.wav`;
  const sfx = `${outDir}/stems/sfx.wav`;
  const musicWriter = new WavWriter(music, { channels: 2 });
  const sfxWriter = new WavWriter(sfx, { channels: 2 });
  const reference = `${outDir}/stems/sfx-reference.wav`;
  const referenceWriter = new WavWriter(reference, { channels: 2 });

  for (const block of soundtrackStems(episode, timeline)) {
    musicWriter.write(block.music);
    sfxWriter.write(block.sfx);
    referenceWriter.write(block.reference);
  }

  musicWriter.close();
  sfxWriter.close();
  referenceWriter.close();

  // 1. the balance: momentary loudness (LUFS-M) of the music and of the effects (the reference version of them, see soundtrackStems)
  const musicLevel = momentaryLevel(parseMomentary(measure(music)), mix.gateLufs);
  const sfxLevel = momentaryLevel(parseMomentary(measure(reference)), mix.gateLufs);
  const { musicDb, sfxDb } = gainsToMix({ music: musicLevel, sfx: sfxLevel, belowMusicLu: mix.sfxBelowMusicLu });

  // 2. the loudness: integrated loudness of the balanced mix, then one gain to the target
  const draft = `${outDir}/stems/draft.wav`;
  ffmpeg(mixArgs({ music, sfx, musicDb, sfxDb, gainDb: 0, ceilingDb: 0, output: draft }));
  const gainDb = mix.targetLufs - parseIntegrated(measure(draft));
  ffmpeg(mixArgs({ music, sfx, musicDb, sfxDb, gainDb, ceilingDb: mix.truePeakDb, output }));

  // 3. the check
  const final = measure(output);
  const integrated = parseIntegrated(final);
  const peak = Number((final.match(/Peak:\s+(-?[\d.]+) dBFS/g) ?? []).pop()?.match(/-?[\d.]+/)?.[0]);
  const report = { musicLufsM: musicLevel, sfxLufsM: sfxLevel, sfxVsMusicLu: sfxLevel + sfxDb - (musicLevel + musicDb), gainDb, integratedLufs: integrated, peakDbfs: peak };
  console.log(`audio: ${JSON.stringify(report)}`);

  if (Math.abs(integrated - mix.targetLufs) > 1) {
    console.warn(`::warning::soundtrack at ${integrated} LUFS, target ${mix.targetLufs} (the peak ceiling held it back)`);
  }

  return report;
}

if (process.argv[1]?.endsWith('audio.mjs')) {
  const args = parseArgs(process.argv.slice(2));
  const { episode } = await loadLocalizedEpisode(args); // --language <code>: one tick per typed character, so the sound depends on the text
  console.log('spectrum of the interface sounds (share of energy per octave band):');

  for (const [name, shape] of Object.entries(waveforms())) {
    console.log(`  ${name.padEnd(9)} ${octaveBands(shape).map((b) => `${b.hz}:${Math.round(b.share * 100)}%`).join(' ')}`);
  }

  await buildSoundtrack({ episode });
}
