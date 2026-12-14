import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { DEFAULT_LANGUAGE, availableLanguages, checkLanguage, resolveLanguage } from '../lib/language.js';

const slugs = fs.readdirSync('episodes').filter((name) => fs.existsSync(`episodes/${name}/episode.json`));
const load = (slug) => JSON.parse(fs.readFileSync(`episodes/${slug}/episode.json`, 'utf8'));
const plan = (...args) => spawnSync('node', ['scripts/plan.mjs', ...args], { encoding: 'utf8' });

test('the default language is English', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
});

test('no language (absent, empty or blank) means English', () => {
  for (const input of [undefined, null, '', '   ']) {
    assert.deepEqual(resolveLanguage(input), { ok: true, language: 'en' }, JSON.stringify(input));
  }
});

test('"en" is accepted as it is', () => {
  assert.deepEqual(resolveLanguage('en'), { ok: true, language: 'en' });
});

test('a code that is not a plain lowercase language code is refused, not guessed at', () => {
  for (const input of ['EN', 'English', 'e', 'fr_FR', 'en;rm', '../fr', 'en us', 'en-us', true, 42, {}]) {
    const result = resolveLanguage(input);
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.match(result.error, /language/i);
  }
});

test('a well formed code is resolved as it is (whether we have it is another question)', () => {
  for (const input of ['fr', 'de', 'zh', 'pt-BR']) {
    assert.deepEqual(resolveLanguage(input), { ok: true, language: input });
  }
});

test('an episode is available in English, and in the languages it has a translation for (today only the Moon, in Spanish)', () => {
  assert.ok(slugs.length >= 10);

  for (const slug of slugs) {
    assert.deepEqual(availableLanguages(load(slug)), slug === 'moon' ? ['en', 'es'] : ['en'], slug);
  }

  assert.deepEqual(availableLanguages({ slug: 'x', translations: { de: {}, fr: {} } }), ['en', 'de', 'fr']);
  assert.deepEqual(availableLanguages({ slug: 'x', translations: { en: {} } }), ['en'], 'English is the episode itself');
});

test('checkLanguage accepts English, or no language, for every episode', () => {
  for (const slug of slugs) {
    assert.deepEqual(checkLanguage(load(slug), undefined), { ok: true, language: 'en' }, slug);
    assert.deepEqual(checkLanguage(load(slug), 'en'), { ok: true, language: 'en' }, slug);
  }
});

test('checkLanguage fails for a language the episode does not have, and names the episode, the language and what exists', () => {
  for (const slug of slugs) {
    for (const language of ['fr', 'de', 'es', 'zh', 'pt-BR'].filter((l) => !(slug === 'moon' && l === 'es'))) {
      const result = checkLanguage(load(slug), language);
      assert.equal(result.ok, false, `${slug} ${language}`);
      assert.ok(result.error.includes(`"${slug}"`), result.error);
      assert.ok(result.error.includes(`"${language}"`), result.error);
      assert.match(result.error, /available.*\ben\b/i);
    }
  }
});

test('checkLanguage accepts Spanish for the Moon, and for it only', () => {
  assert.deepEqual(checkLanguage(load('moon'), 'es'), { ok: true, language: 'es' });
  assert.equal(checkLanguage(load('mars'), 'es').ok, false);
});

test('checkLanguage fails on a malformed language the same way resolveLanguage does', () => {
  assert.equal(checkLanguage(load('moon'), 'EN').ok, false);
  assert.equal(checkLanguage(load('moon'), true).ok, false);
});

test('plan works without a language, and with "en" (also for the matrix)', () => {
  for (const extra of [[], ['--language', 'en'], ['--language', '']]) {
    const run = plan('--episode', 'moon', ...extra);
    assert.equal(run.status, 0, `${extra.join(' ')}: ${run.stderr}`);

    const matrix = plan('--episode', 'moon', '--matrix', ...extra);
    assert.equal(matrix.status, 0, `${extra.join(' ')}: ${matrix.stderr}`);
    assert.ok(JSON.parse(matrix.stdout).include.length > 0);
  }
});

test('plan fails for any other language, before it prints a plan or a matrix', () => {
  for (const language of ['fr', 'de', 'EN', 'en-US', 'nonsense']) {
    for (const extra of [[], ['--matrix']]) {
      const run = plan('--episode', 'moon', ...extra, '--language', language);
      assert.equal(run.status, 1, `${language} ${extra.join(' ')}`);
      assert.equal(run.stdout, '', 'nothing a workflow could take for a plan');
      assert.match(run.stderr, new RegExp(`"${language}"`));
    }
  }
});

test('plan fails when --language has no value', () => {
  const run = plan('--episode', 'moon', '--matrix', '--language');
  assert.equal(run.status, 1);
  assert.equal(run.stdout, '');
});

test('plan fails for a language every episode lacks, Shorts included', () => {
  for (const slug of slugs) {
    assert.equal(plan('--episode', slug, '--matrix', '--language', 'fr').status, 1, slug);
    assert.equal(plan('--episode', slug, '--matrix', '--language', 'en').status, 0, slug);
  }
});
