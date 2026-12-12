# The OpenCode development environment

Everything this repo needs to be developed with OpenCode (agents, skills, plugins, tools), written so another
machine and another session can rebuild the same setup. It is a snapshot: paths are absolute on the machine it was
written on, and anything local to that machine is marked **change this**.

Last verified: 2026-11-30, on a Linux workstation, **OpenCode 2.4.2** (`opencode --version`) with the in-app browser,
model `deepinfra/deepseek-ai/DeepSeek-V4.1-Flash-1017`, `@opencode/plugin` 2.4.2.

**OpenCode 2, not 1.** Plugin sources, the `plugins` config key and the plugin API are all V2. A V1 plugin (a function
returning a hook object, importing `@opencode-ai/plugin`) does **not** run in V2; see §5.

---

## 1. What is where

| Piece | Location | In git? |
| --- | --- | --- |
| The library, tools and gallery | this repo (`src/`, `tools/`, `gallery/`) | yes |
| The `pixelfx` skill | `skills/pixelfx/SKILL.md` (this repo) | yes |
| OpenCode config, plugins, global instructions | `~/.config/opencode/` | no, copy it |
| The nine `spritefusion-*` skills | `~/.agents/skills/` | no, reinstall or copy |

**Key fact:** only the repo and the `pixelfx` skill travel with a `git clone`. The OpenCode config, the two plugins,
the global `AGENTS.md` and the nine Sprite Fusion skills live outside the repo and must be recreated or copied on a
new machine. Section 6 is the checklist.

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

All three are optional except git, and `tools/lib/os.mjs` resolves them per OS: a missing one is named with its
install command instead of failing with `ENOENT`. [docs/REQUIREMENTS.md](REQUIREMENTS.md) is the authoritative
per-OS install list (Windows, macOS, Linux); this doc is the agent layer on top of it. The tools' own paths are
OS-neutral; only the paths in §5 below are per-machine.

### Network at build time (no keys, no accounts)

- `tools/import-spritefusion.mjs` downloads `https://www.spritefusion.com/downloads/pixel-art-vfx/<slug>.zip` —
  25 unauthenticated ZIPs, each one MIT-licensed TypeScript file.
- `tools/compare-spritefusion.mjs` downloads the same site's preview animations (`records/_sf/previews/*.webp`).
- Installing the Sprite Fusion skills (§4) clones `https://github.com/Sprite-Fusion/spritefusion-skills`, also
  unauthenticated.

No API key, no MCP server, no account is involved anywhere in this repo's tooling.

---

## 3. The `pixelfx` skill

- Source of truth: `skills/pixelfx/SKILL.md` (in this repo, MIT).
- OpenCode finds it because it is reachable from `~/.config/opencode/skills/`. On this machine that is a symlink to
  the repo, so edits need no copying (a copy works the same way):

  ```bash
  ln -sfn "$HOME/Projects/pixelfx/skills/pixelfx" "$HOME/.config/opencode/skills/pixelfx"
  ```

- Its front matter states `compatibility: Node 18 or newer. ffmpeg is optional (GIF and MP4 previews).`
- The description says "244 ready-made ones"; the library is now **275 effects in 23 categories**
  (`node -e "import('./src/fx/index.js').then(m=>console.log(Object.keys(m.effects).length))"`). Keep the
  description in step when distributing the skill.

The skill drives the loop the repo's tools exist for: **draft → render → look → refine**, with `render.mjs`,
`inspect.mjs`, `act.mjs`, `check.mjs` and `preview.mjs`. See `docs/AUTHORING.md` for the effect contract.

The loop is also machine-readable, which is what lets an agent work without reading every log line:
`check.mjs`, `inspect.mjs`, `snapshot.mjs` and `report.mjs` share one verdict contract (`tools/lib/verdict.mjs`;
`--json`, `--out`, `--strict`, stable finding codes with hints, exit 1 on a failure), and `npm run verify` runs all
three and prints the verdict. `tests/baseline/snapshot.json` is the tracked per-frame hash baseline; regenerate it with
`npm run snapshot -- --accept` after a change you meant.

---

## 4. The nine Sprite Fusion skills

Installed in `~/.agents/skills/` (the shared, cross-agent skills directory), **not** the OpenCode config dir:

```
spritefusion-8-directions      spritefusion-animation       spritefusion-godot
spritefusion-normal-maps       spritefusion-palettes        spritefusion-pixel-art
spritefusion-pixel-vfx         spritefusion-style-consistency  spritefusion-unity
```

Source: **`github.com/Sprite-Fusion/spritefusion-skills`** (MIT), linked from the footer of
`https://www.spritefusion.com/` as "Agent skills". Installed with the `skills` CLI, which also records the commit it
came from in `~/.agents/.skill-lock.json`:

```bash
npx skills@latest add Sprite-Fusion/spritefusion-skills \
  --skill spritefusion-8-directions --skill spritefusion-animation --skill spritefusion-godot \
  --skill spritefusion-normal-maps --skill spritefusion-palettes --skill spritefusion-pixel-art \
  --skill spritefusion-pixel-vfx --skill spritefusion-style-consistency --skill spritefusion-unity \
  -g -a codex --copy -y
```

