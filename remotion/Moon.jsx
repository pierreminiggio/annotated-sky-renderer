import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { DEFAULT_SUN, axesOf, detailOf, surfaceNormal, surfacePoint } from '../lib/bodies.js';
import { ringProfile, ringsOf } from '../lib/rings.js';
import { MESH_ROTATION_Y } from '../lib/orientation.js';
import { FOV_DEG } from '../lib/projection.js';
import { Asteroid } from './Asteroid.jsx';
import { detailTexture, useMoonTextures } from './textures.js';

// Places the camera at every frame (the canvas only reads its camera props when it is created).
export function Rig({ position, lookAt, near, far = 100, fov = FOV_DEG, viewOffset = null }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  camera.position.set(...position);
  camera.up.set(0, 1, 0);
  camera.near = near;
  camera.far = far;
  camera.fov = fov;
  camera.lookAt(...lookAt);

  if (viewOffset) {
    // moves the body off the centre of the picture (thumbnails): the camera shows a window of a bigger, shifted picture
    camera.setViewOffset(size.width, size.height, viewOffset.x, viewOffset.y, size.width, size.height);
  } else {
    camera.clearViewOffset();
  }

  camera.updateProjectionMatrix();

  return null;
}

/** A sphere, or the ellipsoid of a flattened world (Vesta, Ceres): every vertex pushed to the surface in its direction, with the true normals. */
function bodyGeometry(quality, body) {
  const geometry = new THREE.SphereGeometry(1, quality.sphere[0], quality.sphere[1]);
  const axes = axesOf(body);

  if (!axes) {
    return geometry;
  }

  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;

  for (let i = 0; i < position.count; i++) {
    const p = surfacePoint([position.getX(i), position.getY(i), position.getZ(i)], axes);
    const n = surfaceNormal(p, axes);
    const length = Math.hypot(...n);
    position.setXYZ(i, ...p);
    normal.setXYZ(i, n[0] / length, n[1] / length, n[2] / length);
  }

  return geometry;
}

/**
 * The fine cloud layers of a gas giant: the map is sharpened on screen (unsharp mask, taps one and a half screen pixels away) and its colour is
 * multiplied by two streaky noise layers, a coarse and a fine one (east-west), so close views are not a smooth blur.
 */
function useDetail(body) {
  const detail = detailOf(body);
  const key = detail ? Object.values(detail).join(',') : '';

  return useMemo(() => {
    if (!detail) {
      return null;
    }

    const uniforms = {
      detailMap: { value: detailTexture() },
      detailParams: { value: new THREE.Vector4(detail.amount, detail.repeatU, detail.repeatV, detail.sharpen) },
      detailFine: { value: new THREE.Vector3(detail.fineAmount, detail.fineRepeatU, detail.fineRepeatV) },
    };
    const onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D detailMap;\nuniform vec4 detailParams;\nuniform vec3 detailFine;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
  vec2 texel = clamp(fwidth(vMapUv) * 1.5, vec2(0.00001), vec2(0.003));
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  vec4 blurred = 0.25 * (texture2D(map, vMapUv + vec2(texel.x, 0.0)) + texture2D(map, vMapUv - vec2(texel.x, 0.0)) + texture2D(map, vMapUv + vec2(0.0, texel.y)) + texture2D(map, vMapUv - vec2(0.0, texel.y)));
  sampledDiffuseColor.rgb = max(vec3(0.0), sampledDiffuseColor.rgb + detailParams.w * (sampledDiffuseColor.rgb - blurred.rgb));
  diffuseColor *= sampledDiffuseColor;
  float coarse = texture2D(detailMap, vec2(vMapUv.x * detailParams.y, vMapUv.y * detailParams.z)).g - 0.5;
  float fine = texture2D(detailMap, vec2(vMapUv.x * detailFine.y + 0.37, vMapUv.y * detailFine.z + 0.61)).g - 0.5;
  diffuseColor.rgb *= max(0.0, 1.0 + 4.0 * (detailParams.x * coarse + detailFine.x * fine));
#endif`,
        );
    };

    return { onBeforeCompile, customProgramCacheKey: () => 'cloud-detail-v2' };
  }, [key]);
}

/**
 * The rings: one flat disc in the equatorial plane, its opacity across the radius from `ringProfile` (a texture read through the alpha map).
 * The planet casts its shadow on it (a cylinder along the Sun's direction), so the rings go dark on the night side like the real ones.
 */
