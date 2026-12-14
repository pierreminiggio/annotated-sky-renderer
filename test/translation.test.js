import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { availableLanguages } from '../lib/language.js';
import { t } from '../lib/i18n.js';
import { FONT, hudLayout, lensLabelColumns, logColumns } from '../lib/layout.js';
import { buildMetadata } from '../lib/metadata.js';
import { compile } from '../lib/timeline.js';
import { localize, numbersOf, validateTranslation } from '../lib/translation.js';

const load = (slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'));
const slugs = fs.readdirSync('episodes').filter((name) => fs.existsSync(`episodes/${name}/episode.json`));
const moon = load('moon');
const es = () => structuredClone(moon.translations.es);
const withTranslation = (change) => {
  const episode = structuredClone(moon);
  change(episode.translations.es, episode);

  return episode;
};
const errorsOf = (episode) => validateTranslation(episode, 'es').join('\n');
const run = (script, ...args) => spawnSync('node', [`scripts/${script}`, ...args], { encoding: 'utf8' });

test('the Moon episode is available in English and Spanish, every other one in English only (for now)', () => {
  assert.deepEqual(availableLanguages(moon), ['en', 'es']);

  for (const slug of slugs.filter((s) => s !== 'moon')) {
    assert.deepEqual(availableLanguages(load(slug)), ['en'], slug);
  }
});

test('numbers are compared as digits, whatever the separators: 1,737.4 is 1.737,4', () => {
  assert.deepEqual(numbersOf('> MEAN RADIUS: 1,737.4 KM'), ['17374']);
  assert.deepEqual(numbersOf('> RADIO MEDIO: 1.737,4 KM'), ['17374']);
  assert.deepEqual(numbersOf('> THE LAVA FLOWED 4.2 TO 1.2 BILLION YEARS AGO'), ['42', '12']);
  assert.deepEqual(numbersOf('> GRAVITY 1.62 M/S2'), ['162', '2']);
  assert.deepEqual(numbersOf('> NOTHING'), []);
});

test('localize gives the episode in English as it is, and in Spanish with every text translated and nothing else changed', () => {
  const english = localize(moon, 'en');
  assert.equal(english.title, 'Approaching the Moon');
  assert.equal(english.translations, undefined, 'the translations are not carried to the renderer');

  const spanish = localize(moon, 'es');
  assert.equal(spanish.title, 'Acercándonos a la Luna');
  assert.equal(spanish.translations, undefined);
  assert.equal(spanish.chapters[0].title, 'Dejando la Tierra');
  assert.equal(spanish.chapters[0].lines[1].text, '> OBJETIVO: LA LUNA');

  // the timings, kinds, sources, cameras and targets are the base episode's, untouched
  const bare = (episode) => {
    const copy = structuredClone(episode);
    delete copy.translations;
    delete copy.title;
    delete copy.description;
    delete copy.thumbnails;

    for (const asset of Object.values(copy.assets)) {
      delete asset.credit;
    }

    for (const chapter of copy.chapters) {
      delete chapter.title;
      chapter.lines.forEach((line) => delete line.text);
      (chapter.lens ?? []).forEach((lens) => delete lens.label);
    }

    return copy;
  };
  assert.deepEqual(bare(spanish), bare(moon));
  assert.deepEqual(compile(spanish).chapters.map((c) => c.frames), compile(moon).chapters.map((c) => c.frames));
  assert.equal(moon.title, 'Approaching the Moon', 'localize does not touch what it is given');
});

test('localize refuses a language the episode does not have', () => {
  assert.throws(() => localize(moon, 'fr'), /"moon".*"fr"/);
  assert.throws(() => localize(load('mars'), 'es'), /"mars".*"es"/);
});

test('the Moon episode, with its Spanish translation, is valid in both languages', () => {
  assert.deepEqual(validateEpisode(moon), { ok: true, errors: [] });
  assert.deepEqual(validateEpisode(localize(moon, 'es')), { ok: true, errors: [] });
  assert.deepEqual(validateTranslation(moon, 'es'), []);
});

test('a translation must cover the same chapters, lines, lens labels, credits and thumbnails as the episode', () => {
  assert.match(errorsOf(withTranslation((tr) => delete tr.title)), /title/);
  assert.match(errorsOf(withTranslation((tr) => delete tr.description.stop)), /description\.stop/);
  assert.match(errorsOf(withTranslation((tr) => delete tr.description.keywordsParagraph)), /keywordsParagraph/);
  assert.match(errorsOf(withTranslation((tr) => delete tr.chapters.size)), /chapter "size"/);
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters.ghost = { title: 'X', lines: [] }; })), /ghost/);
  assert.match(errorsOf(withTranslation((tr) => tr.chapters.size.lines.pop())), /size.*lines/);
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters.size.lines[0] = ''; })), /size.*lines\[0\]/);
  assert.match(errorsOf(withTranslation((tr) => tr.chapters['near-side'].lens.pop())), /near-side.*lens/);
  assert.match(errorsOf(withTranslation((tr) => delete tr.assets.color.credit)), /assets.*color/);
  assert.match(errorsOf(withTranslation((tr) => tr.thumbnails.pop())), /thumbnails/);
  assert.match(errorsOf(withTranslation((tr) => { tr.thumbnails[1] = { text: { lines: ['NO'] } }; })), /thumbnails\[1\]/, 'a thumbnail without text stays without text');
  assert.match(errorsOf(withTranslation((tr) => { tr.thumbnails[0] = null; })), /thumbnails\[0\]/);
});