Why those flags:

- **`-a codex`** is the agent whose global skills path is exactly `~/.agents/skills/`. `-a opencode` writes to
  `~/.config/opencode/skills/`, and `-a '*'` would scatter copies into every agent on the machine.
- **`--copy`** writes real files; the default is a symlink into the CLI's cache.
- **No `--dry-run`.** The flag is accepted but the earlier version ignored it and installed anyway. Use
  `--list` on the source to preview instead.
- `-y` avoids prompts; the CLI only reads the local `~/.agents` lock and the source repo.

**Important distinction.** These skills are written around the **Sprite Fusion MCP server** (`spritefusion-pixel-vfx`
says "Requires the Sprite Fusion MCP server" and calls `list_vfx` / `get_vfx`; the generator skills call
`generate_sprites` and friends). This repo deliberately does **not** wire that MCP in: it is closed-source, needs a
Sprite Fusion account and OAuth login, and the VFX tools are part of a paid product. Expect the skills to read as
"connect it first" when a request lands on them. The free path is what `tools/import-spritefusion.mjs` does — download
the same MIT effects as ZIPs and adapt them — and what the `pixelfx` skill does for actually making effects.

To rebuild on a new machine: run the command above, or copy `~/.agents/skills/spritefusion-*` across.

---

## 5. OpenCode configuration and plugins

### `~/.config/opencode/opencode.jsonc`

```jsonc
{
  "$schema": "https://opencode.ai/config.json",

  // image-limit and media-guard are auto-discovered from ~/.config/opencode/plugins/.
  "permissions": [
    { "action": "read", "resource": "*", "effect": "allow" },
    { "action": "edit", "resource": "*", "effect": "ask" },
    { "action": "execute", "resource": "*", "effect": "allow" },
    { "action": "glob", "resource": "*", "effect": "allow" },
    { "action": "grep", "resource": "*", "effect": "allow" },
    { "action": "shell", "resource": "*", "effect": "ask" },
    { "action": "subagent", "resource": "*", "effect": "ask" },
    { "action": "question", "resource": "*", "effect": "allow" },
    { "action": "webfetch", "resource": "*", "effect": "ask" },
    { "action": "websearch", "resource": "*", "effect": "ask" },
    { "action": "external_directory", "resource": "*", "effect": "ask" }
  ],
  "mcp": {
    "servers": {
      "dc": { "type": "local", "command": ["npx", "-y", "@wonderwhy-er/desktop-commander@latest"] }
    }
  }
}
```

Notes:

- `permissions`, not `permission`, in V2; the last matching rule wins. `execute` (Code Mode) must be allowed
  explicitly or the nested tools are missing from the catalog and `tools["shell"]` reports "Unknown tool".
- Local plugin directories under `plugins/` load without a `plugins` entry. If you add explicit entries, they must
  name **directories**; a path to a single `.ts` file is skipped silently.
- `dc` is Desktop Commander, an MCP server used for shell/file tools; it needs no key.

### `~/.config/opencode/package.json`

```json
{
  "dependencies": {
    "@opencode-ai/plugin": "1.18.23",
    "@opencode/plugin": "2.4.2"
  }
}
```

- `@opencode/plugin` (2.4.x) is the **V2** package and what `media-guard` imports. OpenCode also serves it at runtime,
  but installing it here gives the local plugin the same import path.
- `@opencode-ai/plugin` (1.18.x) stays because `image-limit` is a V1-style source that does not import either package;
  it is kept only so nothing else that expected it breaks.
- Run `npm install` **in `~/.config/opencode`**. There is no build step: OpenCode loads the `.ts` directly.

### `image-limit` (`~/.config/opencode/plugins/image-limit/`)

Every image in a session's history is re-sent on every request, and providers cap images per request (opencode-go 20,
Mistral 20, Azure/Anthropic 50, some vLLM 4; DeepInfra 20). Past the cap every turn fails. This plugin trims the
**oldest** image parts from the outgoing request until it fits, by provider (its source shows the V1/`session.hook`
shape that OpenCode 2 loads). Session history on disk and the images in the UI are untouched.

- Config: `IMAGE_LIMITS` table inside `index.ts` (provider, or `provider/model`, else 20).
- Verified: it loads on OpenCode 2.4.2 and is listed as active by `opencode api get /api/plugin`.

### `media-guard` (`~/.config/opencode/plugins/media-guard/`, V2)

DeepInfra (and other OpenAI-compatible endpoints) return HTTP 415 "Unsupported media type" for media they reject, and
because every turn resends history, one such part soft-locks the session. `media-guard` registers `ctx.session.hook`
for **`context`, `compaction` and `generate`** and replaces a stored image part whose type is not accepted with a text
note naming the file and its type, so the model converts it and reads again.

- Options (object form in `plugins`): `mimes` (default `["image/png","image/jpeg"]`), `debug` (default `false`).
- Every rewrite writes one `[media-guard] …` line to the server log, even without `debug`.
- Measured on 2.4.2: store-backed sessions (the desktop app) hold images as `{ type: "file", uri, mime, name }` inside
  a tool result; JSON-style sessions (`opencode run`) get a text placeholder instead. Outgoing bodies always say
  `image/png` for images on this model, so the stored part, not the request body, is the only place the real type is
  visible. That is why the plugin works on messages and not on the wire.

