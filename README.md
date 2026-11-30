# annotated-sky-renderer

Renders the long-format Annotated Sky episodes (HUD-typed facts, a camera flying around a body, synthesized ambient
soundtrack) in GitHub Actions, so the VPS never runs a long script. `annotated-sky-content-manager` starts the
workflow, polls it, downloads the final artifact and deletes the run.

## Layout
- `episodes/<slug>/episode.json`: the whole content of an episode (facts with sources, camera moves, assets, metadata). Validated by `lib/episode.js`.
- `lib/`: pure logic, no dependencies, unit-tested (camera, timeline, HUD typing, audio synthesis, metadata, assets, ffmpeg arguments).
- `remotion/`: the picture (Remotion + three.js, one composition = one chapter).
- `scripts/`: what the workflows run (`plan`, `fetch-assets`, `render-segment`, `bench`, `audio`, `assemble`, `smoke`).
- `.github/workflows/ci.yml`: runs the tests (unit tests, then a 30-frame real render). Its only purpose.
- `.github/workflows/benchmark.yml`: manual; measures seconds per close-up frame for several quality presets (see the BENCH lines in each job).
- `.github/workflows/render.yml`: `workflow_dispatch` with input `episode` (and optional `quality`, `scale`, `segment_frames`); chapters are cut into segments rendered in parallel, then assembled. Final artifact: `episode-<slug>` containing `episode.mp4`, `thumbnail.jpg`, `metadata.json`. Segment artifacts are deleted at the end.

## Working on it
```
npm test                       # unit tests, no install needed
node scripts/plan.mjs --episode moon
npm install && npm run studio  # preview in Remotion Studio (procedural Moon unless public/ has the textures)
```
Textures are not in git: `node scripts/fetch-assets.mjs --episode moon` downloads them (needs ffmpeg) and prints their sha256;
paste the hashes into `episode.json` to pin them.

## Adding an episode
Create `episodes/<slug>/episode.json` (copy the Moon one). `npm test` fails if it is invalid or if a camera jumps between chapters.
