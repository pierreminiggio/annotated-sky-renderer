// Checks an episode (episodes/<slug>/episode.json) before anything is rendered: a mistake found here costs nothing,
// the same mistake found by a two-hour render costs a lot.

import { EASES } from './camera.js';
import { CHARS_PER_SECOND, typingSeconds } from './hud.js';
import { CONVERTERS } from './convert.js';
import { lookSeconds } from './gaze.js';
import { EPOCHS, LENS_SECONDS, MAX_KICKER, PHOTO_SECONDS, SENSOR_MODES, SKY_WORLDS, TARGET_SECONDS, ZOOM_SECONDS } from './overlays.js';
import { MAIN_BODY } from './bodies.js';
import { validateThumbnails } from './thumbnails.js';
import { localize, validateTranslation } from './translation.js';

export const MOODS = ['calm', 'wonder', 'deep'];
export const PALETTES = ['moon', 'mars', 'rock', 'jupiter', 'saturn']; // the look of the body when there is no texture (and of the procedural stand-in)
export const ROUTE_KINDS = ['earth', 'moon', 'mars', 'rock', 'jupiter', 'saturn']; // the little globe drawn at the start of the route
const KINDS = ['title', 'status', 'fact'];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTPS = /^https:\/\/\S+$/;

/**
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateEpisode(episode) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const isNumber = (x) => typeof x === 'number' && Number.isFinite(x);

  if (episode === null || typeof episode !== 'object') {
    return { ok: false, errors: ['The episode must be a JSON object.'] };
  }

  if (episode.schema !== 1) {
    fail('schema must be 1.');
  }

  if (typeof episode.slug !== 'string' || !SLUG.test(episode.slug)) {
    fail('slug must be lowercase words joined by dashes.');
  }

  if (typeof episode.title !== 'string' || episode.title.trim() === '' || episode.title.length > 100) {
    fail('title must be 1 to 100 characters.');
  }

  const description = episode.description ?? {};

  if (description.intro !== undefined) {
    fail('description.intro was replaced by description.stop (the opening is the same for every episode, see docs/episode-format.md).');
  }

  if (typeof description.stop !== 'string' || description.stop.trim() === '' || description.stop.length > 40) {
    fail('description.stop is required: where this episode goes, up to 40 characters, such as "the Moon" (the description says "This stop: the Moon.").');
  }

  if (description.note !== undefined && (typeof description.note !== 'string' || description.note.trim() === '')) {
    fail('description.note must be a text (it is an optional paragraph after the opening).');
  }

  if (typeof description.keywordsParagraph !== 'string' || description.keywordsParagraph.trim() === '') {
    fail('description.keywordsParagraph is required (it carries the search keywords).');
  }

  if (!Array.isArray(description.hashtags ?? []) || (description.hashtags ?? []).some((tag) => typeof tag !== 'string' || !/^#[\p{L}\p{N}_]+$/u.test(tag))) {
    fail('description.hashtags must be a list of #words (letters, digits and _, accents allowed).');
  }

  const video = episode.video ?? {};

  if (!Number.isInteger(video.width) || !Number.isInteger(video.height) || video.width < 320 || video.height < 180) {
    fail('video.width and video.height must be integers (at least 320x180).');
  }

  if (!Number.isInteger(video.fps) || video.fps < 24 || video.fps > 60) {
    fail('video.fps must be an integer from 24 to 60.');
  }

  if (!isNumber(episode.body?.radiusKm) || episode.body.radiusKm <= 0) {
    fail('body.radiusKm must be a positive number.');
  }

  validateJets(episode.body?.jets, 'body', fail, isNumber);

  if (episode.body?.relief !== undefined && typeof episode.body.relief !== 'boolean') {
    fail('body.relief must be true or false (true: shade a shape model where it is hollow, craters darker than their rims).');
  }

  if (episode.body?.stylised !== undefined && typeof episode.body.stylised !== 'boolean') {
    fail('body.stylised must be true or false (true: a stylised rock stand-in at the published size, for a body with no shape model).');
  }

  if (episode.body?.stylised === true && !(Array.isArray(episode.body.sizeKm) && episode.body.sizeKm.length === 3 && episode.body.sizeKm.every((x) => isNumber(x) && x > 0))) {
    fail('body.sizeKm (length, width, height) is required when the body is stylised: the rock is scaled to it.');
  }

  validateJourney(episode, fail, isNumber);
  validateBodies(episode, fail, isNumber);
  validateSolarMap(episode, fail, isNumber);
  const assetNames = new Set(Object.keys(episode.assets ?? {}));

  const objectIds = new Set((episode.sky?.objects ?? []).map((o) => o?.id));

  for (const [name, asset] of Object.entries(episode.assets ?? {})) {
    if (!HTTPS.test(asset?.url ?? '')) {
      fail(`assets.${name}.url must be an https URL.`);
    }

    if (typeof asset?.credit !== 'string' || asset.credit.trim() === '') {
      fail(`assets.${name}.credit is required (it ends up in the description).`);
    }

    if (typeof asset?.license !== 'string' || asset.license.trim() === '') {
      fail(`assets.${name}.license is required.`);
    }

    if (asset?.fallbackUrls !== undefined && !(Array.isArray(asset.fallbackUrls) && asset.fallbackUrls.every((u) => HTTPS.test(u ?? '')))) {
      fail(`assets.${name}.fallbackUrls must be a list of https URLs (tried in order when the first address fails).`);
    }

    if (asset?.convert?.tool !== undefined && !CONVERTERS.includes(asset.convert.tool)) {
      fail(`assets.${name}.convert.tool must be one of ${CONVERTERS.join(', ')}.`);
    }

    validateLongitude(asset?.convert?.longitude, `assets.${name}.convert.longitude`, fail, isNumber);

    if (asset?.sha256 !== undefined && asset.sha256 !== '' && !/^[0-9a-f]{64}$/.test(asset.sha256)) {
      fail(`assets.${name}.sha256 must be 64 hexadecimal characters (or empty until pinned).`);
    }
  }

  const chapters = Array.isArray(episode.chapters) ? episode.chapters : [];

  if (chapters.length < 3) {
    fail('At least 3 chapters are needed (YouTube only shows chapters from 3).');
  }

  const ids = new Set();
  let total = 0;

  chapters.forEach((chapter, index) => {
    const where = `chapters[${index}]${chapter?.id ? ` (${chapter.id})` : ''}`;

    if (typeof chapter?.id !== 'string' || !SLUG.test(chapter.id)) {
      fail(`${where}: id must be lowercase words joined by dashes.`);
    } else if (ids.has(chapter.id)) {
      fail(`${where}: duplicate id.`);
    } else {
      ids.add(chapter.id);
    }

    if (typeof chapter?.title !== 'string' || chapter.title.trim() === '') {
      fail(`${where}: title is required.`);
    }

    if (chapter?.inChapterList !== undefined && chapter.inChapterList !== false) {
      fail(`${where}: inChapterList can only be false (a chapter left out of the description's chapter list, merged into the listed one before it).`);
    }

    const minimum = chapter?.inChapterList === false ? 4 : 10;

    if (!isNumber(chapter?.duration) || chapter.duration < minimum) {
      fail(`${where}: duration must be at least ${minimum} seconds (YouTube chapters are at least 10 s long${minimum === 4 ? '; a chapter with inChapterList: false may be shorter, it is part of the listed chapter before it' : ''}).`);
      return;
    }

    total += chapter.duration;

    if (!MOODS.includes(chapter.mood)) {
      fail(`${where}: mood must be one of ${MOODS.join(', ')}.`);
    }

    for (const end of ['from', 'to']) {
      const point = chapter.camera?.[end];

      if (!isNumber(point?.altitudeKm) || point.altitudeKm <= 0 || !isNumber(point?.lonDeg) || !isNumber(point?.latDeg) || Math.abs(point.latDeg) > 90) {
        fail(`${where}: camera.${end} needs altitudeKm > 0, lonDeg and latDeg (-90 to 90).`);
      }
    }

    if (chapter.camera?.ease !== undefined && !(chapter.camera.ease in EASES)) {
      fail(`${where}: unknown camera.ease "${chapter.camera.ease}".`);
    }

    if (chapter.body !== undefined && !Object.keys(episode.bodies ?? {}).includes(chapter.body)) {
      fail(`${where}: body "${chapter.body}" is not one of episode.bodies.`);
    }

    const own = chapter.enlarge;

    if (own !== undefined && (!isNumber(own?.startDiscFraction) || own.startDiscFraction < 0.01 || own.startDiscFraction > 0.9 || !isNumber(own?.naturalBelowKm) || own.naturalBelowKm <= 0 || !isNumber(own?.startAltitudeKm) || own.startAltitudeKm <= own.naturalBelowKm)) {
      fail(`${where}.enlarge needs startDiscFraction (0.01 to 0.9), naturalBelowKm (> 0) and startAltitudeKm (the far altitude it counts from, above naturalBelowKm).`);
    }

    validateOverlays(chapter, where, fail, isNumber, objectIds);
    validatePhotos(chapter, where, fail, isNumber, episode.assets ?? {}, episode.video?.height > episode.video?.width);
    validateSolarMapWindow(episode, chapter, where, fail, isNumber);
    validateLooks(chapter, where, fail, isNumber);
    validateMoonsAndZooms(chapter, where, fail, isNumber, objectIds);
    for (const [kind, list] of [['flybys', chapter.flybys], ['moons', chapter.moons]]) {
      (list ?? []).forEach((item, k) => {
        if (item?.model !== undefined && !assetNames.has(item.model)) {
          fail(`${where}.${kind}[${k}]: model "${item.model}" is not an asset of the episode.`);
        }
      });
    }

    let previousEnd = 0;

    (chapter.lines ?? []).forEach((line, i) => {
      const at = `${where}.lines[${i}]`;

      if (typeof line?.text !== 'string' || line.text.trim() === '' || !isNumber(line?.at)) {
        fail(`${at}: needs text and at (seconds).`);
        return;
      }

      if (line.at < 0 || line.at >= chapter.duration) {
        fail(`${at}: starts at ${line.at}s, outside the chapter (0 to ${chapter.duration}s).`);
      }

      if (line.kind !== undefined && !KINDS.includes(line.kind)) {
        fail(`${at}: kind must be one of ${KINDS.join(', ')}.`);
      }

      if (line.kind === 'fact' && !HTTPS.test(line.source ?? '')) {
        fail(`${at}: a fact needs a source (https URL).`);
      }

      if (line.at < previousEnd - 1e-9) {
        fail(`${at}: starts at ${line.at}s but the previous line is typed until ${previousEnd.toFixed(1)}s (at ${CHARS_PER_SECOND} characters/second).`);
      }

      const end = line.at + typingSeconds(line.text);

      if (end > chapter.duration) {
        fail(`${at}: is still being typed when the chapter ends (${end.toFixed(1)}s > ${chapter.duration}s).`);
      }

      previousEnd = Math.max(previousEnd, end);
    });
  });

  (Array.isArray(episode.previews) ? episode.previews : []).forEach((preview, i) => {
    const chapter = chapters.find((c) => c?.id === preview?.chapter);

    if (typeof preview?.name !== 'string' || !SLUG.test(preview.name)) {
      fail(`previews[${i}]: name must be lowercase words joined by dashes.`);
    }

    if (!chapter) {
      fail(`previews[${i}]: unknown chapter "${preview?.chapter}".`);
    } else if (!isNumber(preview.at) || preview.at < 0 || preview.at >= chapter.duration) {
      fail(`previews[${i}]: at must be inside the chapter (0 to ${chapter.duration}s).`);
    }
  });

  validateThumbnails(episode, fail);

  // Every translation must be complete, and the episode in that language must itself be a valid episode (a Spanish line that is too
  // long to type before the next one starts, a thumbnail text over the limit...). Only once the episode itself is sound.
  if (errors.length === 0 && episode.translations !== undefined) {
    if (episode.translations === null || typeof episode.translations !== 'object' || Array.isArray(episode.translations)) {
      fail('translations must be an object: { "<language>": {...} }.');
    } else {
      for (const language of Object.keys(episode.translations)) {
        const problems = validateTranslation(episode, language);
        const inner = problems.length === 0 ? validateEpisode(localize(episode, language)).errors : [];

        [...problems, ...inner].forEach((problem) => fail(`translations.${language}: ${problem}`));
      }
    }
  }

  if (total > 3600) {
    fail(`The episode lasts ${Math.round(total)} s: more than one hour is not supported.`);
  }

  for (let i = 0; i + 1 < chapters.length; i++) {
    const a = chapters[i]?.camera?.to;
    const b = chapters[i + 1]?.camera?.from;
    const sameBody = (chapters[i]?.body ?? MAIN_BODY) === (chapters[i + 1]?.body ?? MAIN_BODY);
    const next = chapters[i + 1];

    if (chapters[i]?.ahead !== undefined) {
      validateAhead(episode, chapters[i], next, sameBody, fail, isNumber);
    } else if (!sameBody) {
      fail(`chapters[${i + 1}] (${next?.id}): the camera passes to another body (${chapters[i]?.body ?? MAIN_BODY} to ${next?.body ?? MAIN_BODY}) with no cut: the chapter before (${chapters[i]?.id}) must say "ahead": {"body": "${next?.body ?? MAIN_BODY}"} and turn to face it.`);
    }

    if (sameBody && a && b && isNumber(a.altitudeKm) && isNumber(b.altitudeKm)) {
      const jump = Math.abs(a.altitudeKm - b.altitudeKm) / a.altitudeKm > 0.01 || Math.abs(a.lonDeg - b.lonDeg) > 1 || Math.abs(a.latDeg - b.latDeg) > 1;

      if (jump) {
        fail(`The camera jumps between "${chapters[i].id}" and "${chapters[i + 1].id}": the end of one must be the start of the next.`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/** The map of the region (lib/solarmap.js): the planets at both ends, the belt, the swarms, and the stops, which must match the routes of the GPS. */
