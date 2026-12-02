// The two level controls of the soundtrack (one for the balance, one for the loudness), kept apart on purpose.

export const MIX = {
  sfxBelowMusicLu: 3.5, // interface sounds sit this far under the music, both measured in momentary loudness (LUFS-M)
  targetLufs: -16, // integrated loudness of the finished soundtrack (-14 is what YouTube plays at; calm music is usually a bit lower)
  truePeakDb: -1.5, // ceiling of the limiter
  gateLufs: -50, // momentary readings below this are silence, not part of the measurement
};
