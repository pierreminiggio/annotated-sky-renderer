// What YouTube needs next to the video: title, description (search keywords, chapters, sources, credits), tags.

import { compile } from './timeline.js';
import { DEFAULT_LANGUAGE } from './language.js';
import { t } from './i18n.js';
import { textOf, thumbnailPlan } from './thumbnails.js';

const MAX_DESCRIPTION_BYTES = 4900;
const MAX_CALL_TO_ACTION = 500;

// Every episode description opens the same way: the mission, the stop of this episode (description.stop), an optional note
// (description.note), and the question to the viewers. Only the stop changes from one episode to the next.
// The texts come from the catalog of the language (lib/i18n/); these two are the English ones.
export const WELCOME = t(DEFAULT_LANGUAGE, 'metadata.welcome', { brand: t(DEFAULT_LANGUAGE, 'brand.name') });
export const CALL_TO_ACTION = t(DEFAULT_LANGUAGE, 'metadata.callToAction');

/**
 * The sentence that closes the opening of the description. The caller (the content manager) may pass its own, e.g. "Next stop, Mars:
 * <link>" when it updates the description of the previous episode; nothing, or only spaces, gives the default.
 *
 * @throws {Error} when it is not a single line of 500 characters or fewer
 */
export function resolveCallToAction(value, language = DEFAULT_LANGUAGE) {
  const text = typeof value === 'string' ? value.trim() : '';

  if (text === '') {
    return t(language, 'metadata.callToAction');
  }

  if (/[\r\n]/.test(text)) {
    throw new Error('The call to action must be a single line.');
  }

  if ([...text].length > MAX_CALL_TO_ACTION) {
    throw new Error(`The call to action must be ${MAX_CALL_TO_ACTION} characters or fewer.`);
  }

  return text;
}

/** 0 -> "0:00", 75 -> "1:15", 3725 -> "1:02:05" (the format YouTube turns into chapters). */
export function timestamp(seconds) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');

  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * @returns {{title: string, description: string, tags: string[], chapters: Array<{time: string, title: string}>, thumbnailAtSeconds: number, thumbnails: Array<{variant: string, name: string, file: string, default: boolean, text: string|null}>}}
 * @param {{callToAction?: string, language?: string}} [options] callToAction replaces the default call to action of the description; language (default en) is the language of the frame of the description: the texts of lib/i18n/, not the episode's own
 * @throws {Error} when the description would be refused (too long) or the chapters would not be shown
 */
export function buildMetadata(episode, { callToAction, language = DEFAULT_LANGUAGE } = {}) {
  const timeline = compile(episode);
  const chapters = timeline.chapters.filter((_, i) => episode.chapters[i].inChapterList !== false).map((chapter) => ({ time: timestamp(chapter.startSec), title: chapter.title }));
  const sources = [];

  for (const chapter of episode.chapters) {
    for (const line of chapter.lines ?? []) {
      if (line.kind === 'fact' && !sources.includes(line.source)) {
        sources.push(line.source);
      }
    }
  }

  const credits = Object.values(episode.assets ?? {}).map((asset) => asset.credit);
  const hashtags = episode.description.hashtags ?? [];
  const blocks = [
    `${t(language, 'metadata.welcome', { brand: t(language, 'brand.name') })} ${t(language, 'metadata.stop', { stop: episode.description.stop.trim() })}`,
    episode.description.note?.trim() || null,
    resolveCallToAction(callToAction, language),
    episode.description.keywordsParagraph.trim(),
    [t(language, 'metadata.chapters'), ...chapters.map((chapter) => `${chapter.time} ${chapter.title}`)].join('\n'),
    sources.length > 0 ? [t(language, 'metadata.sources'), ...sources].join('\n') : null,
    credits.length > 0 ? [t(language, 'metadata.credits'), ...[...new Set(credits)]].join('\n') : null,
    t(language, 'metadata.disclaimer'),
    hashtags.length > 0 ? hashtags.join(' ') : null,
  ].filter((block) => block !== null);
  const description = blocks.join('\n\n');

  if (Buffer.byteLength(description) > MAX_DESCRIPTION_BYTES) {
    throw new Error(`The description is ${Buffer.byteLength(description)} bytes: YouTube accepts 5,000.`);
  }

  if (/[<>]/.test(description) || /[<>]/.test(episode.title)) {
    throw new Error('The title and the description must not contain < or >.');
  }

  const tags = [];
  let length = 0;

  for (const word of [...(episode.description.tags ?? []), ...hashtags.map((tag) => tag.slice(1))]) {
    if (!tags.some((t) => t.toLowerCase() === word.toLowerCase()) && length + word.length + 1 <= 450) {
      tags.push(word);
      length += word.length + 1;
    }
  }

  return {
    title: episode.title,
    description,
    tags,
    chapters,
    thumbnailAtSeconds: episode.thumbnailAtSeconds ?? timeline.chapters[0].startSec + Math.min(10, episode.chapters[0].duration / 2),
    // The first one is the default; the others are for the A/B test (made by hand in YouTube Studio).
    thumbnails: thumbnailPlan(episode).map((p) => ({ variant: p.variant, name: p.name, file: p.file, default: p.isDefault, text: textOf(p.thumb) })),
  };
}

/**
 * What metadata.json holds (the assembly writes it with the video; the `Episode metadata` workflow writes it alone, to give an
 * episode already published a new description): the slug, the duration, then everything buildMetadata returns.
 */
export function metadataDocument(episode, options = {}) {
  return { slug: episode.slug, durationSeconds: compile(episode).totalSeconds, ...buildMetadata(episode, options) };
}
