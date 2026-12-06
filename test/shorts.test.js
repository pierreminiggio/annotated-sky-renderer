import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { typingSeconds } from '../lib/hud.js';
import { isPortrait } from '../lib/layout.js';

const shorts = fs.readdirSync('episodes').map((slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'))).filter((e) => isPortrait(e.video.width, e.video.height));

test('there are Shorts to check', () => {
  assert.ok(shorts.length > 0);
});

test('every Short signs off like the long episodes: END OF TRANSMISSION, then ANNOTATED SKY', () => {
  for (const short of shorts) {
    const last = short.chapters.at(-1);
    const [transmission, brand] = last.lines.slice(-2);
    assert.deepEqual({ text: transmission?.text, kind: transmission?.kind }, { text: '> END OF TRANSMISSION', kind: 'status' }, `${short.slug}: the second to last line`);
    assert.deepEqual({ text: brand?.text, kind: brand?.kind }, { text: '> ANNOTATED SKY', kind: 'title' }, `${short.slug}: the last line`);
    assert.ok(brand.at > transmission.at + typingSeconds(transmission.text), `${short.slug}: the brand starts after the previous line is typed`);
  }
});

test('the sign-off has time to be read: the last line is typed at least 2 s before the end of the Short', () => {
  for (const short of shorts) {
    const last = short.chapters.at(-1);
    const brand = last.lines.at(-1);
    const hold = last.duration - (brand.at + typingSeconds(brand.text));
    assert.ok(hold >= 2, `${short.slug}: only ${hold.toFixed(2)}s left after the sign-off is typed`);
  }
});
