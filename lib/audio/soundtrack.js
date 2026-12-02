// The whole soundtrack of an episode: ambient pad (mood per chapter) plus interface sounds, in one-second blocks.

import { Ambient } from './ambient.js';
import { addEvents, sfxEvents, waveforms } from './sfx.js';
import { SAMPLE_RATE } from './wav.js';

// More instruments as the camera gets closer: a bass joins in the second third of the episode, a higher pad in the last third.
export const LAYERS = { bass: 1 / 3, pads: 2 / 3 };

const clip = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);

/** Left and right channels into one interleaved 16-bit block (L R L R ...). */
const interleave = (left, right) => {
  const out = new Int16Array(left.length * 2);

  for (let i = 0; i < left.length; i++) {
    out[2 * i] = clip(left[i]);
    out[2 * i + 1] = clip(right[i]);
  }

  return out;
};

/**
 * The two stems of the soundtrack, kept apart so that each can be measured: the music (pads, bass, opening saw) and the
 * interface sounds. Stereo, interleaved 16-bit, blocks of about one second. The music has its detuned voices panned left
 * and right; the interface sounds are centred.
 * `reference` is the same interface sounds without the whoosh filter and without the whoosh and ping trims: the balance is
 * measured on it, so that turning the whoosh or the ping down stays a trim and does not make the typing louder.
 * @returns {Generator<{music: Int16Array, sfx: Int16Array, reference: Int16Array}>}
 */
export function* soundtrackStems(episode, timeline, { blockSeconds = 1 } = {}) {
  const ambient = new Ambient({
    seed: episode.slug,
    duration: timeline.totalSeconds,
    moods: timeline.chapters.map((chapter, i) => ({ fromSec: chapter.startSec, mood: episode.chapters[i].mood })),
    layers: LAYERS,
  });
  const events = sfxEvents(timeline, episode);
  const shapes = waveforms();
  const referenceShapes = waveforms({ trim: false, whooshLowPass: false });
  const size = Math.round(blockSeconds * SAMPLE_RATE);
  let start = 0;

  for (;;) {
    const { left, right } = ambient.nextStereo(size);

    if (left.length === 0) {
      return;
    }

    // Only the events that can touch this block: they all start before its end and are at most 1.4 s long.
    const near = events.filter((event) => event.t * SAMPLE_RATE < start + left.length && event.t * SAMPLE_RATE > start - 1.5 * SAMPLE_RATE);
    const sfx = new Float32Array(left.length);
    addEvents(sfx, start, near, shapes);
    const reference = new Float32Array(left.length);
    addEvents(reference, start, near, referenceShapes);

    yield { music: interleave(left, right), sfx: interleave(sfx, sfx), reference: interleave(reference, reference) };
    start += left.length;
  }
}

/** Both stems simply added and reduced to mono (a quick listen; the real mix is levelled by scripts/audio.mjs). */
export function* soundtrackBlocks(episode, timeline, options) {
  for (const { music, sfx } of soundtrackStems(episode, timeline, options)) {
    const out = new Int16Array(music.length / 2);

    for (let i = 0; i < out.length; i++) {
      out[i] = Math.max(-32768, Math.min(32767, Math.round((music[2 * i] + music[2 * i + 1] + sfx[2 * i] + sfx[2 * i + 1]) / 2)));
    }

    yield out;
  }
}
