import * as muzzle from "../projectiles/muzzle-pistol.js";
import { drawSmg, SMG_METAL, SMG_FURNITURE } from "../_weapons/_smg.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, pulseAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const FIRE = 0.16, D = FIRE + muzzle.meta.duration + 0.1;

export const meta = {
  name: "SMG fire",
  desc: "A range-agnostic SMG cycle: a snappy blowback recoil, charging handle kick, short muzzle flash and smoke, and a brass casing out of the port. Add your own projectile and impact.",
  tags: ["weapon", "gun", "smg", "submachine-gun", "fire", "muzzle", "loop"],
  size: [176, 140],
  origin: [56, 124], // the grip, same anchor as weapon-model/smg
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: SMG_METAL, furniture: SMG_FURNITURE, seed: 5 },
  anchors: { grip: [0, 0], muzzle: [27, -4] },
};

const poseAt = (t, shots) => {
  const { dx, dy } = recoilAt(t, shots, 2, 1);
  return { dx, dy, bolt: Math.round(2 * pulseAt(t, shots, 0.11, 0.015)) };
};

export function create(o) {
  return createFirearmCycle(o, {
    fire: FIRE, muzzle, muzzleX: 27, muzzleY: -4,
    drawWeapon: drawSmg, poseAt,
    shell: { x: 7, y: -4, vx: -30, vy: -105, va: 20, delay: 0.05, life: 1.15, floor: 11, colors: DEFAULT_BRASS },
  });
}
