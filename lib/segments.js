// A chapter can be thousands of frames: it is cut into segments (frame ranges) that render in parallel jobs.

/**
 * @param {{chapters: Array<{frames: number}>}} timeline
 * @param {number} maxFrames longest segment
 * @returns {Array<{index: number, chapterIndex: number, from: number, to: number, frames: number}>} from/to inclusive, local to the chapter
 */
export function splitSegments(timeline, maxFrames) {
  if (!Number.isInteger(maxFrames) || maxFrames < 1) {
    throw new Error('maxFrames must be a positive integer.');
  }

  const segments = [];

  timeline.chapters.forEach((chapter, chapterIndex) => {
    const parts = Math.ceil(chapter.frames / maxFrames);
    const base = Math.floor(chapter.frames / parts);
    const extra = chapter.frames % parts; // the first `extra` segments get one more frame: all segments nearly equal
    let from = 0;

    for (let p = 0; p < parts; p++) {
      const frames = base + (p < extra ? 1 : 0);
      segments.push({ index: segments.length, chapterIndex, from, to: from + frames - 1, frames });
      from += frames;
    }
  });

  return segments;
}

/** "007.mp4": zero padded so that a plain sort is the playing order. */
export function segmentFile(index) {
  return `${String(index).padStart(3, '0')}.mp4`;
}
