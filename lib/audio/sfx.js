// The little sounds of the interface: a tick for every typed character, a ping when a fact appears, a whoosh when
// a chapter starts. Events come from the timeline; the waveforms are tiny and made once.

import { SAMPLE_RATE } from './wav.js';
import { hashSeed, mulberry32 } from '../prng.js';
import { CHARS_PER_SECOND } from '../hud.js';
import { perceivedOffsetDb } from './spectrum.js';

const TWO_PI = 2 * Math.PI;

function wave(seconds, fn) {
  const n = Math.round(seconds * SAMPLE_RATE);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    out[i] = fn(i / SAMPLE_RATE, i / n);
  }

  return out;
}

const TICK_HZ = 1500;

/** One-pole low-pass. */
function lowPass(samples, cutoffHz) {
  const coefficient = 1 - Math.exp((-TWO_PI * cutoffHz) / SAMPLE_RATE);
  let state = 0;

  return samples.map((v) => {
    state += coefficient * (v - state);

    return state;
  });
}
const PING_TRIM_DB = -6; // the ping that goes with the first tick of a line
const WHOOSH_TRIM_DB = -3; // the chapter whoosh
const WHOOSH_CUTOFF_HZ = 240; // an extra low-pass (two one-pole stages, 12 dB per octave) on top of the whoosh's own
const TICK_AFTER_FIRST_DB = -9; // the ticks after the first letter of a line are much softer: the first one marks the start

/** Gain (dB) that makes a sound seem as loud to the ear as a 1 kHz tone of the same energy (ear sensitivity, ISO 226). */
export function equalLoudnessGain(samples) {
  return -Math.max(-8, Math.min(8, perceivedOffsetDb(samples, SAMPLE_RATE)));
}

/**
 * The tiny waveforms, made once. With `compensate` (default) each one is balanced for the ear: a sound in the 3 kHz zone
 * where we hear best is turned down, one in a zone where we hear less is turned up.
 */
export function waveforms({ compensate = true, trim = true, whooshLowPass = true } = {}) {
  const random = mulberry32(hashSeed('whoosh'));
  let low = 0;
  const tick = (hz, amplitude) => wave(0.03, (t, x) => amplitude * Math.sin(TWO_PI * hz * t) * Math.exp(-6 * x));
  const shapes = {
    tickFirst: tick(TICK_HZ * 2, 0.1), // an octave higher than the rest
    tick: tick(TICK_HZ, 0.1),
    ping: wave(0.7, (t, x) => 0.16 * (Math.sin(TWO_PI * 880 * t) + 0.6 * Math.sin(TWO_PI * 1320 * t)) * Math.exp(-5 * x)),
    whoosh: wave(1.4, (t, x) => {
      low += 0.04 * (random() * 2 - 1 - low);

      return 0.9 * low * Math.sin(Math.PI * x) ** 2;
    }),
  };

  if (compensate) {
    for (const [name, samples] of Object.entries(shapes)) {
      const gain = 10 ** (equalLoudnessGain(samples) / 20);
      shapes[name] = samples.map((v) => v * gain);
    }
  }

  // After the ear balancing, so that it stays a real difference: the ticks after the first letter are 9 dB softer.
  const soft = 10 ** (TICK_AFTER_FIRST_DB / 20);
  shapes.tick = shapes.tick.map((v) => v * soft);

  // The whoosh gets a lower low-pass; then the ping and the whoosh are turned down.
  if (whooshLowPass) {
    shapes.whoosh = lowPass(lowPass(shapes.whoosh, WHOOSH_CUTOFF_HZ), WHOOSH_CUTOFF_HZ);
  }

  if (trim) {
    const ping = 10 ** (PING_TRIM_DB / 20);
    const whoosh = 10 ** (WHOOSH_TRIM_DB / 20);
    shapes.ping = shapes.ping.map((v) => v * ping);
    shapes.whoosh = shapes.whoosh.map((v) => v * whoosh);
  }

  return shapes;
}

/**
 * @param {object} timeline from compile()
 * @param {object} episode
 * @returns {Array<{t: number, kind: 'tickFirst'|'tick'|'ping'|'whoosh'}>} sorted by time (tickFirst: first letter of a line or sentence)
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

      let previous = null; // the last letter typed: a new line or a new sentence starts a "first" tick

      [...line.text].forEach((char, i) => {
        if (char !== ' ') {
          const first = previous === null || '.!?'.includes(previous);
          events.push({ t: onFrame(start + i / CHARS_PER_SECOND), kind: first ? 'tickFirst' : 'tick' });
          previous = char;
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
