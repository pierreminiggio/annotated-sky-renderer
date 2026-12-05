import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { FONT, FONT_PORTRAIT, PORTRAIT_FONT_SCALE, SHORTS_SAFE, badgeWidth, fontFor, gpsLayout, hudLayout, intersects, isPortrait, lensLabelColumns, logColumns } from '../lib/layout.js';
import { ROUTE_ABOVE_KM, formatCoords } from '../lib/gps.js';
import { formatDistance } from '../lib/hud.js';

// The Shorts format: 1080x1920. The long episodes stay 1920x1080 (their layout is pinned by readability.test.js).
const W = 1080;
const H = 1920;
const inside = (r, box) => r.x >= box.x && r.y >= box.y && r.x + r.w <= box.x + box.w && r.y + r.h <= box.y + box.h;
const safeBox = { x: SHORTS_SAFE.side, y: SHORTS_SAFE.top, w: W - 2 * SHORTS_SAFE.side, h: H - SHORTS_SAFE.top - SHORTS_SAFE.bottom };

test('portrait means taller than wide, and only then the portrait fonts are used', () => {
  assert.ok(isPortrait(1080, 1920) && !isPortrait(1920, 1080) && !isPortrait(1080, 1080));
  assert.equal(fontFor(1920, 1080), FONT);
  assert.equal(fontFor(1080, 1920), FONT_PORTRAIT);
});

test('portrait text is 25% bigger than landscape text (the video fills the short side of the phone)', () => {
  for (const [name, size] of Object.entries(FONT)) {
    assert.equal(FONT_PORTRAIT[name], Math.round(size * PORTRAIT_FONT_SCALE), name);
    assert.ok(FONT_PORTRAIT[name] / FONT[name] >= 1.2, `${name} is not bigger enough in portrait`);
    assert.ok(FONT_PORTRAIT[name] / W >= 0.022, `${name} is ${FONT_PORTRAIT[name]}px, under 2.2% of the width`);
  }
});

test('the layout says where the camera looks: the middle of the picture in landscape, of the safe box in portrait', () => {
  assert.deepEqual(hudLayout(1920, 1080, 4).center, { x: 960, y: 540 });
  const l = hudLayout(W, H, 4);
  assert.equal(l.center.x, W / 2);
  assert.equal(l.center.y, Math.round(l.safe.y + l.safe.h / 2));
});

test('the landscape layout is unchanged: brackets at the 3.5% margin, 90 px long, landscape fonts', () => {
  const l = hudLayout(1920, 1080, 4);
  assert.equal(l.font, FONT);
  assert.equal(l.bracket, 90);
  assert.deepEqual(l.frame, { x: l.m, y: l.m, w: 1920 - 2 * l.m, h: 1080 - 2 * l.m });
  assert.deepEqual(l.rec, { x: 173, y: 65, w: 330, h: 70 });
  assert.deepEqual(l.gps, { x: 1363, y: 739, w: 384, h: 268 });
  assert.deepEqual(l.lens, { x: 744, y: 216, w: 432, h: 432 });
  assert.equal(l.lensHeader.y - l.lens.y, -80, 'the lens header stays 80 px above the lens');
  assert.deepEqual(l.badge, { x: 0, y: 46, w: 1920, align: 'center', lineHeight: null });
});

test('every portrait panel stays inside the Shorts safe box, for 1 to 4 lines of log', () => {
  for (let lines = 1; lines <= 4; lines++) {
    const l = hudLayout(W, H, lines);
    assert.deepEqual(l.safe, safeBox);

    for (const name of ['rec', 'title', 'log', 'gps', 'lens', 'lensHeader', 'badge']) {
      assert.ok(inside(l[name], safeBox), `${name} leaves the safe box with ${lines} log lines`);
    }
  }
});

test('the portrait HUD is centred: the same margin on the left and on the right, for the box, the brackets, the lens and the panels that span the width', () => {
  const l = hudLayout(W, H, 4);
  assert.equal(l.safe.x, W - (l.safe.x + l.safe.w), 'the safe box');
  assert.equal(l.frame.x, W - (l.frame.x + l.frame.w), 'the corner brackets');
  assert.equal(l.lens.x, W - (l.lens.x + l.lens.w), 'the time lens');
  assert.equal(l.lensHeader.x, W - (l.lensHeader.x + l.lensHeader.w), 'the lens header');
  assert.equal(l.log.x, W - (l.log.x + l.log.w), 'the log');
  assert.equal(l.title.x, W - (l.title.x + l.title.w), 'the title row');
  assert.equal(l.rec.x, l.safe.x, 'REC on the left edge of the box');
  assert.equal(l.gps.x + l.gps.w, l.safe.x + l.safe.w, 'the GPS on its right edge');
});

test('the portrait panels never overlap each other (REC, title, log, GPS), whatever the log length', () => {
  for (let lines = 1; lines <= 4; lines++) {
    const l = hudLayout(W, H, lines);
    const panels = Object.entries({ rec: l.rec, title: l.title, log: l.log, gps: l.gps });

    for (let i = 0; i < panels.length; i++) {
      for (let j = i + 1; j < panels.length; j++) {
        assert.ok(!intersects(panels[i][1], panels[j][1]), `${panels[i][0]} overlaps ${panels[j][0]} with ${lines} lines`);
      }
    }
  }
});

test('the log grows upwards from the bottom of the safe box and the GPS and lens never move while it types', () => {
  const four = hudLayout(W, H, 4);

  for (let lines = 1; lines <= 4; lines++) {
    const l = hudLayout(W, H, lines);
    assert.equal(l.log.y + l.log.h, four.log.y + four.log.h, 'the bottom of the log is fixed');
    assert.deepEqual(l.gps, four.gps);
    assert.deepEqual(l.lens, four.lens);
    assert.equal(l.log.h, lines * l.lineH + 2 * l.pad);
  }
});

