// Temporary Tall Knight traced-drawing rig: renders the 10 traced GIF key drawings 1:1. This is the pixel-perfect
// key-drawing foundation while the articulated part rig is built; poses are simply { frame: 0..9 }.
import { TRACE_FRAMES, TRACE_W, TRACE_H } from "../fx/movement/_tall-knight-traced.js";

export const STAND = { frame: 0 };
const OX = 124, OY = 237;
const CACHE = new Map();

export function posed(pose) {
  const i = ((Math.round(pose?.frame ?? 0) % TRACE_FRAMES.length) + TRACE_FRAMES.length) % TRACE_FRAMES.length;
  let r = CACHE.get(i);
  if (r) return r;
  const fr = TRACE_FRAMES[i], xs = [], ys = [], color = [];
  const pal = fr.palette.map(([R, G, B]) => ((255 << 24) | (B << 16) | (G << 8) | R) >>> 0);
  for (const [y, x0, ids] of fr.runs) {
    for (let j = 0; j < ids.length; j++) {
      xs.push(x0 + j - OX); ys.push(y - OY); color.push(pal[ids[j]]);
    }
  }
  r = { n: xs.length, xs, ys, color, x0: -OX, y0: -OY, x1: TRACE_W - 1 - OX, y1: TRACE_H - 1 - OY };
  CACHE.set(i, r);
  return r;
}

export function skeleton(pose) {
  const J = { shoulderN: [0, -150, 0], elbowN: [0, -120, 0], handN: [0, -90, 0], shoulderF: [0, -150, 0], elbowF: [0, -120, 0], handF: [0, -90, 0] };
  return { joints: J, bones: [], handles: [] };
}
export function shortfall() { return 0; }