test('a translation cannot carry what is not text, nor a typo of a key', () => {
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters.size.duration = 5; })), /size.*duration/);
  assert.match(errorsOf(withTranslation((tr) => { tr.chapter = {}; })), /"chapter"/);
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters.size.lines = ['> UNO', '> DOS', 42]; })), /size.*lines\[2\]/);
});

test('a translation never changes a number: a fact stays the fact its source gives', () => {
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters.size.lines[0] = '> RADIO MEDIO: 1.738,4 KM'; })), /size.*lines\[0\].*numbers/);
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters.size.lines[0] = '> RADIO MEDIO'; })), /size.*lines\[0\].*numbers/);
  assert.match(errorsOf(withTranslation((tr) => { tr.chapters['near-side'].lens[0] = 'HACE MUCHO'; })), /near-side.*lens\[0\].*numbers/);
  assert.equal(errorsOf(withTranslation((tr) => { tr.chapters.size.lines[0] = '> RADIO MEDIO: 1.737,4 KM'; })), '');
});

test('an episode with text that translations do not cover yet (a route, bodies, a map of the region) cannot be translated', () => {
  const mars = load('mars');
  mars.translations = { es: { title: 'Viaje a Marte' } };
  assert.match(validateTranslation(mars, 'es').join('\n'), /route/);
  assert.match(validateEpisode(mars).errors.join('\n'), /translations\.es/);
});

test('a translation of a language without texts for the HUD, or of English, is refused', () => {
  const french = structuredClone(moon);
  french.translations = { fr: es() };
  assert.match(validateEpisode(french).errors.join('\n'), /translations\.fr.*lib\/i18n/);

  const english = structuredClone(moon);
  english.translations = { en: es() };
  assert.match(validateEpisode(english).errors.join('\n'), /translations\.en/);
});

test('a mistake inside the Spanish episode is found by the validator of the episode, named as such', () => {
  const broken = structuredClone(moon);
  broken.translations.es.description.hashtags = ['#luna sin espacios'];
  const errors = validateEpisode(broken).errors.join('\n');
  assert.match(errors, /translations\.es/);
});

test('a hashtag may have accents and an ñ (#astronomía)', () => {
  const episode = structuredClone(moon);
  episode.description.hashtags = ['#astronomía', '#año'];
  assert.deepEqual(validateEpisode(episode), { ok: true, errors: [] });
  episode.description.hashtags = ['#with space'];
  assert.equal(validateEpisode(episode).ok, false);
});

