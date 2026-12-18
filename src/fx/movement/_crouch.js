// Shared by movement/crouch and movement/stand-up (files starting with _ are helpers, not effects): the two ends of
// the crouch transition and the dust that comes off the boots. The pair meets at these poses, so playing crouch then
// stand-up never jumps: crouch ends in CROUCH_POSE and stand-up starts there; stand-up ends at STAND_POSE and crouch
// starts there.

import { hex } from "../../core/index.js";

const DEG = Math.PI / 180;
// The chest's facing, pinned so the arms can move without swinging the torso round (the same value the rig infers
// for STAND and the walk pins for its stride).
const TURN = 36 * DEG;

/** Standing easy: the rig's own STAND with its facing pinned, so every pose in the pair interpolates cleanly. */
export const STAND_POSE = { lean: 0, crouch: 0, hipX: 0, hy: 0, yaw: 0, fx: -3, fy: -15, bx: 5, by: -15, ffx: -2, ffy: -4, fbx: 3, fby: -4, turn: TURN };

/**
 * The crouch he holds: hips sunk 9 px with the weight back a little, knees folded over feet planted where STAND puts
 * them, chest tipped 3 degrees over the toes, head level, hands forward to brace near the knees. The feet never move
 * from STAND's stance, so the transition can be played in place over an idle or a walk.
 */
export const CROUCH_POSE = { ...STAND_POSE, crouch: 9, lean: 3, hipX: -1, hy: 0, fx: 0, fy: -10, bx: 9, by: -12 };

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
