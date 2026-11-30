// A short render with procedural textures, to prove that Remotion + three.js work on the runner (used by CI).
import { renderFrames } from './_render.mjs';
import { loadEpisode } from './_args.mjs';

const episode = await loadEpisode('moon');

try {
  const seconds = await renderFrames({ episode, chapterIndex: 0, from: 0, to: 29, output: 'out/segments/000.mp4', textures: { color: null, bump: null }, qualityName: 'fast' });
  console.log(`smoke render: ${seconds.toFixed(0)}s`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
