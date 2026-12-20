// The ffmpeg command lines of the project, as plain argument lists (so they can be tested without running ffmpeg).

/**
 * Content of the list file of ffmpeg's concat demuxer. With `durations` (seconds, one per file) every segment is given its exact
 * length, so that the small differences between a container's duration and its frames cannot add up over dozens of segments.
 */
export function concatList(files, durations = null) {
  return files
    .map((file, i) => `file '${file.replace(/'/g, "'\\''")}'` + (durations ? `\nduration ${durations[i].toFixed(6)}` : ''))
    .join('\n') + '\n';
}

/** Joins the chapter videos (same encoding, so no re-encoding) and lays the soundtrack under them (already levelled by scripts/audio.mjs). */
export function assembleArgs({ listFile, audio, output }) {
  return [
    '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-i', audio,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
    '-movflags', '+faststart', '-shortest',
    output,
  ];
}

/** Measures the loudness of a file: momentary (M, every 100 ms) and integrated readings are printed on stderr. */
export function measureArgs(input) {
  return ['-nostats', '-hide_banner', '-i', input, '-af', 'ebur128=peak=true:framelog=info', '-f', 'null', '-'];
}

/**
 * Mixes the two stems: each with its own gain (the balance), then one gain for the whole (the loudness) and a peak ceiling.
 * The limit is a linear amplitude (10^(dB/20)).
 */
export function mixArgs({ music, sfx, musicDb, sfxDb, gainDb, ceilingDb, output }) {
  const ceiling = (10 ** (ceilingDb / 20)).toFixed(4);

  return [
    '-y', '-i', music, '-i', sfx,
    '-filter_complex', `[0:a]volume=${musicDb.toFixed(3)}dB[m];[1:a]volume=${sfxDb.toFixed(3)}dB[s];[m][s]amix=inputs=2:normalize=0:duration=longest,volume=${gainDb.toFixed(3)}dB,alimiter=limit=${ceiling}:level=disabled`,
    '-c:a', 'pcm_s16le', '-ar', '44100', '-ac', '2', output,
  ];
}

export function thumbnailArgs({ video, atSeconds, output }) {
  return ['-y', '-ss', String(atSeconds), '-i', video, '-frames:v', '1', '-q:v', '2', output];
}

/** A JPEG from a PNG still, at a given ffmpeg quality (2 = best; see QSCALES in thumbnails.js). */
export function jpegArgs({ input, output, qscale }) {
  return ['-y', '-i', input, '-frames:v', '1', '-q:v', String(qscale), output];
}

/**
 * Converts a downloaded map (TIFF or other) into a texture of the given size the browser can load. Without a `height` the picture
 * keeps its own proportions (a photo whose size is not known beforehand): `-2` is the height that goes with the width, kept even.
 */
export function textureArgs({ input, output, width, height, gray = false, roll = null }) {
  const mirror = roll?.flip ? ',hflip' : '';
  const shift = roll?.shift ?? 0;
  const rolled = shift > 0 ? `,split[a][b];[a]crop=${width - shift}:ih:${shift}:0[r];[b]crop=${shift}:ih:0:0[l];[r][l]hstack` : '';

  return ['-y', '-i', input, '-vf', `scale=${width}:${height ?? -2}:flags=lanczos${mirror}${rolled}${gray ? ',format=gray' : ''}`, '-frames:v', '1', ...(output.endsWith('.jpg') ? ['-q:v', '2'] : []), output];
}
