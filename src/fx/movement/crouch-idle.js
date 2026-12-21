import { CROUCH_POSE, TURN } from "./_poses.js";
import { perFramePoses } from "./_anim.js";

// Crouch idle: the held low ready crouch, breathing. movement/crouch is a one-shot that ends in CROUCH_POSE and
// stays there; this is the loop an engine plays underneath it so a crouching player is alive rather than frozen.
// Frame 0 is CROUCH_POSE, so crouch -> crouch-idle -> stand-up meets pixel for pixel. One 2 s loop, 60 fps, on the
// same 80x56 canvas and pivot as the rest of the movement set.

const FPS = 60;
const FRAMES = 120;
const D = FRAMES / FPS;

export const meta = {
  name: "Crouch idle",
  desc: "Held low in the ready crouch, he breathes: hips and braced hands lift a pixel, chest opens a touch, then he settles back down. The held state between crouch and stand-up.",
  tags: ["movement", "crouch", "idle", "duck", "stealth", "breath", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: FPS,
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
const DEG = Math.PI / 180;
// Chest leads, shoulders trail and the head counter-rolls behind them; the braced hands ride a touch later than the
// chest so the breath opens from the middle outward.
const REST = { ...CROUCH_POSE, sway: 0, roll: 0, hx: 0 };
const RISE = { ...REST, crouch: 8, fx: -1, fy: -11, bx: 10, by: -13, sway: 0.02, roll: 0.006, turn: TURN - 0.2 * DEG, hx: -0.01 };
const PEAK = { ...RISE, lean: 2, hy: -1, sway: 0.04, roll: 0.012, turn: TURN - 0.5 * DEG, hx: -0.03 };
const FALL = { ...REST, lean: 2, fx: -1, fy: -11, bx: 10, by: -13, sway: 0.025, roll: 0.008, turn: TURN - 0.35 * DEG, hx: -0.02 };
const LOW = { ...REST, crouch: 10, lean: 4, hy: 1, fx: 1, fy: -9, bx: 8, by: -11, sway: -0.015, roll: -0.005, turn: TURN + 0.3 * DEG, hx: 0.02 };

// One breath over 2 s: the five drawings above stay as anchor poses on the same 12 fps slots as movement/idle and
// are smoothly resampled to one pose per 60 fps frame with eased in-betweens. In the crouch the bottom hold is a
// little longer and the recovery shorter — the low pose is the resting pose here. `clean` adds a cyclic three-frame
// despike across the loop so the 60 fps outline does not flicker.
const STEP = 1 / 12;
export const keyframes = [
  { name: "Rest", t: 0, pose: REST },
  { name: "Rise", t: 2 * STEP, pose: RISE },
  { name: "Peak", t: 5 * STEP, pose: PEAK },
  { name: "Fall", t: 9 * STEP, pose: FALL },
  { name: "Low", t: 12 * STEP, pose: LOW },
  { name: "Settle", t: 18 * STEP, pose: REST },
];
const KEYS = [...keyframes.map((k) => [k.t, k.pose]), [D, { ...REST }]];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The held crouch is the act itself: there is no separate effect art around him, so the frame is empty and the
// body is everything. createAct draws the character from act.poses; an engine can read the poses or actTiming.
export function draw() {}
