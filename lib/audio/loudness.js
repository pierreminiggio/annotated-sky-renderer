// Loudness bookkeeping for the soundtrack: parsing of ffmpeg's ebur128 output and the gains of the mix.

/** The momentary loudness (LUFS-M, 400 ms window) readings printed by `ebur128=framelog=info`. */
export function parseMomentary(log) {
  return [...log.matchAll(/\bM:\s*(-?\d+(?:\.\d+)?)\s+S:/g)].map((m) => Number(m[1]));
}

/** The integrated loudness (LUFS) of the summary at the end of the log. */
export function parseIntegrated(log) {
  const summary = log.slice(log.lastIndexOf('Integrated loudness'));
  const m = summary.match(/\bI:\s*(-?\d+(?:\.\d+)?)\s+LUFS/);

  return m ? Number(m[1]) : null;
}

/**
 * Typical momentary loudness of a stem: the energy average of the readings that are not (near) silence. Short sounds
 * only fill part of the readings, so the quiet gaps between them are left out; null if there is nothing above the gate.
 */
export function momentaryLevel(readings, gate = -50) {
  const active = readings.filter((m) => m > gate);

  if (active.length === 0) {
    return null;
  }

  return 10 * Math.log10(active.reduce((sum, m) => sum + 10 ** (m / 10), 0) / active.length);
}

/**
 * Gains (dB) that put the effects `belowMusicLu` under the music, music unchanged (plus any headroom).
 * @param {{music: number, sfx: number, belowMusicLu: number, headroomDb?: number}} p measured momentary levels (LUFS-M)
 */
export function gainsToMix({ music, sfx, belowMusicLu, headroomDb = 0 }) {
  return { musicDb: headroomDb, sfxDb: music - belowMusicLu - sfx + headroomDb };
}
