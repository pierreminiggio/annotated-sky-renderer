// Still images of key moments (a frame of a chapter), so that the look of an episode can be judged in minutes
// instead of after a full render.

/** @returns {Array<{name: string, chapterIndex: number, frame: number, file: string}>} */
export function previewPlan(episode) {
  const fps = episode.video.fps;

  return (episode.previews ?? []).map((preview, i) => {
    const chapterIndex = episode.chapters.findIndex((c) => c.id === preview.chapter);

    if (chapterIndex < 0) {
      throw new Error(`Unknown chapter "${preview.chapter}" in preview "${preview.name}".`);
    }

    const frames = Math.round(episode.chapters[chapterIndex].duration * fps);

    return { name: preview.name, chapterIndex, frame: Math.min(frames - 1, Math.round(preview.at * fps)), file: `${String(i + 1).padStart(2, '0')}-${preview.name}.png` };
  });
}
