import * as muzzle from "../projectiles/muzzle-pistol.js";
import { drawSmg, SMG_METAL, SMG_FURNITURE } from "../_weapons/_smg.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, pulseAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const SHOTS = [
  { t: 0.16, tx: 122, hit: 0.26 },
  { t: 0.24, tx: 126, hit: 0.34 },
  { t: 0.32, tx: 124, hit: 0.42 },
  { t: 0.4, tx: 128, hit: 0.5 },
  { t: 0.48, tx: 125, hit: 0.58 },
];
const D = Math.max(...SHOTS.map((s) => s.t)) + muzzle.meta.duration + 0.1;

export const meta = {
  name: "SMG demo",
  desc: "A fixed-range demo burst: the SMG rattles off five shots, the bolt snaps back, casings spray from the port, and a tight stream of tracers hits the wall in a spread.",
  tags: ["weapon", "gun", "smg", "submachine-gun", "fire", "muzzle", "impact", "demo", "loop"],
  size: [248, 144],
  origin: [80, 126], // the grip, same anchor as weapon-model/smg
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: SMG_METAL, furniture: SMG_FURNITURE, seed: 5 },
  anchors: { grip: [0, 0], muzzle: [27, -4], impact: [125, -4] },
};

const poseAt = (t, shots) => {
  const { dx, dy } = recoilAt(t, shots, 2, 1);
  return { dx, dy, bolt: Math.round(2 * pulseAt(t, shots, 0.11, 0.015)) };
};

export function create(o) {
  return createFirearmCycle(o, {
    fire: SHOTS[0].t, shots: SHOTS, muzzle, muzzleX: 27, muzzleY: -4, tracerLength: 60,
    drawWeapon: drawSmg, poseAt,
    shell: { x: 7, y: -4, vx: -30, vy: -105, va: 20, delay: 0.05, life: 1.15, floor: 11, colors: DEFAULT_BRASS },
  });
}
