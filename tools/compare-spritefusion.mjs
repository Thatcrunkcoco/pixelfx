#!/usr/bin/env node
// Compare what we imported from Sprite Fusion against the site's own preview of each effect.
//
//   node tools/compare-spritefusion.mjs            # fetch previews, write records/_sf/compare.png
//   node tools/compare-spritefusion.mjs ice fire   # some
//
// The site's previews are rendered with THEIR actor and backdrop, so an effect that anchors to a character (muzzle
// flash, blood, power-up...) shows the character there and only its own pixels here. This sheet puts the two side by
// side so the difference is visible rather than something to remember.
//
// Needs ffmpeg or ImageMagick to turn the site's animated WebP into a frame; without either it still reports the
// numbers, just no picture.

import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { command } from "./lib/os.mjs";
import { ROOT, loadEffect, renderFrames, save } from "./lib/fxlib.mjs";
import { encodePNG } from "./lib/png.mjs";
import { createFrame, clearFrame, createFx, backdrop, composite } from "../src/core/index.js";

const OUT = join(ROOT, "records", "_sf");
const PREVIEWS = join(OUT, "previews");
const SITE = "https://www.spritefusion.com/images/pixel-art-vfx";

// The image each effect uses as its preview on the site.
const PREVIEW_NAMES = {
  explosion: "explosion-dirt", impact: "impact-hits-and-ricochets", slash: "slash-slash",
  "muzzle-flash": "muzzle-flash-smg-burst", blood: "blood-hit", movement: "movement-dash",
  fire: "fire-on-fire", lightning: "lightning-strike-from-the-sky", ice: "ice-nova", poison: "poison-gas-cloud",
  energy: "energy-plasma-orb", shield: "shield-hex-dome", "black-hole": "black-hole-black-hole",
  "holy-light": "holy-light-pillar", heal: "heal-heal", "power-up": "power-up-speed", pickup: "pickup-gem-coin-orb",
  sparkle: "sparkle-glint", rain: "rain-rain", snow: "snow-snowfall", fog: "fog-night-fog", embers: "embers-embers",
  fireflies: "fireflies-fireflies", "falling-leaves": "falling-leaves-autumn", bubbles: "bubbles-underwater",
};

const CELL = 160, PAD = 4;

/** Runs a tool that may not be installed; false rather than throwing. */
function tryTool(candidates, args) {
  try { execFileSync(command(candidates), args, { stdio: "ignore", windowsHide: true }); return true; } catch {}
  return false;
}

