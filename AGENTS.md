# AGENTS.md

Working rules for this project (annotated-sky-renderer). Read `README.md` and `docs/episode-format.md` for what the project is; this file is about *how we work on it*.

## Delivery workflow (mandatory, every time changes are made)

1. **Return a zip of the changes.** After every change set, deliver a zip file containing all the files that were **created or edited**, stored under their **proper relative paths from the project root**, so the zip can be dragged and dropped onto the project folder to apply the changes. Do this **even if only one file changed**.
   - Do not include unchanged files.
   - Do not wrap the contents in an extra top-level folder: paths inside the zip start at the project root (e.g. `lib/camera.js`, `test/camera.test.js`, `AGENTS.md`).
2. **List deletions as `rm` commands in chat.** If the changes require deleting or renaming away any file, return in the chat reply a list of `rm` commands (paths relative to the project root) for every file that must be deleted. A zip cannot delete files, so this list is how deletions get applied. If nothing needs deleting, say so explicitly.
3. The zip holds only additions/edits; the `rm` list holds only deletions. Together they are the complete change set.

## Development method: TDD (mandatory)

We follow Test-Driven Development principles:

1. **Red**: write (or extend) a failing test first that describes the desired behavior or reproduces the bug.
2. **Green**: write the minimum code that makes the test pass.
3. **Refactor**: clean up with the tests green.

Rules:
- No behavior change without a test that covers it. Bug fixes start with a test that reproduces the bug.
- Tests live in `test/*.test.js` and use the Node built-in test runner (`node --test`). Run them with `npm test` (no install needed).
- Keep logic pure and dependency-free in `lib/` so it stays unit-testable; `remotion/` is only the picture layer and `scripts/` only what the workflows run.
- New or changed tests ship in the same zip as the code they cover.
- Episodes must stay valid: `node scripts/plan.mjs --episode moon` (also checked by `npm test` and CI).

## Conventions

- Node >= 22, ESM (`"type": "module"`).
- Textures and rendered output are not committed (`public/*.jpg`, `public/*.png`, `out/`, `.cache/`, `node_modules/` are gitignored).
- Keep `README.md` and `docs/episode-format.md` in sync when behavior or the episode format changes.

## Context: where this project fits

- **Annotated Sky** is an automated, zero-cost, zero-maintenance pipeline that turns astronomy sources into social media content. This repository is its **long-format** side: one episode (about 5 minutes) per celestial body, rendered in GitHub Actions. Everything short-format (Instagram carousels and reels, YouTube Shorts), the database, scheduling and YouTube publishing live in the sibling project **`annotated-sky-content-manager`**; read its `AGENTS.md` for that side.
- The two projects talk through one narrow contract: the content manager starts the `Render episode` workflow (`workflow_dispatch`, inputs `episode`, optional `quality`, `scale`, `segment_frames`), polls it, downloads the artifacts, deletes the run, and publishes. This repository must stay a self-contained renderer: it does not know about databases, schedules or YouTube credentials, and holds no secrets (nor should it ever).
- The renderer must never assume a human is watching a render: a long script must never run on the content manager's server, which is the reason this project exists.
- Work is judged by **looking and listening**: the owner answers with stills, short audio extracts and screenshots. Work in small increments that can be judged: preview stills before a full render, an audio extract before touching the whole soundtrack.
- Keep it low-maintenance: no dependency that is not needed, no service to babysit, nothing that needs manual steps per episode beyond editing JSON.
- The language of this project is English (code, docs, episode text, commit messages).

## How the pipeline works (read this before changing anything)

