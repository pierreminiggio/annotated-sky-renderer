import React from 'react';
import { Composition } from 'remotion';
import { ChapterVideo } from './ChapterVideo.jsx';
import { Thumbnail } from './Thumbnail.jsx';
import { compile } from '../lib/timeline.js';
import { qualityFor } from '../lib/quality.js';

// Props: { episode, chapterIndex, textures: { color: string|null, bump: string|null }, quality, language } (language: the labels of lib/i18n/, en by default).
// The composition is as long as the chapter it renders; the chapter's own clock starts at 0.
export const Root = () => (
  <>
    <Composition
      id="Chapter"
      component={ChapterVideo}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={30}
      defaultProps={{ episode: null, chapterIndex: 0, textures: { color: null, bump: null }, quality: qualityFor(), language: 'en' }}
      calculateMetadata={({ props }) => {
        const { episode, chapterIndex } = props;
        const timeline = compile(episode);

        return {
          durationInFrames: timeline.chapters[chapterIndex].frames,
          fps: timeline.fps,
          width: episode.video.width,
          height: episode.video.height,
        };
      }}
    />
    {/* A YouTube thumbnail (one frame): props { episode, thumbnailIndex, textures, quality }; see lib/thumbnails.js. */}
    <Composition
      id="Thumbnail"
      component={Thumbnail}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={1}
      defaultProps={{ episode: null, thumbnailIndex: 0, textures: { color: null, bump: null }, quality: qualityFor() }}
      calculateMetadata={({ props }) => ({ width: props.episode.video.width, height: props.episode.video.height })}
    />
  </>
);
