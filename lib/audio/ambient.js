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
const GAIN = 0.05 * 0.7; // the music is 30% quieter in amplitude (-3.1 dB); the opening hit has its own level
const NOTE = 7; // seconds a bass note lasts (four per chord)
const BASS_PATTERN = [0, 0, 7, 0]; // semitones above the chord root
const BASS_GAIN = 0.55; // relative to the pad voices summed (about 10 units): very low
const PADS_GAIN = 0.45;
const LAYER_FADE = 12; // seconds a new instrument takes to come in
export const DETUNE_CENTS = 14; // every pad note and bass note is three voices: the original and one 14 cents above and below
const DETUNE = [2 ** (-DETUNE_CENTS / 1200), 1, 2 ** (DETUNE_CENTS / 1200)];
const UNISON_PADS = Math.sqrt(2 / 3); // the three voices together are as loud as the two that were there before
const UNISON_BASS = Math.sqrt(1 / 3);
// The three voices of a note: detuned down (panned left), the original (centre), detuned up (panned right), 50% each way.
export const VOICE_PANS = [-0.5, 0, 0.5];

/** Constant-power pan: -1 = all left, 0 = centre (each side at -3 dB), 1 = all right. */
export function panGains(pan) {
  const angle = ((pan + 1) * Math.PI) / 4;

  return { left: Math.cos(angle), right: Math.sin(angle) };
}

const PAN_GAINS = VOICE_PANS.map(panGains);
const INTRO_SECONDS = 2; // decay of the opening sound: -60 dB after 2 s
// The opening is a sub hit: a saw through a third-order low-pass (a resonant two-pole stage and a one-pole stage) whose
// cutoff drops from 300 Hz to 50 Hz in 300 ms, fast at first.
export const INTRO_SWEEP = { fromHz: 300, toHz: 50, seconds: 0.3, q: 5 };
const INTRO_LEVEL = 0.1; // +6 dB

/** Cutoff of the opening low-pass at time t (Hz): geometric from 300 to 50 Hz, on a curve that moves fast first. */
export function introCutoff(t, { fromHz, toHz, seconds } = INTRO_SWEEP) {
  const x = Math.min(1, Math.max(0, t / seconds));
  const eased = 1 - (1 - x) ** 3;

  return fromHz * (toHz / fromHz) ** eased;
}
const TWO_PI = 2 * Math.PI;

/** The root note in the second octave (C2 for a C chord): from C2 (65.4 Hz) up to just below C3. */
export function introFrequency(root) {
  let f = root;

  while (f < 65.41 * 0.99) {
    f *= 2;
  }

  while (f >= 130.81 * 0.99) {
    f /= 2;
  }

  return f;
}


const smooth = (x) => x * x * (3 - 2 * x);

export class Ambient {
  /**
   * @param {{seed: string, duration: number, moods: Array<{fromSec: number, mood: string}>, layers?: {bass?: number, pads?: number}}} spec
   *   intro: a sub hit at the very beginning: a saw wave of the root note (second octave) through a resonant third-order low-pass sweeping 300 -> 50 Hz in 300 ms, dying out over 2 s (default on).
   *   layers: fraction of the duration at which a subtle extra instrument comes in (a bass; a second, higher pad). Off by default.
   */
  constructor({ seed, duration, moods, layers = {}, intro = true }) {
    this.intro = intro;
    this.sawPhase = 0;
    this.sawState = { z1: 0, z2: 0, pole: 0 };
    this.layers = layers;
    this.duration = duration;
    this.moods = [...moods].sort((a, b) => a.fromSec - b.fromSec);
    this.random = mulberry32(hashSeed(seed));
    this.roots = [];
    this.index = 0;
    this.voices = new Map();
    this.delays = [0, 1].map(() => [0.37, 0.61].map((seconds) => ({ buffer: new Float32Array(Math.round(seconds * SAMPLE_RATE)), at: 0, feedback: seconds < 0.5 ? 0.35 : 0.22 })));
    this.low = [0, 0];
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
        frequencies.push(...DETUNE.map((ratio) => base * ratio));
      }

      const up = frequencies.map((f) => f * 2);
      this.voices.set(k, { frequencies, phases: frequencies.map((_, v) => v * 0.7), up: { frequencies: up, phases: up.map((_, v) => v * 1.3) } });

