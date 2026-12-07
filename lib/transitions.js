// A journey with several stops cannot fly its camera from one world to the next in one piece (the worlds are millions of km
// apart): the chapter that reaches a new body says `jump: true`, and the picture dips to black out of the chapter before and
// comes back out of black into it. The GPS and the log carry the viewer across.

export const JUMP_FADE_SECONDS = 1;

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Brightness of the picture (0 black, 1 as drawn) at local time t of a chapter. */
export function jumpFade(episode, chapterIndex, t) {
  const chapter = episode.chapters[chapterIndex];
  const next = episode.chapters[chapterIndex + 1];
  const into = chapter.jump === true ? clamp01(t / JUMP_FADE_SECONDS) : 1;
  const out = next?.jump === true ? clamp01((chapter.duration - t) / JUMP_FADE_SECONDS) : 1;

  return Math.min(into, out);
}
