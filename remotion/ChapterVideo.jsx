import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Gps } from './Gps.jsx';
import { Hud } from './Hud.jsx';
import { Asteroid } from './Asteroid.jsx';
import { texturesOf } from '../lib/bodies.js';
import { Moon } from './Moon.jsx';
import { InfraredHud, PhotoWindow, SkyPoints, TimeLens, Targets } from './Overlays.jsx';
import { Stars } from './Sky.jsx';
import { ZoomScreen } from './ZoomScreen.jsx';
import { routeFor } from '../lib/gps.js';
import { hudLayout } from '../lib/layout.js';
import { activeLens, activePhoto, ambientFor, infraredFilter, nearInfraredFilter, sensorLevel } from '../lib/overlays.js';
import { drawnAhead, sceneAt } from '../lib/scene.js';
import { activeSolarMap, beltDistanceKm, legOf, shipAu } from '../lib/solarmap.js';
import { aheadBodyOf, hopRemainingKm } from '../lib/transit.js';
import { sunInCameraFrame } from '../lib/sky.js';
import { compile } from '../lib/timeline.js';
import { trajectorySamples } from '../lib/trajectory.js';
import { DEFAULT_LANGUAGE } from '../lib/language.js';

export const ChapterVideo = ({ episode, chapterIndex, textures, quality, language = DEFAULT_LANGUAGE }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeline = compile(episode);
  const chapter = episode.chapters[chapterIndex];
  const path = useMemo(() => trajectorySamples(episode, 1, chapter.body ?? 'main'), [episode, chapter.body]);
  const compiled = timeline.chapters[chapterIndex];
  const local = frame / fps;
  // Where the camera is, what it looks at, the lens, the asteroid, the sky and the targets: all from one place (lib/scene.js).
  const scene = sceneAt(episode, chapterIndex, local, { width, height });
  const { state, targets, body } = scene;
  const radius = body.radiusKm;
  const bodyTextures = texturesOf(textures, body.id); // a journey with several stops has a map (or a model) per body
  const ir = sensorLevel(chapter, local);
  const nir = sensorLevel(chapter, local, 'nearinfrared');
  const lens = activeLens(chapter, local);
  const photo = activePhoto(chapter, local, language);
  const solar = episode.solarMap ? activeSolarMap(chapter, local) : null;
  // while the ship travels between two worlds the map of the region is its GPS, zoomed on the leg (the route of the two worlds takes over for the approach)
  const belt = solar ? { open: solar.open, cfg: episode.solarMap, leg: legOf(episode, chapterIndex), au: shipAu(episode, chapterIndex, state), distanceKm: beltDistanceKm(episode, chapterIndex, state), seed: episode.slug } : null;
  const destination = aheadBodyOf(episode, chapter); // a chapter that leaves for the next world shows the route of that leg
  const route = useMemo(() => routeFor({ route: (destination ?? body).route }, language), [body, destination, language]);
  const hop = destination ? { remainingKm: hopRemainingKm(episode, chapter, state), radiusKm: destination.radiusKm } : null;
  const gpsTextures = destination ? texturesOf(textures, destination.id) : bodyTextures; // the far end of the strip is the world ahead
  const fromTextures = route.from.body ? texturesOf(textures, route.from.body) : null;
  const sun = scene.sun; // the Sun turns with the ship when it faces its destination (lib/transit.js)
  const ahead = drawnAhead(scene) ? { body: scene.ahead.body, position: scene.ahead.position, textures: texturesOf(textures, scene.ahead.body.id) } : null;
  const parent = scene.parent ? { body: scene.parent.body, position: scene.parent.position, textures: texturesOf(textures, scene.parent.body.id) } : null;
  const moonPoints = scene.moons.filter((m) => m.screen.visible && m.screen.x > -40 && m.screen.x < width + 40 && m.screen.y > -40 && m.screen.y < height + 40).map((m) => ({ id: m.id, kind: 'moon', ...m.screen }));
  const worldDots = scene.dots.map((d) => ({ id: `world-${d.id}`, kind: 'world', x: d.x, y: d.y, opacity: d.opacity, label: d.name.toUpperCase() }));
  const planets = scene.sky.filter((object) => object.screen.visible && object.screen.x > -40 && object.screen.x < width + 40 && object.screen.y > -40 && object.screen.y < height + 40).map((object) => ({ id: object.id, kind: 'planet', ...object.screen }));

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: ir > 0 ? infraredFilter(ir) : nearInfraredFilter(nir) }}>
        <Moon textures={bodyTextures} body={body} seconds={compiled.startSec + local} quality={quality} cameraPosition={scene.basis.eye} lookAt={scene.lookAt} near={scene.near} far={scene.far} fovDeg={scene.fovDeg} sun={sun} ambient={ambientFor(ir)} viewOffset={scene.viewOffset} ahead={ahead} parent={parent} haze={scene.haze}>
          {episode.sky?.stars > 0 && <Stars seed={episode.slug} count={episode.sky.stars} cameraPosition={scene.basis.eye} near={scene.near} far={scene.far} />}
          {scene.flybys.map((f) => (
            <Asteroid key={f.id} id={f.id} sizeKm={f.flyby.sizeKm} position={f.position} kmToScene={1 / radius} seconds={compiled.startSec + local} shape={textures.files?.[f.flyby.model] ?? null} />
          ))}
        </Moon>
      </AbsoluteFill>
      {ir > 0 && <InfraredHud level={ir} width={width} height={height} localSeconds={local} language={language} />}
      {ir === 0 && nir > 0 && <InfraredHud level={nir} width={width} height={height} localSeconds={local} language={language} labelKey="hud.nirImagerOn" />}
      {planets.length + moonPoints.length + worldDots.length > 0 && <SkyPoints points={[...planets, ...moonPoints, ...worldDots]} width={width} height={height} />}
      <Targets targets={targets} width={width} height={height} localSeconds={local} />
      {scene.zooms.map((zoom) => (
        <ZoomScreen key={zoom.object} zoom={zoom} scene={scene} seconds={compiled.startSec + local} light={sunInCameraFrame(sun, scene.basis)} quality={quality} width={width} height={height} textures={textures} language={language} />
      ))}
      {lens && <TimeLens lens={lens} textures={textures} anisotropy={quality.anisotropy} width={width} height={height} frame={frame} language={language} />}
      {photo && <PhotoWindow photo={photo} file={textures.files?.[photo.asset] ?? null} width={width} height={height} />}
      <Gps rect={hudLayout(width, height, 4).gps} font={hudLayout(width, height, 4).font} state={state} radiusKm={radius} texture={bodyTextures.color} palette={bodyTextures.palette ?? body.palette} textures={gpsTextures} fromTextures={fromTextures} hop={hop} belt={belt} quality={quality} seconds={compiled.startSec + local} path={path} targets={targets} route={route} language={language} />
      <Hud
        chapter={chapter}
        chapterTitle={chapter.title}
        localSeconds={local}
        globalSeconds={compiled.startSec + local}
        width={width}
        height={height}
        language={language}
      />
    </AbsoluteFill>
  );
};
