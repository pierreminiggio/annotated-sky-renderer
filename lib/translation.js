// Translations of an episode. They live in the episode itself (`translations.<language>` of episode.json, so the file stays the whole
// content of the episode) and hold TEXTS only: the timings, kinds, sources, cameras and targets are the English episode's, so every
// language has the same frames. Texts are matched by chapter id and by position (line 3 of a chapter is line 3 of its translation).
//
//   "translations": { "es": {
//     "title": "...",
//     "description": { "stop": "...", "note": "...", "keywordsParagraph": "...", "hashtags": [...], "tags": [...] },
//     "assets": { "<asset>": { "credit": "..." } },
//     "thumbnails": [ { "text": { "lines": [...] } }, null, ... ],      one entry per thumbnail, null when it has no text
//     "chapters": { "<id>": { "title": "...", "lines": ["...", ...], "lens": ["label", ...], "photos": [{ "label": "...", "kicker": "..." }] } },
//     "body": { "name": "..." },                                         when the episode has a body (the main one)
//     "route": { "from": { "name": "..." }, "to": { "name": "..." } },   when it has a route (captions under the little globes)
//     "bodies": { "<id>": { "name": "...", "route": { "from": { "name": "..." }, "to": { "name": "..." } } } },   the other stops of a journey
//     "solarMap": { "label": "...", "orbits": ["JUPITER", ...], "belt": { "name": "..." }, "swarms": ["TROJANS", null, ...] }   the map of the region
//   } }
//
// What is not text (kinds, au, ids, camera...) is never in a translation: it is the episode's.
import { DEFAULT_LANGUAGE, checkLanguage } from './language.js';
import { UI_LANGUAGES } from './i18n.js';

const isText = (x) => typeof x === 'string' && x.trim() !== '';
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** The numbers of a text as digits only, whatever the separators ("1,737.4" and "1.737,4" are both "17374"). */
export const numbersOf = (text) => (text.match(/\d[\d.,]*\d|\d/g) ?? []).map((number) => number.replace(/\D/g, ''));

const sameNumbers = (a, b) => JSON.stringify(numbersOf(a)) === JSON.stringify(numbersOf(b));

