import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Gps } from './Gps.jsx';
import { Hud } from './Hud.jsx';
import { Asteroid } from './Asteroid.jsx';
import { Moon } from './Moon.jsx';
import { InfraredHud, PhotoWindow, SkyPoints, TimeLens, Targets } from './Overlays.jsx';
import { Stars } from './Sky.jsx';
import { ZoomScreen } from './ZoomScreen.jsx';
import { routeFor } from '../lib/gps.js';
import { hudLayout } from '../lib/layout.js';
import { activeLens, activePhoto, ambientFor, infraredFilter, sensorLevel } from '../lib/overlays.js';
import { sceneAt } from '../lib/scene.js';
import { sunInCameraFrame } from '../lib/sky.js';
import { compile } from '../lib/timeline.js';
import { trajectorySamples } from '../lib/trajectory.js';

export const ChapterVideo = ({ episode, chapterIndex, textures, quality }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeline = compile(episode);
  const path = useMemo(() => trajectorySamples(episode, 1), [episode]);
  const chapter = episode.chapters[chapterIndex];
  const compiled = timeline.chapters[chapterIndex];
  const local = frame / fps;
  const radius = episode.body.radiusKm;
  // Where the camera is, what it looks at, the lens, the asteroid, the sky and the targets: all from one place (lib/scene.js).
  const scene = sceneAt(episode, chapterIndex, local, { width, height });
  const { state, targets } = scene;
  const ir = sensorLevel(chapter, local);
  const lens = activeLens(chapter, local);
  const photo = activePhoto(chapter, local);
  const route = useMemo(() => routeFor(episode), [episode]);
  const sun = episode.body.sun ?? [6, 1.5, 4];
  const moonPoints = scene.moons.filter((m) => m.screen.visible && m.screen.x > -40 && m.screen.x < width + 40 && m.screen.y > -40 && m.screen.y < height + 40).map((m) => ({ id: m.id, kind: 'moon', ...m.screen }));
  const planets = scene.sky.filter((object) => object.screen.visible && object.screen.x > -40 && object.screen.x < width + 40 && object.screen.y > -40 && object.screen.y < height + 40).map((object) => ({ id: object.id, kind: 'planet', ...object.screen }));

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: infraredFilter(ir) }}>
        <Moon textures={textures} quality={quality} cameraPosition={scene.basis.eye} lookAt={scene.lookAt} near={scene.near} far={scene.far} fovDeg={scene.fovDeg} sun={sun} ambient={ambientFor(ir)} viewOffset={scene.viewOffset}>
          {episode.sky?.stars > 0 && <Stars seed={episode.slug} count={episode.sky.stars} cameraPosition={scene.basis.eye} near={scene.near} far={scene.far} />}
          {scene.flybys.map((f) => (
            <Asteroid key={f.id} id={f.id} sizeKm={f.flyby.sizeKm} position={f.position} kmToScene={1 / radius} seconds={compiled.startSec + local} shape={textures.files?.[f.flyby.model] ?? null} />
          ))}
        </Moon>
      </AbsoluteFill>
      {ir > 0 && <InfraredHud level={ir} width={width} height={height} localSeconds={local} />}
      {planets.length + moonPoints.length > 0 && <SkyPoints points={[...planets, ...moonPoints]} width={width} height={height} />}
      <Targets targets={targets} width={width} height={height} localSeconds={local} />
      {scene.zooms.map((zoom) => (
        <ZoomScreen key={zoom.object} zoom={zoom} scene={scene} seconds={compiled.startSec + local} light={sunInCameraFrame(sun, scene.basis)} quality={quality} width={width} height={height} textures={textures} />
      ))}
      {lens && <TimeLens lens={lens} textures={textures} anisotropy={quality.anisotropy} width={width} height={height} frame={frame} />}
      {photo && <PhotoWindow photo={photo} file={textures.files?.[photo.asset] ?? null} width={width} height={height} />}
      <Gps rect={hudLayout(width, height, 4).gps} font={hudLayout(width, height, 4).font} state={state} radiusKm={radius} texture={textures.color} textures={textures} quality={quality} seconds={compiled.startSec + local} path={path} targets={targets} route={route} />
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
