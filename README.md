# annotated-sky-renderer

Renders the long-format Annotated Sky episodes (HUD-typed facts, a camera flying around a body, synthesized ambient
soundtrack) in GitHub Actions, so the server that publishes the content never runs a long script. The sibling project `annotated-sky-content-manager` starts the
workflow, polls it, downloads the final artifact and deletes the run.

## Layout
- `episodes/<slug>/episode.json`: the whole content of an episode (facts with sources, camera moves, assets, metadata). Validated by `lib/episode.js`.
- `lib/`: pure logic, no dependencies, unit-tested (camera, timeline, HUD typing, audio synthesis, metadata, assets, ffmpeg arguments). `lib/i18n/` holds every text that is not episode text, per language (`en`, `es`): see `docs/episode-format.md`, "The texts that are not episode text".
- `remotion/`: the picture (Remotion + three.js, one composition = one chapter).
- `scripts/`: what the workflows run (`plan`, `fetch-assets`, `render-segment`, `bench`, `audio`, `assemble`, `smoke`).
- `.github/workflows/ci.yml`: runs the tests (unit tests, then a 30-frame real render). Its only purpose.
- `.github/workflows/preview.yml`: manual; renders still images of key moments (`previews` in episode.json) with the real textures, in minutes. Download the `stills-<episode>` artifact to judge the look before a full render.
- `.github/workflows/benchmark.yml`: manual; measures seconds per close-up frame for several quality presets (see the BENCH lines in each job).
- `.github/workflows/render.yml`: `workflow_dispatch` with input `episode` (and optional `quality`, `scale`, `segment_frames`, `language`: `en` by default, and the run fails at once for a language the episode does not exist in: today `en` and `es`, for every episode); chapters are cut into segments rendered in parallel, then assembled. Final artifact: `episode-<slug>` containing `episode.mp4`, `thumbnail.jpg`, `thumbnail-a.jpg`... (when the episode designs thumbnails), `metadata.json`. Every other artifact (segments, thumbnails) is deleted at the end.
- `.github/workflows/metadata.yml`: `workflow_dispatch` with input `episode` and optional `call_to_action` (one line, replaces the default "Where should we go next? Tell us in the comments!" in the description). Writes `metadata.json` **without rendering** (about a minute: no ffmpeg, no Chrome) as the only artifact `metadata-<slug>`. It lets the content manager give an episode that is already on YouTube a new description, e.g. "Next stop, Mars: <link>". Locally: `node scripts/metadata.mjs --episode moon --call-to-action "..."`.

## Working on it
```
npm test                       # unit tests, no install needed
node scripts/plan.mjs --episode moon   # or: --episode mars
npm install && npm run studio  # preview in Remotion Studio (procedural Moon unless public/ has the textures)
```
Textures are not in git: `node scripts/fetch-assets.mjs --episode moon` downloads them (needs ffmpeg, and vips for Mars: `libvips-tools`) and prints their sha256;
paste the hashes into `episode.json` to pin them.

