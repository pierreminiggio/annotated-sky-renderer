// The two level controls of the soundtrack (one for the balance, one for the loudness), kept apart on purpose.

export const MIX = {
  sfxBelowMusicLu: 0.4, // interface sounds sit this far under the music, both measured in momentary loudness (LUFS-M); was 3.5 before the music was made 3.1 dB quieter, the effects themselves did not move
  targetLufs: -19, // integrated loudness of the finished soundtrack. Was -16 before the music was made 30% quieter with the effects unchanged: the whole is now quieter by the same amount the music lost, so the effects sit exactly where they were
  truePeakDb: -1.5, // ceiling of the limiter
  gateLufs: -50, // momentary readings below this are silence, not part of the measurement
};
