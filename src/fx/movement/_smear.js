// Punch smears for the movement set (files starting with _ are helpers, not effects). A hit draws one tapered white
// crescent along a quadratic arc from where the fist started, through a control point, to where it finishes; the
// tail catches up to the head and the streak fades over `life` seconds. Pure in t and deterministic by pixel, so a
// scrub or a clean act sees the same streak every frame.

import { hex } from "../../core/index.js";

const WHITE = hex("#ffffff");
const EDGE = hex("#ddd8ff");
const SPARK = hex("#efe3d6");

/**
 * Draw one punch smear. `host` = { t, from: [x, y], via: [x, y], to: [x, y], width, life } in the same local
 * coordinates as the pose's hands (px from the feet, y up is negative). Nothing draws before `t` or after `t + life`.
 */
export function punchSmear(p, t, host) {
  const age = t - host.t;
  if (age < 0 || age >= host.life) return;
  const k = age / host.life, { from, via, to, width } = host;
  const tail = 0.12 + 0.7 * k, W = width * (1 - 0.4 * k), alpha = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
  const at = (u) => {
    const m = 1 - u;
    return [m * m * from[0] + 2 * m * u * via[0] + u * u * to[0], m * m * from[1] + 2 * m * u * via[1] + u * u * to[1]];
  };
  const N = 40, pts = [];
  for (let i = 0; i <= N; i++) pts.push(at(i / N));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of [from, via, to]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  p.shade(Math.floor(x0 - W - 2), Math.floor(y0 - W - 2), Math.ceil(x1 + W + 2), Math.ceil(y1 + W + 2), (x, y, out) => {
    let best = 1e9, bi = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      if (u < tail) continue;
      const dx = x - pts[i][0], dy = y - pts[i][1], d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; bi = i; }
    }
    const u = bi / N, v = (u - tail) / (1 - tail);
    const w = W * Math.pow(v, 0.55) * Math.pow(1 - v, 0.28) * 1.35;
    if (w < 0.2) return;
    const d = Math.sqrt(best);
    if (d > w) return;
    const q = d / w;
    if (q < 0.55) { out.c = WHITE; out.a = alpha; }
    else if (q < 0.82) { out.c = EDGE; out.a = alpha * 0.85; }
    else { out.c = SPARK; out.a = alpha * 0.5; }
  });
}
