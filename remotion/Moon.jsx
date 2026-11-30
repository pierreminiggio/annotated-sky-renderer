import React, { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { cancelRender, continueRender, delayRender, staticFile, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { hashSeed, mulberry32 } from '../lib/prng.js';

// A grey, cratered texture drawn procedurally: used when the real maps are not there (smoke test, local studio).
function proceduralTexture(seed, gray) {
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
    ctx.strokeStyle = 'rgba(230,230,225,0.3)';
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;

  return texture;
}

function useTexture(url, seed, gray, colorSpace, anisotropy) {
  const [handle] = useState(() => delayRender(`texture ${seed}`));
  const [texture, setTexture] = useState(null);

  useEffect(() => {
    const done = (t) => {
      t.colorSpace = colorSpace;
      t.anisotropy = anisotropy;
      setTexture(t);
      continueRender(handle);
    };

    if (!url) {
      done(proceduralTexture(seed, gray));
      return;
    }

    new THREE.TextureLoader().load(staticFile(url), done, undefined, () => cancelRender(new Error(`Cannot load texture ${url}`)));
  }, [url, anisotropy]);

  return texture;
}

function MoonMesh({ textures, quality, bumpScale }) {
  const color = useTexture(textures.color, 'moon-color', false, THREE.SRGBColorSpace, quality.anisotropy);
  const bump = useTexture(quality.bump ? textures.bump : null, 'moon-bump', true, THREE.NoColorSpace, quality.anisotropy);
  const sphere = useMemo(() => new THREE.SphereGeometry(1, quality.sphere[0], quality.sphere[1]), [quality.sphere[0], quality.sphere[1]]);

  if (!color || !bump) {
    return null;
  }

  return (
    <mesh geometry={sphere}>
      {quality.bump ? (
        <meshStandardMaterial map={color} bumpMap={bump} bumpScale={bumpScale} roughness={1} metalness={0} />
      ) : (
        <meshStandardMaterial map={color} roughness={1} metalness={0} />
      )}
    </mesh>
  );
}

// Places the camera at every frame (the canvas only reads its camera props when it is created).
function Rig({ position, lookAt, near }) {
  const camera = useThree((state) => state.camera);
  camera.position.set(...position);
  camera.up.set(0, 1, 0);
  camera.near = near;
  camera.far = 100;
  camera.lookAt(...lookAt);
  camera.updateProjectionMatrix();

  return null;
}

/** The Moon and its Sun. Radius 1; the camera is placed by the parent. */
export const Moon = ({ textures, quality, cameraPosition, lookAt, near }) => {
  const { width, height } = useVideoConfig();

  return (
    <ThreeCanvas
      width={width}
      height={height}
      camera={{ position: cameraPosition, fov: 50, near, far: 100 }}
      gl={{ antialias: quality.antialias }}
    >
      <Rig position={cameraPosition} lookAt={lookAt} near={near} />
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[6, 1.5, 4]} intensity={3.2} />
      <MoonMesh textures={textures} quality={quality} bumpScale={0.012} />
    </ThreeCanvas>
  );
};
