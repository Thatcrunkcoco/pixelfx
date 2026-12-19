import { STAND_POSE } from "./_poses.js";

// Idle: standing easy and breathing. The hub pose of the movement set — frame 0 is STAND_POSE, the same pose
// movement/crouch starts from and movement/stand-up ends on — so an engine can swap between idle and the crouch
// pair in place without a pixel jumping. One 2 s loop, 30 fps, on the same 80x56 canvas and pivot as movement/walk.

const FRAMES = 60;
const D = FRAMES / 30;

export const meta = {
  name: "Idle",
  desc: "He stands easy and breathes: chest and hands lift a pixel, shoulders open, then he settles a pixel below rest and comes back. The standing hub of the movement set.",
  tags: ["movement", "idle", "breath", "locomotion", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
};

// ---- the drawings
// The breathing is hand-keyed in whole pixels, because the rig rounds every pose to whole pixels anyway and the
// solver caches on those rounded values: a pose with sub-pixel drift would either render as the same drawing or
// collide in the cache. Five held drawings are enough for a breath:
//   REST  standing easy, exhaled
//   RISE  the chest lifts a pixel and the hands ride up with it, arms the same shape
//   PEAK  the breath tops out: chest opens a touch, head lifts, hands drift a little out
//   FALL  the chest settles back, arms still open as the air goes out
//   LOW   he settles a pixel below rest, head and hands dropping, arms closing in
const REST = { ...STAND_POSE };
const RISE = { ...STAND_POSE, crouch: -1, fy: -16, by: -16 };
const PEAK = { ...RISE, lean: -1, hy: -1, fx: -4, bx: 6 };
const FALL = { ...STAND_POSE, fx: -4, bx: 6 };
const LOW = { ...STAND_POSE, crouch: 1, lean: 1, hy: 1, fy: -14, by: -14, fx: -2, bx: 4 };

// One breath over 2 s, keyed on the 12 fps drawing grid (1/12 s = 2.5 frames at 30 fps) and held with "snap":
// each drawing stays up for 2-3 frames rather than sliding between in-betweens. He rests, breathes in (RISE, PEAK),
// holds the top, lets it out (FALL, LOW), holds the bottom, and recovers to rest for the last third of the loop.
const STEP = 1 / 12;
const DRAWINGS = [
  [0, REST],
  [2, RISE],
  [5, PEAK],
  [9, FALL],
  [12, LOW],
  [17, REST],
];

export const act = {
  poses: [...DRAWINGS.map(([slot, pose]) => [slot * STEP, pose, "snap"]), [D, { ...REST }, "snap"]],
};

// The idle is the act itself: there is no separate effect art around him, so the frame is empty and the body is
// everything. createAct draws the character from act.poses; an engine can read the poses or actTiming directly.
export function draw() {}
