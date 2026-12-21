import * as muzzle from "../projectiles/muzzle-rifle.js";
import { drawSniper, SNIPER_METAL, SNIPER_FURNITURE } from "../_weapons/_sniper.js";
import { createFirearmCycle } from "../_weapons/_firearm-fire.js";
import { recoilAt, DEFAULT_BRASS } from "../_weapons/_gun.js";

const SHOTS = [{ t: 0.25, tx: 200, hit: 0.42 }];
const D = Math.max(...SHOTS.map((s) => s.t)) + muzzle.meta.duration + 0.1;

export const meta = {
  name: "Sniper rifle demo",
  desc: "A fixed-range demo shot: the sniper rifle fires with heavy recoil, the bolt cycles, a long tracer crosses the range and the round slams into the wall 129 px from the muzzle.",
  tags: ["weapon", "gun", "sniper", "rifle", "bolt-action", "fire", "muzzle", "impact", "demo", "loop"],
  size: [336, 156],
  origin: [56, 132], // the grip, same anchor as weapon-model/sniper-rifle
  duration: D,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { metal: SNIPER_METAL, furniture: SNIPER_FURNITURE, seed: 6 },
  anchors: { grip: [0, 0], muzzle: [71, -4], impact: [200, -4], sight: [12, -11] },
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
    fire: SHOTS[0].t, shots: SHOTS, muzzle, muzzleX: 71, muzzleY: -4,
    drawWeapon: drawSniper, poseAt,
    shell: { x: 8, y: -4, vx: -38, vy: -115, va: 16, delay: 0.32, life: 1.25, floor: 11, colors: DEFAULT_BRASS },
  });
}