test('every Spanish text fits where the English one does: the log, the chapter title, the lens label', () => {
  const spanish = localize(moon, 'es');
  const layout = hudLayout(spanish.video.width, spanish.video.height, 4);
  const titleColumns = Math.floor((layout.title.w - 2 * layout.pad) / (FONT.title * 0.602 + 3)); // letter spacing 3, upper case

  for (const chapter of spanish.chapters) {
    assert.ok(chapter.title.length <= titleColumns, `"${chapter.title}" is ${chapter.title.length} characters, the title panel holds ${titleColumns}`);

    for (const line of chapter.lines) {
      assert.ok(line.text.length + 2 <= logColumns(layout), `${chapter.id}: "${line.text}" is ${line.text.length} characters, the log holds ${logColumns(layout)}`);
    }

    for (const lens of chapter.lens ?? []) {
      assert.ok(lens.label.length <= lensLabelColumns(layout), `"${lens.label}" does not fit the lens header`);
    }
  }
});

test('the facts of the Spanish episode are the facts of the English one: same sources, same kinds, one for one', () => {
  const spanish = localize(moon, 'es');

  spanish.chapters.forEach((chapter, i) => {
    assert.deepEqual(chapter.lines.map((l) => [l.kind, l.source, l.at]), moon.chapters[i].lines.map((l) => [l.kind, l.source, l.at]), chapter.id);
  });
});

test('"billion" is "mil millones" in Spanish, never "billones" (a billón is a million million)', () => {
  const text = JSON.stringify(moon.translations.es);
  assert.ok(!/BILL[OÓ]N|billones|billón/i.test(text));
  assert.match(text, /MIL MILLONES/);
});

test('the Spanish episode ends with the same sign-off, in Spanish, under the name of the project in Spanish', () => {
  const last = (episode) => episode.chapters.at(-1).lines.slice(-2).map((l) => [l.text, l.kind]);
  assert.deepEqual(last(localize(moon, 'en')), [['> END OF TRANSMISSION', 'status'], [`> ${t('en', 'brand.name').toUpperCase()}`, 'title']]);
  assert.deepEqual(last(localize(moon, 'es')), [['> FIN DE LA TRANSMISIÓN', 'status'], ['> CIELO ANOTADO', 'title']]);
  assert.equal(t('es', 'brand.name').toUpperCase(), 'CIELO ANOTADO');
});

test('the Spanish thumbnails are valid, at most five words, and still hooks the video pays off', () => {
  const spanish = localize(moon, 'es');
  assert.equal(spanish.thumbnails.length, moon.thumbnails.length);
  assert.deepEqual(spanish.thumbnails.map((th) => th.text !== undefined), moon.thumbnails.map((th) => th.text !== undefined));
  assert.deepEqual(spanish.thumbnails.map((th) => [th.camera, th.shift, th.infrared]), moon.thumbnails.map((th) => [th.camera, th.shift, th.infrared]));
  assert.match(spanish.thumbnails[0].text.lines.join(' '), /CARA|OCULT|LADO/, 'it is still about the far side');
  assert.match(spanish.thumbnails[2].text.lines.join(' '), /\bIR\b/, '"INFRARROJO" is 10 letters: too many for the size rule at that place');
});

test('the description of the Spanish video is all Spanish: the frame, the episode and the credits', () => {
  const spanish = localize(moon, 'es');
  const data = buildMetadata(spanish, { language: 'es' });

  assert.equal(data.title, 'Acercándonos a la Luna');
  assert.match(data.description, /^Te damos la bienvenida a la misión de exploración de Cielo Anotado\. .* Esta parada: la Luna\./);
  assert.match(data.description, /Viaje a la Luna:/);
  assert.match(data.description, /Capítulos\n0:00 Dejando la Tierra\n0:30 Midiendo la Luna/);
  assert.match(data.description, /Créditos de imágenes y datos\nMapa de color de la Luna/);
  assert.ok(!/Moon colour map|Welcome|Chapters|Journey to the Moon/.test(data.description));
  assert.ok(data.tags.includes('cara oculta de la Luna'));
  assert.ok(data.description.trimEnd().endsWith('#luna #espacio #astronomía'));
  assert.ok(data.thumbnails.some((th) => th.text === 'VISTA EN IR'));
});

