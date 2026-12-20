#!/usr/bin/env node
// Export the movement set as a half-scale sprite atlas for RustyDuck (40x28 frames, feet pivot 20,28).
//
//   node tools/export-rustyduck.mjs [--out <RustyDuck dir>]
//
// Writes into RustyDuck:
//   assets/pixelfx/movement.png    human-viewable atlas
//   assets/pixelfx/movement.rgba   raw RGBA atlas the Rust runtime embeds
//   src/pixelfx_atlas.rs           generated clip metadata + include_bytes!
//
// Every clip is rendered through the real act at 60 fps on a transparent background, so baked dust and
// sparks travel with the frames. The 2x stock actor is halved to 1x world pixels with a 2x2 majority
// filter, which keeps the authored colors crisp and maps one sprite pixel to one RustyDuck world unit.

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createAct, createFrame, clearFrame } from "../src/core/index.js";
import { loadEffect, canvas, save } from "./lib/fxlib.mjs";

const args = process.argv.slice(2);
let outDir = "/home/mjp/Projects/RustyDuck";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--out") outDir = resolve(args[++i] ?? "");
  else if (args[i] === "-h" || args[i] === "--help") {
    console.log("usage: node tools/export-rustyduck.mjs [--out <RustyDuck dir>]");
    process.exit(0);
  } else {
    console.error(`unknown argument: ${args[i]}`);
    process.exit(2);
  }
}

const CLIPS = [
  ["idle", "IDLE"],
  ["crouch-idle", "CROUCH_IDLE"],
  ["crouch", "CROUCH"],
  ["stand-up", "STAND_UP"],
  ["walk", "WALK"],
  ["run", "RUN"],
  ["crouch-walk", "CROUCH_WALK"],
  ["skid", "SKID"],
  ["jump", "JUMP"],
  ["rise", "RISE"],
  ["fall", "FALL"],
  ["land", "LAND"],
  ["hard-land", "HARD_LAND"],
  ["slide-start", "SLIDE_START"],
  ["slide-loop", "SLIDE_LOOP"],
  ["slide-end", "SLIDE_END"],
];

const FRAME_W = 40, FRAME_H = 28, SCALE = 2, COLUMNS = 16;

// Halve a 2x frame. The painter stores ABGR words (`a<<24 | b<<16 | g<<8 | r`). Each output pixel is the
// majority color of its 2x2 source block (ties prefer opaque, then the top-left pixel), so a solid 2x art
// pixel becomes exactly one world pixel with its palette intact.
function half(words, w, h) {
  const out = new Uint8ClampedArray((w / SCALE) * (h / SCALE) * 4);
  for (let y = 0; y < h / SCALE; y++) {
    for (let x = 0; x < w / SCALE; x++) {
      const px = [0, 0, 0, 0].map((_, k) => {
        const sx = x * SCALE + (k & 1), sy = y * SCALE + (k >> 1), v = words[sy * w + sx] >>> 0;
        return [v, v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24];
      });
      // Most frequent word; a transparent tie loses to any opaque color, otherwise keep the first.
      let best = px[0], bestN = 0;
      for (const a of px) {
        let n = 0;
        for (const b of px) if (b[0] === a[0]) n++;
        const aOpaque = a[4] > 0, bOpaque = best[4] > 0;
        if (n > bestN || (n === bestN && aOpaque && !bOpaque)) { best = a; bestN = n; }
      }
      const o = (y * (w / SCALE) + x) * 4;
      out[o] = best[1]; out[o + 1] = best[2]; out[o + 2] = best[3]; out[o + 3] = best[4];
    }
  }
  return out;
}

function renderClip(fx) {
  const m = fx.meta, fps = m.fps, D = m.duration;
  const n = Math.round(D * fps) + (m.loop ? 0 : 1);
  const [W, H] = m.size, [OX, OY] = m.origin;
  const frames = [];
  for (let i = 0; i < n; i++) {
    const act = createAct(fx.mod, { x: OX, y: OY });
    const t = i / fps;
    if (t > 0) act.update(t);
    const f = clearFrame(createFrame(W, H));
    act.draw(f, { target: false });
    frames.push(half(f.color, W, H));
  }
  return { frames, fps, looping: !!m.loop, speed: m.locomotion?.speed ?? 0 };
}

const rendered = [];
for (const [id, constName] of CLIPS) {
  const fx = await loadEffect("movement/" + id);
  if (fx.meta.size[0] !== FRAME_W * SCALE || fx.meta.size[1] !== FRAME_H * SCALE) {
    throw new Error(`${id}: expected ${FRAME_W * SCALE}x${FRAME_H * SCALE}, got ${fx.meta.size.join("x")}`);
  }
  rendered.push({ id, constName, fx, ...renderClip(fx) });
}

const total = rendered.reduce((n, c) => n + c.frames.length, 0);
const cols = Math.min(COLUMNS, total), rows = Math.ceil(total / cols);
const atlasW = cols * FRAME_W, atlasH = rows * FRAME_H;
const atlas = new Uint8ClampedArray(atlasW * atlasH * 4);
let cursor = 0;
const clips = [];
for (const c of rendered) {
  const first = cursor;
  for (const fr of c.frames) {
    const x = (cursor % cols) * FRAME_W, y = Math.floor(cursor / cols) * FRAME_H;
    for (let fy = 0; fy < FRAME_H; fy++) {
      const src = fy * FRAME_W * 4, dst = ((y + fy) * atlasW + x) * 4;
      atlas.set(fr.subarray(src, src + FRAME_W * 4), dst);
    }
    cursor++;
  }
  clips.push({ name: c.id, constName: c.constName, first, frames: c.frames.length, fps: c.fps, looping: c.looping, speed: c.speed });
}

