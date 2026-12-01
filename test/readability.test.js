import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { contrastRatio, over } from '../lib/contrast.js';
import { FONT, PALETTE, hudLayout, intersects } from '../lib/layout.js';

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

test('the HUD panels never overlap each other (log, GPS, altitude, REC, title)', () => {
  const l = hudLayout(width, height, 4);
  const panels = Object.entries({ rec: l.rec, title: l.title, log: l.log, gps: l.gps, altitude: l.altitude });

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

test('the GPS content (title, map, two lines of text) fits in its panel', () => {
  const l = hudLayout(width, height, 4);
  const inner = l.gps.w - 28;
  const content = 46 + Math.round(inner / 2) + 8 + Math.ceil(2 * FONT.gps * 1.25) + 8;
  assert.ok(content <= l.gps.h, `needs ${content}px, has ${l.gps.h}px`);
});
