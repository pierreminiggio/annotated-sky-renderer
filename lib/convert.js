// How a downloaded map becomes a texture: the command to run, as plain arguments (so it can be tested without running it).
// ffmpeg is the default; vips (libvips-tools) is for maps too large or too oddly stored for ffmpeg to decode (a 700 MB tiled TIFF).

import path from 'node:path';
import { textureArgs } from './ffmpeg.js';

export const CONVERTERS = ['ffmpeg', 'vips'];

/**
 * What a map must undergo to be centred on longitude 0 with east positive (what `lib/orientation.js` assumes). `longitude` describes the
 * source: `positive` ('east' or 'west') and `leftEdgeDeg`, the longitude at the left edge in that convention (0 for a 0 to 360 map, -180 for
 * a -180 to 180 one). A west-positive map is mirrored first; then the columns are rolled so that -180 east is at the left edge.
 * @returns {{flip: boolean, shift: number}} `shift`: columns (of a map `width` wide) that move from the left to the right end
 */
export function longitudeRoll(longitude, width) {
  const flip = longitude.positive === 'west';
  const eastLeftEdge = flip ? -longitude.leftEdgeDeg : longitude.leftEdgeDeg; // a mirrored map starts at the east longitude of its old left edge, less a turn
  const turn = ((((-180 - eastLeftEdge) / 360) % 1) + 1) % 1;

  return { flip, shift: Math.round(turn * width) % width };
}

/**
 * @param {{convert?: {tool?: string, width: number, height?: number, gray?: boolean, longitude?: {positive: 'east'|'west', leftEdgeDeg: number}}}} asset (no height: the picture keeps its proportions)
 * @returns {{command: string, args: string[]}}
 */
export function conversionFor(asset, input, output) {
  if (!asset.convert) {
    return { command: 'copy', args: [input, output] }; // not an image (a shape model): installed as it is
  }

  const { tool = 'ffmpeg', width, height, gray = false, longitude } = asset.convert;

  if (tool === 'vips') {
    if (gray) {
      throw new Error('convert.gray is not supported with vips: use ffmpeg for a grey map.');
    }

    if (longitude) {
      throw new Error('convert.longitude is not supported with vips: use ffmpeg for a map that must be mirrored or rolled.');
    }

    const jpeg = ['.jpg', '.jpeg'].includes(path.extname(output).toLowerCase());

    // without a height the picture keeps its proportions: only the width limits it (an enormous height never does)
    const size = height === undefined ? ['--height', '1000000'] : ['--height', String(height), '--size', 'force'];

    return { command: 'vips', args: ['thumbnail', input, jpeg ? `${output}[Q=92]` : output, String(width), ...size] };
  }

  return { command: 'ffmpeg', args: textureArgs({ input, output, width, height, gray: gray === true, roll: longitude ? longitudeRoll(longitude, width) : null }) };
}
