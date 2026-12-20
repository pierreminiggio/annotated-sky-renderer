// Runs Remotion for a frame range of one chapter and writes an mp4. Shared by the segment renderer, the benchmark and the smoke test.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { progressFilter } from '../lib/progress.js';
import { qualityFor } from '../lib/quality.js';
import { outputSize } from '../lib/scale.js';
import { DEFAULT_LANGUAGE } from '../lib/language.js';

/** CHROME_PATH (optional): the Chrome to use instead of the one Remotion downloads (for a machine that cannot download it). */
const browserArgs = () => (process.env.CHROME_PATH ? [`--browser-executable=${process.env.CHROME_PATH}`] : []);

export function texturesFor(episode, procedural, exists = fs.existsSync) {
  // `files`: the other assets (shape models, the maps of other worlds) by name, when the real ones are there
  const textures = { color: null, bump: null, model: null, palette: episode.body.palette ?? 'moon', files: {}, bodies: {} };
  const own = new Set(['color', 'elevation']); // the maps of bodies (the default body's are named color and elevation)

  if (episode.body.model) {
    own.add(episode.body.model); // a main body with a shape model (Psyche): it goes in `textures.model`, not in `files`
  }

  for (const body of Object.values(episode.bodies ?? {})) {
    [body.color, body.elevation, body.model].filter(Boolean).forEach((name) => own.add(name));
  }

  for (const [id, body] of Object.entries(episode.bodies ?? {})) {
    textures.bodies[id] = { color: null, bump: null, model: null, palette: body.palette ?? 'moon' };
  }

  if (procedural) {
    return textures;
  }

  const installed = (name) => {
    const file = episode.assets[name].file;

    if (!exists(path.join('public', file))) {
      throw new Error(`Missing public/${file}: run scripts/fetch-assets.mjs first (or pass --procedural).`);
    }

    return file;
  };

  for (const name of Object.keys(episode.assets)) {
    if (!own.has(name)) {
      textures.files[name] = installed(name);
    }
  }

  if (episode.body.model) {
    textures.model = installed(episode.body.model);
  }

  for (const [name, key] of [['color', 'color'], ['elevation', 'bump']]) {
    if (!episode.assets[name] && (name === 'elevation' || (name === 'color' && (episode.body.model || episode.body.stylised || episode.body.palette === 'saturn')))) {
      continue; // a body without an elevation map is drawn without relief (the colour map carries its shading)
    }

    textures[key] = installed(name);
  }

  for (const [id, body] of Object.entries(episode.bodies ?? {})) {
    textures.bodies[id] = { color: body.color ? installed(body.color) : null, bump: body.elevation ? installed(body.elevation) : null, model: body.model ? installed(body.model) : null, palette: body.palette ?? 'moon' };
  }

  return textures;
}

/** @returns {Promise<number>} seconds spent */
export function renderFrames({ episode, chapterIndex, from, to, output, textures, qualityName, scale = 1, concurrency = 2, quiet = false, language = DEFAULT_LANGUAGE }) {
  outputSize(episode.video, scale); // refuses a scale that H.264 cannot encode, before Chrome starts
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const propsFile = path.join('out', `props-${path.basename(output, '.mp4')}-${process.pid}.json`);
  fs.writeFileSync(propsFile, JSON.stringify({ episode, chapterIndex, textures, quality: qualityFor(qualityName), language }));
  const cli = ['remotion', 'render', 'remotion/index.js', 'Chapter', output,
    `--props=${propsFile}`, '--gl=swangle', '--codec=h264', '--crf=18', '--pixel-format=yuv420p',
    `--concurrency=${concurrency}`, '--timeout=300000', `--frames=${from}-${to}`, ...browserArgs()];

  if (scale !== 1) {
    cli.push(`--scale=${scale}`);
  }

  const started = Date.now();

  return new Promise((resolve, reject) => {
    const child = spawn('npx', cli, { stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = progressFilter(50);
    const tail = [];
    let pending = '';
    const onData = (chunk) => {
      const lines = (pending + chunk.toString()).split(/\r?\n|\r/);
      pending = lines.pop();

      for (const line of lines) {
        tail.push(line);
        tail.splice(0, Math.max(0, tail.length - 40));

        if (!quiet && keep(line)) {
          console.log(line);
        }
      }
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (status) => {
      fs.rmSync(propsFile, { force: true });

      if (status !== 0) {
        console.error(tail.join('\n'));
        reject(new Error(`remotion exited with ${status}`));
      } else {
        resolve((Date.now() - started) / 1000);
      }
    });
  });
}

/** One PNG of one frame of a chapter. */
export function renderStill({ episode, chapterIndex, frame, output, textures, qualityName, scale = 1, language = DEFAULT_LANGUAGE }) {
  outputSize(episode.video, scale);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const propsFile = path.join('out', `props-still-${path.basename(output, '.png')}-${process.pid}.json`);
  fs.writeFileSync(propsFile, JSON.stringify({ episode, chapterIndex, textures, quality: qualityFor(qualityName), language }));
  const cli = ['remotion', 'still', 'remotion/index.js', 'Chapter', output, `--props=${propsFile}`, '--gl=swangle', `--frame=${frame}`, '--timeout=300000', ...browserArgs()];

  if (scale !== 1) {
    cli.push(`--scale=${scale}`);
  }

  return new Promise((resolve, reject) => {
    const child = spawn('npx', cli, { stdio: ['ignore', 'pipe', 'pipe'] });
    const tail = [];
    const onData = (chunk) => {
      tail.push(...chunk.toString().split(/\r?\n|\r/).filter((l) => l.trim() !== ''));
      tail.splice(0, Math.max(0, tail.length - 30));
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (status) => {
      fs.rmSync(propsFile, { force: true });

      if (status !== 0) {
        console.error(tail.join('\n'));
        reject(new Error(`remotion still exited with ${status}`));
      } else {
        resolve();
      }
    });
  });
}

/** One PNG of one thumbnail of an episode (see "thumbnails" in episode.json). */
export function renderThumbnail({ episode, thumbnailIndex, output, textures, qualityName, scale = 1 }) {
  outputSize(episode.video, scale);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.mkdirSync('out', { recursive: true });
  const propsFile = path.join('out', `props-thumbnail-${path.basename(output, '.png')}-${process.pid}.json`);
  fs.writeFileSync(propsFile, JSON.stringify({ episode, thumbnailIndex, textures, quality: qualityFor(qualityName) }));
  const cli = ['remotion', 'still', 'remotion/index.js', 'Thumbnail', output, `--props=${propsFile}`, '--gl=swangle', '--frame=0', '--timeout=300000', ...browserArgs()];

  if (scale !== 1) {
    cli.push(`--scale=${scale}`);
  }

  return new Promise((resolve, reject) => {
    const child = spawn('npx', cli, { stdio: ['ignore', 'pipe', 'pipe'] });
    const tail = [];
    const onData = (chunk) => {
      tail.push(...chunk.toString().split(/\r?\n|\r/).filter((l) => l.trim() !== ''));
      tail.splice(0, Math.max(0, tail.length - 30));
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (status) => {
      fs.rmSync(propsFile, { force: true });

      if (status !== 0) {
        console.error(tail.join('\n'));
        reject(new Error(`remotion still exited with ${status}`));
      } else {
        resolve();
      }
    });
  });
}
