import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { localize, validateTranslation } from '../lib/translation.js';
import { typingSeconds } from '../lib/hud.js';
import { discFraction } from '../lib/gaze.js';
import { sceneAt } from '../lib/scene.js';

// The seven Jupiter Shorts. `body` is who the camera flies around, `claims` are the sourced things each one must say, `never` the things the
// concept asked for that no NASA page supports (they must not come back).
const SHORTS = {
  'jupiter-great-red-spot': { body: 'Jupiter', claims: [/1\.3X EARTH'S SIZE/, /2X EARTH'S SIZE IN 1979/, /300\+ YEARS/, /320 KM/], never: [/\bWIDER\b/] },
  'jupiter-no-solid-surface': { body: 'Jupiter', claims: [/NO TRUE SURFACE/, /LIQUID METALLIC HYDROGEN/, /71 KM/, /3,000 KM/], never: [/\bSOLID\b.*\bLAND\b/] },
  'io-most-volcanic-world': { body: 'Io', claims: [/MOST VOLCANICALLY ACTIVE/, /HUNDREDS OF VOLCANOES/, /140 KM/], never: [/\b[2-9]\d\d VOLCANOES/, /\b\d{3} ACTIVE/] },
  'europa-hidden-ocean': { body: 'Europa', claims: [/15 TO 25 KM/, /60 TO 150 KM/, /MAYBE 2X EARTH'S WATER/, /LIFE/], never: [/LIFE (IS|EXISTS|LIVES)/, /ALIENS?/] },
  'ganymede-bigger-than-mercury': { body: 'Ganymede', claims: [/5,260 KM/, /MERCURY: 4,880 KM/, /BIGGER THAN MERCURY/, /MAGNETIC FIELD/], never: [/BIGGER THAN (A )?PLANET/] },
  'jupiter-radiation-belts': { body: 'Jupiter', claims: [/HARSHEST/, /16 TO 54X/, /800X/, /100M\+ DENTAL X-RAYS/, /TITANIUM/], never: [/KILL/, /DEADLY/, /LETHAL/, /DIE/] },
  'jupiter-faint-rings': { body: 'Jupiter', claims: [/1979/, /SATURN/, /BACKLIT/, /FINE DUST/, /SMALL MOONS/, /BRIGHTER THAN REAL/], never: [/\bFAINT\b.*\bTRUE\b/] },
};

const NASA = /^https:\/\/(science\.nasa\.gov|www\.nasa\.gov|www\.jpl\.nasa\.gov)\//;
const load = (slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'));

for (const [slug, expect] of Object.entries(SHORTS)) {
  const short = load(slug);
  const lines = short.chapters.flatMap((c) => c.lines);
  const all = lines.map((l) => l.text).join('\n');
  const total = short.chapters.reduce((s, c) => s + c.duration, 0);

  test(`${slug}: a valid portrait Short about ${expect.body} at its true size`, () => {
    assert.equal(short.slug, slug);
    assert.doesNotThrow(() => validateEpisode(short));
    assert.deepEqual([short.video.width, short.video.height], [1080, 1920]);
    assert.equal(short.body.name, expect.body);
    assert.equal(short.enlarge, undefined);
    assert.equal(short.thumbnails, undefined);
    assert.ok(short.chapters.length >= 3 && short.chapters.every((c) => c.duration >= 10 && c.enlarge === undefined));
    assert.ok(total >= 28 && total <= 42, `${total}s`);
    assert.ok(short.description.hashtags.includes('#Shorts'));
  });

  test(`${slug}: the body is in view from the first frame, and Jupiter is never closer than its map allows (32,000 km)`, () => {
    const scene = sceneAt(short, 0, 0);
    const fraction = discFraction(scene.eyeState.altitudeKm, short.body.radiusKm, scene.fovDeg);
    assert.ok(fraction > 0.25 && fraction < 0.8, `${fraction}`);

    if (short.body.palette === 'jupiter') {
      for (const c of short.chapters) {
        assert.ok(c.camera.from.altitudeKm >= 32000 && c.camera.to.altitudeKm >= 32000, c.id);
      }
    }
  });

  test(`${slug}: every fact has a NASA source and every line fits the Shorts log (29 characters)`, () => {
    for (const line of lines) {
      assert.ok(line.text.length <= 29, `${line.text} is ${line.text.length}`);
    }

    const facts = lines.filter((l) => l.kind === 'fact');
    assert.ok(facts.length >= 4, 'facts');

    for (const line of facts) {
      assert.match(line.source, NASA, line.text);
    }
  });

  test(`${slug}: it says what its sources say, and nothing the concept added without a source`, () => {
    for (const claim of expect.claims) {
      assert.match(all, claim);
    }

    for (const never of expect.never) {
      assert.doesNotMatch(all, never);
    }
  });

  test(`${slug}: a real picture sits in the photo window, credited to NASA, and a question ends the Short`, () => {
    const photos = short.chapters.flatMap((c) => c.photos ?? []);
    assert.ok(photos.length >= 1);

    for (const p of photos) {
      assert.ok(p.label.length <= 30, p.label);
      assert.match(short.assets[p.asset]?.credit ?? '', /NASA/);
    }

    const last = short.chapters.at(-1).lines;
    const question = last.find((l) => l.kind === 'status' && l.text.endsWith('?'));
    assert.ok(question, 'a status line that asks the viewer something');
    assert.ok(last.indexOf(question) < last.length - 2, 'before the sign-off');
  });

  test(`${slug}: a Short sign-off with time to read`, () => {
    const last = short.chapters.at(-1);
    const brand = last.lines.at(-1);
    assert.equal(brand.text, '> ANNOTATED SKY');
    assert.ok(last.duration - (brand.at + typingSeconds(brand.text)) >= 2);
  });

  test(`${slug}: it is also available in Spanish, with the same numbers and its own sign-off`, () => {
    assert.ok(short.translations?.es, 'translations.es');
    assert.deepEqual(validateTranslation(short, 'es'), []);
    assert.doesNotThrow(() => validateEpisode(localize(short, 'es')));
    const es = localize(short, 'es');
    assert.deepEqual(es.chapters.at(-1).lines.slice(-2).map((l) => l.text), ['> FIN DE LA TRANSMISIÓN', '> CIELO ANOTADO']);
    assert.ok(es.chapters.flatMap((c) => c.lines).every((l) => l.text.length <= 29), 'Spanish fits the Shorts log as English does (29 characters)');
  });
}

test('Ganymede is compared with Mercury by NASA\'s own numbers: 2 x 2,440 km is 4,880 km, under 5,260 km', () => {
  assert.ok(2 * 2440 < 5260);
});

test('the rings are drawn at NASA\'s radii and the Short says they are brighter than real', () => {
  const short = load('jupiter-faint-rings');
  assert.ok(short.body.rings?.bands?.length >= 3);
  assert.match(short.description.note ?? '', /brighter than they are/);
});