### V1 plugins do not run here

A V1 plugin (`export const X = async () => ({ "chat.params": … })` or `{ "experimental.chat.messages.transform": … }`)
is silently inert in V2. Its hooks map as follows (from OpenCode's V1 → V2 migration guide):

| V1 hook | V2 replacement |
| --- | --- |
| `experimental.chat.messages.transform` | `ctx.session.hook("context", …)`, edit `event.messages` |
| `experimental.session.compacting` | `ctx.session.hook("compaction", …)` (also `"generate"`, `"title"`) |
| `chat.params` / `chat.headers` | `ctx.session.hook("context")` options / `"model.request"` headers |
| `chat.message` | `ctx.session.hook("prompt", …)` |
| `tool.execute.before/after` | `ctx.tool.hook("execute.before"/"execute.after", …)` |

### `~/.config/opencode/AGENTS.md` (global instructions)

Governs every session in every project:

- **Images are a budget.** 20 images in history is the ceiling; `image-limit` and `media-guard` are guard rails, not
  permission to spend looks. Make verification scripts print text (pass/fail, measurements, pixel diffs), look at the
  image only when the numbers are ambiguous, overwrite the same render while iterating, and when a request fails with
  `Too many images in request: N > cap`, say so and ask before purging; `/compact` alone does not fix it.
- **General.** Prefer small, verifiable steps and check output before claiming success; keep unrelated files
  untouched; match the surrounding code's style.

Repo-level instructions in `AGENTS.md` (this repo) add the commands, the image budget restated for the render-look-fix
loop, and the conventions for `src/fx/spritefusion/sf-*.js` (generated, never hand-edited).

---

## 6. Rebuilding this environment on a new machine

1. **Node ≥ 18**, `ffmpeg`, ImageMagick 7, `git`, and **OpenCode 2.x** (`opencode --version`). Install commands
   per OS are in [REQUIREMENTS.md](REQUIREMENTS.md); on Windows the agent directory is `%APPDATA%\opencode\`
   and shared skills are `%USERPROFILE%\.agents\skills\`.
2. `git clone` this repo; `npm install` in it; `npm run check` — expect
   `275 effects: 275 pass, 0 fail` (27 carry warnings).
3. Install the V2 plugin package: `npm install` in `~/.config/opencode` after writing the `package.json` above.
4. Copy `opencode.jsonc`, `package.json`, `AGENTS.md`, `config.json` and `plugins/` into `~/.config/opencode/`.
   No plugin paths need editing: `plugins/` is auto-discovered.
5. Link the skill: `ln -sfn <repo>/skills/pixelfx ~/.config/opencode/skills/pixelfx`.
6. Install the nine Sprite Fusion skills (§4, one command).
7. Verify, in this order:
   - `opencode api get /api/plugin` lists `image-limit` and `media-guard` as **active** (not `failed`);
   - `opencode run -m … "reply ok"` succeeds (plugins load, no import errors in the log);
   - a fresh session lists its skills: `pixelfx` and the nine `spritefusion-*`;
   - `node tools/preview.mjs` prints the `src` hash.
8. Optional but useful: `node tools/compare-spritefusion.mjs` to confirm the Sprite Fusion downloads still work.

---

## 7. Troubleshooting notes earned on this repo

- **A glow bigger than its effect's canvas becomes a hard rectangle.** `p.glow(x, y, r, …)` is clipped to the
  effect's own frame; a 30 px glow at `origin: [44, 66]` on a `96×72` canvas shows a straight edge and reads as a
  detached box. Give the effect room, as `projectiles/muzzle-pistol.js` now does (`160×130`).
- **A scrubbed gallery frame must equal a ticked one.** `gallery/app.js` replays a one-shot in a single
  `act.update(t)` when you scrub. `core/act.js` sub-ticks big steps and the wind-up crossing (≤ 1/60 s), because a
  chain cue born inside one huge step skips its own first update and the frame looks nothing like playback.
- **Gallery previews are a snapshot.** `pixelfx-preview.html` is built from `src/` at build time; the build stamp
  (`window.PIXELFX_BUILD.hash`) is the only reliable way to tell whether a tab is showing the current code. Re-run
  `node tools/preview.mjs` after every edit.
- **Measure, don't eyeball.** The muzzle bore, smear paths and glow extents that mattered here were all found by
  printing pixel runs from the render buffers, not by looking at a screenshot.
- **A plugin that "does nothing" is the normal failure.** A wrong path, a V1 hook name, or a plugin that only logs to
  the server log all look the same from a session. Check `opencode api get /api/plugin` for `state.status`, and grep
  `~/.local/share/opencode/log/opencode.log` for the plugin id.
- **`opencode run` is not the desktop app's server.** It reuses the background service, so `OPENCODE_CONFIG_CONTENT`
  merges in but a project `opencode.json` does not override providers. Test plugin changes with `--standalone` and
  the same `-m` model you actually use.
