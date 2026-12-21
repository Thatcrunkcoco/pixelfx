import * as muzzle from "../projectiles/muzzle-rifle.js";
import { drawRifle, RIFLE_METAL, RIFLE_FURNITURE } from "../_weapons/_rifle.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, pulseAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const SHOTS = [
  { t: 0.2, tx: 166, hit: 0.32 },
  { t: 0.32, tx: 170, hit: 0.44 },
  { t: 0.44, tx: 174, hit: 0.56 },
];
const D = Math.max(...SHOTS.map((s) => s.t)) + muzzle.meta.duration + 0.1;

export const meta = {
  name: "Assault rifle demo",
  desc: "A fixed-range demo burst: the assault rifle fires three shots, the bolt works, casings eject, tracers cross the floor, and each round hits the wall in a cluster.",
  tags: ["weapon", "gun", "rifle", "assault-rifle", "carbine", "fire", "muzzle", "impact", "demo", "loop"],
  size: [272, 156],
  origin: [44, 136], // the grip, same anchor as weapon-model/assault-rifle
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: RIFLE_METAL, furniture: RIFLE_FURNITURE, seed: 4 },
  anchors: { grip: [0, 0], muzzle: [51, -5], impact: [170, -5] },
};

const poseAt = (t, shots) => {
  const { dx, dy } = recoilAt(t, shots, 2, 1);
  return { dx, dy, bolt: Math.round(2 * pulseAt(t, shots, 0.16, 0.02)) };
};

export function create(o) {
  return createFirearmCycle(o, {
    fire: SHOTS[0].t, shots: SHOTS, muzzle, muzzleX: 51, muzzleY: -5, tracerLength: 80,
    drawWeapon: drawRifle, poseAt,
    shell: { x: 7, y: -4, vx: -40, vy: -120, va: 18, delay: 0.08, life: 1.25, floor: 11, colors: DEFAULT_BRASS },
  });
}