function validateSolarMap(episode, fail, isNumber) {
  const map = episode.solarMap;

  if (map === undefined) {
    return;
  }

  const ids = [MAIN_BODY, ...Object.keys(episode.bodies ?? {})];

  if (!Array.isArray(map?.orbits) || map.orbits.length < 1 || !map.orbits.every((o) => typeof o?.name === 'string' && o.name.length > 0 && o.name.length <= 10 && isNumber(o?.au) && o.au > 0 && (o.angleDeg === undefined || isNumber(o.angleDeg)))) {
    fail('solarMap.orbits must be a list of {name (at most 10 characters), au}: the orbits drawn (the last one is where the route ends).');
  }

  if (!isNumber(map?.belt?.innerAu) || !isNumber(map?.belt?.outerAu) || map.belt.innerAu <= 0 || map.belt.outerAu <= map.belt.innerAu) {
    fail('solarMap.belt needs innerAu and outerAu (AU), the outer one larger.');
  }

  (map?.swarms ?? []).forEach((swarm, i) => {
    if (!isNumber(swarm?.au) || swarm.au <= 0 || !isNumber(swarm?.angleDeg)) {
      fail(`solarMap.swarms[${i}] needs au and angleDeg (where on its orbit, from the route).`);
    }
  });

  if (!Array.isArray(map?.stops) || map.stops.length < 2) {
    fail('solarMap.stops must list at least two stops: {body, au}.');
    return;
  }

  map.stops.forEach((stop, i) => {
    const at = `solarMap.stops[${i}]`;

    if (!ids.includes(stop?.body)) {
      fail(`${at}: body "${stop?.body}" is not a body of the episode.`);
      return;
    }

    if (!isNumber(stop?.au) || stop.au <= 0 || (i > 0 && stop.au <= map.stops[i - 1].au)) {
      fail(`${at}: au must be a positive distance from the Sun, larger than the stop before (the ship flies outwards).`);
      return;
    }

    const route = episode.bodies?.[stop.body]?.route;

    if (i > 0 && route && Math.abs((stop.au - map.stops[i - 1].au) * 149597870.7 - route.distanceKm) > 0.1 * route.distanceKm) {
      fail(`${at}: ${Math.round((stop.au - map.stops[i - 1].au) * 149597870.7)} km from the stop before, but the route of ${stop.body} says ${route.distanceKm} km (the map and the GPS must tell the same distance).`);
    }
  });
}

