import * as muzzle from "../projectiles/muzzle-rifle.js";
import { drawSniper, SNIPER_METAL, SNIPER_FURNITURE } from "../_weapons/_sniper.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const FIRE = 0.25, D = FIRE + muzzle.meta.duration + 0.1;

export const meta = {
  name: "Sniper rifle fire",
  desc: "A range-agnostic bolt-action sniper cycle: heavy recoil, a long flash and smoke, the bolt handle cycling back and forth, and a casing ejected. Add your own projectile and impact.",
  tags: ["weapon", "gun", "sniper", "rifle", "bolt-action", "fire", "muzzle", "loop"],
  size: [216, 152],
  origin: [28, 136], // the grip, same anchor as weapon-model/sniper-rifle
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: SNIPER_METAL, furniture: SNIPER_FURNITURE, seed: 6 },
  anchors: { grip: [0, 0], muzzle: [71, -4], sight: [12, -11] },
};

function poseAt(t, shots) {
  const { dx, dy } = recoilAt(t, shots, 4, 2, 9, 22);
  let b = 0;
  for (const s of shots) {
    const u = t - s;
    if (u > 0.25 && u < 0.33) b = Math.max(b, (u - 0.25) / 0.08);
    else if (u >= 0.33 && u <= 0.42) b = Math.max(b, 1);
    else if (u > 0.42 && u < 0.54) b = Math.max(b, 1 - (u - 0.42) / 0.12);
  }
  return { dx, dy, bolt: Math.round(3 * b) };
}

export function create(o) {
  return createFirearmCycle(o, {
    fire: FIRE, muzzle, muzzleX: 71, muzzleY: -4,
    drawWeapon: drawSniper, poseAt,
    shell: { x: 8, y: -4, vx: -38, vy: -115, va: 16, delay: 0.32, life: 1.25, floor: 11, colors: DEFAULT_BRASS },
  });
}
