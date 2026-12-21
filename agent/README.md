# The OpenCode agent layer

This directory is the source of truth for how this repo is developed with OpenCode. It is what
`node tools/setup-agent.mjs` copies into the OpenCode config directory on a machine, so a fresh clone
becomes a working agent environment in one command instead of a list of steps to follow by hand.

| File | Goes to | What it is |
| --- | --- | --- |
| `opencode.jsonc` | `<config>/opencode.jsonc` | permissions (including the git denies), the CachyOS Desktop Commander MCP entry and its terminal denies; plugins are auto-discovered |
| `AGENTS.md` | `<config>/AGENTS.md` | the global instructions every session reads |
| `package.json` | `<config>/package.json` | the two plugin packages, pinned |
| `plugins/image-limit/index.ts` | `<config>/plugins/image-limit/` | trims the oldest images out of an over-cap request |
| `plugins/media-guard/index.ts` | `<config>/plugins/media-guard/` | turns a rejected media type on a stored part into a text note |
| `config.template.json` | **never installed** | the shape of `config.json`, with no credentials: the key is yours |

`<config>` is `~/.config/opencode` on Linux and macOS, `%APPDATA%\opencode` on Windows.

## Editing it

Edit here, then run `node tools/setup-agent.mjs`. The installed copy is a copy: a change made in
`~/.config/opencode` alone is not in git and will be overwritten (kept as `.bak`) by the next install
that differs. If you changed something on the machine first, bring it back here before re-running.

## What it will never contain

A provider key. `config.json` holds the API key and stays on the machine; `setup-agent` prints
`opencode auth login` instead of writing one. `service.json` is likewise local to a machine.

## OpenCode 2 only

The permission names (`permissions`, `shell`) and the plugin API (`Plugin.define`, `ctx.session.hook`)
are V2. `setup-agent` refuses to install on a V1 harness, because V1 would load neither and say nothing.

Why each piece exists is in [docs/OPENCODE-SETUP.md](../docs/OPENCODE-SETUP.md); a fresh CachyOS machine
starts with [docs/DEV-SETUP.md](../docs/DEV-SETUP.md); the git rules are tested and explained in
[docs/GIT-POLICY.md](../docs/GIT-POLICY.md). The `mcp.servers.dc` block is CachyOS/Linux-only: remove it
and the two `dc_*` deny rules if this layer is ported to Windows.