test('plan: the Moon plans in Spanish with the same segments as in English, and prints the Spanish description', () => {
  const english = run('plan.mjs', '--episode', 'moon', '--matrix');
  const spanish = run('plan.mjs', '--episode', 'moon', '--matrix', '--language', 'es');
  assert.equal(spanish.status, 0, spanish.stderr);
  assert.equal(spanish.stdout, english.stdout, 'the same frames: the timeline does not depend on the language');

  const plan = run('plan.mjs', '--episode', 'moon', '--language', 'es');
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /^Acercándonos a la Luna: /);
  assert.match(plan.stdout, /Esta parada: la Luna\./);
});

test('plan still fails for a language the episode does not have, Spanish included for the others', () => {
  assert.equal(run('plan.mjs', '--episode', 'moon', '--language', 'fr').status, 1);
  assert.equal(run('plan.mjs', '--episode', 'mars', '--matrix', '--language', 'es').status, 1);
  assert.equal(run('plan.mjs', '--episode', 'mars', '--matrix', '--language', 'en').status, 0);
});

test('metadata.mjs writes the Spanish metadata.json, with a Spanish call to action by default', () => {
  const out = fs.mkdtempSync(`${os.tmpdir()}/metadata-es-`);
  const ok = run('metadata.mjs', '--episode', 'moon', '--language', 'es', '--out', out);
  assert.equal(ok.status, 0, ok.stderr);
  const document = JSON.parse(fs.readFileSync(`${out}/metadata.json`, 'utf8'));
  assert.equal(document.title, 'Acercándonos a la Luna');
  assert.match(document.description, /¡Cuéntanoslo en los comentarios!/);

  assert.equal(run('metadata.mjs', '--episode', 'moon', '--language', 'fr', '--out', out).status, 1);
  assert.equal(run('metadata.mjs', '--episode', 'mars', '--language', 'es', '--out', out).status, 1);
});

test('every script that renders or describes an episode takes --language and works on the episode in that language', () => {
  for (const script of ['render-segment', 'stills', 'thumbnails', 'audio', 'assemble', 'metadata', 'plan']) {
    const text = fs.readFileSync(`scripts/${script}.mjs`, 'utf8');
    assert.match(text, /language/i, script);
  }

  for (const script of ['render-segment', 'stills', 'audio', 'assemble']) {
    assert.match(fs.readFileSync(`scripts/${script}.mjs`, 'utf8'), /loadLocalizedEpisode/, script);
  }
});

test('render-segment, stills and assemble refuse a language the episode does not have, before doing anything', () => {
  for (const [script, extra] of [['render-segment', ['--segment', '0', '--procedural']], ['stills', ['--procedural']], ['assemble', []]]) {
    const result = run(`${script}.mjs`, '--episode', 'moon', '--language', 'fr', ...extra);
    assert.equal(result.status, 1, script);
    assert.match(result.stderr, /not available in "fr"/, script);
  }
});

test('the workflows give the language to every job that renders, describes or assembles an episode (through the environment)', () => {
  const render = fs.readFileSync('.github/workflows/render.yml', 'utf8');

  for (const script of ['plan', 'render-segment', 'thumbnails', 'audio', 'assemble']) {
    for (const [line] of render.matchAll(new RegExp(`node scripts/${script}\\.mjs[^\\n]*`, 'g'))) {
      assert.match(line, /--language "\$EPISODE_LANGUAGE"/, `render.yml: ${line}`);
    }
  }

  assert.equal((render.match(/EPISODE_LANGUAGE: \$\{\{ inputs\.language \}\}/g) ?? []).length, 4, 'plan, segment, thumbnails, assemble');

  for (const file of ['metadata.yml', 'preview.yml']) {
    const text = fs.readFileSync(`.github/workflows/${file}`, 'utf8');
    assert.match(text, /^ {6}language:\n(?: {8}.+\n)*? {8}default: en\b/m, `${file}: a language input, en by default`);
    assert.match(text, /EPISODE_LANGUAGE: \$\{\{ inputs\.language \}\}/, file);
    assert.match(text, /--language "\$EPISODE_LANGUAGE"/, file);
  }
});
