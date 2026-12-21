# New machine setup (CachyOS)

This is the one-prompt runbook for rebuilding the pixelfx development environment on a **CachyOS**
machine with OpenCode 2.x. It installs the system tools, the repo dependency, the OpenCode layer
(permissions, plugins, skills) and the CachyOS Desktop Commander MCP server, then verifies them.

The detailed references stay in [REQUIREMENTS.md](REQUIREMENTS.md) (every tool, per OS) and
[OPENCODE-SETUP.md](OPENCODE-SETUP.md) (what the OpenCode layer contains and why).

## The prompt

Paste this into a fresh OpenCode session on the new CachyOS machine:

```text
Set up this CachyOS machine to develop pixelfx.

1. Clone https://github.com/patch-gg/pixelfx into ~/Projects/pixelfx if it is not there yet.
2. Read docs/DEV-SETUP.md and follow its setup steps in order.
3. Install anything missing with pacman, run npm install in the repo, then run
   `node tools/setup-agent.mjs`.
4. If OpenCode has no provider credentials, stop and tell me to run `opencode auth login`
   myself; do not ask for a key in chat and do not write config.json.
5. Run every check in the Verification section and report the results.

Do not commit, push, or change git history.
```

The agent can do the rest without guessing: the exact packages, commands and checks are below.

## 1. System packages (CachyOS / Arch)

Check the OS first; these commands assume CachyOS or another Arch-based system. The required and
optional tools are all in the CachyOS repositories, so no AUR helper is needed:

```bash
sudo pacman -S --needed nodejs npm git opencode ffmpeg imagemagick
```

| Package | Needed for |
| --- | --- |
| `nodejs`, `npm` | every tool in `tools/`; `npx` for Desktop Commander |
| `git` | normal work and the gallery's A/B baseline |
| `opencode` | the agent layer; must be **2.x** |
| `ffmpeg` | optional GIF/MP4 previews and WebP comparison images |
| `imagemagick` | optional fallback image decoding and ad-hoc montages |

Verify:

```bash
node -v          # 18 or newer
npm -v
git --version
opencode --version   # 2.x
ffmpeg -version
magick -version
```

If OpenCode is missing or older than 2.x, install it with `sudo pacman -S --needed opencode`
(or see `opencode.ai/docs/install`).

## 2. The repo

```bash
git clone https://github.com/patch-gg/pixelfx ~/Projects/pixelfx
cd ~/Projects/pixelfx
npm install
```

`npm install` installs the one devDependency, `esbuild`. There is no build step for the library
itself; `src/` is ESM consumed directly.

## 3. The OpenCode layer

```bash
node tools/setup-agent.mjs --dry-run   # optional: see what it would change
node tools/setup-agent.mjs
```

This installs from `agent/`:

- `opencode.jsonc` — permissions, git denies, the CachyOS Desktop Commander MCP entry and the
  `dc` terminal denies.
- `AGENTS.md` — the global agent rules, including the image budget and git policy.
- `plugins/image-limit/` and `plugins/media-guard/` — the two image guard plugins, plus their
  npm packages.
- `skills/pixelfx` — linked to this repo so edits need no copying.
- the nine `spritefusion-*` skills in `~/.agents/skills/`.

A file that differs from `agent/` is backed up as `<name>.bak` before it is replaced. The script
never writes `config.json` or a provider key.

## 4. Provider credentials (manual)

The key stays on the machine and is never stored in the repo. If this is a fresh OpenCode install,
run:

```bash
opencode auth login     # choose the provider and paste the key
opencode models         # confirm the model names this install knows
```

The shape of the provider/model block is in [`agent/config.template.json`](../agent/config.template.json),
with no credentials. Do not copy a key into the repo or into a prompt.

## 5. Verification

Run these from the repo root:

```bash
opencode --version                         # 2.x
opencode mcp list                          # must list: dc  connected
opencode api get /api/plugin               # image-limit and media-guard must be active
node tools/setup-agent.mjs --dry-run       # all files should be kept, not replaced
node tools/render.mjs fire/torch           # writes records/fire/torch/contact.png
npm run verify -- fire/torch               # one effect: check + snapshot + inspect
```

Check the skills too:

```bash
ls -l ~/.config/opencode/skills/pixelfx
ls -d ~/.agents/skills/spritefusion-*/
```

`skills/pixelfx` should point at this repo, and the nine `spritefusion-*` directories should exist.
The optional `find-skills` skill is not required by this repo and is not installed by
`setup-agent`.

## What is and is not installed

| Piece | How it gets there |
| --- | --- |
| Node, npm, git, OpenCode, ffmpeg, ImageMagick | `pacman` (section 1) |
| `esbuild` | `npm install` in the repo (section 2) |
| Permissions, plugins, global `AGENTS.md` | `agent/` via `node tools/setup-agent.mjs` |
| `pixelfx` and `spritefusion-*` skills | `node tools/setup-agent.mjs` |
| Desktop Commander MCP (`dc`) | `agent/opencode.jsonc`; its package is downloaded by `npx` on first use |
| `rune` UI tools | provided by the OpenCode harness; nothing to install here |
| Sprite Fusion MCP | deliberately **not** installed (closed source, account/OAuth required) |
| Provider key and `config.json` | manual: `opencode auth login`, never in the repo |

## Notes

- **Desktop Commander is CachyOS/Linux-only in this layer.** It runs
  `npx -y @wonderwhy-er/desktop-commander@latest`, so the first use needs network access. Its
  terminal tools (`dc_start_process`, `dc_interact_with_process`) are denied by `agent/opencode.jsonc`
  under the git policy; its filesystem tools remain available. If this repo is later set up on
  Windows, remove the `mcp` block and those two deny rules from the installed config.
- **No MCP is needed for the pixelfx tools themselves.** `dc` is for the agent's device/filesystem
  tools; the repo's render/check scripts are plain Node.
- **If `opencode mcp list` does not show `dc connected`:** confirm `opencode.jsonc` contains
  `mcp.servers.dc`, re-run `node tools/setup-agent.mjs`, check that `npx` is on `PATH`, and check
  the network. `node tools/setup-agent.mjs` checks this again on every run.
- **First render needs no extra setup:** `fire/torch` is a quick smoke test; a full
  `npm run check` is much slower and is not required for setup.
