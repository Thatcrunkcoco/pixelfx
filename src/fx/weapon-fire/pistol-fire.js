import * as muzzle from "../projectiles/muzzle-pistol.js";
import { drawPistol, PISTOL_METAL, PISTOL_FURNITURE } from "../_weapons/_pistol.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, pulseAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const FIRE = 0.2, D = FIRE + muzzle.meta.duration + 0.1;

export const meta = {
  name: "Pistol fire",
  desc: "A range-agnostic pistol cycle: the slide racks back and returns, the muzzle flashes and smokes, and a brass casing kicks out of the port. Add your own projectile and impact.",
  tags: ["weapon", "gun", "pistol", "handgun", "fire", "muzzle", "loop"],
  size: [176, 140],
  origin: [64, 124], // the grip, same anchor as weapon-model/pistol
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: PISTOL_METAL, furniture: PISTOL_FURNITURE, seed: 3 },
  anchors: { grip: [0, 0], muzzle: [20, -5] },
};

const poseAt = (t, shots) => {
  const { dx, dy } = recoilAt(t, shots, 3, 2);
  return { dx, dy, slide: Math.round(3 * pulseAt(t, shots, 0.14, 0.02)) };
};

export function create(o) {
  return createFirearmCycle(o, {
    fire: FIRE, muzzle, muzzleX: 20, muzzleY: -5,
    drawWeapon: drawPistol, poseAt,
    shell: { x: 6, y: -6, vx: -36, vy: -115, va: 20, delay: 0.06, life: 1.25, floor: 11, colors: DEFAULT_BRASS },
  });
}
