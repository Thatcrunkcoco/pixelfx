# The OpenCode development environment

How this repo is developed with OpenCode, and how to rebuild that environment on another machine. The
environment itself is **versioned in the repo** under [`agent/`](../agent/README.md); this page explains
what is in it, why, and what the one install command does.

Verified on: **OpenCode 2.6.7** (2026-12-21) on CachyOS/Linux, previously 2.5.0 on Linux and 2.4.2 on
Windows and Linux. The layer needs OpenCode **2.x**; see §1.

For a fresh CachyOS machine, start with [DEV-SETUP.md](DEV-SETUP.md): it has the one-prompt runbook, the
pacman packages and the full verification checklist. This page explains what the layer contains and why.

---

## 1. Installing it: one command

On a new machine, after the clone (§2) and the system tools in [REQUIREMENTS.md](REQUIREMENTS.md):

```bash
node tools/setup-agent.mjs
```

That copies [`agent/`](../agent/README.md) into the OpenCode config directory, links the `pixelfx` skill,
installs the plugin packages and the nine Sprite Fusion skills, then proves the result works. It checks
OpenCode, the two plugins, the Desktop Commander MCP server (`dc`), the repo's system tools and one
effect. It takes under ten seconds and is safe to re-run: a file that already matches is left alone, and a
file that differs is kept as `<name>.bak` before it is replaced.

| Flag | Effect |
| --- | --- |
| `--dry-run` | print every step and every write, change nothing |
| `--force` | replace a differing file without keeping the `.bak` |
| `--no-verify` | install only; skip the checks at the end |
| `--json`, `--out <path>` | the results as data, like every other tool (see `AGENTS.md`) |

**It checks OpenCode's version first.** The permission names and the plugin API here are V2. A V1 harness
would load neither and say nothing about it, so setup-agent refuses before it writes anything and exits 1.

**It will not touch your key.** `config.json` holds the provider API key and stays on the machine:
setup-agent never writes it. It prints the manual steps instead:

```
opencode auth login     # store the key; it stays outside the repo
opencode models         # the model names this install knows
```

`agent/config.template.json` remembers the shape (provider, model ids, no credentials).

Test an install without touching the real setup by pointing it somewhere else:

```bash
OPENCODE_CONFIG_DIR=/tmp/try-opencode node tools/setup-agent.mjs --dry-run
```

`OPENCODE_CONFIG_DIR` also decides where OpenCode itself looks, so it is an override, not a sandbox.

### What travels, and what does not

