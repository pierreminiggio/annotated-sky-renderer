import React, { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { DEFAULT_SUN, axesOf, detailOf, surfaceNormal, surfacePoint } from '../lib/bodies.js';
import { jetParticles } from '../lib/jets.js';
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

const ringTextures = new WeakMap();

/** The opacity of the rings across their radius as a 2048 x 1 texture (read through the alpha map of the disc and by the planet's shader, for the shadow of the rings). */
function ringAlphaTexture(rings) {
  if (!ringTextures.has(rings)) {
    const profile = ringProfile(rings, 2048);
    const data = new Uint8Array(2048 * 4);
    profile.forEach((a, i) => {
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(a * 255);
      data[i * 4 + 3] = 255;
    });
    const texture = new THREE.DataTexture(data, 2048, 1, THREE.RGBAFormat);
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    ringTextures.set(rings, texture);
  }

  return ringTextures.get(rings);
}

/** A direction of the scene turned by -MESH_ROTATION_Y about y: the same direction in the planet's own (rotated) frame. */
function intoMeshFrame([x, y, z]) {
  const c = Math.cos(-MESH_ROTATION_Y);
  const s = Math.sin(-MESH_ROTATION_Y);

  return [x * c + z * s, y, -x * s + z * c];
}

/**
 * The rings: one flat disc in the equatorial plane, its opacity across the radius from `ringProfile` (a texture read through the alpha map).
 * - The planet casts its shadow on it (a cylinder along the Sun's direction), so the rings go dark on the night side like the real ones.
 * - Fine radial structure: a seeded ringlet noise (procedural, not data) varies the opacity and the colour along the radius, strongest in the B ring.
 * - The lit and the unlit face: seen from the side the Sun does not light, the rings are only seen by the light they let through, so the dense B ring
 *   goes dark and the translucent C ring and Cassini Division stay bright (Voyager 1 and Cassini pictures of the dark side: NASA/JPL).
 * `position` and `radii` place the system in a scene whose unit is another body's radius (the planet seen from one of its moons).
 */
function RingsMesh({ rings, sun, position = [0, 0, 0], radii = 1 }) {
  const { geometry, material } = useMemo(() => {
    const geometry = new THREE.RingGeometry(rings.innerRadii, rings.outerRadii, 256, 1);
    const uv = geometry.attributes.uv;
    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, (Math.hypot(position.getX(i), position.getY(i)) - rings.innerRadii) / (rings.outerRadii - rings.innerRadii), 0.5);
    }

    geometry.rotateX(-Math.PI / 2); // the plane of the equator (the pole is +y)

    const alphaMap = ringAlphaTexture(rings);
    const sunDir = new THREE.Vector3(...sun).normalize();
    const material = new THREE.MeshBasicMaterial({ color: rings.color ?? '#f2b98a', alphaMap, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.sunDir = { value: sunDir };
      shader.uniforms.ringSpan = { value: new THREE.Vector2(rings.innerRadii, rings.outerRadii) };
      shader.uniforms.ringReal = { value: rings.measured ? 1 : 0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRingPos;\nvarying vec3 vCamLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRingPos = position;\nvCamLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vRingPos;
varying vec3 vCamLocal;
uniform vec3 sunDir;
uniform vec2 ringSpan;
uniform float ringReal;
float ringHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float ringNoise(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(ringHash(i), ringHash(i + 1.0), f); }`,
        )
        .replace(
          '#include <alphamap_fragment>',
          `#include <alphamap_fragment>
  float radius = length(vRingPos.xz);
  float span = ringSpan.y - ringSpan.x;
  float u = (radius - ringSpan.x) / span;
  float ringlets = 0.5 * ringNoise(u * 90.0) + 0.3 * ringNoise(u * 380.0 + 7.0) + 0.2 * ringNoise(u * 1500.0 + 31.0);
  float body = diffuseColor.a;
  diffuseColor.a *= mix(1.0, 0.45 + 1.1 * ringlets, smoothstep(0.02, 0.5, body) * 0.7 * ringReal);
  diffuseColor.rgb *= mix(1.0, 0.9 + 0.2 * ringNoise(u * 55.0 + 3.0), ringReal);
  bool sameSide = (vCamLocal.y * sunDir.y) > 0.0;
  float seenLight = sameSide ? 1.0 : 0.05 + 0.6 * pow(1.0 - clamp(body, 0.0, 1.0), 2.0);
  diffuseColor.rgb *= mix(1.0, seenLight, ringReal);
  float along = dot(vRingPos, sunDir);
  float shade = along < 0.0 ? smoothstep(0.97, 1.06, length(vRingPos - along * sunDir)) : 1.0;
  diffuseColor.a *= mix(0.03, 1.0, shade);`,
        );
    };
    material.customProgramCacheKey = () => 'planet-rings-v3';

    return { geometry, material };
  }, [rings, rings.color, sun[0], sun[1], sun[2]]);

  return <mesh geometry={geometry} material={material} position={position} scale={radii} renderOrder={2} />;
}

/**
 * What a planet with rings adds to its own shader: the shadow of the rings on the cloud tops (the ray to the Sun is followed to the ring plane and
 * the ring's opacity there darkens the ground), and, for a gas giant, a thin haze at the limb that is brightest on the lit side.
 * Returns a function that patches a compiling shader (or null).
 */
function planetPatch({ rings, sun, atmosphere, haze = null }) {
  if (!rings && !atmosphere && !haze) {
    return null;
  }

  const sunObj = new THREE.Vector3(...intoMeshFrame(sun)).normalize();

  return (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;');

    if (rings) {
      shader.uniforms.ringAlpha = { value: ringAlphaTexture(rings) };
      shader.uniforms.ringSpan = { value: new THREE.Vector2(rings.innerRadii, rings.outerRadii) };
      shader.uniforms.ringSun = { value: sunObj };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D ringAlpha;\nuniform vec2 ringSpan;\nuniform vec3 ringSun;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  {
    float toPlane = abs(ringSun.y) > 0.0001 ? -vObjPos.y / ringSun.y : -1.0;
    if (toPlane > 0.0) {
      vec3 hit = vObjPos + ringSun * toPlane;
      float u = (length(hit.xz) - ringSpan.x) / (ringSpan.y - ringSpan.x);
      // the sky light scattered in Saturn's atmosphere fills the shadow in and blurs its edges, so it is a soft, partial shade, not a black cut
      float opacity = 0.0;
      for (int k = -2; k <= 2; k++) {
        float uk = u + float(k) * 0.012;
        if (uk > 0.0 && uk < 1.0) {
          opacity += texture2D(ringAlpha, vec2(uk, 0.5)).r;
        }
      }
      diffuseColor.rgb *= 1.0 - 0.6 * opacity / 5.0;
    }
  }`,
        );
    }

    if (haze) {
      // a hazy world (Titan): the surface is tinted and veiled by the haze, which glows at the limb; `hazeState` is updated at every frame
      shader.uniforms.hazeState = haze.uniform;
      shader.uniforms.hazeColor = { value: new THREE.Color(haze.color) };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float hazeState;\nuniform vec3 hazeColor;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  {
    float luma = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, hazeColor * (0.62 + 0.4 * luma), clamp(hazeState, 0.0, 1.0));
  }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
    float rim = 1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
    float shine = 0.25;
    #if NUM_DIR_LIGHTS > 0
    shine = clamp(dot(normalize(vNormal), directionalLights[0].direction) * 1.2 + 0.4, 0.0, 1.0);
    #endif
    outgoingLight += hazeColor * pow(rim, 2.4) * 0.55 * shine * max(hazeState, 0.25);
  }
  #include <opaque_fragment>`,
        );
    }

    if (atmosphere) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{
    float edge = 1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
    float lit = 0.0;
    #if NUM_DIR_LIGHTS > 0
    lit = clamp(dot(normalize(vNormal), directionalLights[0].direction) * 1.4 + 0.35, 0.0, 1.0);
    #endif
    outgoingLight += vec3(0.95, 0.82, 0.55) * pow(edge, 3.2) * 0.22 * lit;
  }
  #include <opaque_fragment>`,
      );
    }
  };
}

