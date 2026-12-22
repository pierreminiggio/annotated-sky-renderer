import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UI_LANGUAGES, catalogOf, t } from '../lib/i18n.js';
import { availableLanguages, DEFAULT_LANGUAGE } from '../lib/language.js';
import { formatCoords, hemisphere, routeFor, secondLine, side } from '../lib/gps.js';
import { formatDistance } from '../lib/hud.js';
import { FONT, FONT_PORTRAIT, badgeWidth, fitLabelFont, gpsLayout, hudLayout } from '../lib/layout.js';
import { MAX_KICKER, activePhoto } from '../lib/overlays.js';
import { CALL_TO_ACTION, WELCOME, buildMetadata, metadataDocument, resolveCallToAction } from '../lib/metadata.js';
import { episode } from './fixtures.js';

const en = catalogOf('en');
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
// Words that are the same in English and Spanish (REC, ZOOM, KM, N, S, E).
const SAME_IN_SPANISH = ['hud.rec', 'hud.zoom', 'hud.unitKm', 'compass.north', 'compass.south', 'compass.east'];

test('English and Spanish have a catalog, and English is the default', () => {
  assert.deepEqual(UI_LANGUAGES, ['en', 'es']);
  assert.equal(DEFAULT_LANGUAGE, 'en');
});

test('every language has exactly the keys of English, each a non-empty text with the same {placeholders}', () => {
  for (const language of UI_LANGUAGES) {
    const catalog = catalogOf(language);
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(en).sort(), `${language}: the keys`);

    for (const [key, text] of Object.entries(catalog)) {
      assert.equal(typeof text, 'string', `${language}.${key}`);
      assert.ok(text.trim() !== '', `${language}.${key} is empty`);
      assert.deepEqual(placeholders(text), placeholders(en[key]), `${language}.${key}: placeholders`);
    }
  }
});

test('Spanish is really translated: no text is left as the English one, except the few that are the same word', () => {
  const es = catalogOf('es');

  for (const key of Object.keys(en)) {
    if (!SAME_IN_SPANISH.includes(key)) {
      assert.notEqual(es[key], en[key], `es.${key} is still English`);
    }
  }
});

test('the name of the project is "Annotated Sky" in English and "Cielo Anotado" in Spanish, and nowhere in Spanish is it in English', () => {
  assert.equal(t('en', 'brand.name'), 'Annotated Sky');
  assert.equal(t('es', 'brand.name'), 'Cielo Anotado');

  for (const [key, text] of Object.entries(catalogOf('es'))) {
    assert.ok(!/annotated sky/i.test(text), `es.${key}`);
  }
});

test('t fills {placeholders}, and refuses an unknown language, key or missing value instead of showing a hole', () => {
  assert.equal(t('en', 'metadata.stop', { stop: 'the Moon' }), 'This stop: the Moon.');
  assert.equal(t('es', 'metadata.stop', { stop: 'la Luna' }), 'Esta parada: la Luna.');
  assert.throws(() => t('fr', 'hud.rec'), /fr/);
  assert.throws(() => t('en', 'hud.nope'), /hud\.nope/);
  assert.throws(() => t('en', 'metadata.stop'), /stop/);
});

test('every language an episode can be rendered in has a catalog', () => {
  for (const language of availableLanguages({ slug: 'x' })) {
    assert.ok(UI_LANGUAGES.includes(language), language);
  }
});

test('numbers and coordinates follow the language: English as before, Spanish with a comma and "O" for the west', () => {
  assert.equal(formatDistance(384400), '384,400');
  assert.equal(formatDistance(384400, 'es'), '384.400');
  assert.equal(formatDistance(1737.4, 'es'), '1.737');
  assert.equal(formatDistance(250.2, 'es'), '250');
  assert.equal(formatDistance(8.43, 'es'), '8,4');
  assert.equal(formatDistance(8.43, 'en'), '8.4');
  assert.equal(formatCoords(12.34, 45.06), '12.3° N 45.1° E');
  assert.equal(formatCoords(12.34, 45.06, 'es'), '12,3° N 45,1° E');
  assert.equal(formatCoords(-47, 300, 'es'), '47,0° S 60,0° O');
});

