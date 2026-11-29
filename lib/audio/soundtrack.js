// The whole soundtrack of an episode: ambient pad (mood per chapter) plus interface sounds, in one-second blocks.

import { Ambient } from './ambient.js';
import { addEvents, sfxEvents, waveforms } from './sfx.js';
import { SAMPLE_RATE } from './wav.js';

/**
 * @returns {Generator<Int16Array>} blocks of about one second, 16-bit
 */
export function* soundtrackBlocks(episode, timeline, { blockSeconds = 1 } = {}) {
  const ambient = new Ambient({
    seed: episode.slug,
    duration: timeline.totalSeconds,
    moods: timeline.chapters.map((chapter, i) => ({ fromSec: chapter.startSec, mood: episode.chapters[i].mood })),
  });
  const events = sfxEvents(timeline, episode);
  const shapes = waveforms();
  const size = Math.round(blockSeconds * SAMPLE_RATE);
  let start = 0;

  for (;;) {
    const block = ambient.next(size);

    if (block.length === 0) {
      return;
    }

    // Only the events that can touch this block: they all start before its end and are at most 1.4 s long.
    const near = events.filter((event) => event.t * SAMPLE_RATE < start + block.length && event.t * SAMPLE_RATE > start - 1.5 * SAMPLE_RATE);
    addEvents(block, start, near, shapes);

    const out = new Int16Array(block.length);

    for (let i = 0; i < block.length; i++) {
      out[i] = Math.round(Math.max(-1, Math.min(1, block[i])) * 32767);
    }

    yield out;
    start += block.length;
  }
}
