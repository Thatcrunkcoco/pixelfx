#!/usr/bin/env node
// Import Sprite Fusion's open-source pixel art VFX (https://www.spritefusion.com/pixel-art-vfx) into the gallery.
//
//   node tools/import-spritefusion.mjs            # all effects
//   node tools/import-spritefusion.mjs ice fire   # some
//
// Each published effect is one MIT-licensed TypeScript file, downloaded as a ZIP. This keeps:
//   src/fx/_sf/<slug>/<slug>.ts        the pristine download, with its license header, for provenance
//   src/fx/<category>/sf-<slug>.js     the type-stripped source, plus a `meta` and a `create` that adapt its frame
//
// The adapters are generated: edit this script, not the output.

import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { FX_DIR } from "./lib/fxlib.mjs";

const BASE = "https://www.spritefusion.com/downloads/pixel-art-vfx";

// Where each published effect goes. size/origin are measured from where the effect paints in its own space
// (content centres near x 370, ground at y 300), with margin for its brightest frames.
const EFFECTS = [
  { slug: "explosion",      cat: "explosions",  name: "Explosion (Sprite Fusion)",      size: [360, 480], origin: [128, 404], duration: 3.0 },
  { slug: "impact",         cat: "impacts",     name: "Impact (Sprite Fusion)",         size: [135, 104], origin: [44, 30],  duration: 0.3 },
  { slug: "slash",          cat: "melee",       name: "Slash (Sprite Fusion)",          size: [153, 142], origin: [99, 101],  duration: 0.4 },
  { slug: "muzzle-flash",   cat: "muzzleflash", name: "Muzzle flash (Sprite Fusion)",   size: [72, 56], origin: [71, 55],   duration: 0.6 },
  { slug: "blood",          cat: "blood",       name: "Blood (Sprite Fusion)",          size: [450, 480], origin: [449, 60], duration: 1.3 },
  { slug: "movement",       cat: "movement",    name: "Dash & blink (Sprite Fusion)",   size: [289, 80], origin: [142, 60], duration: 0.6 },
  { slug: "fire",           cat: "fire",        name: "Fire (Sprite Fusion)",           size: [98, 88], origin: [38, 69],   duration: 2.0, loop: true },
  { slug: "lightning",      cat: "lightning",   name: "Lightning (Sprite Fusion)",      size: [296, 339], origin: [123, 221], duration: 1.9 },
  { slug: "ice",            cat: "ice",         name: "Ice (Sprite Fusion)",            size: [319, 130], origin: [137, 97], duration: 3.5 },
  { slug: "poison",         cat: "nature",      name: "Poison (Sprite Fusion)",         size: [240, 145], origin: [151, 92], duration: 4.3 },
  { slug: "energy",         cat: "arcane",      name: "Energy (Sprite Fusion)",         size: [190, 178], origin: [172, 110], duration: 3.5 },
  { slug: "shield",         cat: "scifi",       name: "Shield (Sprite Fusion)",         size: [256, 108], origin: [119, 78], duration: 3.9 },
  { slug: "black-hole",     cat: "shadow",      name: "Black hole (Sprite Fusion)",     size: [480, 480], origin: [232, 370], duration: 5.5 },
  { slug: "holy-light",     cat: "holy",        name: "Holy light (Sprite Fusion)",     size: [272, 297], origin: [111, 181], duration: 3.7 },
  { slug: "heal",           cat: "holy",        name: "Heal (Sprite Fusion)",           size: [90, 130],  origin: [45, 102],  duration: 2.6 },
  { slug: "power-up",       cat: "status",      name: "Power up (Sprite Fusion)",       size: [141, 129], origin: [120, 94],  duration: 2.3 },
  { slug: "pickup",         cat: "pickups",     name: "Pickup (Sprite Fusion)",         size: [76, 76], origin: [14, 62],   duration: 1.3 },
  { slug: "sparkle",        cat: "ui",          name: "Sparkle (Sprite Fusion)",        size: [110, 90],  origin: [55, 62],   duration: 2.4 },
  { slug: "rain",           cat: "weather",     name: "Rain (Sprite Fusion)",           size: [480, 306], origin: [283, 301], duration: 1.6, loop: true },
  { slug: "snow",           cat: "weather",     name: "Snow (Sprite Fusion)",           size: [373, 198], origin: [248, 191], duration: 1.6, loop: true },
  { slug: "fog",            cat: "weather",     name: "Fog (Sprite Fusion)",            size: [480, 60], origin: [240, 20],  duration: 2.0, loop: true },
  { slug: "embers",         cat: "weather",     name: "Embers (Sprite Fusion)",         size: [411, 120], origin: [266, 69], duration: 1.6, loop: true },
  { slug: "fireflies",      cat: "weather",     name: "Fireflies (Sprite Fusion)",      size: [471, 153], origin: [289, 134], duration: 1.6, loop: true },
  { slug: "falling-leaves", cat: "weather",     name: "Falling leaves (Sprite Fusion)", size: [398, 193], origin: [264, 185], duration: 1.6, loop: true },
  { slug: "bubbles",        cat: "water",       name: "Bubbles (Sprite Fusion)",        size: [338, 190], origin: [223, 181], duration: 1.6, loop: true },
];

// The site's effects draw in their own space: content sits around x ~ 370, the ground at y ~ 300.
const SPACE_X = 370, SPACE_GROUND = 300;