test('the second line of the GPS, the route and the photo kicker are translated; names that an episode gives are left alone', () => {
  assert.equal(side(20, 'es'), 'CARA VISIBLE');
  assert.equal(side(120, 'es'), 'CARA OCULTA');
  assert.equal(hemisphere(20, 'es'), 'NORTE');
  assert.equal(hemisphere(-20, 'es'), 'SUR');
  assert.equal(hemisphere(0.4, 'es'), 'ECUADOR');
  assert.equal(secondLine({ sides: true }, 120, 10, 'es'), 'CARA OCULTA');
  assert.equal(secondLine({ sides: false }, 120, -10, 'es'), 'SUR');

  const route = routeFor({}, 'es');
  assert.equal(route.from.name, 'TIERRA');
  assert.equal(route.to.name, 'LUNA');
  assert.equal(routeFor({}).from.name, 'EARTH');
  assert.equal(routeFor({ route: { from: { name: 'MOON' }, to: { name: 'MARS' }, distanceKm: 1 } }, 'es').to.name, 'MARS', 'an episode names its own stops');

  const chapter = { photos: [{ at: 0, asset: 'a', label: 'L' }, { at: 10, asset: 'a', label: 'L', kicker: 'ARCHIVE' }] };
  assert.equal(activePhoto(chapter, 1).kicker, 'PHOTO');
  assert.equal(activePhoto(chapter, 1, 'es').kicker, 'FOTO');
  assert.equal(activePhoto(chapter, 11, 'es').kicker, 'ARCHIVE');
});

test('the description is written in the language asked for, English by default', () => {
  const english = buildMetadata(episode());
  assert.ok(english.description.startsWith(`${WELCOME} This stop: the Test Moon.\n\n${CALL_TO_ACTION}`));
  assert.equal(buildMetadata(episode(), { language: 'en' }).description, english.description);

  const spanish = buildMetadata(episode(), { language: 'es' }).description;
  assert.match(spanish, /^Te damos la bienvenida a la misión de exploración de Cielo Anotado\./);
  assert.match(spanish, /Esta parada: the Test Moon\.\n\n¿A dónde deberíamos ir ahora\? ¡Cuéntanoslo en los comentarios!/);
  assert.match(spanish, /Capítulos\n0:00 Far away\n0:20 Closer\n0:40 Low orbit/, 'YouTube still finds the chapters');
  assert.match(spanish, /Fuentes de los datos\nhttps:\/\//);
  assert.match(spanish, /Créditos de imágenes y datos\nNASA SVS/);
  assert.match(spanish, /Proyecto independiente, sin relación con la NASA/);
  assert.ok(!/Annotated Sky|Welcome|Chapters|Sources of the facts/.test(spanish));
  assert.ok(spanish.endsWith('#moon #space'), 'the hashtags of the episode');
});

test('a custom call to action replaces the default one in any language, and the default is the language\'s own', () => {
  assert.equal(resolveCallToAction('', 'es'), t('es', 'metadata.callToAction'));
  assert.equal(resolveCallToAction('  Next stop, Mars  ', 'es'), 'Next stop, Mars');
  assert.ok(buildMetadata(episode(), { language: 'es', callToAction: 'Siguiente parada, Marte' }).description.includes('\n\nSiguiente parada, Marte\n\n'));
});

test('metadataDocument passes the language on, and a language without a catalog is refused', () => {
  assert.match(metadataDocument(episode(), { language: 'es' }).description, /Cielo Anotado/);
  assert.throws(() => buildMetadata(episode(), { language: 'fr' }), /fr/);
});

test('the translated labels fit where they are drawn, in landscape and in portrait', () => {
  const portrait = hudLayout(1080, 1920, 4);
  const landscape = hudLayout(1920, 1080, 4);

  for (const language of UI_LANGUAGES) {
    for (const key of ['hud.timeLens', 'hud.photo', 'hud.zoom']) {
      assert.ok(t(language, key).length <= MAX_KICKER, `${language}.${key} is longer than a kicker (${MAX_KICKER})`);
    }

    assert.ok(badgeWidth(portrait, language) <= portrait.badge.w, `${language}: the IR badge is ${Math.round(badgeWidth(portrait, language))}px in a ${portrait.badge.w}px box`);
    assert.ok(badgeWidth(landscape, language) <= landscape.badge.w / 2, `${language}: the IR badge in landscape`);

    for (const [layout, font] of [[landscape, FONT], [portrait, FONT_PORTRAIT]]) {
      const g = gpsLayout(layout.gps.w, font);
      const second = ['gps.nearSide', 'gps.farSide', 'gps.equator', 'gps.north', 'gps.south'].map((key) => t(language, key).length);
      assert.ok(Math.max(...second) <= 16, `${language}: the line under the coordinates fits their column (16 characters)`);

      const label = t(language, 'hud.distanceToDestination');
      const shortSide = 1080; // the video fills the short side of the screen (see FONT_PORTRAIT)
      assert.ok(fitLabelFont(g.inner, label, font.altitudeLabel) >= 0.022 * shortSide, `${language}: the distance label stays readable (2.2% of the short side)`);

      const altitude = `${formatDistance(384400, language)} ${t(language, 'hud.unitKm')}`;
      assert.ok(altitude.length * font.altitude * 0.602 <= g.inner, `${language}: the biggest altitude fits the panel`);
      assert.ok(t(language, 'hud.altitude').length <= t('en', 'hud.altitude').length, `${language}: the altitude label is no wider than the English one, which the layout was made for`);
      assert.ok(t(language, 'gps.asteroidBelt').length * Math.round(font.gps * 0.75) * 0.602 <= g.visual.w * 0.6, `${language}: the belt label leaves room on the map`);
    }
  }
});

test('the English label size of the GPS is what it was before the labels moved to the catalog', () => {
  const g = gpsLayout(hudLayout(1920, 1080, 4).gps.w);
  assert.equal(fitLabelFont(g.inner, 'DISTANCE TO DESTINATION', FONT.altitudeLabel), Math.min(FONT.altitudeLabel, Math.floor((g.inner / 'DISTANCE TO DESTINATION'.length - 1) / 0.602)));
  assert.equal(badgeWidth(hudLayout(1080, 1920, 4)), '● IR IMAGER ON'.length * (FONT_PORTRAIT.badge * 0.602 + 6));
});

// The point of the catalog: a text that is not episode text must not stay written in the code, or it would stay English in Spanish.
import fs from 'node:fs';
import path from 'node:path';

const sources = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name);

  if (entry.isDirectory()) {
    return file === path.join('lib', 'i18n') ? [] : sources(file);
  }

  return /\.(js|jsx|mjs)$/.test(entry.name) ? [file] : [];
});
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

