// The little sounds of the interface: a tick for every typed character, a ping when a fact appears, a whoosh when
// a chapter starts. Events come from the timeline; the waveforms are tiny and made once.

import { SAMPLE_RATE } from './wav.js';
import { hashSeed, mulberry32 } from '../prng.js';
import { CHARS_PER_SECOND } from '../hud.js';

const TWO_PI = 2 * Math.PI;

function wave(seconds, fn) {
  const n = Math.round(seconds * SAMPLE_RATE);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    out[i] = fn(i / SAMPLE_RATE, i / n);
  }

  return out;
}

export function waveforms() {
  const random = mulberry32(hashSeed('whoosh'));
  let low = 0;

  return {
    tick: wave(0.03, (t, x) => 0.1 * Math.sin(TWO_PI * 1500 * t) * Math.exp(-6 * x)),
    ping: wave(0.7, (t, x) => 0.16 * (Math.sin(TWO_PI * 880 * t) + 0.6 * Math.sin(TWO_PI * 1320 * t)) * Math.exp(-5 * x)),
    whoosh: wave(1.4, (t, x) => {
      low += 0.04 * (random() * 2 - 1 - low);

      return 0.9 * low * Math.sin(Math.PI * x) ** 2;
    }),
  };
}

/**
 * @param {object} timeline from compile()
 * @param {object} episode
 * @returns {Array<{t: number, kind: 'tick'|'ping'|'whoosh'}>} sorted by time
 */
export function sfxEvents(timeline, episode) {
  const events = [];
  // A character shows up on the first video frame at or after its time: the sound is put on that very frame, so
  // that sound and picture agree to the frame instead of the sound leading by up to one frame.
  const onFrame = (t) => Math.ceil(t * timeline.fps - 1e-6) / timeline.fps;

  timeline.chapters.forEach((compiled, index) => {
    events.push({ t: onFrame(compiled.startSec), kind: 'whoosh' });

    for (const line of episode.chapters[index].lines ?? []) {
      const start = compiled.startSec + line.at;

      if (line.kind === 'fact') {
        events.push({ t: onFrame(start), kind: 'ping' });
      }

      [...line.text].forEach((char, i) => {
        if (char !== ' ') {
          events.push({ t: onFrame(start + i / CHARS_PER_SECOND), kind: 'tick' });
        }
      });
    }
  });

  return events.sort((a, b) => a.t - b.t);
}

/** Adds the events that overlap [startSample, startSample + out.length) into out. */
export function addEvents(out, startSample, events, shapes) {
  for (const event of events) {
    const begin = Math.round(event.t * SAMPLE_RATE);
    const shape = shapes[event.kind];

    if (begin >= startSample + out.length) {
      break;
    }

    if (begin + shape.length <= startSample) {
      continue;
    }

    for (let i = Math.max(0, startSample - begin); i < shape.length && begin + i < startSample + out.length; i++) {
      out[begin + i - startSample] += shape[i];
    }
  }
}