/** A chapter's map window (the map is the GPS there): {at, duration?} inside the chapter, only when the episode has a map. */
function validateSolarMapWindow(episode, chapter, where, fail, isNumber) {
  const window = chapter.solarMap;

  if (window === undefined) {
    return;
  }

  if (episode.solarMap === undefined) {
    fail(`${where}.solarMap: the episode has no solarMap (the map of the region).`);
    return;
  }

  const end = (window?.at ?? 0) + (window?.duration ?? chapter.duration - (window?.at ?? 0));

  if (!isNumber(window?.at) || window.at < 0 || window.at >= chapter.duration || (window.duration !== undefined && (!isNumber(window.duration) || window.duration <= 0)) || end > chapter.duration + 1e-9) {
    fail(`${where}.solarMap: at must be inside the chapter (0 to ${chapter.duration}s) and the window must end with the chapter at the latest.`);
    return;
  }
}

const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * A chapter that leaves a world for another (`ahead`): the next chapter must be around the destination, the ship must end the chapter
 * facing it (a look with yawDeg 180 that stays), on the equator of both worlds on the line between them, and the distance
 * travelled must add up (the camera of the next chapter starts where the route says the ship is).
 */
function validateAhead(episode, chapter, next, sameBody, fail, isNumber) {
  const at = `chapters (${chapter.id}).ahead`;
  const dest = episode.bodies?.[chapter.ahead?.body];

  if (!dest) {
    fail(`${at}: body "${chapter.ahead?.body}" is not one of episode.bodies.`);
    return;
  }

  if (sameBody || (next?.body ?? MAIN_BODY) !== chapter.ahead.body) {
    fail(`${at}: the next chapter (${next?.id}) must be around ${chapter.ahead.body}, the body that is ahead.`);
    return;
  }

  const origin = (chapter.body ?? MAIN_BODY) === MAIN_BODY ? episode.body : episode.bodies?.[chapter.body];
  const looks = [...(chapter.looks ?? [])].sort((a, b) => a.at - b.at);
  const last = looks.at(-1);

  if (!last || last.stay !== true || !isNumber(last.yawDeg) || Math.abs(Math.abs(last.yawDeg) - 180) > 0.5 || (last.pitchDeg ?? 0) !== 0) {
    fail(`${at}: the chapter must end on a look {"yawDeg": 180, "stay": true}: the ship turns round and keeps facing ${chapter.ahead.body} (the next chapter starts that way).`);
  }

  const a = chapter.camera?.to;
  const b = next.camera?.from;

  if (!isNumber(dest.route?.distanceKm) || !a || !b || !isNumber(a.altitudeKm) || !isNumber(b.altitudeKm)) {
    fail(`${at}: ${chapter.ahead.body} needs a route with distanceKm (the length of the trip: the camera has to add up to it).`);
    return;
  }

  if (Math.abs(a.latDeg) > 0.5 || Math.abs(b.latDeg) > 0.5) {
    fail(`${at}: the camera must be over the equator (latitude 0) at the end of ${chapter.id} and at the start of ${next.id}: the ship flies along the line between the two worlds.`);
  }

  if (Math.abs(Math.abs(wrapDeg(a.lonDeg - b.lonDeg)) - 180) > 1) {
    fail(`${at}: the camera of ${next.id} must start on the opposite side (longitude ${wrapDeg(a.lonDeg + 180)}, 180 degrees from the end of ${chapter.id}): it sees ${chapter.ahead.body} from the side the ship comes from.`);
  }

  const travelled = origin.radiusKm + a.altitudeKm + b.altitudeKm + dest.radiusKm;

  if (Math.abs(travelled - dest.route.distanceKm) > 0.02 * dest.route.distanceKm) {
    fail(`${at}: the distance does not add up: ${chapter.id} ends ${Math.round(a.altitudeKm)} km from ${origin.name} and ${next.id} starts ${Math.round(b.altitudeKm)} km from ${dest.name}, that is ${Math.round(travelled)} km centre to centre, but the route says ${dest.route.distanceKm} km.`);
  }
}