// esbuild strips the types: it's already a devDependency and understands the TS these files use.
async function strip(src) {
  const esbuild = await import("esbuild");
  const out = esbuild.transformSync(src, { loader: "ts", format: "esm", target: "es2020" }).code;
  // Only the default export is needed. Published files use both forms: `export default function name(` and a
  // trailing `export { name as default }`.
  if (/export default function ([A-Za-z0-9_$]+)/.test(out)) {
    const name = out.match(/export default function ([A-Za-z0-9_$]+)/)[1];
    return { js: out.replace(/export default function /, "function "), name };
  }
  // The export block may carry named exports beside the default, and may be multi-line.
  const block = out.match(/\nexport\s*\{([^}]*)\}\s*;?\s*$/);
  if (block) {
    const entry = block[1].split(",").map((s) => s.trim()).find((s) => /as\s+default$/.test(s));
    if (entry) return { js: out.slice(0, block.index).trimEnd(), name: entry.replace(/\s+as\s+default$/, "") };
  }
  throw new Error("no default export after stripping types");
}

function cleanLicense(src) {
  // keep the MIT notice, drop the "connect to the MCP" line that opens every file
  return src.replace(/^\/\/ Made by Sprite Fusion, to have full context over VFX[^\n]*\n/, "");
}

async function fetchZip(slug, dir) {
  const res = await fetch(`${BASE}/${slug}.zip`);
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  const zip = join(dir, `${slug}.zip`);
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
  const ts = join(dir, `${slug}.ts`);
  if (!existsSync(ts)) throw new Error(`${slug}: no ${slug}.ts in the ZIP`);
  return readFileSync(ts, "utf8");
}

const wanted = process.argv.slice(2);
const todo = wanted.length ? EFFECTS.filter((e) => wanted.includes(e.slug)) : EFFECTS;
if (!todo.length) {
  console.error(`no matching effect; try: ${EFFECTS.map((e) => e.slug).join(" ")}`);
  process.exit(1);
}

const tmp = join(tmpdir(), "pixelfx-sf-import");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync(join(FX_DIR, "_sf"), { recursive: true });

let failed = 0;
for (const e of todo) {
  try {
    const raw = cleanLicense(await fetchZip(e.slug, tmp));
    if (!/MIT License/.test(raw)) throw new Error("license header missing");

    // provenance: the download as published
    mkdirSync(join(FX_DIR, "_sf", e.slug), { recursive: true });
    writeFileSync(join(FX_DIR, "_sf", e.slug, `${e.slug}.ts`), raw);

    const { js, name: fn } = await strip(raw);

    const [w, h] = e.size, [ox, oy] = e.origin;
    // The effect's own space -> pixelfx's: the effect is translated so its content centres on the frame and its
    // ground sits at the origin. It builds its own painter over frame.color/light, so the frame it gets must be in
    // its space with ox/oy set to the shift.
    const dx = Math.round(SPACE_X - ox), dy = Math.round(SPACE_GROUND - oy);

    const adapter = `// Sprite Fusion's open-source ${e.slug}: https://www.spritefusion.com/pixel-art-vfx/${e.slug}
// MIT License, Copyright (c) 2026 Hugo Duprez.
// Type-stripped from the published ${e.slug}.ts (kept in src/fx/_sf/${e.slug}/) and wrapped for pixelfx's loader.
// Generated by tools/import-spritefusion.mjs: don't edit, re-run it instead.

export const meta = {
  name: ${JSON.stringify(e.name)},
  desc: ${JSON.stringify(`Imported from Sprite Fusion's open-source library: the published ${e.slug} effect, unchanged, drawn around its own ground plane.`)},
  tags: [${JSON.stringify(e.cat)}, ${JSON.stringify(e.slug)}, "spritefusion", ${JSON.stringify(e.loop ? "loop" : "one-shot")}],
  size: [${w}, ${h}],
  origin: [${ox}, ${oy}],
  duration: ${e.duration},
  loop: ${!!e.loop},
  fps: 30,
  bg: "dark",
  source: "spritefusion",
  options: {},
};

// Shift from the effect's own space into this frame's corner.
const DX = ${dx}, DY = ${dy};

function adapt(frame) {
  return { w: frame.w, h: frame.h, ox: frame.ox + DX, oy: frame.oy + DY, color: frame.color, light: frame.light };
}

// ---- published source, types stripped ----
${js}
// ---- end of published source ----

export function create() {
  const fx = ${fn}({});
  return {
    update: (dt) => fx.update(dt),
    // The effect draws in its own space into a frame's buffers, so it gets the painter's frame shifted into it;
    // the painter's own placement (x, y, flip) doesn't apply to an imported effect.
    draw: (p) => fx.draw(adapt(p.frame), p.layer),
  };
}
`;
    const outFile = join(FX_DIR, e.cat, `sf-${e.slug}.js`);
    mkdirSync(join(FX_DIR, e.cat), { recursive: true });
    writeFileSync(outFile, adapter);
    console.log(`ok   ${e.slug} -> src/fx/${e.cat}/sf-${e.slug}.js  (shift ${dx},${dy})`);
  } catch (err) {
    failed++;
    console.error(`fail ${e.slug}: ${err.message}`);
  }
}
console.log(`\n${todo.length - failed}/${todo.length} imported`);
if (failed) process.exit(1);
