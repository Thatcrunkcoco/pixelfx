# The OpenCode development environment

Everything this repo needs to be developed with OpenCode (agents, skills, plugins, tools), written so another
machine and another session can rebuild the same setup. It is a snapshot: paths are absolute on the machine it was
written on, and anything local to that machine is marked **change this**.

Last verified: 2026-11-29, on a Linux workstation, OpenCode desktop with the in-app browser, model
`deepinfra/deepseek-ai/DeepSeek-V4.1-Flash-1017`.

---

## 1. What is where

| Piece | Location | In git? |
| --- | --- | --- |
| The library, tools and gallery | this repo (`src/`, `tools/`, `gallery/`) | yes |
| The `pixelfx` skill | `skills/pixelfx/SKILL.md` (this repo) | yes |
| OpenCode config, plugins, global instructions | `~/.config/opencode/` | no, copy it |
| The nine `spritefusion-*` skills | `~/.agents/skills/` | no, reinstall or copy |

**Key fact:** only the repo and the `pixelfx` skill travel with a `git clone`. The OpenCode config, the two
plugins, the global `AGENTS.md` and the nine Sprite Fusion skills live outside the repo and must be recreated or
copied on a new machine. Section 6 is the checklist.

---

## 2. Repo dependencies

### Node and npm packages

- **Node 18 or newer** (`package.json` → `engines`). Verified on Node 26.
- One npm dependency, a devDependency: **`esbuild ^0.25.10`**. `npm install` in the repo root.

`esbuild` does two jobs:

- `tools/import-spritefusion.mjs` uses it to strip TypeScript types from Sprite Fusion's published `.ts` effects
  (`transformSync`, `loader: "ts"`). No TypeScript compiler or ts-node is installed.
- `tools/preview.mjs` uses it to bundle `src/` and `gallery/app.js` into the single-file
  `pixelfx-preview.html`.

There is **no bundler step for the library itself**: `src/` is ESM consumed directly by Node and the browser.

### System tools

| Tool | Needed for | Check |
| --- | --- | --- |
| `ffmpeg` | GIF (`--gif`) and MP4 (`--mp4`) from `render.mjs`, `act.mjs`; WebP decode/encode in comparators | `ffmpeg -version` |
| ImageMagick 7 (`magick`/`convert`) | decodes the Sprite Fusion site previews (`.webp`) for `compare-spritefusion.mjs`, and ad-hoc montages | `magick -version` |
| `git` | the gallery's A/B baseline (`?against=<commit>`), and normal work | `git --version` |

Python 3 with Pillow was used ad hoc this session to crop/assemble frames. Nothing in the repo needs it; it is only
for throwaway inspection scripts. Optional.

### Network at build time (no keys, no accounts)

- `tools/import-spritefusion.mjs` downloads `https://www.spritefusion.com/downloads/pixel-art-vfx/<slug>.zip` —
  25 unauthenticated ZIPs, each one MIT-licensed TypeScript file.
- `tools/compare-spritefusion.mjs` downloads the same site's preview animations (`records/_sf/previews/*.webp`).

Both are plain HTTPS with no authentication. No API key, no MCP server, no account is involved anywhere in this
repo's tooling.

---

## 3. The `pixelfx` skill

- Source of truth: `skills/pixelfx/SKILL.md` (in this repo, MIT).
- OpenCode finds it because it is reachable from `~/.config/opencode/skills/`. On this machine that is a copy in
  the config dir; a symlink to the repo works the same way:

  ```bash
  ln -sfn "$HOME/Projects/pixelfx/skills/pixelfx" "$HOME/.config/opencode/skills/pixelfx"
  ```

- Its front matter states `compatibility: Node 18 or newer. ffmpeg is optional (GIF and MP4 previews).`
- The description says "244 ready-made ones"; the library is now **275 effects in 23 categories**
  (`node -e "import('./src/fx/index.js').then(m=>console.log(Object.keys(m.effects).length))"`). Keep the
  description in step when distributing the skill.

The skill drives the loop the repo's tools exist for: **draft → render → look → refine**, with `render.mjs`,
`inspect.mjs`, `act.mjs`, `check.mjs` and `preview.mjs`. See `docs/AUTHORING.md` for the effect contract.

---

## 4. The nine Sprite Fusion skills

Installed in `~/.agents/skills/` (the shared, cross-agent skills directory), **not** the OpenCode config dir:

```
spritefusion-8-directions      spritefusion-animation       spritefusion-godot
spritefusion-normal-maps       spritefusion-palettes        spritefusion-pixel-art
spritefusion-pixel-vfx         spritefusion-style-consistency  spritefusion-unity
```

They came from Sprite Fusion's skill package, installed with the `skills` CLI
(`npx skills@latest add ...`). **Warning:** that CLI performs the install even when `--dry-run` is passed — the
flag is ignored. Plan accordingly.

**Important distinction.** These skills are written around the **Sprite Fusion MCP server** (e.g.
`spritefusion-pixel-vfx` says "Requires the Sprite Fusion MCP server" and calls `list_vfx` / `get_vfx`). This repo
deliberately does **not** use that MCP: it is closed-source, all-or-nothing (19 tools, 5 of them paid), and needs an
account. The free path is what `tools/import-spritefusion.mjs` does — download the same MIT effects as ZIPs and
adapt them. Keep the skills for guidance and asset generation, but do not wire the MCP in to reach "free".