const MAX_TARGETS_AT_ONCE = 6;
const MAX_LABEL = 44;

function validateOverlays(chapter, where, fail, isNumber, objectIds = new Set()) {
  const inChapter = (x) => isNumber(x) && x >= 0 && x < chapter.duration;
  const spot = (item, at) => {
    if (!isNumber(item?.lonDeg) || !isNumber(item?.latDeg) || Math.abs(item.latDeg) > 90) {
      fail(`${at}: needs lonDeg and latDeg (-90 to 90).`);
    }
  };

  const targets = chapter.targets ?? [];

  if (!Array.isArray(targets)) {
    fail(`${where}: targets must be a list.`);
    return;
  }

  targets.forEach((target, i) => {
    const at = `${where}.targets[${i}]`;

    if (target?.object !== undefined) {
      const known = new Set([...objectIds, ...(chapter.flybys ?? []).map((f) => f?.id), ...(chapter.moons ?? []).map((m) => m?.id)]);

      if (!known.has(target.object)) {
        fail(`${at}: object "${target.object}" is neither a sky object nor an asteroid or moon of this chapter.`);
      }
    } else {
      spot(target, at);

      if (!isNumber(target?.radiusKm) || target.radiusKm <= 0) {
        fail(`${at}: radiusKm must be a positive number (it sizes the brackets).`);
      }
    }

    if (!inChapter(target?.at)) {
      fail(`${at}: at must be inside the chapter (0 to ${chapter.duration}s).`);
    }

    if (target?.duration !== undefined && (!isNumber(target.duration) || target.duration <= 0)) {
      fail(`${at}: duration must be a positive number of seconds.`);
    }
  });

  for (const target of targets) {
    const start = target?.at;
    const together = targets.filter((other) => other.at <= start && start < other.at + (other.duration ?? TARGET_SECONDS));

    if (together.length > MAX_TARGETS_AT_ONCE) {
      fail(`${where}: more than ${MAX_TARGETS_AT_ONCE} targets at ${start}s: the screen would be unreadable.`);
      break;
    }
  }

  const lenses = chapter.lens ?? [];
  let previousEnd = 0;

  [...lenses].sort((a, b) => a.at - b.at).forEach((lens, i) => {
    const at = `${where}.lens[${i}]`;
    spot(lens, at);

    if (!EPOCHS.includes(lens?.epoch)) {
      fail(`${at}: epoch must be one of ${EPOCHS.join(', ')}.`);
    }

    if (typeof lens?.label !== 'string' || lens.label.trim() === '' || lens.label.length > MAX_LABEL) {
      fail(`${at}: label is required (at most ${MAX_LABEL} characters).`);
    }

    if (!inChapter(lens?.at)) {
      fail(`${at}: at must be inside the chapter (0 to ${chapter.duration}s).`);
      return;
    }

    const end = lens.at + (lens.duration ?? LENS_SECONDS);

    if (end > chapter.duration) {
      fail(`${at}: is still open when the chapter ends (${end}s > ${chapter.duration}s).`);
    }

    if (lens.at < previousEnd) {
      fail(`${at}: opens at ${lens.at}s while the previous lens is open until ${previousEnd}s (one lens at a time).`);
    }

    previousEnd = end;
  });

  if (chapter.haze !== undefined) {
    const h = chapter.haze;

    if (!(h && isNumber(h.to) && h.to >= 0 && h.to <= 1 && (h.from === undefined || (isNumber(h.from) && h.from >= 0 && h.from <= 1)) && (h.at === undefined || (isNumber(h.at) && h.at >= 0)) && (h.duration === undefined || (isNumber(h.duration) && h.duration >= 0)))) {
      fail(`${where}.haze must be {from?: 0..1, to: 0..1, at?: seconds, duration?: seconds} (how much of the body's haze is in force).`);
    }
  }

  (chapter.sensors ?? []).forEach((sensor, i) => {
    const at = `${where}.sensors[${i}]`;

    if (!SENSOR_MODES.includes(sensor?.mode)) {
      fail(`${at}: mode must be one of ${SENSOR_MODES.join(', ')}.`);
    }

    if (!isNumber(sensor?.from) || sensor.from < 0 || sensor.from >= chapter.duration) {
      fail(`${at}: from must be inside the chapter.`);
    }

    if (sensor?.to !== undefined && (!isNumber(sensor.to) || sensor.to <= sensor.from)) {
      fail(`${at}: to must be after from.`);
    }
  });
}

