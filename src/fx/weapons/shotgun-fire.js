// A weapon-only firing cycle for the pump shotgun: the model kicks back, the muzzle effect throws its flash, pellets,
// smoke and sparks, a spent shell tumbles out of the ejection port, the fore-end racks back and forward, and the
// pellet streak lands in a wall impact. Built on the same muzzle and impact effects the gun moves use.

import { chain, clamp, hex } from "../../core/index.js";
import * as muzzle from "../projectiles/muzzle-shotgun.js";
import * as impact from "../impacts/bullet-impact.js";
import { casing } from "../projectiles/_lib.js";
import { drawShotgun, DEFAULT_WOOD, DEFAULT_METAL, SHOTGUN_ANCHORS } from "./_shotgun.js";

const FIRE = 0.2, FLY = 0.11, HIT = FIRE + FLY, TX = 146;
const MUZZLE_X = 38, MUZZLE_Y = -6;
const PUMP0 = FIRE + 0.28, PUMP_BACK = FIRE + 0.42, PUMP_HOLD = PUMP_BACK + 0.05, PUMP1 = FIRE + 0.68;
const D = 3.4; // FIRE + the muzzle effect's 3.2 s life, so the loop returns to a clean rest frame
const SHELL0 = FIRE + 0.42, SHELL_LIFE = 1.35;
const SHELL = ["#4a0f14", "#9a1e22", "#d8423a", "#8c5c1c", "#e9b54a"].map(hex);

export const meta = {
  name: "Shotgun fire",
  desc: "The pump shotgun fires and racks a shell: it recoils, the muzzle blooms with pellets and smoke, a spent hull tumbles out, the fore-end pumps, and the shot hits the wall.",
  tags: ["weapon", "gun", "shotgun", "pump", "fire", "muzzle", "impact", "loop"],
  size: [224, 112],
  origin: [28, 92], // the grip, same anchor as weapons/shotgun
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { wood: DEFAULT_WOOD, metal: DEFAULT_METAL, seed: 5 },
  anchors: { ...SHOTGUN_ANCHORS, impact: [TX, MUZZLE_Y] },
};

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

const cues = () => chain([
  { fx: muzzle, t: FIRE, until: D, x: MUZZLE_X, height: -MUZZLE_Y, eject: false },
  { fx: impact, t: HIT, x: TX, height: -MUZZLE_Y },
]);

export function create(o) {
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
