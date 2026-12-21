// A world whose atmosphere hides its surface (Titan). `body.haze` {color, opacity} says how opaque the haze is to the eye (0..1) and `chapter.haze`
// {from?, to, at, duration} lifts it (or brings it back) while the ship's imager looks through it: the level goes from `from` (default 1) to `to`
// with a smooth step, so the same world is first seen as the eye sees it and then as the infrared imager does.

const smooth = (x) => x * x * (3 - 2 * x);

/** The share of the haze in force `local` seconds into the chapter (1: as the eye sees it, 0: lifted). */
export function hazeLevel(chapter, local) {
  const haze = chapter?.haze;

  if (!haze) {
    return 1;
  }

  const from = haze.from ?? 1;
  const k = haze.duration > 0 ? Math.min(1, Math.max(0, (local - (haze.at ?? 0)) / haze.duration)) : local >= (haze.at ?? 0) ? 1 : 0;

  return from + (haze.to - from) * smooth(k);
}

/** What the picture draws: `{color, opacity, level}` (the opacity already scaled by the level), or null for a world with no haze. */
export function hazeOf(body, chapter, local) {
  if (!body?.haze) {
    return null;
  }

  const level = hazeLevel(chapter, local);

  return { color: body.haze.color, opacity: body.haze.opacity * level, level, limb: body.haze.limb ?? 0.5 };
}
