import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Gps } from './Gps.jsx';
import { Hud } from './Hud.jsx';
import { Moon } from './Moon.jsx';
import { InfraredHud, TimeLens, Targets } from './Overlays.jsx';
import { cameraInChapter, scenePosition } from '../lib/camera.js';
import { hudLayout } from '../lib/layout.js';
import { activeLens, activeTargets, sensorLevel } from '../lib/overlays.js';
import { projectSurfacePoint } from '../lib/projection.js';
import { compile } from '../lib/timeline.js';
import { trajectorySamples } from '../lib/trajectory.js';

// The infrared imager: the night side is lit up and the picture goes dark green with bright features, like an image intensifier.
const infraredFilter = (ir) => (ir > 0 ? `grayscale(${ir}) sepia(${ir}) hue-rotate(${85 * ir}deg) saturate(${1 + 1.4 * ir}) brightness(${1 - 0.25 * ir}) contrast(${1 + 0.3 * ir})` : 'none');

export const ChapterVideo = ({ episode, chapterIndex, textures, quality }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeline = compile(episode);
  const path = useMemo(() => trajectorySamples(episode, 1), [episode]);
  const chapter = episode.chapters[chapterIndex];
  const compiled = timeline.chapters[chapterIndex];
  const local = frame / fps;
  const state = cameraInChapter(chapter, local);
  const radius = episode.body.radiusKm;
  // Closest the camera gets is its altitude above the surface, in Moon radii: keep the near plane well below it.
  const near = Math.max(0.00005, (state.altitudeKm / radius) * 0.2);
  const ir = sensorLevel(chapter, local);
  const lens = activeLens(chapter, local);
  const targets = activeTargets(chapter, local)
    .map((target) => ({ ...target, ...projectSurfacePoint(target, state, { bodyRadiusKm: radius, width, height }) }))
    .filter((t) => t.visible && t.x > -60 && t.x < width + 60 && t.y > -60 && t.y < height + 60);

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: infraredFilter(ir) }}>
        <Moon textures={textures} quality={quality} cameraPosition={scenePosition(state, radius)} lookAt={[0, 0, 0]} near={near} ambient={0.12 + 0.55 * ir} />
      </AbsoluteFill>
      {ir > 0 && <InfraredHud level={ir} width={width} localSeconds={local} />}
      <Targets targets={targets} width={width} height={height} localSeconds={local} />
      {lens && <TimeLens lens={lens} textures={textures} anisotropy={quality.anisotropy} width={width} height={height} frame={frame} />}
      <Gps rect={hudLayout(width, height, 4).gps} state={state} radiusKm={radius} texture={textures.color} textures={textures} quality={quality} seconds={compiled.startSec + local} path={path} targets={targets} />
      <Hud
        chapter={chapter}
        chapterTitle={chapter.title}
        localSeconds={local}
        globalSeconds={compiled.startSec + local}
        width={width}
        height={height}
      />
    </AbsoluteFill>
  );
};
