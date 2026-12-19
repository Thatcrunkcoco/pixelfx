import { STAND_POSE, CROUCH_POSE } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { dust } from "./_crouch.js";

// Standing to crouch: he starts upright in the rig's standing pose, takes a quick breath up, then drops onto his
// knees into a low ready crouch and holds it. One shot, 40 frames at 60 fps, on the same 80x56 canvas and pivot as
// movement/walk so the two swap in place. Play movement/stand-up to come back out.

const FPS = 60;
const FRAMES = 40;
const D = FRAMES / FPS;
const BOTTOM = 16 / FPS; // the frame the hips hit the low point and the dust kicks off

export const meta = {
  name: "Crouch",
  desc: "He stands easy and drops into a low ready crouch: hips sink, knees fold, hands come forward to brace, and a little dust kicks off his boots. Holds the crouch.",
  tags: ["movement", "crouch", "duck", "stealth", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb" }, // the same boot grey as the walk's dust
};

// A small lift before the drop: chest opens and head rises a hair, the weight coming off the knees for an instant.
const ANTIC = { ...STAND_POSE, crouch: -0.5, lean: -1, hy: -1, fx: -4, fy: -15.5, bx: 6, by: -15.5 };
// The low point: a touch deeper than the hold and tipped further forward, arms thrown forward to check the drop.
const DROP = { ...CROUCH_POSE, crouch: 10, lean: 4.5, hipX: -1.5, hy: 1, fx: 0, fy: -9.5, bx: 10, by: -12 };

// The named keyframes stored with the asset; the act below resamples them to one pose per 60 fps frame.
export const keyframes = [
  { name: "Stand", t: 0, pose: { ...STAND_POSE } },
  { name: "Anticipation", t: 6 / FPS, pose: ANTIC },
  { name: "Drop", t: BOTTOM, pose: DROP },
  { name: "Crouch", t: 26 / FPS, pose: CROUCH_POSE },
];

// The keys are resampled to one pose per 60 fps frame, keeping the old 30 fps poses exact on the even frames and
// easing the in-betweens; `clean` despikes one-frame pixel flicker while keeping the start and end poses exact.
const KEYS = [
  [0, { ...STAND_POSE }],
  [6 / FPS, ANTIC],
  [BOTTOM, DROP, "in"], // the fall accelerates into the low point
  [26 / FPS, CROUCH_POSE], // rebounds off the low and settles into the hold
  [D, CROUCH_POSE],
];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 || i === FRAMES ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: dust off both boots when the hips bottom out. The crouch itself is the act.
export function draw(p, t, o) {
  dust(p, t, o, [
    { t: BOTTOM, x: -2, dir: -1, n: 4 }, // near boot, puffing out to the left
    { t: BOTTOM, x: 3, dir: 1, n: 4 }, // far boot, out to the right
  ]);
}
