// A slow ambient pad, synthesized sample by sample (nothing to license, nothing to store): minor or open chords
// that drift into one another, a faint shimmer and two echoes. The seed picks the keys; the moods (calm, wonder,
// deep) pick the colour. Streaming: next(n) gives the next n samples, so a long soundtrack needs no big arrays.

import { SAMPLE_RATE } from './wav.js';
import { hashSeed, mulberry32 } from '../prng.js';

const ROOTS = [55.0, 61.74, 65.41, 73.42, 82.41, 87.31]; // A1 B1 C2 D2 E2 F2
const SHIFTS = [-5, -2, 3, 5, 7];
const CHORDS = {
  calm: [0, 7, 12, 15, 19], // root, fifth, octave, minor third, ninth-ish
  wonder: [0, 7, 12, 14, 16], // open, a little brighter
  deep: [0, 7, 12], // bare and low
};
const PERIOD = 28; // seconds a chord lasts
const FADE = 6; // seconds the next chord takes to take over
const GAIN = 0.05;
const TWO_PI = 2 * Math.PI;

const smooth = (x) => x * x * (3 - 2 * x);

export class Ambient {
  /**
   * @param {{seed: string, duration: number, moods: Array<{fromSec: number, mood: string}>}} spec
   */
  constructor({ seed, duration, moods }) {
    this.duration = duration;
    this.moods = [...moods].sort((a, b) => a.fromSec - b.fromSec);
    this.random = mulberry32(hashSeed(seed));
    this.roots = [];
    this.index = 0;
    this.voices = new Map();
    this.delays = [0.37, 0.61].map((seconds) => ({ buffer: new Float32Array(Math.round(seconds * SAMPLE_RATE)), at: 0, feedback: seconds < 0.5 ? 0.35 : 0.22 }));
    this.low = 0;
    this.total = Math.ceil(duration * SAMPLE_RATE);
  }

  moodAt(t) {
    let mood = this.moods[0]?.mood ?? 'calm';

    for (const entry of this.moods) {
      if (t >= entry.fromSec) {
        mood = entry.mood;
      }
    }

    return mood;
  }

  rootOf(k) {
    while (this.roots.length <= k) {
      const previous = this.roots.length === 0 ? ROOTS[Math.floor(this.random() * ROOTS.length)] : this.roots[this.roots.length - 1];
      const next = this.roots.length === 0 ? previous : previous * 2 ** (SHIFTS[Math.floor(this.random() * SHIFTS.length)] / 12);
      this.roots.push(next > 130 ? next / 2 : next < 40 ? next * 2 : next);
    }

    return this.roots[k];
  }

  chord(k) {
    if (!this.voices.has(k)) {
      const root = this.rootOf(k);
      const mood = this.moodAt(k * PERIOD);
      const frequencies = [];

      for (const semitones of CHORDS[mood] ?? CHORDS.calm) {
        const base = root * 2 * 2 ** (semitones / 12);
        frequencies.push(base * 0.998, base * 1.002);
      }

      this.voices.set(k, { frequencies, phases: frequencies.map((_, v) => v * 0.7) });

      for (const old of [...this.voices.keys()]) {
        if (old < k - 1) {
          this.voices.delete(old);
        }
      }
    }

    return this.voices.get(k);
  }

  voiceSum(chord) {
    let sum = 0;

    for (let v = 0; v < chord.frequencies.length; v++) {
      chord.phases[v] += (TWO_PI * chord.frequencies[v]) / SAMPLE_RATE;
      const p = chord.phases[v];
      sum += Math.sin(p) + 0.3 * Math.sin(2 * p);
    }

    return sum;
  }

  /** @returns {Float32Array} up to n samples (fewer at the very end, none after it) */
  next(n) {
    const count = Math.max(0, Math.min(n, this.total - this.index));
    const out = new Float32Array(count);
    const fadeIn = Math.min(2, this.duration * 0.15) * SAMPLE_RATE;
    const fadeOut = Math.min(3, this.duration * 0.2) * SAMPLE_RATE;

    for (let i = 0; i < count; i++) {
      const g = this.index + i;
      const t = g / SAMPLE_RATE;
      const k = Math.floor(t / PERIOD);
      const untilNext = (k + 1) * PERIOD - t;
      const blend = untilNext < FADE ? smooth(1 - untilNext / FADE) : 0;
      let sample = (1 - blend) * this.voiceSum(this.chord(k));

      if (blend > 0) {
        sample += blend * this.voiceSum(this.chord(k + 1));
      }

      const root = this.rootOf(k);
      sample *= 0.85 + 0.15 * Math.sin(TWO_PI * 0.13 * t);
      sample += 0.5 * Math.sin(TWO_PI * root * 8 * t) * (0.5 + 0.5 * Math.sin(TWO_PI * 0.07 * t + 1));

      for (const delay of this.delays) {
        const echoed = delay.buffer[delay.at];
        sample += echoed * delay.feedback;
        delay.buffer[delay.at] = sample;
        delay.at = (delay.at + 1) % delay.buffer.length;
      }

      this.low += 0.12 * (sample - this.low);
      const envelope = Math.min(1, g / Math.max(1, fadeIn), (this.total - 1 - g) / Math.max(1, fadeOut));
      out[i] = this.low * GAIN * envelope;
    }

    this.index += count;

    return out;
  }
}
