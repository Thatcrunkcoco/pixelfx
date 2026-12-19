import { STAND_POSE } from "./_poses.js";
import { FALL_POSE } from "./_air.js";
import { kick } from "./_dust.js";

// Touching down softly: the way out of movement/fall into idle. He starts in the airborne FALL_POSE, plants both
// boots on landing, lets his knees take the weight with his arms out for balance, then rises and settles upright
// in STAND_POSE. One shot, 7 frames at 30 fps (0.23 s), on the same 80x56 canvas and pivot as movement/walk.
// Frame 0 is FALL_POSE exactly (so it follows movement/fall without a jump) and the last key is STAND_POSE
// exactly (so it flows into movement/idle).

const FRAMES = 7;
const D = FRAMES / 30;
const CONTACT = 2 / 30; // the frame the boots land and the dust kicks up

export const meta = {
  name: "Land",
  desc: "He comes down out of the air, plants both boots and lets his knees take the weight, arms out for balance, then rises and settles upright with a little dust off his boots.",
  tags: ["movement", "land", "landing", "jump", "airborne", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// Landing: boots planted in the standing stance, knees bent, chest forward a little, arms out in front for balance.
const PLANT = { ...STAND_POSE, crouch: 6, lean: 3, hy: 0, fx: -6, fy: -19, bx: 9, by: -19 };
// Settling: almost upright, knees still soft, hands coming back down to the sides.
const SETTLE = { ...STAND_POSE, crouch: 2, lean: 1, fx: -4, fy: -16, bx: 7, by: -16 };

// The named keyframes stored with the asset: fall, plant, settle, stand.
export const keyframes = [
  { name: "Fall", t: 0, pose: { ...FALL_POSE } },
  { name: "Plant", t: CONTACT, pose: PLANT },
  { name: "Settle", t: 4 / 30, pose: SETTLE },
  { name: "Stand", t: 6 / 30, pose: { ...STAND_POSE } },
];

// Four drawings, each held two frames: fall, plant, settle, stand. The last key holds STAND_POSE into idle.
export const act = {
  poses: [
    [0, { ...FALL_POSE }],
    [CONTACT, PLANT],
    [4 / 30, SETTLE],
    [6 / 30, { ...STAND_POSE }],
    [D, { ...STAND_POSE }], // holds standing into movement/idle
  ],
};

// The effect's own art: a small puff of dust off each boot as it lands. Both hosts finish by 0.217 s, inside the
// 0.233 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: CONTACT, x: -3, y: -1, n: 5, life: 0.15, back: 18 }); // near boot
  kick(p, t, o, { t: CONTACT, x: 4, y: -1, n: 5, life: 0.15, back: 18 }); // far boot
}
