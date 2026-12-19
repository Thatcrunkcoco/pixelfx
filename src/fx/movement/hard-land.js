import { CROUCH_POSE } from "./_poses.js";
import { FALL_POSE } from "./_air.js";
import { kick } from "./_dust.js";

// Landing hard: the heavy way out of movement/fall, down into the held crouch. He starts in the airborne
// FALL_POSE, hits the floor and folds deep into the knees with his arms thrown out, then gathers himself up into
// CROUCH_POSE — the same pose movement/crouch-idle holds, movement/crouch-walk starts from and movement/stand-up
// rises out of, so a heavy landing flows straight into the crouch set. One shot, 9 frames at 30 fps (0.3 s), on
// the same 80x56 canvas and pivot as movement/walk.

const FRAMES = 9;
const D = FRAMES / 30;
const IMPACT = 2 / 30; // the frame the boots hit and the big puff of dust goes up

export const meta = {
  name: "Hard land",
  desc: "He hits the floor hard out of the air, folds deep into his knees with his arms thrown out and a heavy puff of dust off his boots, then gathers up into the ready crouch.",
  tags: ["movement", "land", "hard-land", "landing", "crouch", "airborne", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The impact: hips fold 14 px down, chest pitches 8° forward, both arms thrown out to catch the weight.
const HIT = { ...CROUCH_POSE, crouch: 14, lean: 8, hipX: -1, fx: -4, fy: -12, bx: 11, by: -12 };
// Absorbing: still deep, chest starting to come up, hands drawing in.
const ABSORB = { ...CROUCH_POSE, crouch: 12, lean: 5, hipX: -1, fx: -1, fy: -11, bx: 10, by: -12 };
// Recoil: nearly in the held crouch, hands finding their braced places.
const RECOIL = { ...CROUCH_POSE, crouch: 10, lean: 4, hipX: -1, fx: 0, fy: -10, bx: 9, by: -12 };

// The named keyframes stored with the asset: fall, hit, absorb, recoil, crouch.
export const keyframes = [
  { name: "Fall", t: 0, pose: { ...FALL_POSE } },
  { name: "Impact", t: IMPACT, pose: HIT },
  { name: "Absorb", t: 4 / 30, pose: ABSORB },
  { name: "Recoil", t: 6 / 30, pose: RECOIL },
  { name: "Crouch", t: 8 / 30, pose: { ...CROUCH_POSE } },
];

// Five drawings, each held two frames: fall, hit, absorb, recoil, crouch. The last key holds CROUCH_POSE into
// crouch-idle, crouch-walk or stand-up.
export const act = {
  poses: [
    [0, { ...FALL_POSE }],
    [IMPACT, HIT],
    [4 / 30, ABSORB],
    [6 / 30, RECOIL],
    [8 / 30, { ...CROUCH_POSE }],
    [D, { ...CROUCH_POSE }], // holds the crouch into the crouch set
  ],
};

// The effect's own art: a heavier puff of dust off both boots at the impact. Both hosts finish by 0.287 s,
// inside the 0.3 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: IMPACT, x: -4, y: -1, n: 8, life: 0.22, back: 24 }); // near boot
  kick(p, t, o, { t: IMPACT, x: 5, y: -1, n: 8, life: 0.22, back: 24 }); // far boot
}
