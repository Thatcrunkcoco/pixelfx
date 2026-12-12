# What to install to work on this repo

The tools are plain Node: no build step, no TypeScript, one devDependency. What varies by machine is the few
system tools they shell out to. This is the whole list, per OS; `docs/OPENCODE-SETUP.md` covers the agent
environment (OpenCode config, plugins, skills) on top of it.

Verified on: Linux (2026-11-30) and Windows (2026-12-12).

## Required, with or without media export

| Tool | For | Check |
| --- | --- | --- |
| **Node 18+** (verified on 26) | every tool; `package.json` → `engines` | `node -v` |
| **git** | the gallery's A/B baseline (`?against=<commit>`), `preview.mjs`, normal work | `git --version` |
| **npm** | `npm install` (esbuild), `npm run …` | `npm -v` |

Install:

```powershell
# Windows (PowerShell). winget is built into Windows 11 and recent 10.
winget install --id OpenDevs.Node        # or nodejs.org's installer
winget install --id Git.Git
```

```bash
# macOS
brew install node git
# Debian/Ubuntu
sudo apt install nodejs npm git
```

After a `winget` install, **open a new terminal**: PATH is read when the shell starts, so the old one cannot see
the new tool, which is the most common "it says missing but it is installed" on Windows.

## Optional, for GIF/MP4 previews and the Sprite Fusion comparison

| Tool | For | Check |
| --- | --- | --- |
| **ffmpeg** | `render.mjs --gif` / `--mp4`, `act.mjs --mp4`, decoding the site's `.webp` previews | `ffmpeg -version` |
| **ImageMagick 7** (`magick`; 6's `convert` also works) | the fallback decoder for `compare-spritefusion.mjs`, ad-hoc montages | `magick -version` |

```powershell
winget install --id Gyan.FFmpeg
winget install --id ImageMagick.ImageMagick
```

```bash
brew install ffmpeg imagemagick
sudo apt install ffmpeg imagemagick
```

Without them the core loop still works: `render.mjs --gif/--mp4` quietly skips the video and leaves the contact
sheet, and `compare-spritefusion.mjs` says it cannot decode rather than guessing. Every other tool, `npm run verify`
and `npm run snapshot` included, is pure Node. Check what is found with:

```bash
node -e "import('./tools/lib/os.mjs').then(o=>console.log({ffmpeg:o.has('ffmpeg'),magick:o.has(['magick','convert']),git:o.has('git')}))"
```

**Not needed on any OS:** `unzip` (the Sprite Fusion import reads ZIPs in Node), a TypeScript compiler,
Python, ImageMagick's `convert` specifically, a POSIX shell. `npm run verify` and the tools run the same from
PowerShell, cmd, bash or zsh.

## The clone

```bash
git clone <this repo> && cd pixelfx
npm install
node tools/render.mjs fire/torch     # records/fire/torch/contact.png
node tools/check.mjs                 # 275 effects: 275 pass, 0 fail
npm run verify -- fire/torch         # a few seconds for one effect
```

`.gitattributes` pins text files to LF. On Windows, leave `core.autocrlf` as it is: the attribute wins, and the
snapshot baseline (`tests/baseline/snapshot.json`) only stays comparable because of it.

## Where things live per OS

Only the agent environment has per-OS paths; the repo does not.

| What | Linux | macOS | Windows |
| --- | --- | --- | --- |
| OpenCode config | `~/.config/opencode/` | `~/.config/opencode/` | `%APPDATA%\opencode\` |
| Skills (OpenCode) | `~/.config/opencode/skills/` | same | `%APPDATA%\opencode\skills\` |
| Shared skills | `~/.agents/skills/` | same | `%USERPROFILE%\.agents\skills\` |
| Temp verdicts (`--out`) | `$TMPDIR` | `$TMPDIR` | `%TEMP%` |

`tools/lib/os.mjs` is where the tools resolve those differences (tool lookup, the file opener, the temp
directory). A missing tool there names the install command for your OS instead of failing with `ENOENT`.
