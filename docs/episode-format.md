# Episode format (`episodes/<slug>/episode.json`)

`npm test` validates it (`lib/episode.js`); every rule has a message that says what to fix.

## Chapter
`id`, `title` (YouTube chapter), `duration` (>= 10 s), `mood` (`calm`, `wonder`, `deep`), `camera` (`from`, `to`, `ease`), `lines`, and optionally `targets`, `lens`, `sensors`.
The end of a chapter's camera must be the start of the next one.

- **lines**: `{ at, text, kind: title|status|fact, source }`; a `fact` needs an https `source`. Typed at 34 characters/second, never overlapping.
- **targets**: `{ at, lonDeg, latDeg, radiusKm, duration = 6 }`. Corner brackets on a surface spot (the radius sizes them). Give several with the same `at` to target several things at once (6 at most). No text: the line being typed says what it is. Longitudes are east-positive; the maps are centred on 0.
- **lens**: `{ at, duration = 8, epoch: lava|archive|molten, label (<= 44 characters), lonDeg, latDeg }`. One at a time. Open it at the `at` of the line that talks about the past. `lava` = dark plains glowing; `archive` = grainy black and white, like an old probe photo; `molten` = glowing crust (a reconstruction: say so in the label).
- **photos**: `{ at, duration = 8, asset, label (<= 44 characters), kicker?, focus? }`. The photo window: a real picture (an archive map, a photograph) in the square of the time lens, with the same header (the `kicker`, `PHOTO` by default, 14 characters at most: say what the picture is when it is not a photograph, `NASA IMAGE` or `MAP`; and the label). `asset` names an asset of the episode: a picture with a `convert` width (and a height in the proportions of the original, or no height at all: the picture then keeps its own proportions, for a photo whose size you have not seen) (the window crops it to a square around `focus`, `{ x, y }` from 0 to 1, the middle by default). One window at a time: photos and lenses never overlap in time, and a target must not hide behind it. Only use a picture whose licence allows it, and put the credit in the asset (it ends up in the description).
- **sensors**: `{ mode: infrared, from, to }` in chapter seconds. `from: 0` = already on when the chapter starts (no fade in); no `to` = stays on until the chapter ends (no fade out). Use it where the camera is over the night side. The Sun is fixed: it lights longitude ~56 degrees east, so the dark side is around longitude 236.
- **previews** (episode level): `{ name, chapter, at }`: stills the Preview workflow renders.

