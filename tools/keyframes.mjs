#!/usr/bin/env node
// Render an asset's stored keyframes as a labelled contact sheet. The keyframes come from the asset's `keyframes`
// export (or its act's pose keys as a fallback), the same data the gallery scrubber marks.
//
//   node tools/keyframes.mjs movement/jump
//   node tools/keyframes.mjs movement/idle movement/skid --zoom 8 --cols 3
//   node tools/keyframes.mjs movement/jump --out /tmp/jump-keys.png
//   node tools/keyframes.mjs movement/cleaver-run --art    full acted frames, cleavers included

import { join } from "node:path";
import { ROOT, resolveIds, loadEffect, renderAct, canvas, save } from "./lib/fxlib.mjs";
import { posed, keyframesOf } from "../src/core/index.js";

const args = process.argv.slice(2), flags = {}, pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--art") flags.art = true;
  else if (args[i].startsWith("--")) flags[args[i].slice(2)] = args[++i];
  else pos.push(args[i]);
}
const ids = resolveIds(pos.length ? pos : ["movement"]);
const K = Math.max(1, Math.min(12, +(flags.zoom ?? 6)));
const PAD = 12, HEAD = 44, LABEL = 38;

// The full acted frame: body, effect art and the asset's own framing, not just the pose skeleton.
function artFrames(fx, kfs) {
  const maxFrame = Math.max(...kfs.map((kf) => kf.frame));
  const r = renderAct(fx, {
    fps: fx.meta.fps,
    bg: "none",
    target: false,
    seconds: (maxFrame + 1) / fx.meta.fps,
    frames: maxFrame + 1,
  });
  const frames = kfs.map((kf) => ({ ...kf, f: r.frames[kf.frame], w: r.w, h: r.h }));
  let x0 = r.w, y0 = r.h, x1 = 0, y1 = 0;
  for (const { f } of frames) {
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++)
        if (f.clear[(y * r.w + x) * 4 + 3]) {
          x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
  }
  return { frames, w: r.w, h: r.h, x0, y0, x1, y1, ground: r.pivot[1] };
}

function sheet(id, fx, kfs, art) {
  const posedFrames = art ? null : kfs.map((kf) => ({ ...kf, r: kf.pose ? posed(kf.pose) : null })).filter((kf) => kf.r);
  const artSet = art ? artFrames(fx, kfs) : null;
  const entries = art ? artSet.frames : posedFrames;
  if (!entries.length) throw new Error("no keyframe poses to draw");
  let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  if (art) {
    ({ x0, y0, x1, y1 } = artSet);
  } else {
    for (const { r } of entries) {
      x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1);
      y0 = Math.min(y0, r.y0); y1 = Math.max(y1, r.y1);
    }
  }
  const M = 4;
  x0 -= M; x1 += M; y0 -= M; y1 += M;
  const aw = x1 - x0 + 1, ah = y1 - y0 + 1, cw = aw * K, ch = ah * K;
  const cols = Math.max(1, Math.min(entries.length, +(flags.cols ?? Math.min(entries.length, 5))));
  const rows = Math.ceil(entries.length / cols);
  const W = PAD + cols * (cw + PAD), H = HEAD + rows * (ch + LABEL + PAD) + PAD;
  const img = canvas(W, H, [15, 14, 20, 255]);
  const m = fx.meta;
  img.text(`${id}  -  ${entries.length} keyframes${art ? " (full art)" : ""}`, PAD, 8, 3, [235, 228, 246]);
  img.text(`${m.size[0]}x${m.size[1]}  ${m.fps} fps  ${m.loop ? "loop" : "one-shot"}  ${(+m.duration.toFixed(2))}s`, PAD, 29, 2, [140, 134, 160]);
  entries.forEach((kf, i) => {
    const cx = PAD + (i % cols) * (cw + PAD), cy = HEAD + Math.floor(i / cols) * (ch + LABEL + PAD);
    img.rect(cx, cy, cw, ch, [22, 21, 30, 255]);
    for (let gx = 0; gx < cw; gx += K * 8) img.rect(cx + gx, cy, 1, ch, [29, 28, 39, 255]);
    for (let gy = 0; gy < ch; gy += K * 8) img.rect(cx, cy + gy, cw, 1, [29, 28, 39, 255]);
    const fy = cy + ((art ? artSet.ground : 0) - y0) * K;
    img.rect(cx, fy, cw, 2, [78, 68, 94, 255]);
    img.rect(cx, fy + 2, cw, 1, [42, 36, 54, 255]);
    if (art) {
      const f = kf.f, fw = artSet.w, fh = artSet.h;
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          const i4 = (y * fw + x) * 4, a = f.clear[i4 + 3];
          if (!a) continue;
          img.rect(cx + (x - x0) * K, cy + (y - y0) * K, K, K, [f.clear[i4], f.clear[i4 + 1], f.clear[i4 + 2], a]);
        }
    } else {
      const r = kf.r;
      for (let j = 0; j < r.n; j++) {
        const c = r.color[j], a = c >>> 24;
        if (!a) continue;
        img.rect(cx + (r.xs[j] - x0) * K, cy + (r.ys[j] - y0) * K, K, K, [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, a]);
      }
    }
    img.text(kf.name || `key ${i}`, cx, cy + ch + 5, 2, [225, 220, 238]);
    img.text(`frame ${kf.frame} - ${kf.t.toFixed(2)}s`, cx, cy + ch + 21, 2, [140, 134, 160]);
  });
  return img.png();
}

let wrote = 0;
for (const id of ids) {
  const fx = await loadEffect(id), kfs = keyframesOf(fx.mod);
  if (!kfs.length) { console.log(`${id}: no keyframes`); continue; }
  const outArg = flags.out;
  const file = outArg && ids.length === 1 && outArg.endsWith(".png")
    ? outArg
    : join(outArg ?? join(ROOT, "records", "keyframes"), `${id.replace("/", "-")}.png`);
  save(file, sheet(id, fx, kfs, flags.art === true));
  console.log(`${id}  ${kfs.length} keyframes  ->  ${file}`);
  wrote++;
}
if (!wrote) process.exitCode = 1;
