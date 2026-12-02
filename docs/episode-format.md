# Episode format (`episodes/<slug>/episode.json`)

`npm test` validates it (`lib/episode.js`); every rule has a message that says what to fix.

## Chapter
`id`, `title` (YouTube chapter), `duration` (>= 10 s), `mood` (`calm`, `wonder`, `deep`), `camera` (`from`, `to`, `ease`), `lines`, and optionally `targets`, `lens`, `sensors`.
The end of a chapter's camera must be the start of the next one.

- **lines**: `{ at, text, kind: title|status|fact, source }`; a `fact` needs an https `source`. Typed at 34 characters/second, never overlapping.
- **targets**: `{ at, lonDeg, latDeg, radiusKm, duration = 6 }`. Corner brackets on a surface spot (the radius sizes them). Give several with the same `at` to target several things at once (6 at most). No text: the line being typed says what it is. Longitudes are east-positive; the maps are centred on 0.
- **lens**: `{ at, duration = 8, epoch: lava|archive|molten, label (<= 44 characters), lonDeg, latDeg }`. One at a time. Open it at the `at` of the line that talks about the past. `lava` = dark plains glowing; `archive` = grainy black and white, like an old probe photo; `molten` = glowing crust (a reconstruction: say so in the label).
- **sensors**: `{ mode: infrared, from, to }` in chapter seconds. `from: 0` = already on when the chapter starts (no fade in); no `to` = stays on until the chapter ends (no fade out). Use it where the camera is over the night side. The Sun is fixed: it lights longitude ~56 degrees east, so the dark side is around longitude 236.
- **previews** (episode level): `{ name, chapter, at }`: stills the Preview workflow renders.

## Sound
The soundtrack is synthesised from the chapter moods. A bass joins at one third of the episode and a second, higher pad at two thirds (`lib/audio/soundtrack.js`, both very quiet). Typing sounds are put on the exact video frame where each character appears.

## The GPS (automatic)

The HUD has a navigation panel (bottom right) that needs nothing in the episode JSON. It also shows the **altitude** (there is no
separate altitude panel any more). From top to bottom: title, the visual area, two lines of text (distance or coordinates), altitude.

- **Route strip** (always there): a tiny 3D Earth (turning slowly, painted from a seed in `lib/earth.js`) and the Moon (near side towards
  the Earth), joined by a slowly blinking line (3 s period, never fully out) with the ship on it. The line is **dark grey behind the ship
  (distance covered) and light grey in front of it (what is left)**. The axis is logarithmic (384,400 km between the centres).
- **Moon map**: below 2,800 km a flat map of the Moon appears with the spot under the camera, the area it can see, its coordinates and
  whether it is the near or far side. Above 4,000 km only the route is shown; in between the two crossfade.
- **Transition**: far away the strip is big and centred, with EARTH / YOU / MOON captions; as the map fades in the strip moves up and
  shrinks into a compact row above it (captions gone by half way).

Logic is in `lib/gps.js` (`routeStripLayout`, `routeBlink`, ...). Layout, font sizes and the colour palette live in `lib/layout.js`
(`gpsLayout`); `test/readability.test.js` checks WCAG AA contrast (4.5:1) of text on the brightest Moon behind the dark panels, the contrast
of the two greys, a minimum text size, that the GPS content fits its panel and that no panel overlaps another. Targets must also stay clear
of every panel (`test/targets-visible.test.js`).
