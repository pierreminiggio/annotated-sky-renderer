// Checks an episode (episodes/<slug>/episode.json) before anything is rendered: a mistake found here costs nothing,
// the same mistake found by a two-hour render costs a lot.

import { EASES } from './camera.js';
import { CHARS_PER_SECOND, typingSeconds } from './hud.js';
import { CONVERTERS } from './convert.js';
import { lookSeconds } from './gaze.js';
import { EPOCHS, LENS_SECONDS, MAX_KICKER, PHOTO_SECONDS, SENSOR_MODES, TARGET_SECONDS } from './overlays.js';
import { MAIN_BODY } from './bodies.js';
import { validateThumbnails } from './thumbnails.js';

export const MOODS = ['calm', 'wonder', 'deep'];
export const PALETTES = ['moon', 'mars', 'rock']; // the look of the body when there is no texture (and of the procedural stand-in)
export const ROUTE_KINDS = ['earth', 'moon', 'mars', 'rock']; // the little globe drawn at the start of the route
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

  if (!Array.isArray(description.hashtags ?? []) || (description.hashtags ?? []).some((tag) => typeof tag !== 'string' || !/^#\w+$/.test(tag))) {
    fail('description.hashtags must be a list of #words.');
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

  validateJourney(episode, fail, isNumber);
  validateBodies(episode, fail, isNumber);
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

    if (asset?.convert?.tool !== undefined && !CONVERTERS.includes(asset.convert.tool)) {
      fail(`assets.${name}.convert.tool must be one of ${CONVERTERS.join(', ')}.`);
    }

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

    if (!isNumber(chapter?.duration) || chapter.duration < 10) {
      fail(`${where}: duration must be at least 10 seconds (YouTube chapters are at least 10 s long).`);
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

    validateOverlays(chapter, where, fail, isNumber, objectIds);
    validatePhotos(chapter, where, fail, isNumber, episode.assets ?? {});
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

  if (total > 3600) {
    fail(`The episode lasts ${Math.round(total)} s: more than one hour is not supported.`);
  }

  for (let i = 0; i + 1 < chapters.length; i++) {
    const a = chapters[i]?.camera?.to;
    const b = chapters[i + 1]?.camera?.from;
    const sameBody = (chapters[i]?.body ?? MAIN_BODY) === (chapters[i + 1]?.body ?? MAIN_BODY);
    const next = chapters[i + 1];

    if (next?.jump !== undefined && next.jump !== true) {
      fail(`chapters[${i + 1}] (${next.id}): jump must be true when present.`);
    }

    if (!sameBody && next?.jump !== true) {
      fail(`chapters[${i + 1}] (${next?.id}): the camera passes to another body (${chapters[i]?.body ?? MAIN_BODY} to ${next?.body ?? MAIN_BODY}): the chapter must say "jump": true (the picture fades through black).`);
    }

    if (sameBody && next?.jump === true) {
      fail(`chapters[${i + 1}] (${next.id}): "jump" is for a chapter that reaches another body; this one is around the same body.`);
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

    for (const field of ['color', 'elevation', 'model']) {
      if (body?.[field] !== undefined && !assets.includes(body[field])) {
        fail(`${at}.${field} "${body[field]}" is not an asset of the episode.`);
      }
    }

    if (body?.model !== undefined && !(Array.isArray(body.sizeKm) && body.sizeKm.length === 3 && body.sizeKm.every((x) => isNumber(x) && x > 0))) {
      fail(`${at}.sizeKm (length, width, height) is required with a model: the shape is scaled to its longest side.`);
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
function validatePhotos(chapter, where, fail, isNumber, assets) {
  const photos = chapter.photos ?? [];

  if (!Array.isArray(photos)) {
    fail(`${where}: photos must be a list.`);
    return;
  }

  const windows = (chapter.lens ?? []).map((lens) => ({ name: 'the time lens', at: lens.at, end: lens.at + (lens.duration ?? LENS_SECONDS) }));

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

function validateJourney(episode, fail, isNumber) {
  const body = episode.body ?? {};

  if (body.palette !== undefined && !PALETTES.includes(body.palette)) {
    fail(`body.palette must be one of ${PALETTES.join(', ')}.`);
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

    const end = look.at + lookSeconds(look);

    if (end > chapter.duration) {
      fail(`${at}: is not over when the chapter ends (${end}s > ${chapter.duration}s).`);
    }

    previousEnd = Math.max(previousEnd, end);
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