/** What is wrong with the translation of `episode` into `language` (nothing: an empty list). */
export function validateTranslation(episode, language) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const translation = episode.translations?.[language];

  if (!isObject(translation)) {
    return [`there is no translation into "${language}".`];
  }

  if (language === DEFAULT_LANGUAGE) {
    fail(`"${DEFAULT_LANGUAGE}" is the episode itself, not a translation.`);
  } else if (!UI_LANGUAGES.includes(language)) {
    fail(`"${language}" has no texts for the HUD and the description: add lib/i18n/${language}.js first.`);
  }

  const only = (object, allowed, where) => {
    for (const key of Object.keys(object)) {
      if (!allowed.includes(key)) {
        fail(`${where}"${key}" is not something a translation holds (only ${allowed.join(', ')}).`);
      }
    }
  };
  const list = (value, base, name, where) => {
    if (!Array.isArray(value) || value.length !== base.length) {
      fail(`${where}${name} has ${Array.isArray(value) ? value.length : 'no'} entries, the episode has ${base.length}.`);
      return false;
    }

    return true;
  };

  only(translation, ['title', 'description', 'assets', 'thumbnails', 'chapters', 'body', 'route', 'bodies', 'solarMap'], '');

  if (!isText(translation.title)) {
    fail('title is required.');
  }

  const description = translation.description;

  if (!isObject(description)) {
    fail('description is required (stop, keywordsParagraph...).');
  } else {
    only(description, ['stop', 'note', 'keywordsParagraph', 'hashtags', 'tags'], 'description: ');

    for (const key of ['stop', 'keywordsParagraph']) {
      if (!isText(description[key])) {
        fail(`description.${key} is required.`);
      }
    }

    if (isText(episode.description?.note) !== isText(description.note)) {
      fail(episode.description?.note ? 'description.note is required (the episode has one).' : 'description.note: the episode has none.');
    }

    for (const key of ['hashtags', 'tags']) {
      const base = episode.description?.[key];

      if (Array.isArray(base) !== Array.isArray(description[key]) || (Array.isArray(base) && description[key].some((x) => !isText(x)))) {
        fail(`description.${key} must be a list of texts, as in the episode.`);
      }
    }
  }

  const credited = Object.entries(episode.assets ?? {}).filter(([, asset]) => asset.credit !== undefined).map(([name]) => name);
  const assets = translation.assets ?? {};

  for (const name of credited) {
    if (!isText(assets[name]?.credit)) {
      fail(`assets "${name}": credit is required (it ends up in the description).`);
    }
  }

  for (const [name, asset] of Object.entries(assets)) {
    if (!credited.includes(name)) {
      fail(`assets "${name}": the episode has no such asset with a credit.`);
    } else if (isObject(asset)) {
      only(asset, ['credit'], `assets "${name}": `);
    }
  }

  const baseThumbs = episode.thumbnails ?? [];

  if (!Array.isArray(translation.thumbnails ?? []) || (translation.thumbnails ?? []).length !== baseThumbs.length) {
    fail(`thumbnails has ${(translation.thumbnails ?? []).length} entries, the episode has ${baseThumbs.length}.`);
  } else {
    baseThumbs.forEach((thumb, i) => {
      const entry = translation.thumbnails[i];

      if (thumb.text === undefined) {
        if (entry !== null) {
          fail(`thumbnails[${i}] must be null: that thumbnail has no text.`);
        }
      } else if (!Array.isArray(entry?.text?.lines) || entry.text.lines.length === 0 || entry.text.lines.some((line) => !isText(line))) {
        fail(`thumbnails[${i}] needs text.lines (a list of texts).`);
      }
    });
  }

  // the names of a world, of the ends of a route, of the orbits of the map: the same rules, wherever the episode has them
  const name = (base, given, where) => {
    if (base === undefined || base === null) {
      return given === undefined ? undefined : fail(`${where}: the episode has none.`);
    }

    return isText(given) ? undefined : fail(`${where} is required (the episode has "${base}").`);
  };
  const routeOf = (base, given, where) => {
    if (base === undefined) {
      return given === undefined ? undefined : fail(`${where}: the episode has none.`);
    }

    if (!isObject(given)) {
      return fail(`${where} is required: { from: { name }, to: { name } }.`);
    }

    only(given, ['from', 'to'], `${where}: `);

    for (const end of ['from', 'to']) {
      name(base[end]?.name, given[end]?.name, `${where}.${end}.name`);
    }
  };
  const objectOf = (base, given, where, check) => {
    if (base === undefined) {
      return given === undefined ? undefined : fail(`${where}: the episode has none.`);
    }

    return isObject(given) ? check() : fail(`${where} is required.`);
  };

  objectOf(episode.body, translation.body, 'body', () => {
    only(translation.body, ['name'], 'body: ');
    name(episode.body.name, translation.body.name, 'body.name');
  });
  routeOf(episode.route, translation.route, 'route');

  objectOf(episode.bodies, translation.bodies, 'bodies', () => {
    for (const id of Object.keys(translation.bodies)) {
      if (episode.bodies[id] === undefined) {
        fail(`bodies "${id}" is not a body of the episode.`);
      }
    }

    for (const [id, base] of Object.entries(episode.bodies)) {
      const given = translation.bodies[id];

      if (!isObject(given)) {
        fail(`bodies "${id}" is not translated.`);
        continue;
      }

      only(given, ['name', 'route'], `bodies "${id}": `);
      name(base.name, given.name, `bodies "${id}": name`);
      routeOf(base.route, given.route, `bodies "${id}": route`);
    }
  });

  objectOf(episode.solarMap, translation.solarMap, 'solarMap', () => {
    const map = episode.solarMap;
    const given = translation.solarMap;
    only(given, ['label', 'orbits', 'belt', 'swarms'], 'solarMap: ');
    name(map.label, given.label, 'solarMap.label');
    name(map.belt?.name, given.belt?.name, 'solarMap.belt.name');

    for (const [key, items] of [['orbits', map.orbits ?? []], ['swarms', map.swarms ?? []]]) {
      if (!Array.isArray(given[key]) || given[key].length !== items.length) {
        fail(`solarMap.${key} has ${Array.isArray(given[key]) ? given[key].length : 'no'} entries, the episode has ${items.length}.`);
        continue;
      }

      items.forEach((item, i) => {
        if (item.name === undefined ? given[key][i] !== null : !isText(given[key][i])) {
          fail(`solarMap.${key}[${i}] must be ${item.name === undefined ? 'null: that one has no name' : `a text (the episode has "${item.name}")`}.`);
        }
      });
    }
  });

  const chapters = isObject(translation.chapters) ? translation.chapters : {};

  if (!isObject(translation.chapters)) {
    fail('chapters is required.');
  }

  for (const id of Object.keys(chapters)) {
    if (!episode.chapters.some((chapter) => chapter.id === id)) {
      fail(`chapter "${id}" is not a chapter of the episode.`);
    }
  }

  for (const chapter of episode.chapters) {
    const entry = chapters[chapter.id];
    const where = `chapter "${chapter.id}": `;

    if (!isObject(entry)) {
      fail(`chapter "${chapter.id}" is not translated.`);
      continue;
    }

    only(entry, ['title', 'lines', 'lens', 'photos'], where);

    if (!isText(entry.title)) {
      fail(`${where}title is required.`);
    }

    const texts = (name, base, pick) => {
      const given = entry[name] ?? (base.length === 0 ? [] : undefined); // a chapter without lens or photos has nothing to translate there

      if (!list(given, base, name, where)) {
        return;
      }

      base.forEach((item, i) => {
        const text = pick(given[i]);

        if (!isText(text)) {
          fail(`${where}${name}[${i}] must be a text.`);
        } else if (!sameNumbers(pick(item), text)) {
          fail(`${where}${name}[${i}] must keep the numbers of the episode (${numbersOf(pick(item)).join(', ') || 'none'}), it has ${numbersOf(text).join(', ') || 'none'}.`);
        }
      });
    };

    texts('lines', (chapter.lines ?? []).map((line) => line.text).map((text) => ({ text })), (x) => (typeof x === 'string' ? x : x?.text));
    texts('lens', (chapter.lens ?? []).map((lens) => ({ text: lens.label })), (x) => (typeof x === 'string' ? x : x?.text));
    texts('photos', (chapter.photos ?? []).map((photo) => ({ text: photo.label })), (x) => (typeof x === 'string' ? x : x?.label ?? x?.text));
  }

  return errors;
}