## Episodes
- `episodes/moon`: Approaching the Moon (~5 min).
- `episodes/mars`: Journey to Mars (~5 min): the GPS shows the trip from the Moon, an asteroid passes the ship, the camera turns aside (like a head) to reveal Jupiter, a zoom screen magnifies Jupiter and the moons Phobos and Deimos, then Tharsis and Valles Marineris. See `docs/episode-format.md`, "A journey".
- `episodes/asteroid-belt`: Crossing the Asteroid Belt (~4:40): Mars left behind, then Vesta, Ceres and 16 Psyche, each its own body, reached by flying there (true sizes: the ship flies there, a far world is a point of light that grows, the ship turns to face each stop; a map of the belt is the GPS on the way) (Dawn maps, a shape model), ending with Jupiter and its Trojan swarms ahead. See `docs/episode-format.md`, "Several stops".
- `episodes/mars-blue-sunset`: a 34 s portrait Short, "Sunsets on Mars are blue": Mars from high orbit with the Sun at the horizon of Gale Crater, Curiosity's sunset photo (NASA/JPL) in the photo window, and the dust explanation, all from NASA sources.
- `episodes/jupiter`: Exploring Jupiter and Its Moons (5:00, English and Spanish): Jupiter (no solid surface, flattened, a day of 9.9 hours), the Great Red Spot, auroras, radiation belts (shown in NASA photographs and artwork: they are not drawn) and rings (drawn in 3D at NASA's radii, brighter than real), then Io, Europa, Ganymede and Callisto, each its own body reached by flying there along their true orbit spacing, and a farewell about Jupiter's 115 moons. Same journey engine as the belt (`test/jupiter-journey.test.js`).
- `episodes/saturn`: Exploring Saturn and Its Moons (about 5:20, English and Spanish): Saturn (flattened, a painted stand-in since NASA has no global cloud map) with its rings drawn in 3D at NASA's radii and at real brightness (C, B, the Cassini Division, A) and NASA photos of the spokes and shepherd moons, then Mimas (Herschel), Enceladus (polar fractures and plumes), Tethys (Odysseus), Titan (seas, haze, dunes), Hyperion (the Cassini shape model, shaded by relief) and Iapetus (dark hemisphere, equatorial ridge), each its own body reached by flying along their true orbit spacing, with Rhea, Dione and Phoebe in photo windows. Surface brackets sit at IAU gazetteer coordinates. Same journey engine as Jupiter (`test/saturn-journey.test.js`, `test/saturn-engine.test.js`).
- `episodes/asteroid-belt-empty`, `asteroid-belt-mass`, `ceres-bright-spots`, `psyche-metal-world`, `vesta-rheasilvia`, `jupiter-trojans`: six portrait Shorts (34-39 s, English and Spanish) about the asteroid belt, every number taken from a NASA, JPL or Lucy-mission page (`test/belt-shorts.test.js` pins the wording: e.g. Psyche is "metal-rich, 30-60% by volume" and a science mission, not a money figure; Vesta's impact was "almost fatal"). The Psyche one is the first Short whose main body is a shape model (`body.model`).
- `episodes/why-mars-is-red`: a 34 s portrait Short (English and Spanish), "Why is Mars red?": iron in the soil rusted into iron oxide, the dust, butterscotch ground and pink sky up close (Perseverance's enhanced-color Jezero panorama in the photo window), and a 2025 study that suggests the red needed cool water; all from NASA and ESA pages.
- `episodes/valles-marineris`: a 35 s portrait Short (English and Spanish), "Valles Marineris: the canyon of Mars": 4,000 km long, 200 km wide, up to 7 km deep (ESA), against the Grand Canyon's 447 km (NPS): almost 10 times longer, 20 wider, 5 deeper, spanning Norway to Sicily; a bracket on the canyon and a NASA Viking mosaic in the photo window.
- `episodes/olympus-mons-size`: a 35 s portrait Short (English and Spanish), "Olympus Mons is almost 22 km tall": the largest known volcano (21.9 km, Everest 8,849 m, 2.5 times its height), its gentle 2 to 5 degree flanks, its base over 600 km wide and its ~65 x ~80 km caldera, with brackets on the volcano and a NASA/JPL photo in the photo window.
- `episodes/jupiter-great-red-spot`, `jupiter-no-solid-surface`, `io-most-volcanic-world`, `europa-hidden-ocean`, `ganymede-bigger-than-mercury`, `jupiter-radiation-belts`, `jupiter-faint-rings`: seven portrait Shorts (34-37 s, English and Spanish) about Jupiter and its moons, every fact line taken from a NASA or JPL page (`test/jupiter-shorts.test.js` pins the wording: the Great Red Spot is 1.3 times Earth's size now, Europa's ocean "may" hold twice Earth's water, Ganymede is 5,260 km across against Mercury's 4,880 km, the rings are drawn brighter than real, and the radiation Short quotes NASA's 800 times and "100 million dental X-rays" rather than a lethal-dose claim no NASA page makes). Each has a NASA photo or artwork in the photo window.

## Thumbnails
`thumbnails` in `episode.json` (up to three, the first is the default; see `docs/episode-format.md`) describes the YouTube thumbnails (every long episode has them; a thumbnail may be about one of `episode.bodies`); `lib/thumbnails.js` validates them (body size, text size and place, JPEG under 2 MB). Draw them with `node scripts/thumbnails.mjs --episode <slug>` (or the `kind` input of the *Preview stills* workflow), judge them by looking, then the render workflow adds them to the episode artifact.

## Adding an episode
Create `episodes/<slug>/episode.json` (copy the Moon one). `npm test` fails if it is invalid or if a camera jumps between chapters. **Every new episode, long or Short, is made in all available languages (today English and Spanish: `translations.es` in the same file)**; see `docs/episode-format.md`, "Language".

## What an episode can show (see `docs/episode-format.md`)
Typed log lines with sources, a camera path per chapter, **targets** (corner brackets on a spot of the surface, several at once),
a **time lens** (a square window in the middle of the HUD showing a past state: `lava`, `archive`, `molten`) and an
**infrared imager** (lights up and tints the night side).

- `episodes/saturn`: Saturn and its moons (about 5:00, English and Spanish): Saturn with measured rings (opacities from NASA optical depths, ring and planet shadows), opening on Saturn and staying until everything is said, then (leaving only after the commentary) Iapetus, Hyperion, Titan (first as an orange ball of haze, then through it), Tethys, Enceladus and Mimas visited inward, each approached from outside its orbit with Saturn behind it at its true size (`bodies.<id>.parent`), and a farewell at Saturn that signs off while the ship climbs away (`test/saturn-journey.test.js`, `test/parent-backdrop.test.js`).
