// A short render with procedural textures, to prove that Remotion + three.js work on the runner (used by CI).
import { spawnSync } from 'node:child_process';

const r = spawnSync('node', ['scripts/render-chapter.mjs', '--episode', 'moon', '--chapter', '0', '--procedural', '--frames', '0-29'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
