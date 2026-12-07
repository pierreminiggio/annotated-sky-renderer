// How a downloaded map becomes a texture: the command to run, as plain arguments (so it can be tested without running it).
// ffmpeg is the default; vips (libvips-tools) is for maps too large or too oddly stored for ffmpeg to decode (a 700 MB tiled TIFF).

import path from 'node:path';
import { textureArgs } from './ffmpeg.js';

export const CONVERTERS = ['ffmpeg', 'vips'];

/**
 * @param {{convert?: {tool?: string, width: number, height?: number, gray?: boolean}}} asset (no height: the picture keeps its proportions)
 * @returns {{command: string, args: string[]}}
 */
export function conversionFor(asset, input, output) {
  if (!asset.convert) {
    return { command: 'copy', args: [input, output] }; // not an image (a shape model): installed as it is
  }

  const { tool = 'ffmpeg', width, height, gray = false } = asset.convert;

  if (tool === 'vips') {
    if (gray) {
      throw new Error('convert.gray is not supported with vips: use ffmpeg for a grey map.');
    }

    const jpeg = ['.jpg', '.jpeg'].includes(path.extname(output).toLowerCase());

    // without a height the picture keeps its proportions: only the width limits it (an enormous height never does)
    const size = height === undefined ? ['--height', '1000000'] : ['--height', String(height), '--size', 'force'];

    return { command: 'vips', args: ['thumbnail', input, jpeg ? `${output}[Q=92]` : output, String(width), ...size] };
  }

  return { command: 'ffmpeg', args: textureArgs({ input, output, width, height, gray: gray === true }) };
}
