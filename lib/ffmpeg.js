// The ffmpeg command lines of the project, as plain argument lists (so they can be tested without running ffmpeg).

/** Content of the list file of ffmpeg's concat demuxer. */
export function concatList(files) {
  return files.map((file) => `file '${file.replace(/'/g, "'\\''")}'`).join('\n') + '\n';
}

/** Joins the chapter videos (same encoding, so no re-encoding), lays the soundtrack under them and evens out its loudness. */
export function assembleArgs({ listFile, audio, output }) {
  return [
    '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-i', audio,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy',
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
    '-movflags', '+faststart', '-shortest',
    output,
  ];
}

export function thumbnailArgs({ video, atSeconds, output }) {
  return ['-y', '-ss', String(atSeconds), '-i', video, '-frames:v', '1', '-q:v', '2', output];
}

/** Converts a downloaded map (TIFF or other) into a texture of the given size the browser can load. */
export function textureArgs({ input, output, width, height, gray = false }) {
  return ['-y', '-i', input, '-vf', `scale=${width}:${height}:flags=lanczos${gray ? ',format=gray' : ''}`, '-frames:v', '1', ...(output.endsWith('.jpg') ? ['-q:v', '2'] : []), output];
}
