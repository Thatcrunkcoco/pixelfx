import { DEFAULT_WOOD, DEFAULT_METAL } from "../_weapons/_shotgun.js";
import { D, createShotgunFire } from "../_weapons/_shotgun-fire.js";

export const meta = {
  name: "Shotgun fire",
  desc: "A range-agnostic pump shotgun cycle: recoil, muzzle flash and smoke, a spent hull tumbling out, and the fore-end racking back to rest. Add your own projectile and impact.",
  tags: ["weapon", "gun", "shotgun", "pump", "fire", "muzzle", "loop"],
  size: [184, 112],
  origin: [24, 94], // the grip, same anchor as weapon-model/shotgun
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { wood: DEFAULT_WOOD, metal: DEFAULT_METAL, seed: 5 },
  anchors: { grip: [0, 0], muzzle: [38, -6] },
};

export function create(o) {
  return createShotgunFire(o, { withImpact: false });
}
