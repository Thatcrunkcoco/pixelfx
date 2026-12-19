import { CROUCH_POSE } from "./_poses.js";

// Crouch idle: the held low ready crouch, breathing. movement/crouch is a one-shot that ends in CROUCH_POSE and
// stays there; this is the loop an engine plays underneath it so a crouching player is alive rather than frozen.
// Frame 0 is CROUCH_POSE, so crouch -> crouch-idle -> stand-up meets pixel for pixel. One 2 s loop, 30 fps, on the
// same 80x56 canvas and pivot as the rest of the movement set.

const FRAMES = 60;
const D = FRAMES / 30;

export const meta = {
  name: "Crouch idle",
  desc: "Held low in the ready crouch, he breathes: hips and braced hands lift a pixel, chest opens a touch, then he settles back down. The held state between crouch and stand-up.",
  tags: ["movement", "crouch", "idle", "duck", "stealth", "breath", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
};

// ---- the drawings
// Whole-pixel poses, for the same reason as movement/idle: the rig rounds poses to whole pixels and caches on
// them, so the breathing is keyed as held drawings rather than sub-pixel curves.
//   REST  the held crouch (CROUCH_POSE), exhaled
//   RISE  hips lift a pixel and the braced hands ride up and open out with them
//   PEAK  the breath tops out: chest opens a touch and the head lifts
//   FALL  hips settle back, chest still open, hands still lifted
//   LOW   hips sink a pixel below the hold, chest tips forward, head and hands drop in
const REST = { ...CROUCH_POSE };
const RISE = { ...CROUCH_POSE, crouch: 8, fx: -1, fy: -11, bx: 10, by: -13 };
const PEAK = { ...RISE, lean: 2, hy: -1 };
const FALL = { ...CROUCH_POSE, lean: 2, fx: -1, fy: -11, bx: 10, by: -13 };
const LOW = { ...CROUCH_POSE, crouch: 10, lean: 4, hy: 1, fx: 1, fy: -9, bx: 8, by: -11 };

// One breath over 2 s, keyed on the 12 fps drawing grid and held with "snap": the same rhythm as movement/idle,
// so playing the two in sequence keeps the same hand-drawn cadence. In the crouch the bottom hold is a little
// longer and the recovery shorter — the low pose is the resting pose here.
const STEP = 1 / 12;
const DRAWINGS = [
  [0, REST],
  [2, RISE],
  [5, PEAK],
  [9, FALL],
  [12, LOW],
  [18, REST],
];

export const act = {
  poses: [...DRAWINGS.map(([slot, pose]) => [slot * STEP, pose, "snap"]), [D, { ...REST }, "snap"]],
};

// The held crouch is the act itself: there is no separate effect art around him, so the frame is empty and the
// body is everything. createAct draws the character from act.poses; an engine can read the poses or actTiming.
export function draw() {}