/** A grain of light: a soft round sprite for the points of a jet. */
const grainTexture = (() => {
  let texture = null;

  return () => {
    if (!texture) {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const g = canvas.getContext('2d');
      const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gradient;
      g.fillRect(0, 0, 64, 64);
      texture = new THREE.CanvasTexture(canvas);
    }

    return texture;
  };
})();

/** The jets of a world (Enceladus): ice grains rising from each vent in a fan and fading with height, drawn as soft points, redrawn at every frame. */
function Jets({ jets, radiusKm, seconds, position, scale }) {
  const geometry = useMemo(() => new THREE.BufferGeometry(), []);
  const { positions, alpha } = jetParticles({ sources: jets.sources, count: 160, heightKm: jets.heightKm, radiusKm, seconds, seed: 'jets' });
  const colors = new Float32Array(alpha.length * 4);
  alpha.forEach((a, i) => colors.set([0.82, 0.92, 1, a], i * 4));
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.computeBoundingSphere();

  return (
    <points geometry={geometry} position={position} scale={scale} renderOrder={3} frustumCulled={false}>
      <pointsMaterial size={0.035} sizeAttenuation vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} map={grainTexture()} alphaTest={0.003} />
    </points>
  );
}

/** A world: the one the camera flies around (at the centre, radius 1) or the one that is ahead (`position`, in the radii of the scene's own body: `unitKm`). */
function MoonMesh({ textures, quality, bumpScale, body, seconds, sun, haze = null, position = [0, 0, 0], unitKm = body?.radiusKm ?? 1 }) {
  const maps = useMoonTextures(textures, quality.anisotropy, { bump: quality.bump });
  const sphere = useMemo(() => bodyGeometry(quality, body), [quality.sphere[0], quality.sphere[1], body?.radiusKm, ...(body?.axesKm ?? [])]);
  const detail = useDetail(body);
  const rings = useMemo(() => ringsOf(body), [body?.id, body?.radiusKm]);
  const hazeUniform = useMemo(() => ({ value: 1 }), []);
  hazeUniform.value = haze?.opacity ?? 0;
  const patch = useMemo(() => planetPatch({ rings: rings?.measured ? rings : null, sun: sun ?? DEFAULT_SUN, atmosphere: body?.palette === 'saturn', haze: body?.haze ? { color: body.haze.color, uniform: hazeUniform } : null }), [rings, sun?.[0], sun?.[1], sun?.[2], detail, body?.haze?.color]);
  const shading = useMemo(
    () => (patch || detail ? { onBeforeCompile: (shader) => { detail?.onBeforeCompile(shader); patch?.(shader); }, customProgramCacheKey: () => `${detail ? 'cloud-detail-v2' : 'plain'}-${patch ? 'patched-v3' : 'none'}-${body?.haze ? 'haze' : 'clear'}-${rings ? 'rings' : 'norings'}` } : {}),
    [detail, patch, rings],
  );

  if (!maps) {
    return null;
  }

  if (textures.model || body?.stylised || body?.model) {
    // a body with a real shape model (Psyche, from lightcurves and radar): the model turns slowly, there is no map to wrap
    return <Asteroid id={body.name} sizeKm={body.sizeKm} position={position} kmToScene={1 / unitKm} seconds={seconds} spin={body.spinRadPerSecond ?? 0.05} brightness={body.brightness ?? 1.1} shape={textures.model ?? null} fitKm={Math.max(...body.sizeKm)} relief={body.relief === true} />;
  }

  const bodyScale = (body?.radiusKm ?? unitKm) / unitKm;

  return (
    <>
    {body?.jets && <Jets jets={body.jets} radiusKm={body.radiusKm} seconds={seconds} position={position} scale={bodyScale} />}
    <mesh geometry={sphere} position={position} scale={bodyScale} rotation={[0, MESH_ROTATION_Y, 0]}>
      {quality.bump && maps.bump ? (
        <meshStandardMaterial map={maps.color} bumpMap={maps.bump} bumpScale={bumpScale} roughness={1} metalness={0} {...shading} />
      ) : (
        <meshStandardMaterial map={maps.color} roughness={1} metalness={0} {...shading} />
      )}
    </mesh>
    </>
  );
}

