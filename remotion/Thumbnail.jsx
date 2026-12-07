import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Moon } from './Moon.jsx';
import { texturesOf } from '../lib/bodies.js';
import { infraredFilter } from '../lib/overlays.js';
import { PALETTE } from '../lib/layout.js';
import { STYLE, strokeWidth, thumbnailPlan, thumbnailScene } from '../lib/thumbnails.js';

const font = `"${STYLE.font.replace(' Bold', '')}", "DejaVu Sans", "Liberation Sans", sans-serif`;
const { primary } = PALETTE.text;

const Bracket = ({ style }) => <div style={{ position: 'absolute', width: 90, height: 90, border: `4px solid ${primary}`, ...style }} />;

/**
 * A YouTube thumbnail: the body (the one it names, a world of a journey included) with the HUD off (it is a poster, not a frame of the video), the four corner brackets of the
 * cockpit as the signature, and a short hook. Props: { episode, thumbnailIndex, textures, quality }. One frame.
 */
export const Thumbnail = ({ episode, thumbnailIndex, textures, quality }) => {
  const { thumb } = thumbnailPlan(episode)[thumbnailIndex];
  const scene = thumbnailScene(episode, thumb);
  const { text } = scene;
  const m = Math.round(scene.width * 0.035);
  const side = thumb.text?.side ?? 'right';

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: infraredFilter(scene.ir) }}>
        <Moon textures={texturesOf(textures, scene.body.id)} body={scene.body} quality={quality} cameraPosition={scene.basis.eye} lookAt={scene.lookAt} near={scene.near} far={scene.far} fovDeg={scene.fovDeg} sun={scene.sun} ambient={scene.ambient} viewOffset={scene.viewOffset} />
      </AbsoluteFill>

      {text && (
        /* a dark veil behind the text, strongest at the edge of the picture and fading towards the Moon */
        <div style={{ position: 'absolute', top: 0, bottom: 0, [side]: 0, width: Math.round(scene.width * 0.6), background: `linear-gradient(to ${side === 'right' ? 'left' : 'right'}, rgba(0,0,0,${STYLE.scrimAlpha}), rgba(0,0,0,0))` }} />
      )}

      <Bracket style={{ left: m, top: m, borderRight: 0, borderBottom: 0 }} />
      <Bracket style={{ right: m, top: m, borderLeft: 0, borderBottom: 0 }} />
      <Bracket style={{ left: m, bottom: m, borderRight: 0, borderTop: 0 }} />
      <Bracket style={{ right: m, bottom: m, borderLeft: 0, borderTop: 0 }} />

      {text && (
        <>
          <div style={{ position: 'absolute', left: text.rect.x, top: text.rect.y, width: text.rect.w, fontFamily: font, fontWeight: 700, fontSize: text.font, lineHeight: `${text.lineHeightPx}px`, color: STYLE.text, letterSpacing: 0, whiteSpace: 'pre', WebkitTextStroke: `${strokeWidth(text.font) * 2}px ${STYLE.outline}`, paintOrder: 'stroke fill', textShadow: '0 4px 18px rgba(0,0,0,0.8)' }}>
            {thumb.text.lines.join('\n')}
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};
