// Tall Knight 2D part rig: twelve canonical rigid part sprites (torso, left pauldron, upper/forearm arms,
// thighs/shins, two cleavers) posed by 60 frames of transforms baked from tools/tall-knight-rig.py. Each frame
// rotates every part about its joint and maps leg sprites from source bone to target bone (rotation + length
// foreshortening), all nearest-neighbour, so nothing bends or smears and no part ever switches shape.
// Poses are { frame: 0..59 }, one 1-second run loop at 60 fps. Coordinates: x right, y down, feet near y = 0.
import { RIG, PARTS, FRAMES } from "../fx/movement/_tall-knight-parts.js";

export const STAND = { frame: 0 };
export const DRAWINGS = FRAMES.length;
const W = RIG.w, H = RIG.h, OX = RIG.ox, OY = RIG.oy;
const CACHE = new Map();

const round = (v) => Math.floor(v + 0.5);

// Decode each sprite once into a flat W*H colour canvas (0 = transparent) plus its anchor and source bone.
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
  SPRITES[name] = { xs, ys, canvas, anchor: def.anchor, srcAng: def.srcAng ?? 0, srcVec: def.srcVec ?? null };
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

// Map a limb sprite's source bone onto the target bone (rotation + scaling along the bone axis only).
function drawBone(out, sp, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const L = Math.hypot(vx, vy);
  if (L < 1e-6) return;
  const v0 = sp.srcVec, L0 = Math.hypot(v0[0], v0[1]);
  const u0x = v0[0] / L0, u0y = v0[1] / L0, p0x = -u0y, p0y = u0x;
  const ux = vx / L, uy = vy / L, pux = -uy, puy = ux;
  const scale = L / L0;
  const a0x = sp.anchor[0], a0y = sp.anchor[1];
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (let i = 0; i < sp.xs.length; i++) {
    const lx = sp.xs[i] - a0x, ly = sp.ys[i] - a0y;
    const along = (lx * u0x + ly * u0y) * scale, perp = lx * p0x + ly * p0y;
    const fx = ax + along * ux + perp * pux, fy = ay + along * uy + perp * puy;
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
      const along = (qx * ux + qy * uy) / scale, perp = qx * pux + qy * puy;
      const sx = round(a0x + along * u0x + perp * p0x), sy = round(a0y + along * u0y + perp * p0y);
      if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
      const col = sp.canvas[sy * W + sx];
      if (col) out[y * W + x] = col;
    }
  }
}

function jointsOf(fr) {
  const gem = [fr.gem_x, fr.gem_y];
  const SL = [gem[0] + RIG.shoulder.L[0], gem[1] + RIG.shoulder.L[1]];
  const SR = [gem[0] + RIG.shoulder.R[0], gem[1] + RIG.shoulder.R[1]];
  const hipL = [gem[0] + RIG.hip.L[0], gem[1] + RIG.hip.L[1]];
  const hipR = [gem[0] + RIG.hip.R[0], gem[1] + RIG.hip.R[1]];
  const EL = [SL[0] + RIG.upper.L * Math.cos(fr.armL_u), SL[1] + RIG.upper.L * Math.sin(fr.armL_u)];
  const handL = [EL[0] + RIG.fore.L * Math.cos(fr.armL_f), EL[1] + RIG.fore.L * Math.sin(fr.armL_f)];
  const ER = [SR[0] + RIG.upper.R * Math.cos(fr.armR_u), SR[1] + RIG.upper.R * Math.sin(fr.armR_u)];
  const handR = [ER[0] + RIG.fore.R * Math.cos(fr.armR_f), ER[1] + RIG.fore.R * Math.sin(fr.armR_f)];
  const kneeL = [fr.kneeL_x, fr.kneeL_y], footL = [fr.footL_x, fr.footL_y];
  const kneeR = [fr.kneeR_x, fr.kneeR_y], footR = [fr.footR_x, fr.footR_y];
  const pauldron = [gem[0] + fr.pauld_dx, gem[1] + fr.pauld_dy];
  return { gem, SL, SR, hipL, hipR, EL, handL, ER, handR, kneeL, footL, kneeR, footR, pauldron };
}

/** Posed pixels in local space (x right, y down, feet near y = 0): { n, xs, ys, color, x0, y0, x1, y1 }. */
export function posed(pose) {
  const n = FRAMES.length;
  const i = ((Math.round(pose?.frame ?? 0) % n) + n) % n;
  let r = CACHE.get(i);
  if (r) return r;
  const fr = FRAMES[i], J = jointsOf(fr);
  const out = new Uint32Array(W * H);
  for (const name of RIG.layers) {
    const sp = SPRITES[name];
    switch (name) {
      case "thighR": drawBone(out, sp, J.hipR[0], J.hipR[1], J.kneeR[0], J.kneeR[1]); break;
      case "shinR": drawBone(out, sp, J.kneeR[0], J.kneeR[1], J.footR[0], J.footR[1]); break;
      case "thighL": drawBone(out, sp, J.hipL[0], J.hipL[1], J.kneeL[0], J.kneeL[1]); break;
      case "shinL": drawBone(out, sp, J.kneeL[0], J.kneeL[1], J.footL[0], J.footL[1]); break;
      case "armL_upper": drawRigid(out, sp, J.SL[0], J.SL[1], fr.armL_u); break;
      case "armL_fore": drawRigid(out, sp, J.EL[0], J.EL[1], fr.armL_f); break;
      case "armR_upper": drawRigid(out, sp, J.SR[0], J.SR[1], fr.armR_u); break;
      case "armR_fore": drawRigid(out, sp, J.ER[0], J.ER[1], fr.armR_f); break;
      case "torso": drawRigid(out, sp, J.gem[0], J.gem[1], 0); break;
      case "pauldron": drawRigid(out, sp, J.pauldron[0], J.pauldron[1], fr.pauld_ang); break;
      case "cleaverL": drawRigid(out, sp, J.handL[0], J.handL[1], fr.cleavL); break;
      case "cleaverR": drawRigid(out, sp, J.handR[0], J.handR[1], fr.cleavR); break;
    }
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
  const fr = FRAMES[((Math.round(pose?.frame ?? 0) % n) + n) % n], J = jointsOf(fr);
  const loc = (p) => [p[0] - OX, p[1] - OY, 0];
  const joints = {
    gem: loc(J.gem), shoulderN: loc(J.SL), elbowN: loc(J.EL), handN: loc(J.handL),
    shoulderF: loc(J.SR), elbowF: loc(J.ER), handF: loc(J.handR),
    hipN: loc(J.hipL), kneeN: loc(J.kneeL), footN: loc(J.footL),
    hipF: loc(J.hipR), kneeF: loc(J.kneeR), footF: loc(J.footR), pauldron: loc(J.pauldron),
  };
  const bones = [["shoulderN", "elbowN"], ["elbowN", "handN"], ["shoulderF", "elbowF"], ["elbowF", "handF"],
    ["hipN", "kneeN"], ["kneeN", "footN"], ["hipF", "kneeF"], ["kneeF", "footF"]];
  return { joints, bones, handles: ["handN", "handF", "footN", "footF"] };
}

export function shortfall() { return 0; }
