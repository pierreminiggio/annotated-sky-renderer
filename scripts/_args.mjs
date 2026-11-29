// Tiny argument parser: --name value, --flag.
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
