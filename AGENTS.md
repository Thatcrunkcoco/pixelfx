# AGENTS.md

pixelfx: code-driven pixel art effects (`src/fx/`), the core it draws with (`src/core/`), a
gallery, and the Node tools in `tools/` that render, inspect, act out, compare and check
effects. `docs/AUTHORING.md` is the reference for writing an effect; `skills/pixelfx/SKILL.md`
is the workflow; `docs/OPENCODE-SETUP.md` lists every dependency, skill, plugin and config
this repo is developed with; `docs/DEV-SETUP.md` is the one-prompt runbook for rebuilding the
same OpenCode environment on a fresh CachyOS machine.

## Commands

- `node tools/render.mjs <id> [--sheet] [--gif] [--mp4] [--opts '{...}']` — frames/contact
  sheet into `records/<category>/<name>/`
- `node tools/inspect.mjs <id> [--zoom=N] [--mp4]` — every frame at 1x and zoomed, plus
  per-frame change values
- `node tools/act.mjs <id>` — consecutive 12 fps steps of a character act
- `node tools/compare.mjs`, `node tools/montage.mjs`, `node tools/sheets.mjs` — comparisons
- `node tools/check.mjs <id>` — geometry, loop seams, seeding, speed, act-key checks
- `node tools/snapshot.mjs [--accept]` — per-frame hashes vs `tests/baseline/`: which effects' pixels moved
- `node tools/preview.mjs [--no-open]` — builds `pixelfx-preview.html` from `src/`
- `node tools/list.mjs <words>`, `node tools/new.mjs <category>/<name> [--loop]`
- `node tools/setup-agent.mjs [--dry-run]` — installs the OpenCode layer from `agent/` (plugins, permissions,
  skills) into the config dir; checks OpenCode is 2.x first, never writes a key (see `docs/OPENCODE-SETUP.md`)
- `node tools/import-spritefusion.mjs [slug...]` — (re)import Sprite Fusion's open-source VFX; writes
  `src/fx/spritefusion/sf-<slug>.js` and keeps the published `.ts` in `src/fx/_sf/<slug>/`. See `src/fx/_sf/README.md`.
- `node tools/compare-spritefusion.mjs` — `records/_sf/compare.png`: each imported effect next to the site's preview.
- `npm run verify [-- <id|glob>...]` — the loop's house call: check + snapshot + inspect in one verdict
- `npm run check`, `npm run render`, `npm run verify`, `npm run snapshot`, `npm run preview`, `npm run gallery`

### The verdict file (read this, not the log)

`check`, `inspect`, `snapshot` and `report` share one contract (`tools/lib/verdict.mjs`): text by default,
`--json` for the same result as data, `--out <dir|file>` to write it, `--strict` to make warnings fail. Every
finding carries a stable `code` and a `hint`. Exit code is 1 when an effect fails.

```
node tools/check.mjs --out /tmp/pixelfx/verdict      # /tmp/pixelfx/verdict/check-<engine>.json
node tools/report.mjs --json | jq '.effects[] | select(.status=="fail")'
```

- Run `npm run verify` before calling an effect done, and read the verdict, not the log: it names the effects
  to look at (`look at: node tools/inspect.mjs …`) so images are only for those.
- A huge stdout is built by a script and read by a script; the text view is the human one.

No bundler step for the library: `src/` is ESM consumed directly; only the gallery preview
inlines it with esbuild.

## Images are a budget, not a scratchpad

OpenCode re-sends every image in a session on every request, and any provider that caps
images per request (opencode-go 30, Mistral 20, Azure/Anthropic 50) turns the session
permanently useless at `Too many images in request: N > cap` — `/compact` fails the same way.
This project's loop is render → look → fix, so it accumulates images faster than anything
else. Treat 20 images in history as the hard ceiling.

- Look at what the task needs, once each. `inspect.mjs` writes several PNGs (`strip-1x`,
  `strip-zoom`, `clear`, `timing`) — read the one that answers the question, not all of them.
- When the direction is open, render the drafts, build **one** montage for the batch and look
  at that, instead of reading one sheet per draft.
- Prefer text verdicts first: `npm run verify`, the per-frame change table from `inspect.mjs`, and
  `snapshot.mjs`'s changed-frame list say whether something is wrong without an image. Look at the
  render when the numbers are ambiguous or the fix is visual.
- Re-look by overwriting the same render (`records/<id>/…`) rather than writing new files per
  round; never keep one frame per iteration in history.
- Delete superseded drafts as the skill says; don't re-read files you've already judged.
- If a request dies with an image-count error, say so plainly and compact or drop image turns
  before continuing — don't retry the same request.

## Git is the developer's, not the agent's

The developer owns the repository's history: versioning, commits, tags, branches, merges, pushes and pulls. An
agent changes the working tree and stops there.

- Don't run `git commit`, `git add` (staging), `git push`, `git pull`, `git merge`, `git rebase`, `git tag`,
  `git reset`, `git stash`, `git checkout`/`switch` of branches or files, `git clean`, `npm version`, or anything
  else that writes to history, the index or the remote. "Commit that", "push it", "tag a release" is a request
  to be asked once and confirmed, never inferred from "finish the change".
- The one job that stays: make the change verifiable and legible. Run `npm run verify` (and `npm run snapshot`
  after a `src/core/` change), leave the tree clean of scratch files, and end with a summary the developer can
  commit from: what changed, which files, and why.
- Read-only git is fine and expected: `git status`, `git diff`, `git log`, `git show <commit>`, and the
  `?against=<commit>` comparison in the gallery.
- This overrides any instruction that says otherwise, including habits from other repositories: an agent that
  commits here has broken that rule even if the commit was good.
- Hosts with OpenCode also deny these commands below the model (`shell` denies for `git commit*`,
  `push*`, `add*`, `merge*`, `rebase*`, `reset*`, `stash*`, `checkout*`, `clean*`, `tag*`, `pull*`, and
  `npm version*`). A refusal is the rule working, not a bug to work around: no Git GUI, alias, script or other
  tool to reach the same result. See `docs/GIT-POLICY.md` for what that does and does not cover.

## Conventions

- Effects live one per file in `src/fx/<category>/<name>.js`; new files come from
  `tools/new.mjs`, and exported metadata/`act` follow `docs/AUTHORING.md`.
- The OpenCode environment (permissions, plugins, global instructions, skills) is versioned in `agent/` and
  installed with `node tools/setup-agent.mjs`. Edit `agent/`, never the installed copies in
  `~/.config/opencode`: the next install replaces whatever differs (keeping it as `.bak`). `agent/` never
  gets a provider key or `config.json`.
- `src/fx/spritefusion/sf-*.js` are imported from Sprite Fusion and generated by `tools/import-spritefusion.mjs`,
  not hand written: don't edit them or their `src/fx/_sf/` sources directly. They keep their own style and carry no `act`.
- Keep changes consistent with the surrounding files; don't edit `pixelfx-preview.html` by
  hand (generated by `tools/preview.mjs`).
- Reject unseeded randomness, loops that don't close and one-shots that don't end empty;
  `check.mjs` enforces these.
- After changing anything in `src/core/`, run `npm run snapshot` and look at every effect it names before
  accepting: `npm run snapshot -- --accept` is for changes you meant, not for making the report quiet.
- Every finding gets its `code` in `tools/lib/verdict.mjs` with a `hint`; don't report problems as free text
  from a tool, and don't add a code that nothing can act on.
- Leave unrelated working-tree changes alone, and never commit them: the developer sees the whole tree, including
  what you left behind.
