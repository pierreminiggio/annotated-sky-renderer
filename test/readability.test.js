import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { contrastRatio, over } from '../lib/contrast.js';
import { FONT, PALETTE, gpsLayout, hudLayout, intersects } from '../lib/layout.js';
import { formatDistance } from '../lib/hud.js';

const moon = JSON.parse(fs.readFileSync('episodes/moon/episode.json', 'utf8'));
const { width, height } = moon.video;

test('contrast: white on black is 21, a colour on itself is 1', () => {
  assert.ok(Math.abs(contrastRatio('#ffffff', '#000000') - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio('#336699', '#336699') - 1) < 1e-9);
  assert.equal(over('#ffffff', '#000000', 0.5), '#808080');
});

test('every text colour reads on the brightest part of the Moon behind its dark panel (WCAG AA, 4.5:1)', () => {
  const backdrop = over(PALETTE.panel, PALETTE.brightestMoon, PALETTE.panelAlpha);

  for (const [name, colour] of Object.entries(PALETTE.text)) {
    const ratio = contrastRatio(colour, backdrop);
    assert.ok(ratio >= 4.5, `${name} (${colour}) has a contrast of only ${ratio.toFixed(2)}:1`);
  }
});

test('no text is too small for a phone: at least 2.2% of the picture height, and the big readouts bigger', () => {
  for (const [name, size] of Object.entries(FONT)) {
    assert.ok(size / height >= 0.022, `${name} is ${size}px (${((100 * size) / height).toFixed(1)}% of the height)`);
  }

  assert.ok(FONT.log >= 34 && FONT.altitude >= 56);
});

test('the HUD panels never overlap each other (log, GPS, REC, title)', () => {
  const l = hudLayout(width, height, 4);
  const panels = Object.entries({ rec: l.rec, title: l.title, log: l.log, gps: l.gps });

  for (let i = 0; i < panels.length; i++) {
    for (let j = i + 1; j < panels.length; j++) {
      assert.ok(!intersects(panels[i][1], panels[j][1]), `${panels[i][0]} overlaps ${panels[j][0]}`);
    }

    assert.ok(panels[i][1].x >= 0 && panels[i][1].y >= 0 && panels[i][1].x + panels[i][1].w <= width && panels[i][1].y + panels[i][1].h <= height, `${panels[i][0]} leaves the screen`);
  }
});

test('the longest log line fits in its panel', () => {
  const l = hudLayout(width, height, 4);
  const longest = Math.max(...moon.chapters.flatMap((c) => c.lines.map((line) => line.text.length + 2)));
  assert.ok(longest * FONT.log * 0.602 <= l.log.w - 2 * l.pad, 'a monospace line of the log is wider than the panel');
});

test('the time lens header sits between the IR badge and the lens, inside the screen', () => {
  const l = hudLayout(width, height, 4);
  assert.ok(l.lensHeader.y > 90 && l.lensHeader.y + l.lensHeader.h <= l.lens.y);
  assert.ok(!intersects(l.lens, l.log) && !intersects(l.lens, l.gps) && !intersects(l.lensHeader, l.title));
});

test('the altitude lives in the GPS panel now: no separate altitude panel, and the GPS sits in the bottom right corner', () => {
  const l = hudLayout(width, height, 4);
  assert.equal(l.altitude, undefined);
  assert.equal(l.gps.y + l.gps.h, height - l.textBottom + l.pad, 'the GPS ends where the altitude panel used to end');
  assert.equal(l.gps.x + l.gps.w, width - l.inset + l.pad, 'on the right, in line with the title');
});

test('the GPS content (title, route strip + map, two lines of text, altitude) fits in its panel without overlapping itself', () => {
  const l = hudLayout(width, height, 4);
  const g = gpsLayout(l.gps.w);
  assert.equal(l.gps.h, g.height, 'the panel is exactly as tall as its content');
  const blocks = Object.entries({ title: g.title, visual: g.visual, text: g.text, altitude: g.altitude });

  for (let i = 0; i < blocks.length; i++) {
    const [name, b] = blocks[i];
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= l.gps.w && b.y + b.h <= l.gps.h, `${name} leaves the GPS panel`);

    for (let j = i + 1; j < blocks.length; j++) {
      assert.ok(!intersects(b, blocks[j][1]), `${name} overlaps ${blocks[j][0]}`);
    }
  }

  assert.ok(g.map.y >= g.visual.y && g.map.y + g.map.h <= g.visual.y + g.visual.h, 'the Moon map is inside the visual area, under the strip');
  assert.ok(g.map.h >= 150, 'the Moon map stays big enough to read');
});

test('the biggest altitude of the episode, written large, fits the GPS panel', () => {
  const l = hudLayout(width, height, 4);
  const g = gpsLayout(l.gps.w);
  const altitudes = moon.chapters.flatMap((c) => [c.camera.from.altitudeKm, c.camera.to.altitudeKm]);
  const longest = Math.max(...altitudes.map((km) => `${formatDistance(km)} KM`.length));
  assert.ok(longest * (FONT.altitude * 0.602 + 2) <= g.altitude.w, 'a monospace altitude (with its 2px letter spacing) is wider than the panel');
});

test('the route line: covered part dark grey, remaining part light grey, both readable', () => {
  const { covered, remaining } = PALETTE.route;
  const darkest = over(PALETTE.panel, '#000000', PALETTE.panelAlpha); // the panel over empty space
  const brightest = over(PALETTE.panel, PALETTE.brightestMoon, PALETTE.panelAlpha); // the panel over the brightest Moon
  const grey = (hex) => hex.slice(1, 3) === hex.slice(3, 5) || Math.abs(parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16)) <= 24;
  assert.ok(grey(covered) && grey(remaining), 'both are greys');
  assert.ok(contrastRatio(covered, '#ffffff') > contrastRatio(remaining, '#ffffff'), 'the covered part is the darker one');
  assert.ok(contrastRatio(covered, remaining) >= 2.5, 'the two parts are easy to tell apart');
  assert.ok(contrastRatio(covered, darkest) >= 3 && contrastRatio(remaining, darkest) >= 3, 'both show on the dark panel over space');
  assert.ok(contrastRatio(remaining, brightest) >= 3, 'the remaining way shows on the panel over the brightest Moon (the covered part also has a black outline)');
});
