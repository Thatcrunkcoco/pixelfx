import { FALL_POSE } from "./_air.js";

// Falling: the airborne loop for coming down, between movement/rise and movement/land or movement/hard-land. He
// holds the FALL_POSE silhouette — chest forward, arms spread for balance, legs apart — with a small flutter
// through the arms and feet as he drops. He falls on the spot: an engine drives the vertical motion itself (there
// is no baked y travel), and the loop plays for as long as he is in the air. One 8-frame loop at 30 fps (0.27 s),
// on the same 80x56 canvas and pivot as movement/walk. Frame 0 is FALL_POSE, so it meets land's and hard-land's
// first frame exactly, and frame 8 closes back onto it.

const FRAMES = 8;
const D = FRAMES / 30;

export const meta = {
  name: "Fall",
  desc: "Airborne and falling: chest tipped forward, arms spread for balance, legs reaching down and trailing, fluttering a little as he drops. A loop for the downward part of a jump.",
  tags: ["movement", "fall", "jump", "airborne", "air", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
};

// ---- the loop
// Whole-pixel variations around FALL_POSE, held as drawings: the body tips and settles, the arms drift up and
// down, the feet lift and drop a pixel. Frames 6, 7 and 0 all hold FALL_POSE so the loop rests on the shared
// pose for three frames before the flutter starts again.
const F0 = { ...FALL_POSE };
const F1 = { ...FALL_POSE, lean: 4, fx: -11, fy: -25, bx: 10, by: -27, ffy: -7, fby: -8 };
const F2 = { ...FALL_POSE, lean: 4, fx: -10, fy: -26, bx: 11, by: -27, ffy: -7, fby: -8 };
const F3 = { ...FALL_POSE, lean: 3, fx: -9, fy: -25, bx: 10, by: -26, ffy: -6, fby: -7 };
const F4 = { ...FALL_POSE, lean: 2, hy: 1, fx: -9, fy: -24, bx: 10, by: -25 };
const F5 = { ...FALL_POSE, lean: 2, fx: -10, fy: -23, bx: 11, by: -25 };
const DRAWINGS = [F0, F1, F2, F3, F4, F5, F0, F0];
const NAMES = ["Fall", "Tip", "Drift", "Settle", "Hover", "Drop"];
export const keyframes = NAMES.map((name, i) => ({ name, t: i * (D / FRAMES), pose: DRAWINGS[i] }));

export const act = {
  poses: [...DRAWINGS.map((pose, i) => [i * (D / FRAMES), pose]), [D, { ...FALL_POSE }]],
};

// The fall is the act itself: no effect art around him, the body in the air is everything.
export function draw() {}
