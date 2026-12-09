// A world too far away to show a disc is a point of light, as to the eye: the HUD draws it (with its name) over the picture until its
// disc is big enough to be drawn for real; between the two the point fades out as the disc grows.

export const DOT_BELOW_PX = 3.5; // a world whose disc radius is under this many pixels is also drawn as a point
export const DOT_SOLID_PX = 1.5; // under this radius the point is fully there

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** How much of the point of light shows for a world whose disc has this radius (pixels): all of it when it is a speck, none when the disc is drawn. */
export const dotOpacity = (radiusPx) => clamp01((DOT_BELOW_PX - radiusPx) / (DOT_BELOW_PX - DOT_SOLID_PX));
