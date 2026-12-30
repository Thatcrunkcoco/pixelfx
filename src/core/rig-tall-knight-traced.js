// Tall Knight traced-drawing rig: the 10 traced GIF keys plus five in-between drawings per key interval, played as a
// 60-drawing one-second loop at 60 fps. Poses are { frame: 0..59 }; the 10 traced keys sit on frames 0, 6, ... 54.
import { TRACE_FRAMES, TRACE_W, TRACE_H } from "../fx/movement/_tall-knight-traced.js";
import { INBETWEEN_FRAMES } from "../fx/movement/_tall-knight-inbetweens.js";

export const STAND = { frame: 0 };
export const DRAWINGS = TRACE_FRAMES.flatMap((f, i) => [f, ...INBETWEEN_FRAMES.slice(i * 5, i * 5 + 5)]);
const OX = 124, OY = 237;
const CACHE = new Map();

export function posed(pose) {
  const n = DRAWINGS.length;
  const i = ((Math.round(pose?.frame ?? 0) % n) + n) % n;
  let r = CACHE.get(i);
  if (r) return r;
  const fr = DRAWINGS[i], xs = [], ys = [], color = [];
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

export function skeleton() {
  const J = { shoulderN: [0, -150, 0], elbowN: [0, -120, 0], handN: [0, -90, 0], shoulderF: [0, -150, 0], elbowF: [0, -120, 0], handF: [0, -90, 0] };
  return { joints: J, bones: [], handles: [] };
}
export function shortfall() { return 0; }