/** `jets`: {sources: [[lon, lat], ...] (1 to 12 vents on the surface), heightKm: the top of the jet}. */
function validateJets(jets, at, fail, isNumber) {
  if (jets === undefined) {
    return;
  }

  const ok = jets && Array.isArray(jets.sources) && jets.sources.length >= 1 && jets.sources.length <= 12 && jets.sources.every((s) => Array.isArray(s) && s.length === 2 && isNumber(s[0]) && isNumber(s[1]) && s[0] >= -180 && s[0] <= 180 && s[1] >= -90 && s[1] <= 90) && isNumber(jets.heightKm) && jets.heightKm > 0;

  if (!ok) {
    fail(`${at}.jets must be {sources: [[lon, lat], ...] (1 to 12 vents), heightKm: > 0}.`);
  }
}

/** The other bodies of a journey with several stops (`episode.bodies`): what each one is, how it looks and how the GPS and the enlargement treat it. */
function validateBodies(episode, fail, isNumber) {
  const bodies = episode.bodies;

  if (bodies === undefined) {
    return;
  }

  if (bodies === null || typeof bodies !== 'object' || Array.isArray(bodies)) {
    fail('bodies must be an object: one entry per body, named by a lowercase id.');
    return;
  }

  const assets = Object.keys(episode.assets ?? {});

  for (const [id, body] of Object.entries(bodies)) {
    const at = `bodies.${id}`;

    if (!SLUG.test(id) || id === MAIN_BODY) {
      fail(`${at}: the id must be lowercase words joined by dashes (and not "${MAIN_BODY}", the default body).`);
    }

    if (typeof body?.name !== 'string' || body.name.trim() === '') {
      fail(`${at}.name is required.`);
    }

    if (!isNumber(body?.radiusKm) || body.radiusKm <= 0) {
      fail(`${at}.radiusKm must be a positive number (the mean radius: the camera altitude counts from it).`);
    }

    if (body?.axesKm !== undefined && (!Array.isArray(body.axesKm) || body.axesKm.length !== 3 || !body.axesKm.every((a) => isNumber(a) && a > 0))) {
      fail(`${at}.axesKm must be three positive semi-axes in km (towards longitude 90, towards the pole, towards longitude 0).`);
    }

    if (body?.palette !== undefined && !PALETTES.includes(body.palette)) {
      fail(`${at}.palette must be one of ${PALETTES.join(', ')}.`);
    }

    if (body?.sun !== undefined && !(Array.isArray(body.sun) && body.sun.length === 3 && body.sun.every(isNumber) && body.sun.some((x) => x !== 0))) {
      fail(`${at}.sun must be three numbers (the direction of the Sun).`);
    }

    validateRings(body?.rings, at, fail, isNumber);

    if (body?.haze !== undefined && !(typeof body.haze?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.haze.color) && isNumber(body.haze.opacity) && body.haze.opacity > 0 && body.haze.opacity <= 1)) {
      fail(`${at}.haze must be {color: a hex colour, opacity: above 0 and at most 1} (the haze that hides the surface from the eye).`);
    }

    if (body?.parent !== undefined) {
      const parent = Object.entries(bodies).find(([parentId]) => parentId === body.parent?.body);

      if (typeof body.parent?.body !== 'string' || body.parent.body === id || !parent) {
        fail(`${at}.parent.body must be another body of the episode (the world this one orbits: it is drawn behind it, at its true size and distance).`);
      } else if (!isNumber(body.parent.distanceKm) || body.parent.distanceKm <= body.radiusKm + parent[1].radiusKm) {
        fail(`${at}.parent.distanceKm must be larger than the two radii (centre to centre, km).`);
      }
    }

    for (const field of ['color', 'elevation', 'model']) {
      if (body?.[field] !== undefined && !assets.includes(body[field])) {
        fail(`${at}.${field} "${body[field]}" is not an asset of the episode.`);
      }
    }

    if (body?.model !== undefined && !(Array.isArray(body.sizeKm) && body.sizeKm.length === 3 && body.sizeKm.every((x) => isNumber(x) && x > 0))) {
      fail(`${at}.sizeKm (length, width, height) is required with a model: the shape is scaled to its longest side.`);
    }

    validateJets(body?.jets, at, fail, isNumber);

    if (body?.relief !== undefined && typeof body.relief !== 'boolean') {
      fail(`${at}.relief must be true or false (true: shade a shape model where it is hollow, craters darker than their rims).`);
    }

    if (body?.stylised !== undefined && body.stylised !== true && body.stylised !== false) {
      fail(`${at}.stylised must be true or false (true: a stylised rock stand-in at the published size, for a body with no shape model).`);
    }

    if (body?.stylised === true && !(Array.isArray(body.sizeKm) && body.sizeKm.length === 3 && body.sizeKm.every((x) => isNumber(x) && x > 0))) {
      fail(`${at}.sizeKm (length, width, height) is required when the body is stylised: the rock is scaled to it.`);
    }

    if (body?.route !== undefined) {
      for (const end of ['from', 'to']) {
        if (typeof body.route?.[end]?.name !== 'string' || body.route[end].name.trim() === '' || body.route[end].name.length > 10) {
          fail(`${at}.route.${end}.name is required (at most 10 characters).`);
        }
      }

      if (body.route?.from?.kind !== undefined && !ROUTE_KINDS.includes(body.route.from.kind)) {
        fail(`${at}.route.from.kind must be one of ${ROUTE_KINDS.join(', ')}.`);
      }

      if (body.route?.from?.body !== undefined && body.route.from.body !== MAIN_BODY && !Object.keys(bodies).includes(body.route.from.body)) {
        fail(`${at}.route.from.body "${body.route.from.body}" is not a body of the episode (the world the route starts from: its own maps are drawn on the little globe).`);
      }

      if (!isNumber(body.route?.distanceKm) || body.route.distanceKm <= (body?.radiusKm ?? 0)) {
        fail(`${at}.route.distanceKm must be larger than the body radius.`);
      }
    }

    const enlarge = body?.enlarge;

    if (enlarge !== undefined && (!isNumber(enlarge?.startDiscFraction) || enlarge.startDiscFraction < 0.05 || enlarge.startDiscFraction > 0.9 || !isNumber(enlarge?.naturalBelowKm) || enlarge.naturalBelowKm <= 0)) {
      fail(`${at}.enlarge needs startDiscFraction (0.05 to 0.9) and naturalBelowKm (> 0).`);
    }
  }
}