test('no label of the catalog is written in the code any more (lib, remotion, scripts): it comes from lib/i18n', () => {
  const labels = Object.entries(en).filter(([key, text]) => text.length >= 4 && !key.startsWith('number.'));
  const files = ['lib', 'remotion', 'scripts'].flatMap(sources);

  assert.ok(files.length > 40);

  for (const file of files) {
    if (file === path.join('lib', 'episode.js')) {
      continue; // its messages are for the author of an episode, in English like the rest of the project's tooling
    }

    const code = withoutComments(fs.readFileSync(file, 'utf8'));

    for (const [key, text] of labels) {
      const word = new RegExp(`(?<![\\w$])${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`); // not EARTH_MOON_KM, not PHOTO_FRAME
      assert.ok(!word.test(code), `${file} writes "${text}" itself: use t(language, '${key}')`);
    }
  }
});

test('the render props carry the language to the picture, and every component that draws a label takes it', () => {
  const render = fs.readFileSync('scripts/_render.mjs', 'utf8');
  assert.equal(render.match(/quality: qualityFor\(qualityName\), language \}/g).length, 2, 'frames and stills');

  for (const file of ['Hud', 'Overlays', 'ZoomScreen', 'Gps', 'ChapterVideo']) {
    assert.match(fs.readFileSync(`remotion/${file}.jsx`, 'utf8'), /language = DEFAULT_LANGUAGE/, file);
  }

  assert.match(fs.readFileSync('remotion/Root.jsx', 'utf8'), /language: 'en'/);
});

test('the 938 nm imager badge has its text in every language and fits where the IR badge does', () => {
  const landscape = hudLayout(1920, 1080, 4);

  for (const language of UI_LANGUAGES) {
    assert.ok(catalogOf(language)['hud.nirImagerOn'], `${language}: hud.nirImagerOn`);
    assert.ok(badgeWidth(landscape, language, 'hud.nirImagerOn') <= landscape.badge.w / 2, `${language}: the 938 nm badge in landscape`);
  }
});