/**
 * The body and its Sun. Radius 1; the camera is placed by the parent. `ambient` lights the night side (the infrared imager raises it).
 * A journey passes the lens (`fovDeg`), the depth range, the Sun's direction and `children` (stars, an asteroid).
 */
export const Moon = ({ textures, quality, cameraPosition, lookAt, near, far = 100, fovDeg = FOV_DEG, sun = DEFAULT_SUN, ambient, viewOffset = null, body = null, seconds = 0, ahead = null, parent = null, haze = null, children }) => {
  const { width, height } = useVideoConfig();
  const rings = useMemo(() => ringsOf(body), [body?.id, body?.radiusKm]);
  const aheadRings = useMemo(() => ringsOf(ahead?.body), [ahead?.body?.id]);
  const parentRings = useMemo(() => ringsOf(parent?.body), [parent?.body?.id]);

  return (
    <ThreeCanvas width={width} height={height} camera={{ position: cameraPosition, fov: fovDeg, near, far }} gl={{ antialias: quality.antialias }}>
      <Rig position={cameraPosition} lookAt={lookAt} near={near} far={far} fov={fovDeg} viewOffset={viewOffset} />
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={ambient} />
      <directionalLight position={sun} intensity={3.2} />
      {children}
      <MoonMesh textures={textures} quality={quality} bumpScale={0.012} body={body} seconds={seconds} sun={sun} haze={haze} />
      {rings && <RingsMesh rings={rings} sun={sun} />}
      {ahead && <MoonMesh key={ahead.body.id} textures={ahead.textures} quality={quality} bumpScale={0.012} body={ahead.body} seconds={seconds} sun={sun} position={ahead.position} unitKm={body.radiusKm} />}
      {ahead && aheadRings && <RingsMesh rings={aheadRings} sun={sun} position={ahead.position} radii={ahead.body.radiusKm / body.radiusKm} />}
      {parent && <MoonMesh key={`parent-${parent.body.id}`} textures={parent.textures} quality={quality} bumpScale={0.012} body={parent.body} seconds={seconds} sun={sun} position={parent.position} unitKm={body.radiusKm} />}
      {parent && parentRings && <RingsMesh rings={parentRings} sun={sun} position={parent.position} radii={parent.body.radiusKm / body.radiusKm} />}
    </ThreeCanvas>
  );
};
