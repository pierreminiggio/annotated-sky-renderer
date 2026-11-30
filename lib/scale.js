// H.264 only accepts even whole dimensions: a scale that does not give them is refused before any render starts.

/** @returns {{width: number, height: number}} the output size */
export function outputSize(video, scale) {
  if (!(scale > 0)) {
    throw new Error(`Invalid scale ${scale}.`);
  }

  const width = video.width * scale;
  const height = video.height * scale;

  for (const [name, value] of [['width', width], ['height', height]]) {
    if (!Number.isInteger(value) || value % 2 !== 0) {
      throw new Error(`Scale ${scale} gives a ${name} of ${value}px, but H.264 needs an even whole number (try 1, 0.75 or 0.5).`);
    }
  }

  return { width, height };
}