1. `episodes/<slug>/episode.json` is the **whole content** of an episode: chapters, typed log lines (with sources), camera paths, targets, time lenses, infrared windows, asset manifest, metadata, preview stills. Code carries the generator; content lives in JSON. `lib/episode.js` validates it (`npm test` and CI fail on an invalid episode or a camera that jumps between chapters).
2. `render.yml`: `plan` (matrix of **segments**: slices of at most 450 frames of a chapter) → one job per segment, in parallel (`render-segment.mjs`) → `assemble` (ffmpeg concat with `-c:v copy`, soundtrack, thumbnail, `metadata.json`) → every artifact but `episode-<slug>` is **deleted** (`gh api` DELETE: the segments and `thumbnails-<slug>`). A `thumbnails` job runs in parallel with the segments (`thumbnails.mjs`: one Remotion still per designed thumbnail, then the JPEG under 2 MB); `assemble` needs it, and refuses to start when a listed thumbnail is missing.
   - Why the deletion matters: the caller downloads **every** artifact of the run. Leave the segments and it downloads gigabytes.
   - What the caller gets: the artifact `episode-<slug>` with `episode.mp4`, `thumbnail.jpg` (the frame at `thumbnailAtSeconds`, always there as the fallback), `thumbnail-a.jpg` to `thumbnail-c.jpg` (only when the episode has `thumbnails`: the first is the default for the API, the others are for the owner's A/B test in Studio) and `metadata.json` (title, description with chapters/sources/credits, tags, chapters, thumbnail time; `lib/metadata.js` refuses a description YouTube would reject). How the caller starts, polls and cleans up runs is documented in the content manager's `AGENTS.md`.
3. `preview.yml` renders PNG stills of the `previews` entries (real textures, a few minutes). `ci.yml` runs the unit tests, then a short real render and procedural stills (`stills-ci`). `benchmark.yml` measures seconds per frame for the quality presets. CI's **only** purpose is running tests.

## Technical pits (each one cost us a run, a timeout or a wrong picture)

### Rendering cost and timeouts
- There is no GPU on a runner: Remotion runs Chrome with software GL (`--gl=swangle`). **Bump mapping is the dominant cost**, then sphere density, antialiasing and anisotropic filtering. The default quality is `fast` (antialias off, anisotropy 1, sphere 192x96, bump on); `baseline` and `lean` exist for comparison (`lib/quality.js`). Re-run `benchmark.yml` before changing a preset.
- A close-up chapter rendered in one job took 7-12 s/frame and hit the 2 h limit. Hence **segments** (≤ 450 frames, 45 min timeout per job), parallel jobs, and 4 concurrent Chrome tabs (measured ~30% faster than 2 on a 4-vCPU runner; ~2.8 s/frame in `fast`). A failed segment is re-run from the Actions page (re-run failed jobs); the assemble job then picks it up.
- The cost depends on how much of the screen the Moon covers and how many pixels are textured: close-ups near the surface are the slow ones. Check the benchmark numbers when you add a long low-altitude chapter.

### Video and ffmpeg
- H.264 needs **even, whole** dimensions. `scale` only accepts 1, 0.75 and 0.5 (`lib/scale.js`): 0.667 gave a width of 1280.64 and a codec error. A test walks the benchmark matrix.
- **Never trust concat durations.** Segments are joined with exact `duration` lines in the concat list and the assembler checks the frame count of every segment and of the total with ffprobe (`lib/verify.js`). Without it, small gaps accumulate and the sound drifts from the picture.
- Sound effects are **snapped to the video frame grid** and a character is never heard before it is seen (and not a frame late). Tests enforce both; the typed text and the ticks must use the same `CHARS_PER_SECOND` (34, `lib/hud.js`).
- `ffmpeg -af ebur128` prints its per-frame readings (M/S/I) only with `framelog=info`; with `framelog=verbose` nothing appears at the default log level and every measurement silently reads "no data".
- The assembly step no longer runs `loudnorm`: loudness is set once, in `scripts/audio.mjs` (stems measured, balanced, one gain to the target, a peak ceiling). Stems and mix are **stereo** WAV files (interleaved); the mixer forces `-ac 2`.
- `--hide_banner -nostats` keep ffmpeg logs short in Actions; large logs make runs hard to read.

### Moon geometry, textures, camera
- Scene unit = **Moon radii**. Longitude 0 faces +z, longitude 90E faces +x, y is up. The camera always looks at the Moon centre; altitude is interpolated in **log space**; eases: linear, inOutSine, inOutCubic, outCubic. Vertical FOV 50°.
- The NASA CGI Moon Kit maps (SVS 4720) are centred on longitude 0, so the mesh is rotated by **-π/2** (`lib/orientation.js`, tested against `toCartesian`). If features appear 90° off, this is where to look; do not "fix" it in the episode JSON.
- The Sun is fixed (directional light at [6, 1.5, 4]): the lit centre is about longitude 56°E, the middle of the night side about 236°E (-124). Chapters about the dark side rely on that; moving the light changes every chapter's mood and the infrared story.
- Textures: colour `lroc_color_16bit_srgb_8k.tif` → `moon-color.jpg` 8192x4096; elevation `ldem_16_uint.tif` → `moon-bump.png` grayscale 4096x2048. They are fetched by `scripts/fetch-assets.mjs` (needs ffmpeg), never committed. **The sha256 values in the manifest are still unpinned**: run the fetch once and paste the hashes into `episode.json`.
- Equirectangular maps smear at the poles: very low altitude near a pole looks stretched. We accepted it and aim the camera so that the pole is near the screen centre (end latitude -88) where the smear is least visible.
- In the 3D pass the elevation is only a **bump** (no real displacement); do not exaggerate it, the terminator already does the work.

### Overlays that must agree with the 3D scene
- **Targets** (corner brackets, no text) are projected from a lon/lat/radius on the surface with the same camera as the render (`lib/projection.js`: `projectSurfacePoint` → `{visible, x, y, radiusPx}`). A target on the far side of the limb is not drawn. Bracket size comes from `bracketHalf(radiusPx)` (clamped 30-120 px); they close in on appear and up to 6 may be on screen.
- A false alarm to remember: when the brackets looked "misaligned" in the stills, the mapping was right (verified by projecting known craters); the camera simply was not pointing at them. Check **where the camera looks** before touching the projection.
- **Time lens**: a second `ThreeCanvas` (square, 40% of the picture height, centred horizontally and vertically on the 40% line) showing the Moon in a past state with its own look (`lava`, `archive`, `molten` in `remotion/LensMoon.jsx`: ambient light, tint, emissive map, intensity). Only **one lens at a time** and never open past the end of its chapter. Label ≤ 44 characters, one line (`nowrap`): longer labels wrapped in the stills.
- **Infrared imager** ("see in darkness", sensors `{mode:'infrared', from, to}`): ambient light raised with the level and a CSS filter chain (grayscale, sepia, hue-rotate, saturate, brightness, contrast) plus scanlines and an "IR IMAGER ON" badge. `from <= 0` means no fade-in; no `to` (or `to >= duration`) means no fade-out. Looks right on the night side; on the **lit** side it can wash out to a flat bright green (known issue, see backlog).
- Everything that sits in front of the Moon is a **HUD panel** with a dark translucent background; see "Artistic direction" for why.

### Tests that encode taste (they will fail when you move things)
- `test/targets-visible.test.js` is data-driven: for every target in every episode, sampled over its window, the bracket box must be on screen (inside a safe area) and clear of every HUD panel for **at least 80%** of the window. If you move a camera, a line or a panel, targets can silently end up under the log or the GPS; this test is how you find out. To retune, scan time windows and coordinates with `lib/camera.js` + `lib/projection.js` in a throwaway script (do not guess).
- `test/readability.test.js`: WCAG AA contrast (4.5:1) of every text colour on the brightest Moon behind its panel, a minimum text size (≥ 2.2% of the picture height), panels never overlap each other or leave the screen, the longest log line fits its panel (monospace width ≈ 0.602 em, which assumes the DejaVu Sans Mono the workflows install), and the GPS content fits its panel.
- `lib/layout.js` is the single source of truth for font sizes, palette and panel rectangles: the renderer and the tests both read it. Never hard-code a panel position in a component.
- Remember that **typed log lines appear progressively**: the log panel grows while typing (max 4 lines). A target that is clear of a 1-line log may not be clear of a 4-line one.

### The sandbox the assistant works in (and why some things are verified by the owner)
- Pure logic is covered by tests; looks are verified with stills. **A sandbox that can reach the npm registry can render stills itself** (found while building the Mars episode): `npm install`, then get a Chrome from the `@sparticuz/chromium` npm package (`await chromium.executablePath()` unpacks it to `/tmp/chromium`) and run `CHROME_PATH=/tmp/chromium node scripts/stills.mjs --episode <slug> --procedural --quality fast --scale 0.5 --only <names>` (`CHROME_PATH` is read by `scripts/_render.mjs`). Software GL takes 5-15 s per half-size still. Real textures are not reachable from such a sandbox (domains are restricted), so these stills use the procedural stand-ins: they verify composition, camera, HUD and logic, **not** the final look of the maps. If a sandbox has no network, nothing is verified there and the owner's `Preview stills` is the check. Do not claim a visual change "works" without stills.
- JSX files are checked by rendering when possible, otherwise only syntax-checked (esbuild). Keep components thin and put the maths in `lib/`.
- `node --test test/` does not work as a bare directory in Node 22; use the glob (`npm test` does).

### Audio facts
- The soundtrack is **synthesised**: pads from a seeded chord progression per chapter mood, bass entering at 1/3 of the episode and extra pads at 2/3 (`LAYERS` in `lib/audio/soundtrack.js`), plus sound effects: a tick per typed character, a ping per fact, a whoosh per chapter. Everything is deterministic (seeded PRNG, `lib/prng.js`): the same episode renders the same sound.
- Measured on the Moon episode (before the loudness rework): music ≈ -22.9 LUFS integrated (peak -6.9 dBFS), interface sounds ≈ -28.7 LUFS (peak -9.6 dBFS); 827 ticks (≈ 34 a second while typing), 21 pings, 8 whooshes. The bass layer sits about -15 dB under the pads and bass+pads about -10 dB.

## Artistic direction (the "feel" that every change must respect)

### The idea
A calm, wordless-feeling **journey seen from a spaceship**: a camera approaches a body and flies around it while a ship's computer types verified facts on a HUD, over a synthesised ambient soundtrack. No narrator, no stock footage, no music licensing. The viewer should feel like they are riding along, not watching a slideshow.

### Rules the owner stated (most of them after seeing a render)
- **Never start without the object in view.** The first frame must show the body, visible and instantly recognisable. A first version spent 27 s without the Moon in frame and was rejected.
- **Distance is felt through speed**: far distances are crossed much faster than near ones (the approach is eased, altitude is interpolated in log space). Do not linger far away.
- **Length**: the episode stretched too long for its content; aim for **about 5 minutes** (the Moon episode is ~4:58 in 8 chapters). More dynamic elements are preferred to more minutes.
- **Show what the text mentions.** When a line talks about dark plains, craters or a basin, put **target brackets** on them at the same moment (several at once is welcome, no "target selected" text).
- **Show the past with a time lens.** When a line describes a past state ("lava flowed 4.2 to 1.2 billion years ago"), show it at the same time in a **square lens in the middle of the HUD** (one at a time).
- **A tool for darkness**: the ship has an infrared imager so the night side can be seen. It is deliberately not called "night vision" (there is no day and night in space as such); it tints and lights the scene rather than pretending it is sunlight.
- **A GPS that always gives the right order of magnitude**: far away, an Earth-Moon route (with a slowly turning little Earth and Moon, a slowly blinking line, dark grey behind the ship and light grey in front, logarithmic axis); close up, a map of the Moon with the area seen and the planned trajectory (same grey code); the two crossfade and the single ship glides between them. The altitude lives in the GPS panel.
- **Readable everywhere**: the long episodes stay **landscape 16:9 (1920x1080)**, but the video must read on a phone as well as on a TV. Hence: dark translucent panels behind every block of text, brighter text colours (no semi-transparent greens), larger fonts, thicker lines, and tests that enforce contrast and minimum size. A green HUD over a bright Moon was the original complaint.
- **Shorts are portrait (1080x1920)** and made from the same episode format (a `video` of 1080x1920 is all it takes; `hudLayout` in `lib/layout.js` switches to its portrait branch when the picture is taller than wide). Built one at a time, in small increments, each judged on stills before the next. A Short is its own folder in `episodes/` (a mini-episode: at least 3 chapters of 10 s or more, the facts copied with their sources, no thumbnails); made so far: `moon-lava-seas`. Real pictures appear only in the **photo window** (`photos` in a chapter, the slot of the time lens, one window at a time), never full screen, and only when their licence allows it (public domain or NASA); the credit goes in the asset. The portrait HUD stays inside the **Shorts safe box** (`SHORTS_SAFE`: 154 px from the top, 461 from the bottom and **the same 120 px on both sides** at 1080x1920, so the HUD is centred; measured on the Shorts app the margins are 65 left and 173 right, and Google's own guidance for ads is stricter, so judge on a phone): REC and the chapter title at the top (two rows), the typed log at the bottom (full width, growing upwards), the GPS above it on the right, the time lens above the GPS. The GPS and the lens are placed for a 4-line log so they never move while it types. All text is **25% bigger** than in landscape (`FONT_PORTRAIT`): the video fills the short side of the phone. The log holds **31 monospace columns** including the `> ` prefix: a Short's fact line is 29 characters or fewer until wrapping exists. Done so far: the core HUD (REC, title, log, GPS, corner brackets), the time lens (378 px square above the GPS, its header as wide as the safe box: a lens label is **30 characters or fewer** in a Short) and the IR badge (on the REC row, right aligned). The camera lens is wider in portrait (`PORTRAIT_FOV_DEG` = 65 degrees vertical, about 39 horizontal, picked by `fovFor(width, height)`; it still never changes inside an episode): the whole Moon disc is in the frame above about 3,400 km of altitude (it was 5,100 km with the landscape lens) and the Moon overflows the sides below that, which is wanted for the descent; a Short that wants the whole disc starts above 3,400 km. The Moon is centred on the middle of the safe box, not of the picture (`layout.center`: the camera's view is shifted by `scene.viewOffset`, and the projections take the same `center`, so targets and sky points stay on the right spot). Still landscape-only: the zoom screens, the thumbnails, the Mars `enlarge` maths in `gaze.js` and `targets-visible`'s safe margins.
- **Typed text** is part of the identity: monospace, appears character by character (34 chars/s) with a blinking cursor and a tick per character. A tick must never come before the character it belongs to.
- **Description opening.** Every description opens with the same mission welcome and ends its first block with "Where should we go next? Tell us in the comments!" (both in `lib/metadata.js`). An episode only sets `description.stop` (e.g. "the Moon") and an optional `description.note` (a paragraph of its own, e.g. the asteroid disclaimer). No NASA, narrator or technical talk in the opening.
- **Facts must be true and sourced.** Every fact line carries a `source` URL (NASA fact sheets, science.nasa.gov, peer-reviewed or agency articles). Do not add a number from memory. Titles are exact (the first episode is titled exactly "Approaching the Moon"); extra keywords go in the description, not in the title.
- Credit and licence: data and images used (NASA SVS textures, CC BY 4.0 sources) are listed in `assets` and ending up in `metadata.json`/the video description. Keep the credits when you swap a source.
- The thumbnail frame is chosen in the JSON (`thumbnailAtSeconds`, 40 for the Moon): pick a frame where the body is large and recognisable. It is the fallback for an episode without `thumbnails`.
- **Thumbnails are designed, not extracted** (`thumbnails` in `episode.json`, `lib/thumbnails.js`): up to three, each its own picture (the Moon with the HUD off, a short hook in white on a dark veil), the first being the default and the others the variants of YouTube's A/B test (Studio only; no API). Vary **one** thing between variants (text or no text, lit or infrared) so the test teaches something. YouTube picks the winner by **watch time share**, not clicks: a hook the video does not pay off loses. Text on a thumbnail has the same honesty rule as the HUD: no number from memory, nothing the episode does not show. Rules enforced by `test/thumbnails.test.js`: Moon diameter at least 70% of the height, text 9-16% of the height and at most 5 words / 28 characters, nothing in the bottom right corner (duration badge) or over the Moon, white text readable on the brightest Moon behind its veil (4.5:1). Like everything visual, they are judged by looking: the stills and the A/B choice are the owner's.

### Visual vocabulary
- Palette: pale mint green text (`#c8ffe4`, dim `#a6e6c8`), warm orange for the time lens (`#ffb27a`), a dark green-black translucent panel (`#02100a`, 70%), a red recording dot. Greys for the GPS route. Nothing else competes with the Moon.
- Corner brackets in the four corners of the frame, "REC" clock top left, chapter title top right, typed log bottom left, GPS bottom right, lens centre. Keep these places stable between episodes: they are the viewer's cockpit.
- Camera is always looking at the body centre; motion is slow and eased. No shake, no cuts inside a chapter, chapter changes are camera-continuous (the validator rejects jumps).

### Sound direction (agreed with the owner and a sound designer; implemented in `lib/audio/*` and `scripts/audio.mjs`)
Feedback on the first soundtrack: the chords are fine, the **sound design** was "repetitive, too loud and not pleasing". Direction agreed:
- **Balance by loudness, not peaks.** Measure the music stem and the effects stem in **LUFS-M (momentary)**, because effects are short, and put the effects a fixed number of LU under the music (`MIX.sfxBelowMusicLu`). Then measure the **mix** and bring it to a target integrated loudness (`MIX.targetLufs`). **Two separate controls** (balance, loudness) so that finding the right mix never needs many renders: three measurements and a gain, no trial and error. A peak ceiling of about -1.5 dB. History: the first agreed balance was 3.5 LU at -16 LUFS; the owner then asked for the **music 30% quieter (amplitude x0.7, -3.1 dB) with the effects unchanged and the opening hit +6 dB**, which gives 0.4 LU and -19 LUFS (the effects end up exactly where they were, the whole is quieter by what the music lost). When you change the music level again, change both numbers together or the effects will move; check the `audio:` log line (`gainDb` stayed at 5.4 for the same effects level). YouTube only turns loud videos down, so a quieter target is harmless.
- **Balance the effects for the ear** (equal-loudness contours, Fletcher-Munson): analyse the basic spectrum of each effect and turn down what sits in the 2-5 kHz zone where hearing is most sensitive.
- **Ticks**: one per character is fine, but after the **first letter of each line/sentence** the ticks are much quieter; the **first tick is an octave higher**.
- **No ducking** of the music under the effects.
- **Chapter whoosh**: -3 dB and an extra low-pass around 240 Hz. **Ping** that goes with the first tick of a line: -6 dB. The balance (-3.5 LU) is measured on the effects *without* these trims (the `reference` stem), so turning the whoosh or ping down does not make the typing louder.
- **Thicken the pads and the bass with three voices**: the original (centre, natural) and two copies detuned by **-14 cents (panned 50% left)** and **+14 cents (panned 50% right)**, constant-power pan. The music is therefore stereo; the effects stay centred. (The first idea was no stereo width; the sound designer then asked for the pan.)
- **Opening (a sub hit)**: a saw wave of the root note in the second octave (C2 for a C chord) through a **third-order low-pass with a high Q** (a resonant two-pole stage plus a one-pole stage, Q 5) whose cutoff **falls from 300 Hz to 50 Hz in 300 ms on a curve that moves fast first**; the amp envelope decays over **2 seconds**; played at the very beginning of the clip. Its level is one constant (`INTRO_LEVEL` in `lib/audio/ambient.js`).
- The earlier "extra instruments as we approach" idea stays: bass in at 1/3 and extra pads at 2/3 of the track, very subtle.
When you work on the sound, send the owner an **A/B audio extract** (about a minute covering a chapter change and some typing) before changing the rest.

## Thumbnails: status
Increment 1 (done): the format, the validation, the layout and the JPEG-fitting logic, the Moon episode's three thumbnails (a hook, the same picture without text, the infrared night side), `thumbnails` in `metadata.json`.
Increment 2 (done): the `Thumbnail` Remotion composition (HUD off, `shift` as a camera view offset, corner brackets as the signature, text outlined on a dark veil), `scripts/thumbnails.mjs` (PNG, then the best JPEG quality under `LIMITS.maxBytes`, plus `report.txt`), the `kind` input of `Preview stills` (stills, thumbnails or both: artifact `thumbnails-<episode>`), the `thumbnails` job of `render.yml`, the assemble step that copies `thumbnail-a.jpg`... into the episode artifact, a CI render. Only the Moon episode designs thumbnails so far; Mars has none and keeps the single frame. Next (content manager): upload the default through the API (`thumbnails.set`) and keep the others for the owner. Layout facts: the text block is reserved at 0.8 em per upper-case letter, a little more than DejaVu Sans Bold really takes (measured: about 0.7), so the real text sits inside the reserved block.

## Adding or changing an episode

1. Copy `episodes/moon/episode.json`; keep verified facts with sources; keep the first frame showing the body.
2. `npm test` (validation + visibility + readability tests) and `node scripts/plan.mjs --episode <slug>`.
3. Run `Preview stills` (`previews` entries: a slug name, a known chapter, a time inside it) and look at every still, especially the ones with text over a bright surface, targets, the lens and the infrared imager.
4. Fix, repeat, then `Render episode`. Read the `audio:` and BENCH lines in the logs.
5. A new body needs new textures (with `convert.tool: vips` if the map is huge), `body.sun` chosen so the visited regions are lit, `body.palette`, and a `route` for the GPS. The map must be equirectangular, centred on longitude 0, east positive (that is what `lib/orientation.js` assumes; the USGS Viking mosaic is).

### Journeys (the Mars episode): lens, looks, sky, asteroid
- The camera is a **head**, never a zoom lens: a fixed 50 degree lens, a position on the sphere, and a **look** that only turns it (`lib/gaze.js`). During a look the lens and the position must not change, so the body keeps its size and just slides across the picture (tested for every look: `test/mars-journey.test.js`). The body may leave the frame if a real turn would take it out; it must be **facing the body again** afterwards (tested).
- "Never start without the object in view" still holds for a far body: `episode.enlarge` draws the camera nearer than the altitude says (the body at a set size, growing steadily as the ship closes in, then the true altitude). It is announced in the log; the altitude readout and the GPS stay truthful. Do not solve distance with a telephoto lens: it empties the sky and makes every turn change the scale.
- **What is too small to see goes to the zoom screen** (`zooms`, `remotion/ZoomScreen.jsx`), a HUD screen in a top corner with a dashed line to the object: Jupiter (a planet disc with its moons), Phobos, Deimos (tumbling rocks). Objects beyond the 40 degrees the wide lens sees to each side (Jupiter, Deimos) are found by turning. Mention a moon in the log and it must be on screen with its zoom (tested).
- **Draw order trap**: three.js draws every transparent material after every opaque one, whatever its `renderOrder`. The stars (`remotion/Sky.jsx`) must stay `transparent: false` (additive blending still works) so they are painted before the body; with `transparent: true` they showed through the dark side of Mars (`test/sky-order.test.js` guards it). Check such things on a full-resolution crop of the dark side, not on a half-size still.
- **Every astronomical object is drawn from real data whenever any exists, never from an invented shape.** Order of preference: a spacecraft shape model (PDS vertex-facet `.tab`, `lib/shape.js`; or a glTF if one is ever added) on a lit mesh; a real map on a sphere (Jupiter: NASA/JPL Voyager map); a real colour map on the body (Mars: USGS Viking). The procedural stand-ins (`lib/asteroid.js`, `proceduralJupiter`, `proceduralMars`) exist for `--procedural` runs and for objects with no published data: each one still in use is named in the episode description. Asset URLs must come from a page that was actually read; a download that is not what the parser expects fails in `fetch-assets`, not at render time. Still stand-in in the Mars episode: Phobos and Deimos (the Gaskell Phobos and Thomas Deimos shape models exist in the PDS: add their `ver...q.tab` URLs once confirmed).
- A surface target must be **face-on** (`mu` in `lib/scene.js`: 1 in the middle of the disc, 0 on the limb; the visibility test requires 0.3 or more): near the limb a feature is foreshortened and the bracket ends up half in space (Olympus Mons did, on the real map). Check target placement on the real map, not only on the procedural stand-in, and keep the camera path where the visited features are near the middle of the disc.
- Everything camera-dependent is in `lib/scene.js`; `test/targets-visible.test.js` runs on **every** episode with that real camera, and `test/mars-journey.test.js` pins the requested sequences (Jupiter revealed to one side, asteroid centred at closest approach, the GPS starting at the Moon). Jupiter must not be visible before its look (it would spoil the reveal): choose its direction on the side the asteroid look does not sweep.
- The near plane shrinks (`LONG_RANGE_NEAR`) only in chapters with a flyby, and the far plane grows with the distance; the body is hundreds of thousands of radii from the camera there, so keep the camera looking at its centre (precision).
- The asteroid is procedural and stylised (published size only); the NASA 3D model of 433 Eros would be an upgrade. The description says so.
- Facts: only what a source states. The main asteroid belt lies **beyond** Mars; the asteroids between Earth and Mars are near-Earth ones such as 433 Eros (an Amor asteroid, orbit crossing Mars's).

## Known issues and backlog (as of this writing)

- Infrared on the lit side washes out to a flat bright green: lower the brightness and add contrast.
- Target brackets are pale on bright terrain: add a thin dark outline.
- The lens header panel touches the top corners of the lens: move it up ~12 px.
- The molten lens is a fairly flat orange sphere with a few bright spots.
- Pole smear (accepted); sha256 of the NASA assets unpinned.
- The integration on the content-manager side (start/poll/download/cleanup, YouTube upload) is tracked in that project's `AGENTS.md`.