test('the time lens sits between the title and the GPS, with its header above it, clear of the log', () => {
  const l = hudLayout(W, H, 4);
  assert.ok(l.lensHeader.y >= l.title.y + l.title.h, 'the header starts under the title');
  assert.ok(l.lensHeader.y + l.lensHeader.h <= l.lens.y, 'the header ends where the lens starts');
  assert.ok(l.lens.x + l.lens.w / 2 === W / 2, 'centred horizontally');
  assert.ok(!intersects(l.lens, l.gps) && !intersects(l.lens, l.log) && !intersects(l.lensHeader, l.title));
});

test('the corner brackets frame the safe box without covering a panel', () => {
  const l = hudLayout(W, H, 4);
  assert.equal(l.bracket, 60);
  assert.ok(l.frame.x < l.safe.x && l.frame.y < l.safe.y && l.frame.x + l.frame.w > l.safe.x + l.safe.w && l.frame.y + l.frame.h > l.safe.y + l.safe.h);
  assert.ok(l.frame.x >= 0 && l.frame.y >= 0 && l.frame.x + l.frame.w <= W && l.frame.y + l.frame.h <= H, 'inside the picture');
});

test('the typed log holds at least 31 monospace columns, the "> " prefix included (so a Short line is 29 characters or fewer)', () => {
  const l = hudLayout(W, H, 4);
  assert.ok(logColumns(l) >= 31, `${logColumns(l)} columns`);
  assert.ok(logColumns(hudLayout(1920, 1080, 4)) >= 55);
});

test('the portrait GPS is as tall as its content, and the widest coordinates and altitude fit on their line', () => {
  const l = hudLayout(W, H, 4);
  const g = gpsLayout(l.gps.w, FONT_PORTRAIT);
  assert.equal(l.gps.h, g.height);
  assert.ok(g.visual.h >= 150, 'the map stays big enough to read');
  assert.ok(formatCoords(-89.9, -179.9).length * FONT_PORTRAIT.gps * 0.602 <= g.coords.w, 'the coordinates fit their column');
  assert.ok(`${formatDistance(ROUTE_ABOVE_KM)} KM`.length * FONT_PORTRAIT.altitude * 0.602 <= g.altitude.w, 'the altitude fits its column');
  assert.ok(g.altitude.x - (g.coords.x + g.coords.w) >= 6, 'a gap between the two');
});

test('the IR badge sits on the REC row, right aligned, clear of REC and of the title, and its text fits', () => {
  const l = hudLayout(W, H, 4);
  assert.equal(l.badge.y, l.rec.y);
  assert.equal(l.badge.align, 'right');
  assert.equal(l.badge.x + l.badge.w, l.safe.x + l.safe.w, 'it ends on the right edge of the safe box');
  assert.ok(!intersects(l.badge, l.rec) && !intersects(l.badge, l.title) && !intersects(l.badge, l.lensHeader));
  assert.ok(badgeWidth(l) <= l.badge.w, `the badge text is ${Math.round(badgeWidth(l))}px in a ${l.badge.w}px box`);
});

test('the time lens header holds its two lines, and sits clear of the title and of the lens corner marks', () => {
  const l = hudLayout(W, H, 4);
  assert.ok(l.lensHeader.h >= 12 + FONT_PORTRAIT.lensKicker * 1.2 + FONT_PORTRAIT.lensLabel * 1.2, 'room for the kicker and the label');
  assert.ok(l.lensHeader.y - (l.title.y + l.title.h) >= 16, 'at least 16 px under the title, so the two do not read as one block');
  assert.ok(l.lens.y - (l.lensHeader.y + l.lensHeader.h) >= 8, 'the lens corner marks stick out by 8 px');
});

test('a lens label of 30 characters fits the portrait header; every label of the long episodes fits the landscape one', () => {
  assert.ok(lensLabelColumns(hudLayout(W, H, 4)) >= 30, `${lensLabelColumns(hudLayout(W, H, 4))} columns`);
  const labels = fs.readdirSync('episodes').flatMap((slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8')).chapters.flatMap((c) => (c.lens ?? []).map((lens) => lens.label)));
  assert.ok(labels.length > 0);

  for (const label of labels) {
    assert.ok(label.length <= lensLabelColumns(hudLayout(1920, 1080, 4)), `${label} is too long for the landscape header`);
  }
});

test('every line and every lens label of a portrait episode (a Short) fits the portrait HUD', () => {
  const shorts = fs.readdirSync('episodes').map((slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'))).filter((e) => isPortrait(e.video.width, e.video.height));
  assert.ok(shorts.length > 0, 'there is a Short');

  for (const short of shorts) {
    const layout = hudLayout(short.video.width, short.video.height, 4);

    for (const chapter of short.chapters) {
      for (const line of chapter.lines) {
        assert.ok(line.text.length + 2 <= logColumns(layout), `${short.slug}/${chapter.id}: "${line.text}" is ${line.text.length} characters, at most ${logColumns(layout) - 2}`);
      }

      for (const lens of [...(chapter.lens ?? []), ...(chapter.photos ?? [])]) { // the photo window has the header of the lens
        assert.ok(lens.label.length <= lensLabelColumns(layout), `${short.slug}/${chapter.id}: the lens label "${lens.label}" is longer than ${lensLabelColumns(layout)} characters`);
      }
    }
  }
});
