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

// A rusty, blotchy Mars drawn procedurally (dark and bright regions, polar caps): the stand-in when the real map is not there.
function proceduralMars(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = mulberry32(hashSeed(seed));
  ctx.fillStyle = '#b4693d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 700; i++) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const r = 3 + random() * random() * 70;
    const dark = random() < 0.45;
    const k = random();
    ctx.fillStyle = dark ? `rgba(${70 + 40 * k},${38 + 20 * k},${22 + 12 * k},0.32)` : `rgba(${205 + 30 * k},${150 + 30 * k},${105 + 30 * k},0.3)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f1ece6';
  ctx.fillRect(0, 0, canvas.width, canvas.height * 0.045);
  ctx.fillRect(0, canvas.height * 0.965, canvas.width, canvas.height * 0.035);

  return canvas;
}

// Jupiter's cloud bands (belts and zones, a red spot) drawn procedurally: the stand-in when the real map is not there.
function proceduralJupiter(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = mulberry32(hashSeed(seed));
  const bands = ['#e9d2b0', '#b98a5e', '#e6cfa9', '#a8704a', '#ecdcbc', '#c79a6c', '#efe0c0', '#b3825a', '#e8d3ae', '#a9744d', '#e5cfaa', '#b88b62'];
  const h = canvas.height;
  const bandH = h / bands.length;
  bands.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, i * bandH);

    for (let x = 0; x <= canvas.width; x += 8) {
      ctx.lineTo(x, i * bandH + Math.sin(x * 0.03 + i * 2.1) * 3 + Math.sin(x * 0.011 + i) * 2);
    }

    ctx.lineTo(canvas.width, (i + 1) * bandH + 4);
    ctx.lineTo(0, (i + 1) * bandH + 4);
    ctx.fill();
  });

  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '120,80,50' : '245,230,205'},0.07)`;
    ctx.beginPath();
    ctx.ellipse(random() * canvas.width, random() * h, 6 + random() * 40, 1.5 + random() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(176,82,58,0.9)';
  ctx.beginPath();
  ctx.ellipse(canvas.width * 0.3, h * 0.62, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

// Saturn's cloud bands drawn procedurally (pale gold, much calmer than Jupiter's, no spot): the stand-in, since NASA has published no global cloud map.
function proceduralSaturn(seed) {
  // Saturn's cloud tops are low in contrast: a creamy equatorial zone, soft tan belts and pale zones at middle latitudes, greyer and bluer towards the
  // north pole, and a thin darker hexagon round it. The colours are keyed on latitude and stirred with domain-warped noise stretched east-west
  // (procedural: NASA has published no global cloud map of Saturn, so this is a drawing, not data).
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  const random = mulberry32(hashSeed(seed));
  const grid = 256;
  const lattice = Float32Array.from({ length: grid * grid }, () => random());
  const lerp = (a, b, t) => a + (b - a) * t;
  const fade = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = fade(x - xi);
    const fy = fade(y - yi);
    const at = (i, j) => lattice[(((j % grid) + grid) % grid) * grid + (((i % grid) + grid) % grid)];

    return lerp(lerp(at(xi, yi), at(xi + 1, yi), fx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), fx), fy);
  };
  // [latitude, r, g, b]: from the south pole to the north pole
  const keys = [
    [-90, 150, 142, 118], [-75, 168, 154, 124], [-62, 190, 172, 134], [-50, 214, 194, 150], [-40, 200, 178, 136], [-32, 224, 203, 160], [-23, 211, 188, 143], [-14, 232, 212, 168],
    [-6, 238, 221, 180], [0, 241, 226, 186], [7, 236, 218, 176], [14, 214, 191, 146], [22, 229, 208, 163], [31, 205, 181, 136], [40, 222, 201, 157], [50, 198, 178, 138],
    [60, 178, 166, 140], [72, 150, 152, 138], [82, 128, 138, 134], [90, 120, 132, 130],
  ];
  const colorAt = (lat) => {
    for (let i = 1; i < keys.length; i++) {
      if (lat <= keys[i][0]) {
        const t = fade((lat - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));

        return [lerp(keys[i - 1][1], keys[i][1], t), lerp(keys[i - 1][2], keys[i][2], t), lerp(keys[i - 1][3], keys[i][3], t)];
      }
    }

    return keys[keys.length - 1].slice(1);
  };

  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) / height) * 180;
    const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));

    for (let x = 0; x < width; x++) {
      const warp = (noise(x / 180, y / 40 + 11) - 0.5) * 4 + (noise(x / 60, y / 16 + 3) - 0.5) * 1.2; // latitude shift in degrees: wavy belts
      const [r, g, b] = colorAt(lat + warp);
      const streak = 0.45 * noise(x / (90 * cosLat), y / 5) + 0.3 * noise(x / (34 * cosLat), y / 2.2 + 5) + 0.25 * noise(x / (12 * cosLat), y / 1.1 + 9); // east-west filaments
      const k = 1 + (streak - 0.5) * 0.08;
      // the polar hexagon: a thin darker line where colatitude is about 14 degrees, its corners following cos(6 * longitude)
      const theta = (x / width) * Math.PI * 2;
      const hexagon = Math.abs(90 - lat - (14 + 0.9 * Math.cos(6 * theta))) < 0.9 && lat > 0 ? 0.9 : 1;
      const i = (y * width + x) * 4;
      image.data[i] = Math.min(255, r * k * hexagon);
      image.data[i + 1] = Math.min(255, g * k * hexagon);
      image.data[i + 2] = Math.min(255, b * k * hexagon);
      image.data[i + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);

  // a few oval storms, pale and barely darker than their zone (the big white storms are rare: nothing is drawn that would claim one)
  for (let i = 0; i < 5; i++) {
    const lat = -50 + random() * 100;
    const y = ((90 - lat) / 180) * height;
    ctx.fillStyle = `rgba(${random() < 0.5 ? '120,96,62' : '255,246,224'},0.06)`;
    ctx.beginPath();
    ctx.ellipse(random() * width, y, 14 + random() * 36, 2.5 + random() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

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

// Fine cloud streaks for a gas giant, laid over its map (see detailOf in lib/bodies.js): domain-warped value noise in five octaves plus a ridged
// part for thin filaments, stretched east-west, seamless in both directions, grey around the middle (mean 0.5) so that far away the mip levels average
// it out and the map is unchanged. One tile; the renderer tiles it twice at different scales (coarse and fine).
export function detailTexture(seed = 'cloud-detail') {
  return remember(`detail:${seed}`, () => {
    const W = 2048;
    const H = 1024;
    const random = mulberry32(hashSeed(seed));
    const makeGrid = (cx, cy) => ({ cx, cy, grid: Float32Array.from({ length: cx * cy }, () => random()) });
    const octaves = [[16, 48], [32, 96], [64, 192], [128, 384]].map(([cx, cy], i) => ({ ...makeGrid(cx, cy), weight: 0.5 ** i }));
    const warpX = makeGrid(8, 32);
    const warpY = makeGrid(8, 32);
    const smooth = (t) => t * t * (3 - 2 * t);
    const sample = (o, x, y) => {
      const fx = x * o.cx;
      const fy = y * o.cy;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = smooth(fx - x0);
      const ty = smooth(fy - y0);
      const at = (i, j) => o.grid[(((j % o.cy) + o.cy) % o.cy) * o.cx + (((i % o.cx) + o.cx) % o.cx)];

      return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
    };
    const total = octaves.reduce((sum, o) => sum + o.weight, 0);
    const data = new Uint8Array(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // warp the position along the streaks (more along x than y) so the filaments swirl instead of being straight noise
        const u = x / W + (sample(warpX, x / W, y / H) - 0.5) * 0.2;
        const v = y / H + (sample(warpY, x / W, y / H) - 0.5) * 0.07;
        let fbm = 0;
        let ridge = 0;

        octaves.forEach((o, k) => {
          const n = sample(o, u, v);
          fbm += o.weight * n;

          if (k >= 1) {
            ridge += o.weight * (1 - Math.abs(2 * n - 1));
          }
        });

        fbm = fbm / total;
        ridge = ridge / (total - 1);
        const value = 0.5 + (fbm - 0.5) * 2.2 + (ridge - 0.68) * 0.5;
        const g = Math.max(0, Math.min(255, Math.round(value * 255)));
        const i = (y * W + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = g;
        data[i + 3] = 255;
      }
    }

    const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;

    return texture;
  });
}

function finish(texture, colorSpace, anisotropy) {
  texture.colorSpace = colorSpace;
  texture.anisotropy = anisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;

  return texture;
}

function load(url, seed, gray, colorSpace, anisotropy, palette = 'moon') {
  if (!url) {
    const canvas = palette === 'jupiter' && !gray ? proceduralJupiter(`${palette}-${seed}`) : palette === 'saturn' && !gray ? proceduralSaturn(`${palette}-${seed}`) : palette === 'mars' && !gray ? proceduralMars(`${palette}-${seed}`) : palette === 'earth' && !gray ? earthCanvas() : procedural(seed, gray);

    return Promise.resolve(finish(new THREE.CanvasTexture(canvas), colorSpace, anisotropy));
  }

  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(staticFile(url), (t) => resolve(finish(t, colorSpace, anisotropy)), undefined, () => reject(new Error(`Cannot load texture ${url}`)));
  });
}

const standInUrls = new Map();

/** The painted stand-in of a gas giant as an image address (the flat map of the GPS has no asset to point at for a world with no published map). */
export function standInMapUrl(palette) {
  if (palette !== 'saturn' && palette !== 'jupiter') {
    return null;
  }

  if (!standInUrls.has(palette)) {
    const canvas = palette === 'saturn' ? proceduralSaturn('saturn-moon-color') : proceduralJupiter('jupiter-moon-color');
    standInUrls.set(palette, canvas.toDataURL('image/jpeg', 0.9));
  }

  return standInUrls.get(palette);
}

export const loadColor = (url, anisotropy, palette = 'moon') => remember(`color:${url}:${anisotropy}:${palette}`, () => load(url, 'moon-color', false, THREE.SRGBColorSpace, anisotropy, palette));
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
      loadColor(textures.color, anisotropy, textures.palette),
      bump && (textures.bump || !textures.color) ? loadBump(textures.bump, anisotropy) : Promise.resolve(null),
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
  }, [textures.color, textures.bump, textures.palette, anisotropy, bump, mask, heat]);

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

  earth = new THREE.CanvasTexture(earthCanvas());
  earth.colorSpace = THREE.SRGBColorSpace;
  earth.wrapS = THREE.RepeatWrapping;

  return earth;
}

/** The painted Earth map itself (the stand-in of a zoom screen when the real map is not there). */
function earthCanvas() {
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

  return canvas;
}

/** A colour map for a world drawn apart from the main body (Jupiter on the zoom screen): the file, or the procedural stand-in. null until loaded. */
export function useColorMap(file, palette, anisotropy) {
  const [handle] = useState(() => delayRender(`map ${palette}`));
  const [map, setMap] = useState(null);

  useEffect(() => {
    let alive = true;
    loadColor(file, anisotropy, palette)
      .then((texture) => {
        if (alive) {
          setMap(texture);
          continueRender(handle);
        }
      })
      .catch((error) => cancelRender(error));

    return () => {
      alive = false;
    };
  }, [file, palette, anisotropy]);

  return map;
}
