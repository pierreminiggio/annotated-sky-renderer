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
