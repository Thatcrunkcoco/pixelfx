// Shared by movement/crouch and movement/stand-up (files starting with _ are helpers, not effects): the dust that
// kicks off the boots at the bottom of the drop and the push out of the crouch. The two poses they meet at live in
// _poses.js with the rest of the movement set's shared poses.

import { hex } from "../../core/index.js";

// a little dust kicked off the boots: a block of short-lived specks that drift out and die
export const PUFF_LIFE = 0.28;
/** Draw the boot dust for `puffs` ([{ t, x, dir, n? }]) at time t. Pure in t, so a one-shot ends clean. */
export function dust(p, t, o, puffs) {
  const C = hex(o.dust ?? "#a99dbb");
  for (const host of puffs) {
    const age = t - host.t;
    if (age < 0 || age >= PUFF_LIFE) continue;
    const k = age / PUFF_LIFE, fade = 1 - k, n = host.n ?? 4;
    // specks, each with its own little drift, placed deterministically from its index
    for (let i = 0; i < n; i++) {
      const dir = host.dir * (i % 2 ? 0.55 : 1), sp = 5 + i * 2.4;
      const x = host.x + dir * (1.5 + k * sp) + (i % 3) - 1;
      const y = -1 - k * (2.5 + (i % 4)) + k * k * 1.6;
      p.dot(x, y, C, fade * (i < 2 ? 1 : 0.7));
    }
  }
}
