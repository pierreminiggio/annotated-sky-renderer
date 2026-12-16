// The language an episode is rendered in. Every episode is written in English (the language of this project); it exists in another
// language when its episode.json holds a translation of it (lib/translation.js). Every episode, long or short, is made in every
// available language (today English and Spanish): see AGENTS.md.

export const DEFAULT_LANGUAGE = 'en';

// A lowercase two-letter code, with an optional upper-case region ("fr", "pt-BR"). Anything else is refused rather than guessed at
// ("EN" or "en-us" are mistakes of the caller, and a translation folder will one day be named after the code).
const LANGUAGE_CODE = /^[a-z]{2}(-[A-Z]{2})?$/;

/**
 * No language (absent, empty or blank) means English. A value that is not a language code is an error.
 * @returns {{ok: true, language: string} | {ok: false, error: string}}
 */
export function resolveLanguage(input) {
  if (input === undefined || input === null || (typeof input === 'string' && input.trim() === '')) {
    return { ok: true, language: DEFAULT_LANGUAGE };
  }

  if (typeof input !== 'string' || !LANGUAGE_CODE.test(input)) {
    return { ok: false, error: `Invalid language ${JSON.stringify(input)}: use a language code such as "en" or "fr", or leave it out for "${DEFAULT_LANGUAGE}".` };
  }

  return { ok: true, language: input };
}

/** The languages this episode exists in: English (the episode itself) and every language of its `translations` (lib/translation.js). */
export function availableLanguages(episode) {
  return [DEFAULT_LANGUAGE, ...Object.keys(episode?.translations ?? {}).filter((language) => language !== DEFAULT_LANGUAGE)];
}

/**
 * Whether the episode can be rendered in the language asked for (none asked: English).
 * @returns {{ok: true, language: string} | {ok: false, error: string}}
 */
export function checkLanguage(episode, input) {
  const resolved = resolveLanguage(input);

  if (!resolved.ok) {
    return resolved;
  }

  const available = availableLanguages(episode);

  if (!available.includes(resolved.language)) {
    return { ok: false, error: `Episode "${episode.slug}" is not available in "${resolved.language}" (available: ${available.join(', ')}).` };
  }

  return resolved;
}