const assetDir = join(outDir, "assets", "pixelfx");
mkdirSync(assetDir, { recursive: true });
writeFileSync(join(assetDir, "movement.rgba"), Buffer.from(atlas.buffer, atlas.byteOffset, atlas.byteLength));
const img = canvas(atlasW, atlasH, [0, 0, 0, 0]);
img.paste(atlas, atlasW, atlasH, 0, 0);
save(join(assetDir, "movement.png"), img.png());

const lines = [];
lines.push("// GENERATED by pixelfx tools/export-rustyduck.mjs. Do not edit by hand; re-run the exporter instead.");
lines.push("//");
lines.push("// Movement clips rendered at 60 fps and halved from the 2x stock actor to one world pixel per sprite pixel.");
lines.push("// Frame size is 40x28 with the feet pivot at (20, 28); the raw RGBA atlas is embedded so no image crate is needed.");
lines.push("");
lines.push("pub const FRAME_W: u32 = 40;");
lines.push("pub const FRAME_H: u32 = 28;");
lines.push("pub const PIVOT_X: f32 = 20.0;");
lines.push("pub const PIVOT_Y: f32 = 28.0;");
lines.push(`pub const ATLAS_W: u32 = ${atlasW};`);
lines.push(`pub const ATLAS_H: u32 = ${atlasH};`);
lines.push(`pub const COLUMNS: u32 = ${cols};`);
lines.push("");
lines.push("#[derive(Clone, Copy, Debug)]");
lines.push("pub struct ClipDef {");
lines.push("    pub name: &'static str,");
lines.push("    pub first_frame: u16,");
lines.push("    pub frames: u16,");
lines.push("    pub fps: f32,");
lines.push("    pub looping: bool,");
lines.push("    /// Ground speed in world px per second the art was drawn for; 0 when it is not a moving gait.");
lines.push("    pub speed: f32,");
lines.push("}");
lines.push("");
for (const c of clips) {
  lines.push(`pub const ${c.constName}: ClipDef = ClipDef { name: ${JSON.stringify(c.name)}, first_frame: ${c.first}, frames: ${c.frames}, fps: ${c.fps.toFixed(1)}, looping: ${c.looping}, speed: ${c.speed.toFixed(4)} };`);
}
lines.push("");
lines.push("pub const CLIPS: &[ClipDef] = &[");
for (const c of clips) lines.push(`    ${c.constName},`);
lines.push("];");
lines.push("");
lines.push(`pub const ATLAS: &[u8] = include_bytes!("../assets/pixelfx/movement.rgba");`);
lines.push("");
lines.push("#[cfg(test)]");
lines.push("mod tests {");
lines.push("    use super::*;");
lines.push("    #[test]");
lines.push("    fn atlas_matches_declared_size() {");
lines.push("        assert_eq!(ATLAS.len(), (ATLAS_W * ATLAS_H * 4) as usize);");
lines.push("    }");
lines.push("    #[test]");
lines.push("    fn every_clip_fits_in_the_atlas() {");
lines.push("        let total = ATLAS_W / FRAME_W * (ATLAS_H / FRAME_H);");
lines.push("        for c in CLIPS {");
lines.push("            assert!(c.frames > 0, \"{} has no frames\", c.name);");
lines.push("            assert!((c.first_frame as u32 + c.frames as u32) <= total, \"{} runs past the atlas\", c.name);");
lines.push("        }");
lines.push("    }");
lines.push("    #[test]");
lines.push("    fn frame_rects_stay_in_the_atlas() {");
lines.push("        for c in CLIPS {");
lines.push("            for i in 0..c.frames as u32 {");
lines.push("                let (x, y) = frame_origin(c.first_frame as u32 + i);");
lines.push("                assert!(x + FRAME_W <= ATLAS_W && y + FRAME_H <= ATLAS_H, \"{} frame {i} outside atlas\", c.name);");
lines.push("            }");
lines.push("        }");
lines.push("    }");
lines.push("}");
lines.push("");
lines.push("/// Top-left pixel of a global atlas frame, in atlas pixels.");
lines.push("pub fn frame_origin(index: u32) -> (u32, u32) {");
lines.push("    ((index % COLUMNS) * FRAME_W, (index / COLUMNS) * FRAME_H)");
lines.push("}");
lines.push("");
writeFileSync(join(outDir, "src", "pixelfx_atlas.rs"), lines.join("\n"));

console.log(`exported ${rendered.length} clips, ${total} frames -> ${atlasW}x${atlasH} atlas (${(atlas.byteLength / 1024).toFixed(0)} KiB raw)`);
console.log(`  ${join(assetDir, "movement.png")}`);
console.log(`  ${join(assetDir, "movement.rgba")}`);
console.log(`  ${join(outDir, "src", "pixelfx_atlas.rs")}`);
