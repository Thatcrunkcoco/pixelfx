import { DEFAULT_WOOD, DEFAULT_METAL } from "../_weapons/_shotgun.js";
import { D, TX, MUZZLE_Y, createShotgunFire } from "../_weapons/_shotgun-fire.js";

export const meta = {
  name: "Shotgun demo",
  desc: "A fixed-range demo shot: the pump shotgun fires and racks a shell, muzzle flash and smoke bloom, the hull tumbles out, and the pellets hit a wall 108 px away.",
  tags: ["weapon", "gun", "shotgun", "pump", "fire", "muzzle", "impact", "demo", "loop"],
  size: [224, 112],
  origin: [28, 92], // the grip, same anchor as weapon-model/shotgun
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { wood: DEFAULT_WOOD, metal: DEFAULT_METAL, seed: 5 },
  anchors: { grip: [0, 0], muzzle: [38, -6], impact: [TX, MUZZLE_Y] },
};

export function create(o) {
  return createShotgunFire(o, { withImpact: true });
}
