import { STAND_POSE } from "./_poses.js";
import { RISE_POSE } from "./_air.js";
import { kick } from "./_dust.js";

// Standing to airborne: the jump takeoff. He starts upright in STAND_POSE, dips quickly into a coil (hips drop,
// chest pitches forward, arms swing back), drives up through an extended launch with his toes pointed and arms
// swinging up, and lands in the RISE_POSE silhouette that movement/rise loops. One shot, 7 frames at 30 fps
// (0.23 s), on the same 80x56 canvas and pivot as movement/walk. He leaves the ground on the spot: the engine
// applies the vertical motion, so there is no baked y travel; the last pose is RISE_POSE exactly.

const FRAMES = 7;
const D = FRAMES / 30;
const LAUNCH = 4 / 30; // the frame he pushes off and the boots kick up dust

export const meta = {
  name: "Jump",
  desc: "He dips, drives up through pointed toes and swings his arms overhead into the rising airborne pose, dust kicking off his boots. Play rise next.",
  tags: ["movement", "jump", "takeoff", "launch", "airborne", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The coil: hips drop, chest pitches forward over the knees, both arms swing back ready to throw upward.
const ANTIC = { ...STAND_POSE, crouch: 8, lean: 5, hipX: -1, fx: -5, fy: -11, bx: 4, by: -11 };
// The launch: body stretches up, head lifts, arms swing up in front, both boots roll onto their toes and lift.
const THROW = { ...STAND_POSE, crouch: 1, lean: 3, hy: -1, fx: 2, fy: -24, bx: 7, by: -27, ffx: -2, ffy: -5, toeF: 35, fbx: 3, fby: -5, toeB: 35 };

// Four drawings, each held two frames: stand, coil, launch, rise. The spans are shorter than the rig's 12 fps
// limb step, so each key lands exactly on its frame; the last key holds RISE_POSE into movement/rise.
export const act = {
  poses: [
    [0, { ...STAND_POSE }],
    [2 / 30, ANTIC],
    [LAUNCH, THROW],
    [6 / 30, { ...RISE_POSE }],
    [D, { ...RISE_POSE }], // holds the rising pose into the rise loop
  ],
};

// The effect's own art: dust kicks off both boots as he pushes off. Both hosts finish by 0.223 s, inside the
// 0.233 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: LAUNCH, x: -2, y: -1, n: 7, life: 0.09, back: 18 }); // near boot
  kick(p, t, o, { t: LAUNCH, x: 3, y: -1, n: 6, life: 0.09, back: 18 }); // far boot
}