| Piece | Where | On a clone? |
| --- | --- | --- |
| `opencode.jsonc` (permissions plus the CachyOS `dc` MCP entry), global `AGENTS.md`, `package.json`, both plugins | `agent/` (this repo) | **yes** |
| The `pixelfx` skill | `skills/pixelfx/SKILL.md` (this repo), linked into the config dir | **yes** |
| The nine `spritefusion-*` skills | `~/.agents/skills/` (`%USERPROFILE%\.agents\skills\` on Windows) | reinstalled by setup-agent |
| Desktop Commander MCP package | `npx -y @wonderwhy-er/desktop-commander@latest` on first use | downloaded by `npx` |
| `config.json` (the provider key), `service.json` | the config dir | **no**: auth on the new machine |
| Sessions, logs | `~/.local/share/opencode/` | no |

---

## 2. Repo dependencies

`node tools/setup-agent.mjs` covers the agent layer; [REQUIREMENTS.md](REQUIREMENTS.md) is the
authoritative per-OS list for the rest, tool by tool.

### Node and npm packages

- **Node 18 or newer** (`package.json` → `engines`). Verified on Node 26.
- One npm dependency, a devDependency: **`esbuild ^0.25.10`**. `npm install` in the repo root.

`esbuild` does two jobs: `tools/import-spritefusion.mjs` uses it to strip TypeScript types from Sprite
Fusion's published `.ts` effects, and `tools/preview.mjs` uses it to bundle `src/` and `gallery/app.js`
into the single-file `pixelfx-preview.html`. There is **no bundler step for the library itself**: `src/`
is ESM consumed directly by Node and the browser.

### System tools

| Tool | Needed for | Check |
| --- | --- | --- |
| `opencode` (2.x) | the agent layer | `opencode --version` |
| `git` | the gallery's A/B baseline (`?against=<commit>`), normal work | `git --version` |
| `ffmpeg` | GIF/MP4 from `render.mjs`, `act.mjs`; WebP in comparators | `ffmpeg -version` |
| ImageMagick 7 (`magick`/`convert`) | decoding Sprite Fusion's site previews | `magick -version` |

The last two are optional, and `tools/lib/os.mjs` resolves them per OS: a missing one is named with its
install command instead of failing with `ENOENT`.

### Network at build time (no keys, no accounts)

- `tools/import-spritefusion.mjs` downloads `https://www.spritefusion.com/downloads/pixel-art-vfx/<slug>.zip`:
  25 unauthenticated ZIPs, each one MIT-licensed TypeScript file.
- `tools/compare-spritefusion.mjs` downloads the same site's preview animations.
- `setup-agent` installs the Sprite Fusion skills from `github.com/Sprite-Fusion/spritefusion-skills` (MIT).
- `setup-agent` installs the two plugin packages with npm; OpenCode downloads Desktop Commander through
  `npx` on first use.

No API key and no account are involved in the repo's own tooling. The only configured MCP server is
Desktop Commander (`dc`) on CachyOS/Linux; the Sprite Fusion MCP is deliberately not wired in.

---

## 3. The `pixelfx` skill

- Source of truth: `skills/pixelfx/SKILL.md` (this repo, MIT). setup-agent links the config dir's
  `skills/pixelfx` at it, so edits need no copying; on Windows it makes a directory junction, and copies
  the file if the machine cannot make links at all.
- The skill drives the loop the tools exist for: **draft, render, look, refine**, with `render.mjs`,
  `inspect.mjs`, `act.mjs`, `check.mjs` and `preview.mjs`. See `docs/AUTHORING.md` for the effect contract.
- The loop is machine-readable: `check.mjs`, `inspect.mjs`, `snapshot.mjs` and `report.mjs` share one verdict
  contract (`tools/lib/verdict.mjs`; `--json`, `--out`, `--strict`, stable codes with hints, exit 1 on a
  failure), and `npm run verify` runs them and prints the verdict. `tests/baseline/snapshot.json` is the
  tracked per-frame baseline; regenerate it with `npm run snapshot -- --accept` after a change you meant.

---

## 4. The nine Sprite Fusion skills

Installed in `~/.agents/skills/` (the shared, cross-agent skills directory), which OpenCode reads too. Source:
**`github.com/Sprite-Fusion/spritefusion-skills`** (MIT), linked from the footer of
`https://www.spritefusion.com/` as "Agent skills". setup-agent runs this once, skipping any that exist:

```bash
npx skills@latest add Sprite-Fusion/spritefusion-skills \
  --skill spritefusion-8-directions --skill spritefusion-animation --skill spritefusion-godot \
  --skill spritefusion-normal-maps --skill spritefusion-palettes --skill spritefusion-pixel-art \
  --skill spritefusion-pixel-vfx --skill spritefusion-style-consistency --skill spritefusion-unity \
  -g -a codex --copy -y
```

Why those flags: **`-a codex`** is the agent whose global skills path is exactly `~/.agents/skills/`
(`-a opencode` writes to the config dir; `-a '*'` scatters copies into every agent on the machine);
**`--copy`** writes real files rather than symlinks into the CLI's cache; `-y` avoids prompts.

**Important distinction.** These skills are written around the **Sprite Fusion MCP server** (the VFX skill
calls `list_vfx` / `get_vfx`; the generator skills call `generate_sprites` and friends). This repo
deliberately does **not** wire that MCP in: it is closed-source, needs a Sprite Fusion account and OAuth,
and the VFX tools are part of a paid product. Expect a skill to read as "connect it first" when a request
lands on it. The free path is `tools/import-spritefusion.mjs`, which downloads the same MIT effects as ZIPs,
and the `pixelfx` skill for actually making effects.

`find-skills` (from `vercel-labs/skills`) is also in `~/.agents/skills/`; it is optional and not needed by
this repo.

---

## 5. What is in `agent/`

### `opencode.jsonc`

Permissions and the CachyOS Desktop Commander MCP entry; the plugins are auto-discovered from `plugins/`
beside it.

- **Git denies.** `git commit*`, `push*`, `add*`, `merge*`, `rebase*`, `reset*`, `stash*`, `checkout*`,
  `clean*`, `tag*`, `pull*` and `npm version*` are denied, plus a `read` of `.git` and the index. The
  developer owns history; an agent edits the working tree. `docs/GIT-POLICY.md` has the test matrix and
  the limits of the guarantee. Note the pattern form: **no space** before the `*`, because the shell
  scanner tests the bare command and a documented `git commit *` never fires.
- **`execute` must be allowed explicitly.** Without it the Code Mode tools are absent from the catalog and
  `tools["shell"]` reports "Unknown tool", which looks like a permission failure but prompts for nothing.
- **Desktop Commander (`dc`) MCP, CachyOS/Linux only.** `mcp.servers.dc` launches
  `npx -y @wonderwhy-er/desktop-commander@latest`; the first use needs network access. Its terminal tools
  (`dc_start_process`, `dc_interact_with_process`) are denied under the git policy, because a terminal
  outside Code Mode could run git unchecked; its filesystem tools remain available. `opencode mcp list`
  must show `dc connected`. If this layer is later used on Windows, remove the `mcp` block and the two
  `dc_*` denies. `mcp/pysh.py` (an old allowlisted shell server) is gone, and `rune` is provided by the
  OpenCode harness rather than configured here.

### `plugins/image-limit/`

Every image in a session is re-sent on every request and providers cap images per request (DeepInfra 20,
Mistral 20, Azure/Anthropic 50, some vLLM 4). Past the cap every turn fails. This plugin trims the
**oldest** image parts from the outgoing request until it fits, by provider. The limit table is
`IMAGE_LIMITS` in `index.ts` (provider, or `provider/model`, else 20). History on disk and the UI are untouched.

### `plugins/media-guard/` (V2)

DeepInfra (and other OpenAI-compatible endpoints) answer HTTP 415 "Unsupported media type" for media they
reject, and every turn resends history, so one such part soft-locks the session. It registers
`ctx.session.hook` for **`context`, `compaction` and `generate`** and rewrites the offending part in the
**stored messages** into a text note naming the file, so the model converts it and reads again.

- Options (object form in a `plugins` entry): `mimes` (default `["image/png","image/jpeg"]`), `debug`.
- It works on parts, not the wire: measured on 2.4.2, the outgoing body always says `image/png` for an
  image on this model, so the stored part is the only place the real type is visible.
- The default accepted types were measured on DeepInfra. **On a different provider, re-check them.**

### V1 plugins do not run here

A V1 plugin (a function returning a hook object, importing `@opencode-ai/plugin`) is silently inert in V2.
The hooks map as follows (from OpenCode's V1 to V2 migration guide):

| V1 hook | V2 replacement |
| --- | --- |
| `experimental.chat.messages.transform` | `ctx.session.hook("context", …)`, edit `event.messages` |
| `experimental.session.compacting` | `ctx.session.hook("compaction", …)` (also `"generate"`, `"title"`) |
| `chat.params` / `chat.headers` | `ctx.session.hook("context")` options / `"model.request"` headers |
| `chat.message` | `ctx.session.hook("prompt", …)` |
| `tool.execute.before/after` | `ctx.tool.hook("execute.before"/"execute.after", …)` |

### `AGENTS.md` (global instructions)

Governs every session in every project. It sets the **image budget** (20 images in history is the ceiling;
the two plugins are guard rails, not permission to spend looks), the text-verdict habit, and the general
"small, verifiable steps" rules. Repo-level `AGENTS.md` adds the commands and this repo's conventions.

### The plugin packages

`agent/package.json` pins `@opencode/plugin` (2.4.x, the **V2** package `media-guard` imports) and
`@opencode-ai/plugin` (1.18.x, kept for `image-limit`'s V1-era shape). setup-agent runs `npm install` in
the config dir; there is no build step, OpenCode loads the `.ts` directly.

---

## 6. After installing

1. `opencode auth login`, then `opencode models` to pick the model.
2. `opencode mcp list` should show `dc connected`; `opencode api get /api/plugin` should show
   `image-limit` and `media-guard` active.
3. From the repo root: `npm install`, then `npm run verify -- fire/torch` for seconds, or
   `node tools/check.mjs` for the full library (about four minutes; expect 0 failures, with the
   current pass/warning counts in `README.md` rather than a frozen number).
4. A fresh session should list `pixelfx` and the nine `spritefusion-*` skills.

To change the environment, edit `agent/` and re-run `node tools/setup-agent.mjs`. A change made only in the
config dir is not versioned and is replaced (kept as `.bak`) by the next install that differs.

---

## 7. Troubleshooting notes earned on this repo

- **A glow bigger than its effect's canvas becomes a hard rectangle.** `p.glow(x, y, r, …)` is clipped to
  the effect's own frame; a 30 px glow at `origin: [44, 66]` on a `96×72` canvas shows a straight edge.
  Give the effect room, as `projectiles/muzzle-pistol.js` does (`160×130`).
- **A scrubbed gallery frame must equal a ticked one.** `gallery/app.js` replays a one-shot in a single
  `act.update(t)` when you scrub. `core/act.js` sub-ticks big steps and the wind-up crossing, because a
  chain cue born inside one huge step skips its own first update.
- **Gallery previews are a snapshot.** `pixelfx-preview.html` is built from `src/` at build time; the build
  stamp (`window.PIXELFX_BUILD.hash`) is the only reliable way to tell whether a tab shows current code.
- **Measure, don't eyeball.** The muzzle bore, smear paths and glow extents that mattered here were found by
  printing pixel runs from the render buffers.
- **A plugin that "does nothing" is the normal failure.** A wrong path, a V1 hook name, or a plugin that
  only logs all look the same from a session. Check `opencode api get /api/plugin` for `state.status`, and
  grep the server log (`~/.local/share/opencode/log/opencode.log`) for the plugin id. setup-agent does the
  first check for you.
- **`opencode mcp list` not showing `dc connected`.** Confirm `mcp.servers.dc` is in
  `~/.config/opencode/opencode.jsonc` (re-run `node tools/setup-agent.mjs` if not), check `npx` is on
  `PATH`, and check the network on first use. setup-agent runs this check on every install.
- **`opencode run` is not the desktop app's server.** It reuses the background service, so
  `OPENCODE_CONFIG_CONTENT` merges in but a project `opencode.json` does not override providers. Test plugin
  changes with `--standalone` and the model you actually use.
- **A boolean flag before an id used to be swallowed.** `parseFlags` treated `--quiet fire/torch` as
  `--quiet=fire/torch`, so the id vanished and a whole-library run looked like a one-effect run. Fixed in
  `tools/lib/verdict.mjs`: booleans never take a value now.
