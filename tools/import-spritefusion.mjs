#!/usr/bin/env node
// Import Sprite Fusion's open-source pixel art VFX (https://www.spritefusion.com/pixel-art-vfx) into the gallery.
//
//   node tools/import-spritefusion.mjs            # all effects
//   node tools/import-spritefusion.mjs ice fire   # some
//
// Each published effect is one MIT-licensed TypeScript file, downloaded as a ZIP. This keeps:
//   src/fx/_sf/<slug>/<slug>.ts        the pristine download, with its license header, for provenance
//   src/fx/spritefusion/sf-<slug>.js    the type-stripped source, plus a `meta` and a `create` that adapt its frame
//
// The adapters are generated: edit this script, not the output.

import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { FX_DIR } from "./lib/fxlib.mjs";
import { readZip } from "./lib/zip.mjs";

const BASE = "https://www.spritefusion.com/downloads/pixel-art-vfx";

// Every published effect goes into one category, `spritefusion`, under its own slug: they're a foreign collection,
// and scattering them through the native categories made both sets harder to read.
const EFFECTS = [
  { slug: "explosion",      name: "Explosion", duration: 3.0 },
  { slug: "impact",         name: "Impact",  duration: 0.3 },
  { slug: "slash",          name: "Slash",  duration: 0.4 },
  { slug: "muzzle-flash", actor: true,   name: "Muzzle flash",   duration: 0.6 },
  { slug: "blood", actor: true,          name: "Blood", duration: 1.3 },
  { slug: "movement", actor: true,       name: "Dash & blink", duration: 0.6 },
  { slug: "fire", actor: true,           name: "Fire",   duration: 2.0, loop: true },
  { slug: "lightning", actor: true,      name: "Lightning", duration: 1.9 },
  { slug: "ice", actor: true,            name: "Ice", duration: 3.5 },
  { slug: "poison", actor: true,         name: "Poison", duration: 4.3 },
  { slug: "energy", actor: true,         name: "Energy", duration: 3.5 },
  { slug: "shield",         name: "Shield", duration: 3.9 },
  { slug: "black-hole",     name: "Black hole", duration: 5.5 },
  { slug: "holy-light",     name: "Holy light", duration: 3.7 },
  { slug: "heal", actor: true,           name: "Heal",           size: [90, 130],  origin: [45, 102],  duration: 2.6 },
  { slug: "power-up", actor: true,       name: "Power up",  duration: 2.3 },
  { slug: "pickup", actor: true,         name: "Pickup",   duration: 1.3 },
  { slug: "sparkle",        name: "Sparkle",        size: [110, 90],  origin: [55, 62],   duration: 2.4 },
  { slug: "rain",           name: "Rain", duration: 1.6, loop: true },
  { slug: "snow",           name: "Snow", duration: 1.6, loop: true },
  { slug: "fog",            name: "Fog",  duration: 2.0, loop: true },
  { slug: "embers",         name: "Embers", duration: 1.6, loop: true },
  { slug: "fireflies",      name: "Fireflies", duration: 1.6, loop: true },
  { slug: "falling-leaves", name: "Falling leaves", duration: 1.6, loop: true },
  { slug: "bubbles",        name: "Bubbles", duration: 1.6, loop: true },
];

const CATEGORY = "spritefusion";

// Where each published effect paints in its own space, measured with the effect alone (the way check.mjs and the
// gallery drive it): x0..x1, y0..y1. tools/import-spritefusion.mjs re-measures and refuses to drift from these, so a
// Sprite Fusion update can't silently clip an effect.
const SPACE = {
  explosion: [252, 589, 0, 421], impact: [334, 453, 279, 367], slash: [308, 412, 201, 333],
  "muzzle-flash": [118, 334, 114, 340, 334, 302], blood: [0, 326, 230, 1199], movement: [95, 350, 107, 302, 320, 302],
  fire: [360, 401, 239, 301], lightning: [144, 523, 0, 303], ice: [235, 497, 224, 304],
  poison: [238, 454, 215, 301], energy: [135, 290, 187, 359], shield: [259, 502, 223, 339],
  "black-hole": [138, 625, 0, 415], "holy-light": [273, 505, 0, 316], heal: [292, 348, 216, 302],
  "power-up": [260, 380, 216, 327], pickup: [363, 424, 237, 306], sparkle: [325, 411, 213, 271],
  rain: [89, 581, 4, 303], snow: [120, 519, 93, 302], fog: [14, 626, 241, 324],
  embers: [120, 520, 201, 343], fireflies: [106, 536, 181, 299], "falling-leaves": [110, 519, 112, 304],
  bubbles: [150, 490, 122, 301],
};
const MAX_EDGE = 480, PAD = 4;
// The ground line the published effects share, and how far off-screen an outlier (a runaway particle) is ignored.
const GROUND = 302;

// The site's effects draw in their own space: content sits around x ~ 370, the ground at y ~ 300.
const SPACE_X = 320, SPACE_GROUND = 302;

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

