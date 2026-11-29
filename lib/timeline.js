// Turns an episode into a timeline of chapters, in seconds and in frames.

/**
 * @returns {{fps: number, totalSeconds: number, totalFrames: number, chapters: Array<{id: string, title: string, startSec: number, endSec: number, startFrame: number, frames: number}>}}
 */
export function compile(episode) {
  const fps = episode.video.fps;
  let startSec = 0;
  let startFrame = 0;
  const chapters = [];

  for (const chapter of episode.chapters) {
    const frames = Math.round(chapter.duration * fps);
    chapters.push({
      id: chapter.id,
      title: chapter.title,
      startSec,
      endSec: startSec + frames / fps,
      startFrame,
      frames,
    });
    startSec += frames / fps;
    startFrame += frames;
  }

  return { fps, totalSeconds: startSec, totalFrames: startFrame, chapters };
}

/** The compiled chapter playing at a global time (the last one past the end), with the time since it started. */
export function chapterAt(timeline, seconds) {
  let found = timeline.chapters[0];

  for (const chapter of timeline.chapters) {
    if (seconds >= chapter.startSec) {
      found = chapter;
    }
  }

  return { chapter: found, localSeconds: seconds - found.startSec };
}
