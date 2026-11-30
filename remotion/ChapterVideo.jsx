import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Hud } from './Hud.jsx';
import { Moon } from './Moon.jsx';
import { cameraInChapter, scenePosition } from '../lib/camera.js';
import { compile } from '../lib/timeline.js';

export const ChapterVideo = ({ episode, chapterIndex, textures, quality }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeline = compile(episode);
  const chapter = episode.chapters[chapterIndex];
  const compiled = timeline.chapters[chapterIndex];
  const local = frame / fps;
  const state = cameraInChapter(chapter, local);
  const radius = episode.body.radiusKm;
  // Closest the camera gets is its altitude above the surface, in Moon radii: keep the near plane well below it.
  const near = Math.max(0.00005, (state.altitudeKm / radius) * 0.2);

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <Moon textures={textures} quality={quality} cameraPosition={scenePosition(state, radius)} lookAt={[0, 0, 0]} near={near} />
      <Hud
        chapter={chapter}
        chapterTitle={chapter.title}
        localSeconds={local}
        globalSeconds={compiled.startSec + local}
        altitudeKm={state.altitudeKm}
        width={width}
        height={height}
      />
    </AbsoluteFill>
  );
};
