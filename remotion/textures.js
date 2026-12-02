import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';
import { earthFeatures } from '../lib/earth.js';
import { hashSeed, mulberry32 } from '../lib/prng.js';

// Textures are loaded once per browser page and shared by the main Moon and the time lens.
const cache = new Map();
const remember = (key, make) => {
  if (!cache.has(key)) {
    cache.set(key, make());
  }

  return cache.get(key);
};

// A cratered grey texture drawn procedurally: used when the real maps are not there (smoke test, local studio).
function procedural(seed, gray) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = mulberry32(hashSeed(seed));
  ctx.fillStyle = gray ? '#808080' : '#8a8a86';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 900; i++) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const r = 2 + random() * random() * 40;
    const light = 90 + Math.floor(random() * 110);
    ctx.fillStyle = `rgba(${light},${light},${light - 4},0.35)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

function finish(texture, colorSpace, anisotropy) {
  texture.colorSpace = colorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;

  return texture;
}

function load(url, seed, gray, colorSpace, anisotropy) {
  if (!url) {
    return Promise.resolve(finish(new THREE.CanvasTexture(procedural(seed, gray)), colorSpace, anisotropy));
  }

  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(staticFile(url), (t) => resolve(finish(t, colorSpace, anisotropy)), undefined, () => reject(new Error(`Cannot load texture ${url}`)));
  });
}

export const loadColor = (url, anisotropy) => remember(`color:${url}:${anisotropy}`, () => load(url, 'moon-color', false, THREE.SRGBColorSpace, anisotropy));
export const loadBump = (url, anisotropy) => remember(`bump:${url}:${anisotropy}`, () => load(url, 'moon-bump', true, THREE.NoColorSpace, anisotropy));

/** The dark plains (maria) as a bright mask: the colour map turned into a high-contrast negative, at a small size. */
export const loadMask = (url, anisotropy) =>
  remember(`mask:${url}:${anisotropy}`, async () => {
    const color = await loadColor(url, anisotropy);
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.filter = 'grayscale(1) invert(1) brightness(0.9) contrast(3)';
    ctx.drawImage(color.image, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;

    return texture;
  });

/**
 * @returns {{color: THREE.Texture, bump: THREE.Texture|null, mask: THREE.Texture|null, heat: THREE.Texture|null}|null} null until everything is loaded
 */
export function useMoonTextures(textures, anisotropy, { bump = true, mask = false, heat = false } = {}) {
  const [handle] = useState(() => delayRender('moon textures'));
  const [ready, setReady] = useState(null);

  useEffect(() => {
    let alive = true;

    Promise.all([
      loadColor(textures.color, anisotropy),
      bump ? loadBump(textures.bump, anisotropy) : Promise.resolve(null),
      mask ? loadMask(textures.color, anisotropy) : Promise.resolve(null),
      heat ? loadHeat(textures.color, anisotropy) : Promise.resolve(null),
    ])
      .then(([color, bumpTexture, maskTexture, heatTexture]) => {
        if (alive) {
          setReady({ color, bump: bumpTexture, mask: maskTexture, heat: heatTexture });
          continueRender(handle);
        }
      })
      .catch((error) => cancelRender(error));

    return () => {
      alive = false;
    };
  }, [textures.color, textures.bump, anisotropy, bump, mask, heat]);

  return ready;
}

/** A glow for the whole surface (a third of the maximum) with the dark plains the hottest: the "molten" look of the time lens. */
export const loadHeat = (url, anisotropy) =>
  remember(`heat:${url}:${anisotropy}`, async () => {
    const color = await loadColor(url, anisotropy);
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#555555';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'grayscale(1) invert(1) brightness(0.9) contrast(3)';
    ctx.drawImage(color.image, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;

    return texture;
  });

let earth = null;

/** The little Earth of the GPS: oceans, continents, clouds and ice caps painted from `earthFeatures` (no photo map needed). */
export function earthTexture() {
  if (earth) {
    return earth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const sea = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sea.addColorStop(0, '#2b66b8');
  sea.addColorStop(0.5, '#1c4f9c');
  sea.addColorStop(1, '#2b66b8');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const blob = (f, fill) => {
    ctx.fillStyle = fill;

    for (const shift of [-1, 0, 1]) { // a blob crossing the seam is drawn on both sides
      ctx.beginPath();
      ctx.ellipse((f.u + shift) * canvas.width, f.v * canvas.height, f.rx * canvas.width, f.ry * canvas.height, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  for (const f of earthFeatures('earth')) {
    if (f.kind === 'land') {
      blob(f, `rgb(${Math.round(70 + 60 * f.tone)},${Math.round(125 + 35 * (1 - f.tone))},${Math.round(60 + 20 * f.tone)})`);
    }
  }

  ctx.fillStyle = '#f2f6fa';
  ctx.fillRect(0, 0, canvas.width, canvas.height * 0.07);
  ctx.fillRect(0, canvas.height * 0.93, canvas.width, canvas.height * 0.07);

  for (const f of earthFeatures('earth')) {
    if (f.kind === 'cloud') {
      blob(f, `rgba(255,255,255,${0.35 + 0.3 * f.tone})`);
    }
  }

  earth = new THREE.CanvasTexture(canvas);
  earth.colorSpace = THREE.SRGBColorSpace;
  earth.wrapS = THREE.RepeatWrapping;

  return earth;
}