/** The episode-level settings of a journey (a long way between two bodies): palette, sun, route, long-range lens, sky. All optional. */
// The photo window shares the slot of the time lens: one window at a time, photos and lenses together.
function validatePhotos(chapter, where, fail, isNumber, assets, portrait = false) {
  const photos = chapter.photos ?? [];

  if (!Array.isArray(photos)) {
    fail(`${where}: photos must be a list.`);
    return;
  }

  const windows = (chapter.lens ?? []).map((lens) => ({ name: 'the time lens', at: lens.at, end: lens.at + (lens.duration ?? LENS_SECONDS) }));

  if (portrait) {
    // a portrait picture has one slot for all of them: the zoom screen takes the place of the time lens and of the photo window
    for (const zoom of Array.isArray(chapter.zooms) ? chapter.zooms : []) {
      windows.push({ name: 'a zoom screen', at: zoom.at, end: zoom.at + (zoom.duration ?? ZOOM_SECONDS) });
    }
  }

  [...photos].sort((a, b) => a?.at - b?.at).forEach((photo, i) => {
    const at = `${where}.photos[${i}]`;

    if (typeof photo?.asset !== 'string' || assets[photo.asset] === undefined) {
      fail(`${at}: asset \"${photo?.asset}\" is not an asset of the episode.`);
    } else if (assets[photo.asset].convert === undefined) {
      fail(`${at}: asset \"${photo.asset}\" has no convert size, so it is not a picture the window can show.`);
    }

    if (typeof photo?.label !== 'string' || photo.label.trim() === '' || photo.label.length > MAX_LABEL) {
      fail(`${at}: label is required (at most ${MAX_LABEL} characters).`);
    }

    if (photo?.kicker !== undefined && (typeof photo.kicker !== 'string' || photo.kicker.trim() === '' || photo.kicker.length > MAX_KICKER)) {
      fail(`${at}: kicker must be a short text (at most ${MAX_KICKER} characters), \"PHOTO\" by default: say what the picture is (a map, a NASA image).`);
    }

    if (photo?.focus !== undefined && !(isNumber(photo.focus?.x) && isNumber(photo.focus?.y) && photo.focus.x >= 0 && photo.focus.x <= 1 && photo.focus.y >= 0 && photo.focus.y <= 1)) {
      fail(`${at}: focus must be { x, y } with both between 0 and 1 (the point of the picture kept when it is cropped).`);
    }

    if (!isNumber(photo?.at) || photo.at < 0 || photo.at >= chapter.duration) {
      fail(`${at}: at must be inside the chapter (0 to ${chapter.duration}s).`);
      return;
    }

    if (photo.duration !== undefined && !(isNumber(photo.duration) && photo.duration > 0)) {
      fail(`${at}: duration must be a positive number of seconds.`);
      return;
    }

    const end = photo.at + (photo.duration ?? PHOTO_SECONDS);

    if (end > chapter.duration) {
      fail(`${at}: is still open when the chapter ends (${end}s > ${chapter.duration}s).`);
    }

    for (const other of windows) {
      if (photo.at < other.end && other.at < end) {
        fail(`${at}: is open from ${photo.at}s to ${end}s while ${other.name} is open from ${other.at}s to ${other.end}s (one window at a time).`);
      }
    }

    windows.push({ name: 'another photo', at: photo.at, end });
  });
}

