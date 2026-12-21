import * as muzzle from "../projectiles/muzzle-rifle.js";
import { drawRifle, RIFLE_METAL, RIFLE_FURNITURE } from "../_weapons/_rifle.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, pulseAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const FIRE = 0.22, D = FIRE + muzzle.meta.duration + 0.1;

export const meta = {
  name: "Assault rifle fire",
  desc: "A range-agnostic assault rifle cycle: recoil kicks the carbine back, the bolt carrier works, the muzzle flashes and smokes, and a casing ejects. Add your own projectile and impact.",
  tags: ["weapon", "gun", "rifle", "assault-rifle", "carbine", "fire", "muzzle", "loop"],
  size: [196, 152],
  origin: [44, 136], // the grip, same anchor as weapon-model/assault-rifle
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: RIFLE_METAL, furniture: RIFLE_FURNITURE, seed: 4 },
  anchors: { grip: [0, 0], muzzle: [51, -5] },
};

const poseAt = (t, shots) => {
  const { dx, dy } = recoilAt(t, shots, 2, 1);
  return { dx, dy, bolt: Math.round(2 * pulseAt(t, shots, 0.16, 0.02)) };
};

export function create(o) {
  return createFirearmCycle(o, {
    fire: FIRE, muzzle, muzzleX: 51, muzzleY: -5,
    drawWeapon: drawRifle, poseAt,
    shell: { x: 7, y: -4, vx: -40, vy: -120, va: 18, delay: 0.08, life: 1.25, floor: 11, colors: DEFAULT_BRASS },
  });
}
