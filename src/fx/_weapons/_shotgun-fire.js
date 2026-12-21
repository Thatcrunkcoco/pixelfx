// Shared firing cycle for the shotgun weapon assets: recoil, pump rack, port-ejected hull, and the muzzle effect.
// weapon-fire/shotgun-fire runs it clean (no projectile travel or target impact) so games can spawn those at any range;
// weapon-demo/shotgun-demo adds the pellet streaks and wall impact at a fixed demo distance.

import { chain, clamp, hex } from "../../core/index.js";
import * as muzzle from "../projectiles/muzzle-shotgun.js";
import * as impact from "../impacts/bullet-impact.js";
import { casing } from "../projectiles/_lib.js";
import { drawShotgun } from "./_shotgun.js";

export const FIRE = 0.2, FLY = 0.11, HIT = FIRE + FLY, TX = 146;
export const MUZZLE_X = 38, MUZZLE_Y = -6;
export const D = 3.4; // FIRE + the muzzle effect's 3.2 s life, so the loop returns to a clean rest frame

const PUMP0 = FIRE + 0.28, PUMP_BACK = FIRE + 0.42, PUMP_HOLD = PUMP_BACK + 0.05, PUMP1 = FIRE + 0.68;
const SHELL0 = FIRE + 0.42, SHELL_LIFE = 1.35;
const SHELL = ["#4a0f14", "#9a1e22", "#d8423a", "#8c5c1c", "#e9b54a"].map(hex);

// the gun's pose at time t: a fast recoil kick that rings out, and the pump fore-end sliding back and forward
function poseAt(t) {
  const u = t - FIRE, recoil = u >= 0 ? Math.exp(-u * 11) * Math.cos(u * 30) : 0;
  let pump = 0;
  if (t > PUMP0 && t < PUMP_BACK) {
    const k = (t - PUMP0) / (PUMP_BACK - PUMP0);
    pump = k * k * (3 - 2 * k);
  } else if (t >= PUMP_BACK && t <= PUMP_HOLD) pump = 1;
  else if (t > PUMP_HOLD && t < PUMP1) {
    const k = 1 - (t - PUMP_HOLD) / (PUMP1 - PUMP_HOLD);
    pump = k * k * (3 - 2 * k);
  }
  return { dx: -Math.round(3 * recoil), dy: -Math.round(2 * recoil), pump };
}

export function createShotgunFire(o, { withImpact = false } = {}) {
  const cues = () => chain([
    { fx: muzzle, t: FIRE, until: D, x: MUZZLE_X, height: -MUZZLE_Y, eject: false, pellets: withImpact },
    ...(withImpact ? [{ fx: impact, t: HIT, x: TX, height: -MUZZLE_Y }] : []),
  ]);
  let t = 0, base = cues()(o);
  return {
    update(dt) {
      t += dt;
      if (t >= D) {
        t -= D;
        base = cues()(o);
        base.update(t);
      } else base.update(dt);
    },
    drawBack(p, time) {
      base.drawBack(p);
      drawShotgun(p, o, poseAt(time));
    },
    draw(p, time) {
      base.draw(p);
      // the spent hull: kicked out of the ejection port as the pump starts back, bouncing on the floor below
      const age = time - SHELL0;
      if (age > 0 && age < SHELL_LIFE) {
        const k = casing(4, -4, -38, -120, 16, age, 850, 11, 0.35, 0.4), ca = Math.cos(k.a), sa = Math.sin(k.a);
        const fade = clamp((SHELL_LIFE - age) / 0.25);
        for (let d = -1.5; d <= 1.5; d += 0.5) p.dot(k.x + ca * d, k.y + sa * d - 0.5, d > 0.8 ? SHELL[4] : d > -0.6 ? SHELL[2] : SHELL[1], fade);
        for (let d = -1; d <= 1; d += 0.5) p.dot(k.x + ca * d - sa, k.y + sa * d + ca - 0.5, d > 0.6 ? SHELL[3] : SHELL[0], fade);
      }
    },
  };
}
