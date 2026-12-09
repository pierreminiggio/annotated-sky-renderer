// The texts of the project that are not episode text (HUD labels, GPS words, the frame of the description), per language.
// Pure and dependency-free. `t` refuses what it does not know, so a missing translation is an error in a test, never a hole in a video.
import en from './i18n/en.js';
import es from './i18n/es.js';

const CATALOGS = { en, es };

export const UI_LANGUAGES = Object.keys(CATALOGS);

export function catalogOf(language) {
  if (!Object.hasOwn(CATALOGS, language)) {
    throw new Error(`No texts for the language "${language}" (we have: ${UI_LANGUAGES.join(', ')}).`);
  }

  return CATALOGS[language];
}

/** The text `key` in `language`, with each {name} replaced by params.name. */
export function t(language, key, params = {}) {
  const catalog = catalogOf(language);

  if (!Object.hasOwn(catalog, key)) {
    throw new Error(`No text "${key}" for the language "${language}".`);
  }

  return catalog[key].replace(/\{(\w+)\}/g, (_, name) => {
    if (!Object.hasOwn(params, name)) {
      throw new Error(`The text "${key}" needs a value for {${name}}.`);
    }

    return String(params[name]);
  });
}