/** Decode an image file to RGBA { w, h, data } using ffmpeg, or ImageMagick 7 (magick) or 6 (convert). */
function decode(file, w, h) {
  const out = join(OUT, ".tmp.png");
  const padded = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x141420`;
  const ff = tryTool(["ffmpeg"], ["-y", "-loglevel", "error", "-i", file, "-vframes", "1", "-vf", padded, out]);
  const im = !ff && tryTool(["magick", "convert"], [`${file}[0]`, "-resize", `${w}x${h}`, "-background", "#141420", "-gravity", "center", "-extent", `${w}x${h}`, out]);
  if (!ff && !im) return null;
  try {
    // ffmpeg writes raw RGBA, which needs no PNG decoder
    execFileSync(command("ffmpeg"), ["-y", "-loglevel", "error", "-i", out, "-f", "rawvideo", "-pix_fmt", "rgba", join(OUT, ".tmp.rgba")], { windowsHide: true });
    const data = readFileSync(join(OUT, ".tmp.rgba"));
    return { w, h, data };
  } catch { return null; }
}

const ids = process.argv.slice(2);
const slugs = Object.keys(PREVIEW_NAMES).filter((s) => !ids.length || ids.includes(s));

mkdirSync(PREVIEWS, { recursive: true });

const missing = [];
for (const slug of slugs) {
  const file = join(PREVIEWS, `${slug}.webp`);
  if (existsSync(file)) continue;
  try {
    const res = await fetch(`${SITE}/${PREVIEW_NAMES[slug]}.webp`);
    if (!res.ok) { missing.push(`${slug} (HTTP ${res.status})`); continue; }
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  } catch (e) { missing.push(`${slug} (${e.message})`); }
}
if (missing.length) console.log(`no preview for: ${missing.join(", ")}`);

// Report per effect: size we draw, peak pixels, and whether the published source anchors to an actor.
console.log("SLUG".padEnd(16), "OURS".padEnd(12), "PEAK_PX".padEnd(9), "ACTOR-DRIVEN");
const rows = [];
for (const slug of slugs) {
  const id = `spritefusion/sf-${slug}`;
  try {
    const fx = await loadEffect(id);
    const r = renderFrames(fx, { max: 999 });
    let peak = 0;
    for (const f of r.frames) {
      let n = 0;
      for (let i = 3; i < f.clear.length; i += 4) if (f.clear[i]) n++;
      if (n > peak) peak = n;
    }
    const src = readFileSync(join(ROOT, "src/fx/_sf", slug, `${slug}.ts`), "utf8");
    const actorDriven = /o\.actor\??\./.test(src);
    rows.push({ slug, fx, r, peak, actorDriven });
    console.log(slug.padEnd(16), `${fx.meta.size[0]}x${fx.meta.size[1]}`.padEnd(12), String(peak).padEnd(9), actorDriven ? "yes" : "no");
  } catch (e) {
    console.log(slug.padEnd(16), "ERROR", e.message.slice(0, 50));
  }
}

// The sheet: column 1 is the site's preview, column 2 is our own effect mid-play. One row per effect, 5 across.
const cols = 5, rowsN = Math.ceil(rows.length / cols);
const W = cols * (CELL * 2 + PAD * 3), H = rowsN * (CELL + PAD * 2);
const sheet = new Uint8Array(W * H * 4);
const fill = (x0, y0, x1, y1, r, g, b, a) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (x < 0 || x >= W || y < 0 || y >= H) continue;
    const i = (y * W + x) * 4;
    sheet[i] = r; sheet[i + 1] = g; sheet[i + 2] = b; sheet[i + 3] = a;
  }
};
fill(0, 0, W, H, 20, 20, 32, 255);

const blit = (img, dx, dy) => {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const X = dx + x, Y = dy + y;
    if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
    const s = (y * img.w + x) * 4, d = (Y * W + X) * 4, a = img.data[s + 3] / 255;
    sheet[d] = sheet[d] * (1 - a) + img.data[s] * a;
    sheet[d + 1] = sheet[d + 1] * (1 - a) + img.data[s + 1] * a;
    sheet[d + 2] = sheet[d + 2] * (1 - a) + img.data[s + 2] * a;
    sheet[d + 3] = 255;
  }
};

/** Our effect at a representative frame, drawn on the same dark backdrop as the site's previews. */
function ourFrame(row) {
  const { fx } = row, [OW, OH] = fx.meta.size;
  const frame = createFrame(OW, OH);
  const inst = createFx(fx.mod, { x: fx.meta.origin[0], y: fx.meta.origin[1] });
  const steps = Math.round(fx.meta.duration * 30);
  for (let i = 0; i < steps * 0.6; i++) inst.update(1 / 30);   // 60% through: usually the fullest moment
  clearFrame(frame);
  inst.draw(frame, "back"); inst.draw(frame, "front");
  const rgba = new Uint8Array(OW * OH * 4);
  composite(frame, rgba, { r: 20, g: 20, b: 32 });
  return { w: OW, h: OH, data: rgba };
}

let wrote = 0;
for (let i = 0; i < rows.length; i++) {
  const row = rows[i];
  const cx = i % cols, cy = (i / cols) | 0;
  const x0 = cx * (CELL * 2 + PAD * 3) + PAD, y0 = cy * (CELL + PAD * 2) + PAD;
  fill(x0, y0, x0 + CELL, y0 + CELL, 28, 28, 44, 255);
  fill(x0 + CELL + PAD, y0, x0 + CELL * 2 + PAD, y0 + CELL, 28, 28, 44, 255);
  const site = decode(join(PREVIEWS, `${row.slug}.webp`), CELL, CELL);
  if (site) blit(site, x0, y0);
  const mine = ourFrame(row);
  // fit our canvas into the cell
  const k = Math.min(CELL / mine.w, CELL / mine.h);
  const nw = Math.max(1, Math.round(mine.w * k)), nh = Math.max(1, Math.round(mine.h * k));
  const scaled = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = Math.min(mine.w - 1, Math.floor(x / k)), sy = Math.min(mine.h - 1, Math.floor(y / k));
    const s = (sy * mine.w + sx) * 4, d = (y * nw + x) * 4;
    scaled[d] = mine.data[s]; scaled[d + 1] = mine.data[s + 1]; scaled[d + 2] = mine.data[s + 2]; scaled[d + 3] = 255;
  }
  blit({ w: nw, h: nh, data: scaled }, x0 + CELL + PAD + Math.floor((CELL - nw) / 2), y0 + Math.floor((CELL - nh) / 2));
  if (site) wrote++;
}

save(join(OUT, "compare.png"), encodePNG(W, H, sheet));
console.log(`\nrecords/_sf/compare.png: ${wrote}/${rows.length} rows with a site preview (left: theirs, right: ours)`);