function RingsMesh({ rings, sun }) {
  const { geometry, alphaMap, material } = useMemo(() => {
    const geometry = new THREE.RingGeometry(rings.innerRadii, rings.outerRadii, 192, 1);
    const uv = geometry.attributes.uv;
    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, (Math.hypot(position.getX(i), position.getY(i)) - rings.innerRadii) / (rings.outerRadii - rings.innerRadii), 0.5);
    }

    geometry.rotateX(-Math.PI / 2); // the plane of the equator (the pole is +y)

    const profile = ringProfile(rings, 1024);
    const data = new Uint8Array(1024 * 4);
    profile.forEach((a, i) => {
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(a * 255);
      data[i * 4 + 3] = 255;
    });
    const alphaMap = new THREE.DataTexture(data, 1024, 1, THREE.RGBAFormat);
    alphaMap.colorSpace = THREE.NoColorSpace;
    alphaMap.needsUpdate = true;

    const sunDir = new THREE.Vector3(...sun).normalize();
    const material = new THREE.MeshBasicMaterial({ color: rings.color ?? '#f2b98a', alphaMap, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.sunDir = { value: sunDir };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRingPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRingPos = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRingPos;\nuniform vec3 sunDir;')
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n  float along = dot(vRingPos, sunDir);\n  float shade = along < 0.0 ? smoothstep(0.97, 1.06, length(vRingPos - along * sunDir)) : 1.0;\n  diffuseColor.a *= mix(0.03, 1.0, shade);');
    };
    material.customProgramCacheKey = () => 'planet-rings';

    return { geometry, alphaMap, material };
  }, [rings, rings.color, sun[0], sun[1], sun[2]]);

  return <mesh geometry={geometry} material={material} renderOrder={2} />;
}

/** A world: the one the camera flies around (at the centre, radius 1) or the one that is ahead (`position`, in the radii of the scene's own body: `unitKm`). */
function MoonMesh({ textures, quality, bumpScale, body, seconds, position = [0, 0, 0], unitKm = body?.radiusKm ?? 1 }) {
  const maps = useMoonTextures(textures, quality.anisotropy, { bump: quality.bump });
  const sphere = useMemo(() => bodyGeometry(quality, body), [quality.sphere[0], quality.sphere[1], body?.radiusKm, ...(body?.axesKm ?? [])]);
  const detail = useDetail(body);

  if (!maps) {
    return null;
  }

  if (textures.model || body?.stylised) {
    // a body with a real shape model (Psyche, from lightcurves and radar): the model turns slowly, there is no map to wrap
    return <Asteroid id={body.name} sizeKm={body.sizeKm} position={position} kmToScene={1 / unitKm} seconds={seconds} spin={body.spinRadPerSecond ?? 0.05} brightness={body.brightness ?? 1.1} shape={textures.model ?? null} fitKm={Math.max(...body.sizeKm)} />;
  }

  return (
    <mesh geometry={sphere} position={position} scale={(body?.radiusKm ?? unitKm) / unitKm} rotation={[0, MESH_ROTATION_Y, 0]}>
      {quality.bump && maps.bump ? (
        <meshStandardMaterial map={maps.color} bumpMap={maps.bump} bumpScale={bumpScale} roughness={1} metalness={0} {...detail} />
      ) : (
        <meshStandardMaterial map={maps.color} roughness={1} metalness={0} {...detail} />
      )}
    </mesh>
  );
}

/**
 * The body and its Sun. Radius 1; the camera is placed by the parent. `ambient` lights the night side (the infrared imager raises it).
 * A journey passes the lens (`fovDeg`), the depth range, the Sun's direction and `children` (stars, an asteroid).
 */
export const Moon = ({ textures, quality, cameraPosition, lookAt, near, far = 100, fovDeg = FOV_DEG, sun = DEFAULT_SUN, ambient, viewOffset = null, body = null, seconds = 0, ahead = null, children }) => {
  const { width, height } = useVideoConfig();
  const rings = useMemo(() => ringsOf(body), [body?.id, body?.radiusKm]);

  return (
    <ThreeCanvas width={width} height={height} camera={{ position: cameraPosition, fov: fovDeg, near, far }} gl={{ antialias: quality.antialias }}>
      <Rig position={cameraPosition} lookAt={lookAt} near={near} far={far} fov={fovDeg} viewOffset={viewOffset} />
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={ambient} />
      <directionalLight position={sun} intensity={3.2} />
      {children}
      <MoonMesh textures={textures} quality={quality} bumpScale={0.012} body={body} seconds={seconds} />
      {rings && <RingsMesh rings={rings} sun={sun} />}
      {ahead && <MoonMesh key={ahead.body.id} textures={ahead.textures} quality={quality} bumpScale={0.012} body={ahead.body} seconds={seconds} position={ahead.position} unitKm={body.radiusKm} />}
    </ThreeCanvas>
  );
};
