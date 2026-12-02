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
- **Transition (between the two altitudes):** the two views crossfade and the one ship glides from the route line to its place on
  the trajectory, turning the short way round.

Logic is in `lib/gps.js` (`routeStripLayout`, `shipBetween`, `routeBlink`, ...) and `lib/trajectory.js`. Layout, font sizes and the colour
palette live in `lib/layout.js` (`gpsLayout`); `test/readability.test.js` checks WCAG AA contrast (4.5:1) of text on the brightest Moon behind
the dark panels, the contrast of the two greys, a minimum text size, that the GPS content fits its panel (and the widest coordinates sit
beside the biggest altitude) and that no panel overlaps another. Targets must also stay clear of every panel (`test/targets-visible.test.js`).
