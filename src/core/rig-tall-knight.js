// Tall Knight 2D part rig: seventeen rigid part sprites (torso, right shoulder cap, left pauldron, upper/forearm
// arms, gauntlets, thighs/shins/boots, two cleavers) posed by 60 frames of baked part transforms from
// tools/tall-knight-rig.py. Every part is drawn with a rigid rotation + translation (no scaling, no runtime IK),
// so limbs never telescope or smear; the two legs play the same full stride half a cycle apart (true alternation),
// stance boots are pinned flat to the ground line, and the gauntlets follow the forearms while the cleavers pivot
// inside the fists. All nearest-neighbour. Poses are { frame: 0..59 }, one 1-second run loop at 60 fps.
// Coordinates: x right, y down, feet near y = 0 (RIG.groundY in traced-frame space).
import { RIG, PARTS, FRAMES } from "../fx/movement/_tall-knight-parts.js";

export const STAND = { frame: 0 };
export const DRAWINGS = FRAMES.length;
const W = RIG.w, H = RIG.h, OX = RIG.ox, OY = RIG.oy;
const CACHE = new Map();

const round = (v) => Math.floor(v + 0.5);

// Decode each sprite once into a flat W*H colour canvas (0 = transparent) plus its anchor and source angle.
const SPRITES = {};
for (const name of Object.keys(PARTS)) {
  const def = PARTS[name];
  const pal = def.palette.map(([R, G, B]) => ((255 << 24) | (B << 16) | (G << 8) | R) >>> 0);
  const xs = [], ys = [], canvas = new Uint32Array(W * H);
  for (const [y, x0, ids] of def.runs) {
    for (let j = 0; j < ids.length; j++) {
      const x = x0 + j, c = pal[ids[j]];
      xs.push(x); ys.push(y); canvas[y * W + x] = c;
    }
  }
  SPRITES[name] = { xs, ys, canvas, anchor: def.anchor, srcAng: def.srcAng };
}

function drawRigid(out, sp, ax, ay, ang) {
  const dth = ang - sp.srcAng, c = Math.cos(dth), s = Math.sin(dth);
  const a0x = sp.anchor[0], a0y = sp.anchor[1];
  if (Math.abs(dth) < 1e-9) {
    // exact translation: forward-map the source pixels
    const dx = ax - a0x, dy = ay - a0y;
    for (let i = 0; i < sp.xs.length; i++) {
      const nx = round(sp.xs[i] + dx), ny = round(sp.ys[i] + dy);
      if (nx >= 0 && nx < W && ny >= 0 && ny < H) out[ny * W + nx] = sp.canvas[sp.ys[i] * W + sp.xs[i]];
    }
    return;
  }
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (let i = 0; i < sp.xs.length; i++) {
    const dx = sp.xs[i] - a0x, dy = sp.ys[i] - a0y;
    const fx = c * dx - s * dy + ax, fy = s * dx + c * dy + ay;
    if (fx < minx) minx = fx;
    if (fx > maxx) maxx = fx;
    if (fy < miny) miny = fy;
    if (fy > maxy) maxy = fy;
  }
  const x0 = Math.max(0, Math.floor(minx) - 1), x1 = Math.min(W - 1, Math.ceil(maxx) + 1);
  const y0 = Math.max(0, Math.floor(miny) - 1), y1 = Math.min(H - 1, Math.ceil(maxy) + 1);
  for (let y = y0; y <= y1; y++) {
    const qy = y - ay;
    for (let x = x0; x <= x1; x++) {
      const qx = x - ax;
      const sx = round(c * qx + s * qy + a0x), sy = round(-s * qx + c * qy + a0y);
      if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
      const col = sp.canvas[sy * W + sx];
      if (col) out[y * W + x] = col;
    }
  }
}

/** Posed pixels in local space (x right, y down, feet near y = 0): { n, xs, ys, color, x0, y0, x1, y1 }. */
export function posed(pose) {
  const n = FRAMES.length;
  const i = ((Math.round(pose?.frame ?? 0) % n) + n) % n;
  let r = CACHE.get(i);
  if (r) return r;
  const fr = FRAMES[i], out = new Uint32Array(W * H);
  for (const name of RIG.layers) {
    const sp = SPRITES[name], tr = fr.p[name];
    drawRigid(out, sp, tr[0], tr[1], tr[2]);
  }
  // drop tiny detached specks (<= 10 px), 8-connected: thin blade-tip slivers that break off under rotation
  const seen = new Uint8Array(W * H);
  const stack = [], comp = [];
  for (let s = 0; s < W * H; s++) {
    if (!out[s] || seen[s]) continue;
    stack.length = 0; comp.length = 0;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const k = stack.pop(); comp.push(k);
      const x = k % W, y = (k / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const ni = ny * W + nx;
        if (out[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (comp.length <= 10) for (const k of comp) out[k] = 0;
  }
  const xs = [], ys = [], color = [];
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const c = out[row + x];
      if (c) { xs.push(x - OX); ys.push(y - OY); color.push(c); }
    }
  }
  r = { n: xs.length, xs, ys, color, x0: -OX, y0: -OY, x1: W - 1 - OX, y1: H - 1 - OY };
  CACHE.set(i, r);
  return r;
}

/** Joint positions of a frame in local pixels, for checks and tooling. */
export function skeleton(pose) {
  const n = FRAMES.length;
  const j = FRAMES[((Math.round(pose?.frame ?? 0) % n) + n) % n].j;
  const loc = (p) => [p[0] - OX, p[1] - OY, 0];
  const joints = {
    gem: loc(j.gem), pauldron: loc(j.pauldron),
    shoulderN: loc(j.shoulderN), elbowN: loc(j.elbowN), handN: loc(j.handN),
    shoulderF: loc(j.shoulderF), elbowF: loc(j.elbowF), handF: loc(j.handF),
    hipN: loc(j.hipN), kneeN: loc(j.kneeN), footN: loc(j.footN),
    hipF: loc(j.hipF), kneeF: loc(j.kneeF), footF: loc(j.footF),
  };
  const bones = [["shoulderN", "elbowN"], ["elbowN", "handN"], ["shoulderF", "elbowF"], ["elbowF", "handF"],
    ["hipN", "kneeN"], ["kneeN", "footN"], ["hipF", "kneeF"], ["kneeF", "footF"]];
  return { joints, bones, handles: ["handN", "handF", "footN", "footF"] };
}

export function shortfall() { return 0; }
