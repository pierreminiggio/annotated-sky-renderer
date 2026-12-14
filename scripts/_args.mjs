// Tiny argument parser: --name value, --flag.
import { checkLanguage } from '../lib/language.js';
import { localize } from '../lib/translation.js';

export function parseArgs(argv) {
  const out = {};

  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) {
      continue;
    }

    const key = argv[i].slice(2);
    const next = argv[i + 1];

    if (next === undefined || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }

  return out;
}

export function loadEpisode(slug) {
  return import('node:fs').then((fs) => JSON.parse(fs.readFileSync(new URL(`../episodes/${slug}/episode.json`, import.meta.url), 'utf8')));
}

/**
 * The episode of `--episode`, in the language of `--language` (none: English): its texts are the translation's. Exits with the reason
 * when the episode does not exist in that language, before anything is rendered.
 * @returns {Promise<{episode: object, language: string}>}
 */
export async function loadLocalizedEpisode(args) {
  const base = await loadEpisode(args.episode);
  const check = checkLanguage(base, args.language);

  if (!check.ok) {
    console.error(check.error);
    process.exit(1);
  }

  return { episode: localize(base, check.language), language: check.language };
}