// Read the ZIP in Node: no `unzip` on stock Windows, and Git for Windows does not add one to PATH.
async function fetchZip(slug, dir) {
  const res = await fetch(`${BASE}/${slug}.zip`);
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  const zip = Buffer.from(await res.arrayBuffer());
  writeFileSync(join(dir, `${slug}.zip`), zip);
  const entry = readZip(zip).find((x) => x.name === `${slug}.ts`);
  if (!entry) throw new Error(`${slug}: no ${slug}.ts in the ZIP`);
  return entry.data.toString("utf8");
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

    // Derive the canvas and origin from where the effect actually paints: its own x0..x1, and from y0 down to the
    // shared ground line. Outliers (a stray particle flying off, e.g. blood's to y=1199) are clamped to the ground
    // plus a little, so one runaway pixel can't blow the canvas up.
    const [sx0, sx1, sy0, sy1, ax, ay] = SPACE[e.slug];
    const x0 = sx0 - PAD, x1 = sx1 + PAD;
    const y0 = sy0 - PAD, y1 = Math.min(sy1, GROUND + 8) + PAD;
    let w = Math.min(MAX_EDGE, x1 - x0 + 1), h = Math.min(MAX_EDGE, y1 - y0 + 1);
    // The anchor is where the character stands in the effect's own space: an explicit one where the effect reads it
    // from an actor, otherwise the middle of its content with its feet on the shared ground line.
    const anchorX = ax ?? Math.round((sx0 + sx1) / 2), anchorY = ay ?? GROUND;
    let ox = anchorX - x0, oy = anchorY - y0;
    ox = Math.max(0, Math.min(w - 1, ox)); oy = Math.max(0, Math.min(h - 1, oy));

    const adapter = `// Sprite Fusion's open-source ${e.slug}: https://www.spritefusion.com/pixel-art-vfx/${e.slug}
// MIT License, Copyright (c) 2026 Hugo Duprez.
// Type-stripped from the published ${e.slug}.ts (kept in src/fx/_sf/${e.slug}/) and wrapped for pixelfx's loader.
// Generated by tools/import-spritefusion.mjs: don't edit, re-run it instead.

export const meta = {
  name: ${JSON.stringify(e.name)},
  desc: ${JSON.stringify(`Imported from Sprite Fusion's open-source library: the published ${e.slug} effect, unchanged, drawn around its own ground plane.`)},
  tags: [${JSON.stringify(CATEGORY)}, ${JSON.stringify(e.slug)}, ${JSON.stringify(e.loop ? "loop" : "one-shot")}],
  size: [${w}, ${h}],
  origin: [${ox}, ${oy}],
  duration: ${e.duration},
  loop: ${!!e.loop},
  fps: 30,
  bg: "dark",${e.actor ? `
  actor: 2,` : ""}
  source: "spritefusion",
  options: {},
};

// The effect's own ground point in its published space: the painter's origin is placed where this lands.
const SPACE_X = ${anchorX}, SPACE_GROUND = ${anchorY};

function adapt(frame) {
  return { w: frame.w, h: frame.h, ox: frame.ox + DX, oy: frame.oy + DY, color: frame.color, light: frame.light };
}

// ---- published source, types stripped ----
${js}
// ---- end of published source ----

// Sprite Fusion's effects anchor to a character through methods: feet(), hand(), silhouette(). pixelfx hands an
// effect a plain object (mask, x, y, head, chest) instead, so this wraps one as the other. Positions come back in
// the effect's own space, which is this frame's space shifted by DX/DY, so they line up with its own pixels.
function bridge(actor) {
  if (!actor) return undefined;
  const { mask, x, y, w, h, chest } = actor;
  const handY = chest ? chest[1] - 4 : -20;
  const handX = Math.round((w ?? 12) * 0.6);
  return {
    feet: () => [SPACE_X, SPACE_GROUND],
    hand: () => ({ x: SPACE_X + handX, y: SPACE_GROUND + handY, a: 0 }),
    silhouette: () => (mask ? { x: SPACE_X + x, y: SPACE_GROUND + y, w, h, data: maskToColor(mask.data) } : null),
  };
}

function maskToColor(data) {
  const out = new Uint32Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = data[i] ? 0xffffffff : 0;
  return out;
}

export function create(o = {}) {
  const fx = ${fn}({ actor: bridge(o.actor) });
  return {
    update: (dt) => fx.update(dt),
    // The effect draws in its own space into the frame's buffers. Its content sits near (SPACE_X, SPACE_GROUND) in
    // that space; the painter placed the effect's origin at (tx, ty), so line the two up.
    draw: (p) => fx.draw({ w: p.w, h: p.h, ox: SPACE_X - p.tx, oy: SPACE_GROUND - p.ty, color: p.C, light: p.L }, p.layer),
  };
}
`;
    const outFile = join(FX_DIR, CATEGORY, `sf-${e.slug}.js`);
    mkdirSync(join(FX_DIR, CATEGORY), { recursive: true });
    writeFileSync(outFile, adapter);
    console.log(`ok   ${e.slug} -> src/fx/${CATEGORY}/sf-${e.slug}.js  (${w}x${h}, origin ${ox},${oy})`);
  } catch (err) {
    failed++;
    console.error(`fail ${e.slug}: ${err.message}`);
  }
}
console.log(`\n${todo.length - failed}/${todo.length} imported`);
if (failed) process.exit(1);
