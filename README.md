<p align="center">
  <img src="docs/readme/montage.gif" width="800" alt="A grid of pixel art effects playing at once: a campfire, a burning skull, a waterfall, a plasma ball, a portal, a tornado and more.">
</p>

# pixelfx.

**<!-- count -->316<!-- /count --> pixel art effects and animations, every one a small piece of code.** Fire,
explosions, magic, weather, UI, pickups, critters and more. Play them live, recolor and mirror them, drop them into
a browser game, or export sprite sheets for any engine. Plus a Claude Code skill that makes new ones the way a
picky pixel artist would: draft, render, look, refine.

Every effect that involves a character is **acted out**: he winds up, lets go, freezes on contact and recovers, and a
target takes the hit. Whole moves chain the effects into attacks from wind-up to recovery.

It's also a block on Patch: [play pixelfx on Patch](https://patch.gg/patch/pixel-effects), pick an effect and a
palette, and start a browser game from it.

**[open the gallery](https://patch-gg.github.io/pixelfx/)** · [catalog](docs/CATALOG.md) · [acting](#acting) ·
[the skill](#the-skill) · [make your own](#make-your-own) · [publish it on patch](#publish-it-on-patch) ·
[how it works](#how-it-works)

The method is [Hugo Duprez](https://x.com/HugoDuprez)'s, from [How to make (good) pixel art effects with
Claude](https://www.spritefusion.com/blog/how-to-make-good-pixel-art-effects-with-claude): code is clay, trust your
eyes, feed your references. His [open-source effects](https://www.spritefusion.com/pixel-art-vfx) at Sprite Fusion
set the bar, and `src/core/sim.js` and the effects that say so at the top adapt his code. This repo is our take on
the idea at library scale, with a skill to keep going.

## what's in it.

<!-- catalog -->
| category | effects | some of them |
|---|---|---|
| **moves** | 15 | arrow shot, boogie woogie, card throw, dash strike, earth stomp, fireball throw... |
| **movement** | 20 | cleaver idle, cleaver run, cleaver stance, crouch, crouch idle, crouch walk... |
| **fire** | 12 | brazier, campfire, candle, fire breath, fire ring, fire tornado... |
| **explosions** | 13 | barrel explosion, big explosion, cartoon pow, dirt explosion, firework burst, firework rocket... |
| **water** | 12 | bubbles, drip, fountain, geyser, rain splash, ripples... |
| **ice** | 10 | blizzard vortex, freeze, frost breath, frost nova, ice crystal, ice lance... |
| **lightning** | 11 | ball lightning, chain lightning, charge up, electrified, lightning strike, plasma ball... |
| **sci-fi** | 12 | emp blast, energy core, force field, glitch, hologram, jetpack... |
| **melee** | 14 | claw swipe, dagger flurry, double slash, hammer smash, heavy cleave, roundhouse kick... |
| **impacts** | 11 | blunt hit, bullet impact, critical hit, ground slam, heavy landing, hit flash... |
| **projectiles** | 16 | arc tracer, arrow, bullet tracer, cannon shot, energy disc, signal flare... |
| **spawn & death** | 10 | coin drop, disintegrate, dissolve burn, egg hatch, poof, respawn beam... |
| **arcane** | 12 | arcane beam, arcane missiles, arcane orb, blink in, blink out, magic circle cast... |
| **holy** | 10 | blessing, divine shield, feather burst, halo, heal, healing ring... |
| **shadow** | 12 | black hole, curse, dark explosion, eclipse, grasping hands, hex sigil... |
| **status** | 13 | bleeding, burning, charmed, confused, cursed, frozen... |
| **nature** | 13 | acid splash, boulder, earth spike, healing bloom, leaf storm, poison cloud... |
| **weather** | 12 | aurora, blizzard, cherry blossoms, clouds, falling leaves, fireflies... |
| **ui** | 12 | achievement, coin collect, combo counter, confetti, countdown, crit number... |
| **pickups** | 11 | chest open, coin spin, collect burst, crystal shard, gem spin, heart pickup... |
| **weapon model** | 7 | assault rifle, dragon cleaver, grenade, pistol, shotgun, smg... |
| **weapon fire** | 5 | assault rifle fire, pistol fire, shotgun fire, smg fire, sniper rifle fire |
| **weapon demo** | 5 | assault rifle demo, pistol demo, shotgun demo, smg demo, sniper rifle demo |
| **transitions** | 10 | blinds, burn away, crt off, diamond wipe, glitch wipe, iris... |
| **critters** | 13 | bat, bird, butterfly, eyeball, fish school, flying skull... |
| **sprite fusion** | 25 | black hole, blood, bubbles, embers, energy, explosion... |
<!-- /catalog -->

Every effect is a file in `src/fx/<category>/<name>.js`. The [catalog](docs/CATALOG.md) lists them all.

## developing it with opencode.

`docs/OPENCODE-SETUP.md` lists everything this repo is developed with outside of itself — the two OpenCode
plugins, the global instructions, the `pixelfx` skill and the nine Sprite Fusion skills, the CachyOS Desktop
Commander MCP entry, `esbuild`, `ffmpeg` and ImageMagick. For a fresh CachyOS machine, `docs/DEV-SETUP.md`
is the one-prompt setup and verification runbook.

## work on it.

```bash
git clone https://github.com/patch-gg/pixelfx && cd pixelfx
npm install                            # one devDependency: esbuild
node tools/render.mjs fire/torch       # records/fire/torch/contact.png: your first effect
npm run verify -- fire/torch           # check, motion and regression, as one verdict
```

Node 18 or newer and git are all most tools need; `ffmpeg` (GIF/MP4) and ImageMagick (image decoding) are
optional. Windows, macOS and Linux work the same: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) has the one-line
install for each and what each tool is for.

### with an agent.

The OpenCode setup this repo is developed with (permissions, two image plugins, the skills) is versioned in
[`agent/`](agent/README.md). One command installs it:

```bash
node tools/setup-agent.mjs             # about ten seconds; --dry-run to see the steps first
```

It needs OpenCode 2.x and leaves your provider key alone (`opencode auth login`). What it does and what it
refuses to do: [docs/OPENCODE-SETUP.md](docs/OPENCODE-SETUP.md).

## use one.

**In a browser game** (canvas, Phaser, PixiJS, Kaplay, three.js), use the code. No dependencies.

```js
import { createFrame, clearFrame, createFx, composite } from "pixelfx";
import * as frostNova from "pixelfx/fx/ice/frost-nova";

const frame = createFrame(320, 180);                   // your game's pixel resolution
const img = new ImageData(320, 180);
const fx = createFx(frostNova, { x: 160, y: 140 });   // also: flip, angle, seed, palette, light...

function tick(dt) {
  fx.update(dt);
  clearFrame(frame);
  fx.draw(frame, "back");                              // behind characters
  drawCharacters();
  fx.draw(frame, "front");
  composite(frame, img.data, backgroundColor);         // color, then light added on top
  ctx.putImageData(img, 0, 0);                         // scale up with image-rendering: pixelated
}
```

Install from GitHub with `npm i github:patch-gg/pixelfx`, or copy `src/core` and the effects you want.

**In any engine** (Godot, Unity, GameMaker, Defold, LÖVE, Bevy), use sprite sheets:

```bash
node tools/render.mjs ice/frost-nova --sheet
```

That writes a transparent PNG of every frame in a grid and an Aseprite-style JSON (frame rects, durations, and
`meta.pixelfx` with fps, loop, columns and the pivot). Phaser's atlas loader and the Aseprite importers for Godot
and Unity read it. `node tools/sheets.mjs` exports the whole library to `sheets/`.

Looping movement like `movement/walk` is drawn on the spot: the JSON carries `meta.pixelfx.locomotion` with the
speed it was drawn for (the walk is 41.25 px/s at 30 fps, 11 px per step, 22 px per 16-frame stride). Move the
sprite yourself at that speed — the frames never translate themselves, because the rig rounds every pixel to whole
coordinates and a sub-pixel slide would jitter. Any other speed makes the planted foot skate.

Any effect takes a `palette` (a dark-to-bright ramp of hex colors), so a fire can burn blue and a heal can glow
pink without touching its code:

```bash
node tools/render.mjs fire/torch --gif --opts '{"palette": ["#102","#215","#43a","#8cf","#cff","#fff"]}'
```

## acting.

<p align="center">
  <img src="docs/readme/acts.gif" width="800" alt="A grey dummy fighting a straw target: a three-stroke sword combo, a hammer smash, a ground pound, a holy smite, a frost nova and a run with after-images, each with a wind-up, a freeze on contact and a recovery.">
</p>

An effect on its own looks like a sticker. What sells a hit is the body around it: the wind-up that says something is
coming, the freeze on contact, the target rocking back, the recovery. So the 61 effects with a character, and the 12
moves, say what the body does and when:

```js
export const act = {
  target: { x: 58 },
  poses: [
    [-0.55, GUARD],            // he starts before the effect does (t = 0 is the effect's first frame)
    [-0.3, WIND_UP],
    [0, CUT, "snap"],          // "snap" holds the last pose and jumps on the key
    [0.06, FOLLOW_THROUGH, "snap"],
    [0.86, GUARD],
  ],
  hits: [{ t: 0.06, stop: 0.14, shake: 0.18, amp: 2, push: 2.8, straw: 18 }],   // freeze for 0.14 s on contact
};
```

**Play the whole thing**, character and target included, by swapping `createFx` for `createAct`:

```js
import { createFrame, clearFrame, createAct, composite } from "pixelfx";
import * as slash from "pixelfx/fx/melee/sword-slash";

const act = createAct(slash, { x: 80, y: 140 });

function tick(dt) {
  act.update(dt);                                  // holds still by itself during a freeze
  clearFrame(frame);
  act.draw(frame);                                 // { body: false } and { target: false } leave them out
  composite(frame, img.data, backgroundColor);
  const [sx, sy] = act.shake;                      // throw the picture this far
  ctx.putImageData(img, sx, sy);
}
```

**Got your own character?** Effect ids haven't changed and a sprite sheet is still the effect alone, so existing games
keep working. (Effects drawn on the body paint the stock dummy, so regenerate those if you ship them.) The timing is plain data: read `slash.act`, or `meta.pixelfx.act` in a sprite sheet's
JSON (`windup`, `recovery`, `hits` with `t` and `freeze`, `poses`). Start your own wind-up animation that long before the effect, and
stop updating everything for `freeze` seconds at each hit.

Effects drawn on the body (frost, poison, a scan line) are written against the standing character and follow him
wherever he goes: each pixel of a pose knows which pixel of the standing body it came from. `node tools/act.mjs
<id> --sheet` bakes a whole act, character included, into a sprite sheet.

The body is yours to use too: `skeleton(pose)` gives you every joint of a pose in 3D, to hang your own things on, and
`posedParts(pose)` gives you each part drawn on its own.

## the skill.

The `pixelfx` skill teaches Claude Code to find, use, export and make effects. Install it as a plugin:

```
/plugin marketplace add patch-gg/pixelfx
/plugin install pixelfx@pixelfx
```

or copy `skills/pixelfx` into `~/.claude/skills/`. Then ask for what you want:

- "Add a frost nova to my mage's ultimate."
- "Make five takes on a coin pickup sparkle and show me the best two."
- "Export the fire and explosions categories as sprite sheets for Godot."
- "This hit effect feels floaty. Make it punchier."
- "Give this spell a wind-up and make the enemy react to it."

## sprite fusion's effects.

25 effects from [Sprite Fusion's open source VFX library](https://www.spritefusion.com/pixel-art-vfx) (MIT, Hugo
Duprez) live under their own category, `spritefusion`. They keep their original art and scale rather than the house
style, and carry no `act`, so they play on their own.

```bash
node tools/import-spritefusion.mjs            # download, strip types, write the adapters
node tools/compare-spritefusion.mjs           # see them next to the site's own previews
```

Each lands as `src/fx/spritefusion/sf-<slug>.js`, generated from the published `.ts`, which is kept in
`src/fx/_sf/<slug>/`. See [src/fx/_sf/README.md](src/fx/_sf/README.md).

## make your own.

```bash
node tools/new.mjs arcane/my-spell       # a working starting point (add --loop for a loop)
node tools/render.mjs arcane/my-spell    # records/arcane/my-spell/contact.png: look at it
npm run verify -- arcane/my-spell        # check + motion + regression, as one verdict with hints
```

Then go round: look at the contact sheet, fix the worst thing, render again. `npm run verify` ends with the effects
worth looking at, so you look at those and not at everything (`--json` gives the same verdict as data).
`node tools/snapshot.mjs` hashes every effect's frames against `tests/baseline/`, so a change to shared code says
exactly which effects it moved. `--gif` and `--mp4` show the motion,
`--all` shows every frame. `node tools/act.mjs arcane/my-spell` shows an act as consecutive 12 fps steps, because motion
bugs don't show in samples. [docs/AUTHORING.md](docs/AUTHORING.md) has the contract, the drawing API and the quality
bar. `node tools/serve.mjs` runs the gallery locally with your effects in it.

The gallery is the best way to *watch* an effect: it runs the real code at your display's rate, which is what a game
does, where a GIF is a lossy snapshot of it. Open one and the **frame** row scrubs to any frame and steps one at a
time, so a bad in-between is a five-second check.

To watch it without starting a server, build the gallery into one self-contained file:

```
npm run preview                        # writes pixelfx-preview.html and opens it
npm run preview -- --against=1bfc00c   # the same, compared beside that commit
```

Everything is inlined, so the file opens straight from disk: no localhost, no ports, no network. It is a snapshot of
`src/` as it was when you ran it, and prints a hash of what went in, so a stale preview is obvious — rebuilding takes
under a second, so re-run it after each edit. Pass `--against=<commit>` and the old version is baked in beside yours,
each with its own copy of `src/core`, so the two panes are genuinely two versions. `--no-open` builds without opening.

If you'd rather have live reloading while you edit, `node tools/serve.mjs` runs the gallery as a real server:

```
node tools/serve.mjs
open http://localhost:8080/gallery/?against=a841596
```

Either way the left pane is your working tree, the right is that commit's `src/`, and both run from one clock. The
detail controls — pause/again, speed, frame scrubber, backdrop, palette, seed, mirror and character — drive both panes
together; sprite sheet stays with the working tree. Nothing is checked out or stashed. Use any commit hash, branch or
tag.

## publish it on patch.

Made a browser game with these? Put it on [Patch](https://patch.gg), where people play and remix browser games and
mods. Install `pch`, Patch's command line, then restart your coding agent and ask it to publish the game: the install
gives every agent on your PC Patch's tools. Or run it yourself:

```bash
npm i -g @patchgg/cli      # or: curl -fsSL https://patch.gg/install.sh | sh
pch login
pch init                   # in your game's folder; it says what's next
pch publish
```

Publishing needs [Patch Desktop](https://docs.patch.gg/get-started) open on a Windows PC: it plays your game once to
test it before it goes live. The [quickstart](https://docs.patch.gg/quickstart) has the rest.

## how it works.

- **Two kinds of effect, no images.** Pure effects export `draw(p, t, o)`, the frame at `t` seconds from `t` alone, so
  loops tile with no seam. Simulated effects export `create(o)` and step real particles, debris and lights at 120 Hz,
  so sparks bounce and smoke rolls the same at any frame rate.
- **Two buffers.** `color` takes pixels: opaque, dithered or truly translucent. `light` takes additive glow, added on
  top. Hot things look hot because of the light buffer.
- **Seeded everything.** Every random number comes from the effect's seed, so frame 40 is the same every time.
- **Local space.** Effects draw around their own origin; the painter places, mirrors and rotates them. Directional
  effects face right. A 24×38 stock character stands in for status effects, auras and hits.
- **A real skeleton, drawn down to pixels.** The grey dummy is neutral on purpose, so the eye goes to the move and any effect's
  colors read on it. He's a 3D skeleton with fixed-length bones, pelvis to spine to shoulders, rendered in a few flat tones with one clean
  ink line, the way Dead Cells makes its sprites. So he can twist, bend and really turn round, and depth decides what's in front. Poses hold on 12 fps
  steps, the way hand-drawn sprites do, while particles run at full rate.
- **Same frame shape as Sprite Fusion's VFX** (`{ w, h, ox, oy, color, light }`), so both libraries can draw into
  one frame.

## license.

MIT, code and effects. Use them in anything, commercial included. Parts are adapted from Hugo Duprez's MIT effects
and from Hollow Crown's MIT source, and the Patch Pixel font in `gallery/fonts` is Patch's own and not covered: see
[NOTICE.md](NOTICE.md).

Made by [Patch](https://patch.gg).
