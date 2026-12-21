import * as muzzle from "../projectiles/muzzle-pistol.js";
import { drawPistol, PISTOL_METAL, PISTOL_FURNITURE } from "../_weapons/_pistol.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, pulseAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const SHOTS = [{ t: 0.2, tx: 130, hit: 0.32 }];
const D = Math.max(...SHOTS.map((s) => s.t)) + muzzle.meta.duration + 0.1;

export const meta = {
  name: "Pistol demo",
  desc: "A fixed-range demo shot: the pistol fires and its slide racks, the casing ejects, a tracer crosses the floor, and the bullet hits the wall 110 px from the muzzle.",
  tags: ["weapon", "gun", "pistol", "handgun", "fire", "muzzle", "impact", "demo", "loop"],
  size: [240, 144],
  origin: [64, 128], // the grip, same anchor as weapon-model/pistol
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: PISTOL_METAL, furniture: PISTOL_FURNITURE, seed: 3 },
  anchors: { grip: [0, 0], muzzle: [20, -5], impact: [130, -5] },
};

const poseAt = (t, shots) => {
  const { dx, dy } = recoilAt(t, shots, 3, 2);
  return { dx, dy, slide: Math.round(3 * pulseAt(t, shots, 0.14, 0.02)) };
};

export function create(o) {
  return createFirearmCycle(o, {
    fire: SHOTS[0].t, shots: SHOTS, muzzle, muzzleX: 20, muzzleY: -5, tracerLength: 70,
    drawWeapon: drawPistol, poseAt,
    shell: { x: 6, y: -6, vx: -36, vy: -115, va: 20, delay: 0.06, life: 1.25, floor: 11, colors: DEFAULT_BRASS },
  });
}