## Thumbnails (`thumbnails`, episode level, optional)
Up to **three** YouTube thumbnails (what YouTube's A/B test accepts). The **first is the default**: the content manager sets it through the API.
The others are for the A/B test, which YouTube only offers in Studio (desktop), so they are added by hand there.
Each one is its own picture (the 3D body with the HUD off), not a frame of the video. **Every long (landscape) episode designs them** (at least a default and one variant; a test enforces it):

`{ name, body?: id, camera: {altitudeKm, lonDeg, latDeg}, shift?: {x, y}, infrared?: bool, text?: {lines, side?, vertical?} }`

- **body**: the id of one of `episode.bodies` (the asteroid belt's `ceres`, `vesta`), the episode's own body when absent. The radius, the flattened axes, the Sun and the maps are those of that body; the altitude counts from its surface, and its size on the picture is its widest extent.

- **camera**: the same camera as the chapters (it looks at the centre of the Moon). Lower the altitude to make the Moon bigger: its diameter must
  cover at least **70% of the picture height** (about 3,500 km gives 75%).
- **shift**: moves the Moon off the centre, as a fraction of the picture (-0.35 to 0.35; `x` negative = left). It makes room for the text.
- **A lit side**: unless `infrared` is on, the camera must see a body that is at least 35% lit (the Sun is not at the same longitude for every body: Moon ~56 E, Mars ~-100, see `body.sun`; longitude = atan2(sun x, sun z)). `npm test` says how much is lit.
- **infrared**: the infrared imager look (use it on the night side, longitude about 236 for the Moon).
- **text**: at most 3 `lines`, **5 words**, **28 characters** in all, upper case, no `<` `>`, **no number** (a number on a thumbnail must first be a sourced fact in a chapter).
  `side` (`right` by default or `left`) and `vertical` (`middle` by default, `top`, `bottom`). The text is as big as its column (40% of the width)
  allows, at least 9% and at most 16% of the picture height; it is white with a black outline on a dark veil (`STYLE` in `lib/thumbnails.js`).
  It must not sit in the bottom right corner (YouTube's duration badge) nor over the Moon.
- To test one thing at a time, vary one thing: the Moon episode has A (a hook), B (the same picture without text) and C (the infrared night side); Mars has A ("WHY IS MARS RED?" over the canyon face), B (the same without text) and C (the Tharsis face, "GIANT VOLCANOES"); the asteroid belt has A (Ceres, "WHAT'S SO BRIGHT ON CERES?"), B (the same without text) and C (Vesta, "VESTA'S GIANT BASIN"). A hook must be paid off by a sourced fact in the episode.

`npm test` refuses a thumbnail whose Moon is too small, whose text is too small, in the badge corner or over the Moon, and
`node scripts/plan.mjs --episode <slug>` lists them. `metadata.json` gets `thumbnails: [{variant, name, file, default, text}]`;
`thumbnailAtSeconds` stays as a fallback for an episode without `thumbnails`. `scripts/thumbnails.mjs` draws them (`out/thumbnails/thumbnail-a.png` and `.jpg`, `report.txt`); the render workflow puts the JPEGs in the episode artifact next to `thumbnail.jpg`.

## Sound
The soundtrack is synthesised from the chapter moods. A bass joins at one third of the episode and a second, higher pad at two thirds (`lib/audio/soundtrack.js`, both very quiet). Typing sounds are put on the exact video frame where each character appears: the first letter of a line or sentence has a tick an octave
higher and louder, the following ticks are about 9 dB softer. The music is stereo (every note is three voices: -14 cents panned left, natural in
the centre, +14 cents panned right), it starts with a sub hit (a saw on the root note through a resonant low-pass sweeping 300 -> 50 Hz in 300 ms, 2 s decay) and the effects stay centred. Levels are set by
`scripts/audio.mjs` with two separate controls in `lib/audio/mix.js`: the effects sit `sfxBelowMusicLu` under the music (momentary loudness) and the
whole is brought to `targetLufs` (integrated), with a peak ceiling.


## The GPS (automatic)

The HUD has a small navigation panel (bottom right, marked by a compass icon) that needs nothing in the episode JSON. It has a
visual area and, under it, one row: the coordinates and near/far side on the left, the **altitude** on the right (there is no
separate altitude panel).

- **Far away (above 4,000 km): the Earth-Moon route.** A tiny 3D Earth (turning slowly, painted from a seed in `lib/earth.js`) and
  Moon (near side towards the Earth), joined by a slowly blinking line (3 s period, never fully out) with the ship on it. The line is
  **dark grey behind the ship (distance covered) and light grey in front of it (what is left)**; the axis is logarithmic.
- **Close up (below 2,800 km): the Moon map.** A flat map of the Moon with the area the camera sees and the **planned trajectory**:
  the camera path of the whole episode (`lib/trajectory.js`), with the same blinking line, dark grey where the ship has been and
  light grey where it is going, cut where it crosses the 180th meridian. The Earth-Moon line is hidden here. The ship points along its path.
- **Transition (between 4,000 and 2,800 km): a zoom.** Coming down, the route view zooms onto the Moon: it grows and drifts to the
  middle while the Earth, the line and the captions sweep off, and it turns to face us. Once it nearly fills the area, the flat map
  comes in over it, a little enlarged, and settles to its size, as if the zoom were carrying on into the surface. Going back up
  (the end of the episode) is the same zoom backwards. The one ship glides from its place on the route to its place on the trajectory.
  It is all one function of the altitude (`zoomPhases` in `lib/gps.js`), so both directions always match.

- **Targets on the map:** every target shown on the Moon (see `targets` above) is also marked on the Moon map, at the same longitude and
  latitude, for the same time: a small corner bracket with a centre dot that closes in as the target locks on and fades out with it
  (`mapTargets` in `lib/gps.js`). Its size follows the target's `radiusKm` (6 to 14 px, a marker, not an outline). Nothing to add to the episode.

- **Leaving the Moon:** once the closest approach is over (the end of the lowest stretch of the camera path, found automatically by
  `journeyPhase` in `lib/trajectory.js`; nothing to write in the episode), the ship has no destination any more. The far view then has **no
  Earth and no route line**: only the Moon at the left and the ship in space to its right, pointing away from it and drawn further away
  the higher it goes (log scale, `departureLayout` in `lib/gps.js`). The zoom between the map and this view is the same one, run backwards.

- **Corner icon** (top left of the visual area, no row of its own): on the route, the **Sun direction**: a sun with an arrow on a ring
  around it, where we are and pointing at the Sun. Its direction is the one lighting the 3D Earth and Moon (`SUN_LIGHT`), so the two always
  agree. On the Moon map it crossfades to a **compass** (north up: the map is fixed). Both are static in this episode, since the real
  direction barely changes over a few minutes, but both take their angle as a parameter (`sunMarker(sunAngle)`, `compassNeedle(heading)`)
  for future episodes that travel far or turn the view.

Logic is in `lib/gps.js` (`routeStripLayout`, `shipBetween`, `routeBlink`, ...) and `lib/trajectory.js`. Layout, font sizes and the colour
palette live in `lib/layout.js` (`gpsLayout`); `test/readability.test.js` checks WCAG AA contrast (4.5:1) of text on the brightest Moon behind
the dark panels, the contrast of the two greys, a minimum text size, that the GPS content fits its panel (and the widest coordinates sit
beside the biggest altitude) and that no panel overlaps another. Targets must also stay clear of every panel (`test/targets-visible.test.js`).

## A journey (a long way between two bodies): the Mars episode

All of these are optional; an episode without them is the Moon episode, unchanged. See `episodes/mars/episode.json`.

- **`body.palette`** (`moon`, `mars`, `rock`, `jupiter` or `saturn`): the look of the procedural stand-in texture. **`body.sun`**: the direction of the Sun (x right, y up, z towards a camera at longitude 0); pick it so the regions the episode visits are lit.
- **`route`** `{from: {name, kind: moon|earth}, to: {name}, distanceKm}`: what the GPS route strip shows (default: Earth to Moon). The axis is logarithmic between the two ends; the switch from route to map happens at the same number of *body radii* as for the Moon (`gpsView`). The first chapter should start at `distanceKm`: the ship then starts on the left end. Once the closest approach is over (the ship is leaving) the GPS shows only the body, captioned with `route.to.name`, and the ship moving away from it, as for the Moon (`departureLayout`, whose body radius comes from `route.sizes.to`).
- **`enlarge`** `{startDiscFraction, naturalBelowKm}` (**legacy: a new episode must not use it**; worlds keep their true size and distance, a far one is a point of light, and the ship's speed fits the time: see "True sizes and distances" in `AGENTS.md`; `test/true-distances.test.js` enforces it): a body tens of millions of km away cannot be seen with a normal lens, so the camera is **drawn** nearer than the altitude says: at the start altitude the body covers `startDiscFraction` of the picture height, then grows steadily (equal steps in "times closer") until `naturalBelowKm`, below which the true altitude is used, with no jump (`apparentAltitudeKm`, `lib/gaze.js`). The lens never changes (50 degrees) and the altitude readout and the GPS keep the true distance. Say so in the log ("MARS SHOWN ENLARGED ON THE MAIN SCREEN").
- **`sky`** `{stars, objects: [{id, lonDeg, latDeg, magnitude, texture?, world?}]}` (`world`: `jupiter` by default, a banded giant planet, or `earth`, a tilted sphere with continents and oceans, what the zoom screen draws): a seeded star field and planets seen as points at infinity. `lonDeg`/`latDeg` are a direction in the same convention as the camera. To place an object *where the camera will find it*, compute the camera basis at the moment of the look with the intended yaw/pitch and take `directionLonLat(basis.forward)` (`lib/sky.js`).
- **`flybys`** (per chapter) `{id, closestAt, closestKm, speedKmS, side: left|right, sizeKm: [l, w, h], heightKm?}`: an asteroid that passes the ship. It comes from ahead, is closest at `closestAt`, and falls behind. It is a stylised procedural body (`lib/asteroid.js`) at the published size, **not spacecraft data**: say so in the description. Mind the Sun: an asteroid on the side away from the Sun is backlit.
- **`looks`** (per chapter) `{at, turn?, hold?, yawDeg?, pitchDeg?, track?}`: the camera turns aside and back **like a head**: the lens and the position never change (a `fovDeg` is rejected), so the body keeps its size and simply slides across the picture; it may leave the frame if that is what a real turn would do. The camera swings by `yawDeg` (to the right, degrees) and `pitchDeg` (up) over `turn` seconds, eased at both ends, holds for `hold` seconds, and returns. With `track: <flyby id>` the camera follows the asteroid instead. A look lasts `2 * turn + hold` seconds (defaults 3 and 4), never overlaps another and ends inside its chapter. The wide lens sees 40 degrees to each side: anything further out (Jupiter, Deimos) is found only by turning.
- **`moons`** (per chapter) `{id, orbitKm, sizeKm: [l, w, h], phaseDeg, degPerSecond, brightness?}`: a moon on a circular orbit in the equatorial plane of the body (Phobos, Deimos). It is drawn as a small dot (it is far too small to show a shape), hidden when the body is in front of it. `degPerSecond` is video time, not real time: keep the real ratio between moons. Sizes and orbits are published values; the shape is stylised.
- **`zooms`** (per chapter) `{object, at, duration?, corner: top-left|top-right}`: the tool for what is too small to see. A HUD screen under the REC / title panels (in a portrait Short: in the slot of the time lens and of the photo window, `corner` ignored, one window at a time) shows a magnified view of a sky object, an asteroid or a moon (a planet disc with its moons for Jupiter, a tumbling rock for a moon), joined by a dashed line to where the object is in the main picture. It is shown only while the object is in the picture and visible; choose the corner on the object's side so the line does not cross the body. Say so in the description: the magnified views are stylised, not spacecraft imagery.
- **Targets on objects**: `{object: <sky object or flyby id>, at, duration?}` puts the brackets on Jupiter, the asteroid or a moon (no `lonDeg`/`latDeg`/`radiusKm`).
- **Real models and maps for every object.** Beyond `color` (the body's map), `assets` can hold other files, named freely: a **shape model** (a PDS vertex-facet table, `.tab`: first line vertices and plates, then `x y z` per vertex in km and three vertex numbers per plate; ids and 0/1-based numbering are tolerated, see `lib/shape.js`) or a **map** of another world. An asteroid or a moon points at its shape with `"model": "<asset name>"` (`flybys[]`, `moons[]`, and the main `body` of an episode: `body.sizeKm` then gives the three extents, as in `psyche-metal-world`), a sky object at its map with `"texture": "<asset name>"` (`sky.objects[]`). A file that is not an image has no `convert` and is installed as it is; a `.tab` is parsed when it is downloaded, so a wrong file fails there with a clear message. With `--procedural`, or for an object without `model`/`texture`, a stylised stand-in is drawn: use that only when no real data exists, and say so in the description. A **main body** with no shape model at all can be a stand-in rock: `body.stylised: true` plus `sizeKm` (see `jupiter-trojans`: Jupiter is then a `sky` object, a point of light with a bracket, since it is about 5 AU away). **`body.relief: true`** (on a body with a `model` and no map, e.g. Hyperion) shades the shape where it is hollow: `reliefOf` (`lib/shape.js`) compares each vertex's distance from the centre with its smoothed neighbourhood, and craters come out darker and a little redder, rims a little lighter. **`body.jets`** `{sources: [[lon, lat], ...], heightKm}` (a body, or `episode.body`): ice grains rising in a fan from each vent and fading with height, redrawn at every frame (`lib/jets.js`); a drawing aid, say so in the description. **`sensors[].mode`**: `infrared` (the night side) or `nearinfrared` (a grey picture with the badge `938 NM IMAGER ON`, for a world seen through haze). **`assets.<name>.fallbackUrls`**: a list of https addresses `fetchAsset` tries, in order, when `url` fails (use it when a file's exact address could not be confirmed); the cache stays keyed on `url`. With `--procedural`, a body that declares a `model` is drawn as the stylised rock at its `sizeKm`.
- **`assets.<name>.convert.tool`** (`ffmpeg`, default, or `vips`): use `vips` (package `libvips-tools`, installed by the workflows) for maps too big or too oddly stored for ffmpeg. The Mars colour map (USGS Viking mosaic, 23,059 x 11,530) uses it. **`convert.longitude`** `{positive: "east"|"west", leftEdgeDeg}` (`longitudeRoll` in `lib/convert.js`; both converters: ffmpeg in its filter, vips as thumbnail, flip, wrap, copy steps, `conversionSteps`) describes a source map that is not centred on longitude 0 with east positive: the converter mirrors it when it is west-positive and rolls it so that -180 east is at the left edge. `leftEdgeDeg` is the longitude of the left edge in the source's own convention: 0 for a 0 to 360 map (the USGS Titan mosaic, west-positive: `{west, 0}`), -180 for a -180 to 180 one (the USGS Iapetus and Tethys mosaics, west-positive: `{west, -180}`; the Enceladus mosaic is east-positive from 0: `{east, 0}`). Saturn's moons are west-positive in the IAU gazetteer, so a target's `lonDeg` is minus the published west longitude. `elevation` is optional: a body without it is drawn without relief.

Everything on screen that depends on the camera (drawn altitude, gaze, asteroid, moons, sky, targets, zoom screens) is computed once in `lib/scene.js` (`sceneAt`), used by the renderer and by the tests.

## Several stops (the asteroid belt episode)

A journey that visits several worlds lists them in `episode.bodies`; `episode.body` stays the default body (id `main`: the first stop). See `episodes/asteroid-belt/episode.json`. All of it is optional: an episode without `bodies` is unchanged.

- **`bodies.<id>`** `{name, radiusKm, axesKm?, palette?, sun?, rings?, color?, elevation?, model?, sizeKm?, route?, enlarge?, brightness?, spinRadPerSecond?}`. `radiusKm` is the mean radius (the camera altitude counts from it). `axesKm` = three **semi-axes** (towards longitude 90, towards the pole, towards longitude 0; keep the first and the last equal): the world is drawn as an ellipsoid with the real normals, and target brackets, their visibility (`mu`) and the horizon follow it (`lib/bodies.js`, `projectSurfacePoint`). `color` / `elevation` name assets (an equirectangular map centred on longitude 0, east positive). `model` names a shape-model asset (a vertex-facet `.tab`, DAMIT files included) for a world with no map (16 Psyche): it is scaled so that its longest side is `max(sizeKm)` (DAMIT units are arbitrary), turns slowly and is painted plain; no surface targets on it. `parent` `{body, distanceKm}` (optional) draws another body of the episode, at its true size, straight behind the camera's far side at `[0,0,distanceKm/radius]` (a tidally locked moon with its planet on the longitude-0 axis: from longitude 180 the planet is behind the moon, from longitude 0 it is behind the ship); `scene.parent` carries its screen projection, and the clip distance reaches it. `distanceKm` must exceed both radii, and `body` must be another body of the episode. `route` and `enlarge` are the same as at the episode level but belong to this body: the GPS strip runs from `route.from` (kind `earth`, `moon`, `mars`, `rock`, `jupiter` or `saturn`) to this body, and the enlargement counts from the first altitude of the body's first chapter. `palette: "rock"` is the grey stand-in used by `--procedural`; `palette: "saturn"` is the pale-gold banded stand-in of Saturn (NASA has published no global cloud map of it: the episode names the stand-in in its description), and gets the same cloud-detail layers as Jupiter; `palette: "jupiter"` is the banded stand-in of a gas giant (a gas giant has no surface: the altitude counts from its 1-bar level, `radiusKm` is the volumetric mean radius and `axesKm` the fact sheet's equatorial and polar radii; a `jupiter` body also gets, over its map, an on-screen sharpening and two procedural cloud-streak layers, a coarse and a fine one, `detailOf` in `lib/bodies.js`, so close views are not a smooth blur; keep the ship above 32,000 km: the best global maps are about 120 km a pixel and the stretch is what blurs). `rings` (the main `body` or a `bodies.<id>`) `{source, color?, measured?, bands: [{id, innerKm, outerKm, opacity}]}` draws a ring system as a flat disc in the equatorial plane (`lib/rings.js`, `RingsMesh` in `remotion/Moon.jsx`): radii in km from the centre, from the inside out, each band starting where the last ends, `source` the page that states them; the planet's shadow falls on the rings. `opacity` (above 0, at most 0.5) is a **drawing choice**, not a measurement: faint real rings would not show, so the episode must say they are drawn brighter than they are (a log line and the description note). Rings that really are bright (Saturn's) are **not** drawn brighter than real: they say `rings.measured: true`, which lifts the limit to 1 (derive each opacity from a published optical depth as 1 - e^-tau and say so; measured rings also get ringlet noise, a lit and an unlit face, the planet's shadow on the rings and the rings' shadow on the planet); `rings.color` (a hex colour such as `#e6d8bd`, default a warm tan) is the colour of the ice. `episodes/saturn` is the model: the C and B rings, the Cassini Division and the A ring at NASA's radii.
- **`chapter.body`**: the body the chapter's camera flies around (default: the main body). The camera, GPS, trajectory map, sun, textures and enlargement are all those of that body.
- **`chapter.ahead: {body}`, `chapter.enlarge`, a look with `stay: true`**: how the ship flies from one world to the next with no cut (`lib/transit.js`). The chapter that leaves a world says which body is ahead; the next chapter must be around that body. The destination is drawn in the same picture, behind the ship, at its true distance (or at the size the next chapter starts with, when that chapter has an `enlarge`: the asteroid belt episode has none, every world is at its true size and a far one is a point of light, `lib/dots.js`); the chapter ends on a look `{yawDeg: 180, stay: true}` (the ship turns round and keeps facing it), and the Sun turns smoothly from the Sun of the world it leaves to that of the world it reaches. `chapter.enlarge` `{startDiscFraction, naturalBelowKm, startAltitudeKm}` (optional) replaces the body's enlargement in that chapter: anchored at the *far* altitude, it makes the world the ship leaves shrink to a small disc as it climbs. The validator checks that the camera ends and starts **over the equator**, on opposite longitudes (180 degrees apart: the line between the two worlds), and that the distances add up: the radius of the origin plus the last altitude plus the first altitude of the next chapter plus the radius of the destination is the route's `distanceKm` (within 2%). The GPS of such a chapter shows the route of that leg, the world it leaves at the left end, with the progress measured to the destination, so the ship carries on into the next chapter; `route.from.body` (`main` or a body id) names the world the route starts from, to draw its own maps on the little globe.
- **`solarMap`** (episode) and **`chapter.solarMap: {at, duration?}`**: the map of the region, used as the GPS while the ship travels between two worlds (`lib/solarmap.js`, `BeltMap` in `remotion/Gps.jsx`): `{label, orbits: [{name, au, angleDeg?}], belt: {name?, innerAu, outerAu}, stops: [{body, au}], swarms: [{name?, au, angleDeg}]}`. The window says when it replaces the route strip of the GPS (a chapter without one keeps the strip): it fades in unless it starts at 0, and fades out unless it lasts to the end of the chapter, so that consecutive chapters of one leg show the same map without a blink. The map is zoomed on the leg (the chapter's `ahead`, or the approach's own route; after the last stop, the way to the last orbit): origin left, destination right, the readout says DISTANCE TO DESTINATION (the altitude above the world ahead; the same number the next chapter shows as its altitude). The stops are drawn on one ray from the Sun at the distances of their orbits (the legs must match the routes of the GPS within 10%): it is a chart of distances from the Sun, not of where each body is on that day. A swarm with a `name` that falls outside the zoomed map is flagged at the edge where its orbit leaves it.
- The GPS map and the departing / arriving phase are computed per body (`trajectorySamples(episode, step, bodyId)`).

## Shorts (portrait episodes)
A Short is an episode of its own (`episodes/<slug>/`) with `video` set to **1080x1920**; everything above applies, with these differences (see `AGENTS.md`, "Shorts are portrait"):
- A **line** is **29 characters or fewer**, the `> ` included (the log holds 31 columns, the cursor needs two). Split a sentence over two consecutive lines of the same source when it is longer.
- A lens **label** is **30 characters or fewer** (the limit of 44 above is for the landscape header).
- The camera is the portrait lens (65 degrees): the whole body is in the frame above about 3,400 km of altitude for the Moon, and it overflows the sides below.
- Targets must be clear of the HUD inside the safe box: aim the camera a few degrees away from them (a body is centred higher than the middle of the picture, and the GPS covers its lower right).
- The last chapter ends with the sign-off of the long episodes: the line `> END OF TRANSMISSION` (kind `status`), then `> ANNOTATED SKY` (kind `title`), the last one finished typing at least 2 s before the end of the Short.
- No `thumbnails` (they are landscape pictures): the render workflow checks it (`scripts/has-thumbnails.mjs`) and does not download a thumbnails artifact for a Short. The description is still the episode one for now.
- `npm test` checks all of this on every portrait episode.

## Metadata without a render

`node scripts/metadata.mjs --episode <slug> [--call-to-action "..."] [--out out/metadata]` writes `metadata.json` exactly as the assembly
does (same function, `metadataDocument` in `lib/metadata.js`) but without rendering anything: it only reads `episode.json`. The call to
action is the sentence that closes the opening of the description; by default "Where should we go next? Tell us in the comments!". A custom
one must be a single line of 500 characters or fewer without `<` or `>`; an empty one means the default. The `Episode metadata` workflow
(`.github/workflows/metadata.yml`, inputs `episode` and `call_to_action`) runs the same script and uploads `metadata-<slug>`, so the content
manager can give an episode already on YouTube a description that points to the next stop.

## Language

An episode is rendered in one language. Every episode is written in English; it is also available in a language when its `episode.json` holds a
translation into it (`translations`, below; `availableLanguages` in `lib/language.js`).

**Rule: every new episode, long or short, is made in every available language.** The available languages are the ones with a catalog in `lib/i18n/`
(today English and Spanish). A new episode (a long landscape episode or a portrait Short) is finished only when it holds `translations.es` as well as
its English text, in the same change; a language is never left "for later". Today every episode in `episodes/` is available in `en` and `es`, and
`npm test` fails for an episode that is missing one. When a language is added to the project, all the existing episodes are translated in the same change.
`node scripts/plan.mjs --episode <slug> [--language <code>]` and the `language` input of the `Render episode` workflow (optional, default `en`) check
it before anything renders: no language, an empty one or `en` passes; a language the episode has passes; any other code (`fr`, or any language the episode has no translation for) fails with
`Episode "<slug>" is not available in "fr" (available: en, es).`, and so does a value that
is not a language code (`EN`, `en-us`, `english`: a lowercase two-letter code, optionally with an upper-case region such as `pt-BR`). The
check is in the `plan` job, which every other job needs, so a refused language costs seconds and renders nothing. The language is free
text, so the workflow passes it through the environment, never in the command line.

### The texts that are not episode text

Everything the viewer reads that does not come from `episode.json` lives in a catalog per language: `lib/i18n/en.js` (the reference) and
`lib/i18n/es.js`, read with `t(language, key, params)` (`lib/i18n.js`). That is the HUD labels (`REC`, `ALTITUDE`, `DISTANCE TO DESTINATION`,
`TIME LENS`, `ZOOM`, `IR IMAGER ON`, the default `PHOTO` kicker), the GPS words (`EARTH`, `MOON`, `NEAR SIDE`, `NORTH`, `ASTEROID BELT`...), the
letters of the coordinates (`N S E W`, `O` for west in Spanish), the number separators (`384,400` and `8.4` in English, `384.400` and `8,4` in
Spanish) and the frame of the video description (welcome, `This stop:`, call to action, `Chapters`, `Sources of the facts`, credits, disclaimer).
The name of the project is one of them: `Annotated Sky` in English, `Cielo Anotado` in Spanish (`brand.name`). What stays in the episode and is
translated with it (see below): the typed log lines, chapter titles, lens and photo labels, `description.stop` and the keywords, the credits, the
thumbnails, and the sign-off lines `> END OF TRANSMISSION` / `> ANNOTATED SKY` (the names of a route and of the stops of a journey: not yet).

The Remotion components take a `language` prop (`en` by default; the render props carry it, see `renderFrames` / `renderStill`), the lib functions
an optional `language` argument, and `buildMetadata(episode, { language })` writes the description in it. `npm test` checks that every language has
the same keys and placeholders, that nothing is left in English in Spanish (except the words that are the same), that the labels fit their place in
landscape and in portrait (the IR badge, the line under the coordinates, the distance label) and that no catalog text is written in `lib/`,
`remotion/` or `scripts/` any more. **Having the texts in a language does not make an episode available in it**: an episode is available in a language only
when it has a translation (next section). Every episode has its Spanish one, and a new episode must be made with it (rule above).

To add a language: copy `lib/i18n/en.js`, translate the values (keep the `{placeholders}`), register it in `lib/i18n.js`, run `npm test` (it tells which label does
not fit), then translate **every** episode (long and Shorts) into it: `npm test` refuses an episode that is not available in every language.

### Translating an episode

The translation is part of `episode.json` (`translations.<language>`, so that the file stays the whole content of the episode and the asset cache key
still follows it). It holds texts only: the timings, kinds, sources, cameras and targets are the English episode's, so every language has the same
frames. Texts are matched by chapter id and by position (line 3 of a chapter is line 3 of its translation):

```json
"translations": { "es": {
  "title": "...",
  "description": { "stop": "...", "note": "...", "keywordsParagraph": "...", "hashtags": ["#luna"], "tags": ["..."] },
  "assets": { "color": { "credit": "..." } },
  "thumbnails": [ { "text": { "lines": ["..."] } }, null ],
  "chapters": { "departure": { "title": "...", "lines": ["> ...", "> ..."], "lens": ["label"], "photos": [{ "label": "...", "kicker": "..." }] } }
} }
```

`thumbnails` has one entry per thumbnail (`null` for one without text), `lens` and `photos` one per lens or photo of the chapter (omit them when it has none).
`validateEpisode` checks the whole translation, then the episode **in that language** as any episode (a Spanish line that is typed past the start of the
next one, a thumbnail over five words...). `lib/translation.js` also refuses: a missing or extra chapter, line, lens, photo, credit or thumbnail; any key that is
not a text; **a number that is not the English one** (separators aside: `1,737.4` is `1.737,4`), because a fact keeps the number its source gives. The names of a journey
are translated too, when the episode has them: `body: {name}`, `route: {from: {name}, to: {name}}`, `bodies: {id: {name, route?}}` and
`solarMap: {label, orbits: [names], belt: {name}, swarms: [name | null]}` (a swarm that has no name in English stays `null`); a map caption is at most
10 characters (`HIGH ORBIT` is `ÓRB. ALTA`).

Rules a translation has to respect, because the layout is the same: a log line is at most 55 characters with its `> ` in landscape (31 in portrait: Shorts);
a chapter title about 30; a lens label 44; a thumbnail 3 lines, 5 words, 28 characters and a longest line that keeps the text at 9% of the height
(`INFRARROJO` is too long for that: the Moon says `VISTA EN IR`). Write the sign-off in the language, under the name of the project in that language
(`> FIN DE LA TRANSMISIÓN`, `> CIELO ANOTADO`). In Spanish, "billion" is `MIL MILLONES` (a `billón` is a million million). Every script that renders or describes an
episode (`plan`, `render-segment`, `stills`, `thumbnails`, `audio`, `assemble`, `metadata`) takes `--language`, and so do the workflows (`Render episode`,
`Preview stills`, `Episode metadata`: input `language`, `en` by default, passed through the environment); check the look of a language with `Preview stills`
before a full render.



### Haze, unlisted chapters and gaps between ring bands

- `body.haze` `{color, opacity, limb?}` veils the surface from the eye (Titan); `chapter.haze` `{from?, to, at?, duration?}` lifts or restores it with a smooth step (`lib/haze.js`, `scene.haze`). A chapter without `haze` keeps the full haze.
- `chapter.inChapterList: false` leaves a chapter out of the description's chapter list (it belongs to the listed chapter before it) and lowers its minimum duration from 10 to 4 seconds.
- `rings.measured` rings may leave a gap between two bands (e.g. the Roche Division); bands may never overlap.
