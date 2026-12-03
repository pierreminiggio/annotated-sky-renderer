import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { contrastRatio, over } from '../lib/contrast.js';
import { FONT, PALETTE, gpsLayout, hudLayout, intersects } from '../lib/layout.js';
import { ROUTE_ABOVE_KM, formatCoords, routeStripLayout } from '../lib/gps.js';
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

  assert.ok(FONT.log >= 34, 'the typed log stays the big text; the altitude is small on purpose, to share the GPS');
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
  const episodes = fs.readdirSync('episodes').map((slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8')));
  const longest = Math.max(...episodes.flatMap((e) => e.chapters.flatMap((c) => c.lines.map((line) => line.text.length + 2))));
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

test('the GPS is compact: one map-sized visual area with the icon in its corner, one row of text', () => {
  const l = hudLayout(width, height, 4);
  const g = gpsLayout(l.gps.w);
  assert.equal(l.gps.h, g.height, 'the panel is exactly as tall as its content');
  assert.ok(g.height <= 275, `${g.height}px tall: it used to be 457, then 296`);
  const blocks = Object.entries({ visual: g.visual, coords: g.coords, altitude: g.altitude });

  for (let i = 0; i < blocks.length; i++) {
    const [name, b] = blocks[i];
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= l.gps.w && b.y + b.h <= l.gps.h, `${name} leaves the GPS panel`);

    for (let j = i + 1; j < blocks.length; j++) {
      assert.ok(!intersects(b, blocks[j][1]), `${name} overlaps ${blocks[j][0]}`);
    }
  }

  assert.ok(g.visual.h >= 150, 'the Moon map stays big enough to read');
  assert.equal(g.coords.y, g.altitude.y, 'altitude and coordinates are on the same line');
  assert.equal(g.coords.h, g.altitude.h);
  assert.ok(g.icon.x >= g.visual.x && g.icon.y >= g.visual.y && g.icon.x + g.icon.w <= g.visual.x + g.visual.w && g.icon.y + g.icon.h <= g.visual.y + g.visual.h, 'the icon is inside the visual area');
  assert.ok(g.icon.x - g.visual.x <= 8 && g.icon.y - g.visual.y <= 8, 'in its top left corner, taking no row of its own');
  assert.equal(g.visual.y, g.pad, 'nothing above the visual area');
});

test('the corner icon never sits on the Earth, its caption or the ship at the start of the route', () => {
  const l = hudLayout(width, height, 4);
  const g = gpsLayout(l.gps.w);
  const icon = { x: g.icon.x - g.visual.x, y: g.icon.y - g.visual.y, w: g.icon.w, h: g.icon.h };
  const s = routeStripLayout(g.visual.w, g.visual.h, 0);
  const box = (c, r) => ({ x: c.x - r, y: c.y - r, w: 2 * r, h: 2 * r });
  assert.ok(!intersects(icon, box(s.earth, s.earth.r)), 'on the Earth');
  assert.ok(!intersects(icon, box(s.ship, s.ship.size)), 'on the ship');
  assert.ok(!intersects(icon, { x: 4, y: s.earth.y + s.earth.r + 2, w: 5 * FONT.gps * 0.602, h: FONT.gps * 1.25 }), 'on the EARTH caption');
});

test('the widest coordinates and the biggest altitude of the Moon map fit side by side on their line', () => {
  const l = hudLayout(width, height, 4);
  const g = gpsLayout(l.gps.w);
  const char = FONT.gps * 0.602; // monospace
  const widest = formatCoords(-89.9, -179.9);
  assert.ok(widest.length * char <= g.coords.w, `"${widest}" is wider than its column`);
  const altitude = `${formatDistance(ROUTE_ABOVE_KM)} KM`; // the Moon map is shown below this altitude
  assert.ok(altitude.length * FONT.altitude * 0.602 <= g.altitude.w, `"${altitude}" is wider than its column`);
  assert.ok(g.altitude.x - (g.coords.x + g.coords.w) >= 6, 'a gap between the two');
  assert.ok(FONT.altitude < 56 && FONT.altitude >= 24, 'smaller than before, still readable');
});

test('the biggest altitude of the episode fits the GPS panel when written alone (route view)', () => {
  const l = hudLayout(width, height, 4);
  const g = gpsLayout(l.gps.w);
  const altitudes = moon.chapters.flatMap((c) => [c.camera.from.altitudeKm, c.camera.to.altitudeKm]);
  const longest = Math.max(...altitudes.map((km) => `${formatDistance(km)} KM`.length));
  assert.ok(longest * FONT.altitude * 0.602 <= g.inner, 'the altitude is wider than the panel');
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