/** Where a map's longitudes start (see longitudeRoll in lib/convert.js): east or west positive, and the longitude of the left edge. */
function validateLongitude(longitude, at, fail, isNumber) {
  if (longitude === undefined) {
    return;
  }

  if (!['east', 'west'].includes(longitude?.positive)) {
    fail(`${at}.positive must be "east" or "west".`);
  }

  if (!isNumber(longitude?.leftEdgeDeg) || longitude.leftEdgeDeg < -180 || longitude.leftEdgeDeg > 180) {
    fail(`${at}.leftEdgeDeg must be the longitude at the left edge of the map, from -180 to 180 (0 for a 0 to 360 map).`);
  }
}

/** Rings around a body (see lib/rings.js): a source page and bands from the inside out that touch one another. */
function validateRings(rings, at, fail, isNumber) {
  if (rings === undefined) {
    return;
  }

  if (typeof rings?.source !== 'string' || !/^https?:\/\//.test(rings.source)) {
    fail(`${at}.rings.source must be the URL of the page that states the radii of the rings.`);
  }

  if (rings?.measured !== undefined && typeof rings.measured !== 'boolean') {
    fail(`${at}.rings.measured must be true or false (true: the opacities are not drawn brighter than real, so they may go up to 1).`);
  }

  if (rings?.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(rings.color)) {
    fail(`${at}.rings.color must be a hex colour such as #e8d9b8.`);
  }

  const maxOpacity = rings?.measured === true ? 1 : 0.5;

  if (!Array.isArray(rings?.bands) || rings.bands.length === 0) {
    fail(`${at}.rings.bands must list the ring bands, from the inside out.`);

    return;
  }

  rings.bands.forEach((band, i) => {
    const name = `${at}.rings.bands[${i}]`;

    if (typeof band?.id !== 'string' || band.id === '') {
      fail(`${name}.id is required.`);
    }

    if (!isNumber(band?.innerKm) || !isNumber(band?.outerKm) || band.innerKm <= 0 || band.innerKm >= band.outerKm) {
      fail(`${name}: innerKm and outerKm must be positive, in km from the centre, and innerKm below outerKm.`);
    }

    if (!isNumber(band?.opacity) || band.opacity <= 0 || band.opacity > maxOpacity) {
      fail(`${name}.opacity must be above 0 and at most ${maxOpacity}${maxOpacity === 0.5 ? ' (a drawing choice: real rings are fainter; rings that are not drawn brighter than real say rings.measured: true)' : ''}.`);
    }

    if (i > 0 && (rings.measured === true ? band?.innerKm < rings.bands[i - 1].outerKm : band?.innerKm !== rings.bands[i - 1].outerKm)) {
      fail(`${name}.innerKm must equal the previous band's outerKm (the bands touch${rings.measured === true ? '; measured rings may leave a gap, never overlap' : ''}).`);
    }
  });
}

function validateJourney(episode, fail, isNumber) {
  const body = episode.body ?? {};

  if (body.palette !== undefined && !PALETTES.includes(body.palette)) {
    fail(`body.palette must be one of ${PALETTES.join(', ')}.`);
  }

  validateRings(body.rings, 'body', fail, isNumber);

  if (body.haze !== undefined && !(typeof body.haze?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.haze.color) && isNumber(body.haze.opacity) && body.haze.opacity > 0 && body.haze.opacity <= 1)) {
    fail('body.haze must be {color: a hex colour, opacity: above 0 and at most 1} (the haze that hides the surface from the eye).');
  }

  if (body.sun !== undefined && !(Array.isArray(body.sun) && body.sun.length === 3 && body.sun.every(isNumber) && body.sun.some((x) => x !== 0))) {
    fail('body.sun must be three numbers (the direction of the Sun: x right, y up, z towards the camera at longitude 0).');
  }

  const route = episode.route;

  if (route !== undefined) {
    for (const end of ['from', 'to']) {
      if (typeof route?.[end]?.name !== 'string' || route[end].name.trim() === '' || route[end].name.length > 10) {
        fail(`route.${end}.name is required (at most 10 characters: it is a caption under a small globe).`);
      }
    }

    if (route.from?.kind !== undefined && !ROUTE_KINDS.includes(route.from.kind)) {
      fail(`route.from.kind must be one of ${ROUTE_KINDS.join(', ')}.`);
    }

    if (!isNumber(route.distanceKm) || route.distanceKm <= (body.radiusKm ?? 0)) {
      fail('route.distanceKm must be a number larger than the body radius (the distance between the two ends of the route).');
    }
  }

  const enlarge = episode.enlarge;

  if (enlarge !== undefined) {
    if (!isNumber(enlarge?.startDiscFraction) || enlarge.startDiscFraction < 0.05 || enlarge.startDiscFraction > 0.9) {
      fail('enlarge.startDiscFraction must be between 0.05 and 0.9 (how much of the picture height the body covers at the start).');
    }

    if (!isNumber(enlarge?.naturalBelowKm) || enlarge.naturalBelowKm <= 0) {
      fail('enlarge.naturalBelowKm must be a positive altitude: below it the camera is drawn at its true altitude.');
    }
  }

  const sky = episode.sky;

  if (sky !== undefined) {
    if (sky.stars !== undefined && (!Number.isInteger(sky.stars) || sky.stars < 0 || sky.stars > 4000)) {
      fail('sky.stars must be a whole number from 0 to 4000.');
    }

    (sky.objects ?? []).forEach((object, i) => {
      if (typeof object?.id !== 'string' || !SLUG.test(object.id) || !isNumber(object?.lonDeg) || !isNumber(object?.latDeg) || Math.abs(object.latDeg) > 90 || !isNumber(object?.magnitude)) {
        fail(`sky.objects[${i}]: needs an id, lonDeg, latDeg (-90 to 90) and magnitude.`);
      }

      if (object?.texture !== undefined && !Object.keys(episode.assets ?? {}).includes(object.texture)) {
        fail(`sky.objects[${i}]: texture "${object.texture}" is not an asset of the episode.`);
      }

      if (object?.world !== undefined && !SKY_WORLDS.includes(object.world)) {
        fail(`sky.objects[${i}]: world must be one of ${SKY_WORLDS.join(', ')} (how the zoom screen draws it), "jupiter" by default.`);
      }
    });
  }
}