/** The episode in `language`: its texts are the translation's, everything else the episode's. English: the episode itself. */
export function localize(episode, language) {
  const check = checkLanguage(episode, language);

  if (!check.ok) {
    throw new Error(check.error);
  }

  const out = structuredClone(episode);
  delete out.translations; // the renderer does not need them

  if (language === DEFAULT_LANGUAGE) {
    return out;
  }

  const translation = episode.translations[language];

  out.title = translation.title;
  out.description = { ...out.description, ...translation.description };

  for (const [name, { credit }] of Object.entries(translation.assets ?? {})) {
    out.assets[name].credit = credit;
  }

  if (out.body?.name !== undefined) {
    out.body.name = translation.body.name;
  }

  const routeNames = (route, given) => {
    for (const end of ['from', 'to']) {
      route[end].name = given[end].name;
    }
  };

  if (out.route) {
    routeNames(out.route, translation.route);
  }

  for (const [id, body] of Object.entries(out.bodies ?? {})) {
    body.name = translation.bodies[id].name;

    if (body.route) {
      routeNames(body.route, translation.bodies[id].route);
    }
  }

  if (out.solarMap) {
    const given = translation.solarMap;
    out.solarMap.label = given.label;
    out.solarMap.orbits.forEach((orbit, i) => { orbit.name = given.orbits[i]; });
    (out.solarMap.swarms ?? []).forEach((swarm, i) => {
      if (given.swarms[i] !== null) {
        swarm.name = given.swarms[i];
      }
    });

    if (out.solarMap.belt?.name !== undefined) {
      out.solarMap.belt.name = given.belt.name;
    }
  }

  (out.thumbnails ?? []).forEach((thumb, i) => {
    if (translation.thumbnails[i]) {
      thumb.text = { ...thumb.text, lines: translation.thumbnails[i].text.lines };
    }
  });

  for (const chapter of out.chapters) {
    const entry = translation.chapters[chapter.id];
    chapter.title = entry.title;
    (chapter.lines ?? []).forEach((line, i) => { line.text = entry.lines[i]; });
    (chapter.lens ?? []).forEach((lens, i) => { lens.label = entry.lens[i]; });
    (chapter.photos ?? []).forEach((photo, i) => {
      photo.label = entry.photos[i].label;

      if (entry.photos[i].kicker !== undefined) {
        photo.kicker = entry.photos[i].kicker;
      }
    });
  }

  return out;
}