To rebuild on a new machine: reinstall with the `skills` CLI, or copy `~/.agents/skills/spritefusion-*` across.

---

## 5. OpenCode configuration and plugins

### `~/.config/opencode/opencode.jsonc`

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "/home/mjp/.config/opencode/plugins/image-guard",
    "/home/mjp/.config/opencode/plugins/media-guard"
  ]
}
```

**Change this:** the plugin paths are absolute. They must point at where the plugins live on the new machine
(e.g. `~/.config/opencode/plugins/...`). A wrong path is silent — the plugin simply does not load.

### `~/.config/opencode/package.json`

```json
{ "dependencies": { "@opencode/plugin": "^2.4.1" } }
```

The plugins are TypeScript source and import `@opencode/plugin`; run `npm install` **in `~/.config/opencode`**
before OpenCode loads them. There is no build step: OpenCode loads the `.ts` files directly.

### `image-guard` (`~/.config/opencode/plugins/image-guard/`)

Every image in a session's history is re-sent on every request, and providers cap images per request (opencode-go
30, Mistral 20, Azure/Anthropic 50, some vLLM 4). Past the cap every turn fails, including `/compact`. The plugin
keeps the newest images in the **outgoing request** and turns older ones into text markers. Session history on disk
and the images in the UI are untouched.

- Hooks: `context`, `compaction`, `generate` (so `/compact` can recover a session that is already over the cap).
- Options: `maxImages` (default `20`), `providerID` (default `false` = every provider), `debug` (default `false`).
- `simulate.mjs` next to it is a test harness for the pruning logic.

This is why the global `AGENTS.md` treats 20 images as the working budget — see below.

### `media-guard` (`~/.config/opencode/plugins/media-guard/`)

Rewrites media types the provider rejects out of the outgoing request only. DeepInfra returns HTTP 415
"Unsupported media type" for e.g. an `image/gif` tool result, and one such result soft-locks the session forever.

- Options: `mimes` (default `["image/png", "image/jpeg"]`; anything else is replaced by a text marker naming the
  file so the model can convert and re-read), `debug` (default `false`).

### `~/.config/opencode/AGENTS.md` (global instructions)

Governs every session in every project. In full:

- **Images are a budget.** Treat 20 images in history as the ceiling. Look once per image, never re-read the same
  render, prefer one montage or contact sheet over N reads, and make verification scripts **print text**
  (pass/fail, measurements, pixel diffs) so the image is only looked at when the numbers are ambiguous or the task
  is visual by nature. When iterating, overwrite the same render rather than adding one per round. Never rely on
  `image-guard` to rescue a session; it only rebalances the outgoing request.
- **General.** Prefer small, verifiable steps and check output before claiming success; keep unrelated files
  untouched; match the surrounding code's style.

Repo-level instructions in `AGENTS.md` (this repo) add the commands, the image budget restated for the
render-look-fix loop, and the conventions for `src/fx/spritefusion/sf-*.js` (generated, never hand-edited).

---

## 6. Rebuilding this environment on a new machine

1. **Node ≥ 18**, `ffmpeg`, ImageMagick 7, `git`.
2. `git clone` this repo; `npm install` in it; `npm run check` — expect
   `275 effects: 275 pass, 0 fail`.
3. `npm install` in `~/.config/opencode` (for `@opencode/plugin`).
4. Copy `opencode.jsonc`, `package.json`, `AGENTS.md` and `plugins/` into `~/.config/opencode/`, then **fix the two
   plugin paths** in `opencode.jsonc`.
5. Link the skill: `ln -sfn <repo>/skills/pixelfx ~/.config/opencode/skills/pixelfx`.
6. Reinstall or copy the nine `spritefusion-*` skills into `~/.agents/skills/`.
7. Verify: `node tools/preview.mjs` (builds `pixelfx-preview.html`; prints a src hash), and in a fresh session,
   ask the agent to list its skills — `pixelfx` and the nine Sprite Fusion skills should appear.
8. Optional but useful: `node tools/compare-spritefusion.mjs` to confirm the Sprite Fusion downloads still work.

---

## 7. Troubleshooting notes earned on this repo

These cost the most time in the session that produced the grenade launcher; they are not obvious from the code.

- **A glow bigger than its effect's canvas becomes a hard rectangle.** `p.glow(x, y, r, …)` is clipped to the
  effect's own frame; a 30 px glow at `origin: [44, 66]` on a `96×72` canvas shows a straight edge and reads as a
  detached box. Give the effect room, as `projectiles/muzzle-pistol.js` now does (`160×130`).
- **A scrubbed gallery frame must equal a ticked one.** `gallery/app.js` replays a one-shot in a single
  `act.update(t)` when you scrub. `core/act.js` now sub-ticks big steps and the wind-up crossing (≤ 1/60 s), because
  a chain cue born inside one huge step skips its own first update and the frame looks nothing like playback.
- **Gallery previews are a snapshot.** `pixelfx-preview.html` is built from `src/` at build time; the build stamp
  (`window.PIXELFX_BUILD.hash`) is the only reliable way to tell whether a tab is showing the current code. Re-run
  `node tools/preview.mjs` after every edit.
- **Measure, don't eyeball.** The muzzle bore, smear paths and glow extents that mattered here were all found by
  printing pixel runs from the render buffers, not by looking at a screenshot.