      for (const old of [...this.voices.keys()]) {
        if (old < k - 1) {
          this.voices.delete(old);
        }
      }
    }

    return this.voices.get(k);
  }

  /** The chord's voices summed into this.mix (left, right): voice v of every note is panned by VOICE_PANS[v % 3]. */
  voiceSum(chord, out) {
    let left = 0;
    let right = 0;

    for (let v = 0; v < chord.frequencies.length; v++) {
      chord.phases[v] += (TWO_PI * chord.frequencies[v]) / SAMPLE_RATE;
      const p = chord.phases[v];
      const value = Math.sin(p) + 0.3 * Math.sin(2 * p);
      const gains = PAN_GAINS[v % 3];
      left += value * gains.left;
      right += value * gains.right;
    }

    out[0] = left * UNISON_PADS;
    out[1] = right * UNISON_PADS;

    return out;
  }

  /** Swell-shaped sine bass: every note rises and falls to silence, so notes never click. Result in `out` (left, right). */
  bass(t, out) {
    const n = Math.floor(t / NOTE);
    const local = t - n * NOTE;
    const root = this.rootOf(Math.floor((n * NOTE) / PERIOD));
    const frequency = root * 2 ** (BASS_PATTERN[n % BASS_PATTERN.length] / 12);
    const swell = Math.sin(Math.PI * (local / NOTE)) ** 2;
    let left = 0;
    let right = 0;

    DETUNE.forEach((ratio, v) => {
      const phase = TWO_PI * frequency * ratio * local;
      const value = Math.sin(phase) + 0.5 * Math.sin(2 * phase);
      left += value * PAN_GAINS[v].left;
      right += value * PAN_GAINS[v].right;
    });

    out[0] = swell * left * UNISON_BASS;
    out[1] = swell * right * UNISON_BASS;

    return out;
  }

  /** The opening sound: saw wave -> resonant low-pass sweeping 300 -> 50 Hz (+ one more pole) -> amp envelope (instant attack, 2 s decay). */
  introSample(t) {
    if (t >= INTRO_SECONDS * 1.25) {
      return 0;
    }

    const frequency = introFrequency(this.rootOf(0));
    this.sawPhase = (this.sawPhase + frequency / SAMPLE_RATE) % 1;
    const input = 2 * this.sawPhase - 1;
    const cutoff = introCutoff(t);

    // Two-pole resonant low-pass (RBJ biquad, transposed direct form II) ...
    const w0 = (TWO_PI * cutoff) / SAMPLE_RATE;
    const alpha = Math.sin(w0) / (2 * INTRO_SWEEP.q);
    const cos = Math.cos(w0);
    const a0 = 1 + alpha;
    const b1 = (1 - cos) / a0;
    const b0 = b1 / 2;
    const state = this.sawState;
    const resonant = b0 * input + state.z1;
    state.z1 = b1 * input - ((-2 * cos) / a0) * resonant + state.z2;
    state.z2 = b0 * input - ((1 - alpha) / a0) * resonant;
    // ... then one more pole at the same cutoff: third order.
    state.pole += (1 - Math.exp(-w0)) * (resonant - state.pole);

    const envelope = Math.min(1, t / 0.005) * 10 ** ((-60 * (t / INTRO_SECONDS)) / 20);

    return INTRO_LEVEL * state.pole * envelope;
  }

  /** How far a layer has come in at time t (0 before its start, 1 after the fade). */
  level(fraction, t) {
    if (fraction === undefined || fraction === null) {
      return 0;
    }

    const x = (t - fraction * this.duration) / LAYER_FADE;

    return x <= 0 ? 0 : x >= 1 ? 1 : smooth(x);
  }

  /** @returns {Float32Array} up to n mono samples (both channels averaged): see nextStereo */
  next(n) {
    const { left, right } = this.nextStereo(n);

    return left.map((v, i) => (v + right[i]) / 2);
  }

  /** @returns {{left: Float32Array, right: Float32Array}} up to n samples per channel (fewer at the very end, none after it) */
  nextStereo(n) {
    const count = Math.max(0, Math.min(n, this.total - this.index));
    const left = new Float32Array(count);
    const right = new Float32Array(count);
    const fadeIn = Math.min(2, this.duration * 0.15) * SAMPLE_RATE;
    const fadeOut = Math.min(3, this.duration * 0.2) * SAMPLE_RATE;
    const a = [0, 0];
    const b = [0, 0];
    const mix = [0, 0];

    for (let i = 0; i < count; i++) {
      const g = this.index + i;
      const t = g / SAMPLE_RATE;
      const k = Math.floor(t / PERIOD);
      const untilNext = (k + 1) * PERIOD - t;
      const blend = untilNext < FADE ? smooth(1 - untilNext / FADE) : 0;
      this.voiceSum(this.chord(k), a);
      mix[0] = (1 - blend) * a[0];
      mix[1] = (1 - blend) * a[1];

      if (blend > 0) {
        this.voiceSum(this.chord(k + 1), b);
        mix[0] += blend * b[0];
        mix[1] += blend * b[1];
      }

      const pads = this.level(this.layers.pads, t);

      if (pads > 0) {
        this.voiceSum(this.chord(k).up, a);
        let upL = (1 - blend) * a[0];
        let upR = (1 - blend) * a[1];

        if (blend > 0) {
          this.voiceSum(this.chord(k + 1).up, b);
          upL += blend * b[0];
          upR += blend * b[1];
        }

        const gain = PADS_GAIN * pads * (0.7 + 0.3 * Math.sin(TWO_PI * 0.09 * t + 2));
        mix[0] += gain * upL;
        mix[1] += gain * upR;
      }

      const bass = this.level(this.layers.bass, t);

      if (bass > 0) {
        this.bass(t, a);
        mix[0] += BASS_GAIN * bass * a[0];
        mix[1] += BASS_GAIN * bass * a[1];
      }

      const root = this.rootOf(k);
      const swell = 0.85 + 0.15 * Math.sin(TWO_PI * 0.13 * t);
      const shimmer = 0.5 * Math.sin(TWO_PI * root * 8 * t) * (0.5 + 0.5 * Math.sin(TWO_PI * 0.07 * t + 1));
      const envelope = Math.min(1, g / Math.max(1, fadeIn), (this.total - 1 - g) / Math.max(1, fadeOut));
      const intro = this.intro ? this.introSample(t) : 0;

      for (let channel = 0; channel < 2; channel++) {
        let sample = mix[channel] * swell + shimmer;

        for (const delay of this.delays[channel]) {
          const echoed = delay.buffer[delay.at];
          sample += echoed * delay.feedback;
          delay.buffer[delay.at] = sample;
          delay.at = (delay.at + 1) % delay.buffer.length;
        }

        this.low[channel] += 0.12 * (sample - this.low[channel]);
        (channel === 0 ? left : right)[i] = this.low[channel] * GAIN * envelope + intro;
      }
    }

    this.index += count;

    return { left, right };
  }
}
