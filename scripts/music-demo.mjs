// Renders a short demo of the soundtrack arc (pad only, then with the bass and the second pad) to hear it without a render.
// usage: node scripts/music-demo.mjs [seconds] -> out/music/{current,layered}.wav
import fs from 'node:fs';
import { Ambient } from '../lib/audio/ambient.js';
import { LAYERS } from '../lib/audio/soundtrack.js';
import { SAMPLE_RATE, WavWriter } from '../lib/audio/wav.js';

const seconds = Number(process.argv[2] ?? 120);
const moods = [0, 0.3, 0.6, 0.85].map((x, i) => ({ fromSec: x * seconds, mood: ['calm', 'wonder', 'deep', 'calm'][i] }));
fs.mkdirSync('out/music', { recursive: true });

for (const [name, layers] of [['current', {}], ['layered', LAYERS]]) {
  const ambient = new Ambient({ seed: 'moon', duration: seconds, moods, layers });
  const writer = new WavWriter(`out/music/${name}.wav`);

  for (;;) {
    const block = ambient.next(SAMPLE_RATE);

    if (block.length === 0) {
      break;
    }

    writer.write(Int16Array.from(block, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)));
  }

  writer.close();
}