/** The asteroids that pass the ship in a chapter, and the looks (the camera turning aside and back). */
function validateLooks(chapter, where, fail, isNumber) {
  const flybys = chapter.flybys ?? [];
  const ids = new Set();

  flybys.forEach((flyby, i) => {
    const at = `${where}.flybys[${i}]`;

    if (typeof flyby?.id !== 'string' || !SLUG.test(flyby.id)) {
      fail(`${at}: id must be lowercase words joined by dashes.`);
    }

    ids.add(flyby?.id);

    if (!isNumber(flyby?.closestAt) || flyby.closestAt < 0 || flyby.closestAt >= chapter.duration) {
      fail(`${at}: closestAt must be inside the chapter (0 to ${chapter.duration}s).`);
    }

    for (const field of ['closestKm', 'speedKmS']) {
      if (!isNumber(flyby?.[field]) || flyby[field] <= 0) {
        fail(`${at}: ${field} must be a positive number.`);
      }
    }

    if (!['left', 'right'].includes(flyby?.side)) {
      fail(`${at}: side must be left or right.`);
    }

    if (!Array.isArray(flyby?.sizeKm) || flyby.sizeKm.length !== 3 || !flyby.sizeKm.every((x) => isNumber(x) && x > 0)) {
      fail(`${at}: sizeKm must be three positive numbers (length, width, height).`);
    }
  });

  let previousEnd = 0;

  [...(chapter.looks ?? [])].sort((a, b) => a.at - b.at).forEach((look, i) => {
    const at = `${where}.looks[${i}]`;

    if (!isNumber(look?.at) || look.at < 0 || look.at >= chapter.duration) {
      fail(`${at}: at must be inside the chapter (0 to ${chapter.duration}s).`);
      return;
    }

    if ((look.turn !== undefined && (!isNumber(look.turn) || look.turn <= 0)) || (look.hold !== undefined && (!isNumber(look.hold) || look.hold < 0))) {
      fail(`${at}: turn must be positive and hold must not be negative (seconds).`);
      return;
    }

    if (look.fovDeg !== undefined) {
      fail(`${at}: fovDeg is not allowed: a look turns the camera like a head, the lens never changes (show small things on a zoom screen).`);
    }

    if (look.track !== undefined) {
      if (!ids.has(look.track)) {
        fail(`${at}: track "${look.track}" is not an asteroid of this chapter.`);
      }
    } else if (!isNumber(look.yawDeg) || (look.pitchDeg !== undefined && (!isNumber(look.pitchDeg) || Math.abs(look.pitchDeg) > 90))) {
      fail(`${at}: needs yawDeg (and optionally pitchDeg, -90 to 90), or track.`);
    }

    if (look.at < previousEnd) {
      fail(`${at}: starts at ${look.at}s while the previous look lasts until ${previousEnd}s (it overlaps).`);
    }

    if (look.stay !== undefined && look.stay !== true) {
      fail(`${at}: stay must be true when present.`);
    }

    const end = look.at + lookSeconds(look);

    if (end > chapter.duration) {
      fail(`${at}: is not over when the chapter ends (${end}s > ${chapter.duration}s).`);
    }

    previousEnd = look.stay === true ? Infinity : Math.max(previousEnd, end);
  });
}

export const ZOOM_CORNERS = ['top-left', 'top-right'];

/** The moons that circle the body in a chapter, and the zoom screens that magnify something too small to see. */
function validateMoonsAndZooms(chapter, where, fail, isNumber, objectIds) {
  const taken = new Set([...objectIds, ...(chapter.flybys ?? []).map((f) => f?.id)]);

  (chapter.moons ?? []).forEach((moon, i) => {
    const at = `${where}.moons[${i}]`;

    if (typeof moon?.id !== 'string' || !SLUG.test(moon.id)) {
      fail(`${at}: id must be lowercase words joined by dashes.`);
    } else if (taken.has(moon.id)) {
      fail(`${at}: id "${moon.id}" is already used by a sky object, an asteroid or another moon.`);
    }

    taken.add(moon?.id);

    if (!isNumber(moon?.orbitKm) || moon.orbitKm <= 0) {
      fail(`${at}: orbitKm must be a positive number (the radius of its circular orbit around the centre of the body).`);
    }

    if (!Array.isArray(moon?.sizeKm) || moon.sizeKm.length !== 3 || !moon.sizeKm.every((x) => isNumber(x) && x > 0)) {
      fail(`${at}: sizeKm must be three positive numbers (length, width, height).`);
    }

    if (!isNumber(moon?.phaseDeg) || !isNumber(moon?.degPerSecond)) {
      fail(`${at}: phaseDeg (where it is at the start of the chapter) and degPerSecond (how fast it moves in the video) are required numbers.`);
    }
  });

  const known = new Set([...taken]);

  (chapter.zooms ?? []).forEach((zoom, i) => {
    const at = `${where}.zooms[${i}]`;

    if (!known.has(zoom?.object)) {
      fail(`${at}: object "${zoom?.object}" is not a sky object, an asteroid or a moon of this chapter.`);
    }

    if (!isNumber(zoom?.at) || zoom.at < 0 || zoom.at >= chapter.duration) {
      fail(`${at}: at must be inside the chapter (0 to ${chapter.duration}s).`);
    }

    if (zoom?.duration !== undefined && (!isNumber(zoom.duration) || zoom.duration <= 0)) {
      fail(`${at}: duration must be a positive number of seconds.`);
    }

    if (zoom?.corner !== undefined && !ZOOM_CORNERS.includes(zoom.corner)) {
      fail(`${at}: corner must be one of ${ZOOM_CORNERS.join(', ')}.`);
    }
  });
}
