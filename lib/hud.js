// What the on-screen "observation log" shows at a given time: typed lines, counters, the blinking cursor.
import { DEFAULT_LANGUAGE } from './language.js';
import { t } from './i18n.js';

export const CHARS_PER_SECOND = 34;

/** Number of characters of a line typed at local time t (the line starts typing at `at`). */
export function typedLength(text, t, at, cps = CHARS_PER_SECOND) {
  if (t < at) {
    return 0;
  }

  return Math.min(text.length, Math.floor((t - at) * cps) + 1);
}

/** Seconds a line needs to be typed completely. */
export function typingSeconds(text, cps = CHARS_PER_SECOND) {
  return text.length / cps;
}

/** 384400 -> "384,400", 8.43 -> "8.4" (in Spanish "384.400" and "8,4"). */
export function formatDistance(km, language = DEFAULT_LANGUAGE) {
  if (km >= 1000) {
    return String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, t(language, 'number.thousands'));
  }

  if (km >= 100) {
    return String(Math.round(km));
  }

  return km.toFixed(1).replace('.', t(language, 'number.decimal'));
}

/** The last `maxLines` lines that have started typing, with what is visible of each. */
export function visibleLines(chapter, t, { maxLines = 6, cps = CHARS_PER_SECOND } = {}) {
  const started = (chapter.lines ?? []).filter((line) => t >= line.at);

  return started.slice(-maxLines).map((line) => {
    const length = typedLength(line.text, t, line.at, cps);

    return {
      text: line.text.slice(0, length),
      kind: line.kind ?? 'status',
      complete: length >= line.text.length,
      source: line.source ?? null,
    };
  });
}

/** The cursor blinks twice a second. */
export function cursorOn(t) {
  return Math.floor(t * 2) % 2 === 0;
}

export const CURSOR = '▌';

/**
 * What to draw for one log line. The last line always carries its cursor character, lit or not: when it is hidden it still
 * takes its room, so the box (which is as wide as its longest line) keeps the same size whatever the blink does.
 */
export function logLine(line, isLast, blinkOn) {
  return { text: line.text, cursor: isLast ? CURSOR : '', cursorVisible: isLast && (!line.complete || blinkOn) };
}

/** "00:07" style clock for the REC timer. */
export function clock(seconds) {
  const s = Math.floor(seconds);
  const minutes = Math.floor(s / 60);

  return String(minutes).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
