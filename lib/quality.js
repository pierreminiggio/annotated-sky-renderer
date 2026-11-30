// Rendering quality presets. Software GL (no GPU on a runner) makes every pixel expensive, so the costly options
// (multisampling, anisotropic filtering, bump mapping, dense meshes) are explicit and can be benchmarked.

export const QUALITIES = {
  baseline: { antialias: true, anisotropy: 8, sphere: [256, 128], bump: true },
  fast: { antialias: false, anisotropy: 1, sphere: [192, 96], bump: true },
  lean: { antialias: false, anisotropy: 1, sphere: [128, 64], bump: false },
};

export const DEFAULT_QUALITY = 'fast';

// Measured on a 4-vCPU GitHub runner (benchmark workflow): 4 tabs at once was 30% faster per frame than 2.
export const DEFAULT_CONCURRENCY = 4;

export function qualityFor(name = DEFAULT_QUALITY) {
  const quality = QUALITIES[name];

  if (!quality) {
    throw new Error(`Unknown quality "${name}" (known: ${Object.keys(QUALITIES).join(', ')})`);
  }

  return { name, ...quality };
}
