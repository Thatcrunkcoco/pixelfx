import { RISE_POSE } from "./_air.js";

// Rising: the airborne loop for going up, between movement/jump and movement/fall. He holds the RISE_POSE
// silhouette — chest up, near knee driven high, far leg trailing, arms split — with a small flutter through the
// body so the air reads as moving past him. He rises on the spot: an engine drives the vertical motion itself
// (there is no baked y travel), and the loop plays for as long as he is still going up. One 8-frame loop at 30 fps
// (0.27 s), on the same 80x56 canvas and pivot as movement/walk. Frame 0 is RISE_POSE, so it meets jump's last
// frame exactly, and frame 8 closes back onto it.

const FRAMES = 8;
const D = FRAMES / 30;

export const meta = {
  name: "Rise",
  desc: "Airborne and rising: chest up, arms thrown up, knees tucked and toes pointed, fluttering a little as the air rushes past. A loop for the upward part of a jump.",
  tags: ["movement", "rise", "jump", "airborne", "air", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
};

// ---- the loop
// Whole-pixel variations around RISE_POSE, held as drawings (the rig rounds poses to whole pixels and caches on
// them): the body sinks a pixel and drifts, arms and tucked legs flutter, then it comes back up to the pose.
// Frame 7 returns to RISE_POSE so the hold runs across the loop point (frames 7 and 0 are the same drawing).
const R0 = { ...RISE_POSE };
const R1 = { ...RISE_POSE, crouch: 1, lean: 3.5, fx: 5, fy: -31, bx: 10, by: -26 };
const R2 = { ...RISE_POSE, crouch: 1, lean: 3.5, hy: -1, fx: 4, fy: -31, bx: 10, by: -26 };
const R3 = { ...RISE_POSE, crouch: 1, lean: 3, hy: -1, fx: 5, fy: -32, bx: 10, by: -26, fby: -7 };
const R4 = { ...RISE_POSE, crouch: 0, lean: 3, hy: -1.5, fx: 6, fy: -32, bx: 11, by: -27, ffy: -13 };
const R5 = { ...RISE_POSE, crouch: 0, lean: 2.5, hy: -1.5, fx: 7, fy: -33, bx: 12, by: -28 };
const R6 = { ...RISE_POSE, crouch: 0, lean: 2.5, hy: -1.5, fx: 6, fy: -32, bx: 11, by: -27 };
const DRAWINGS = [R0, R1, R2, R3, R4, R5, R6, R0];
const NAMES = ["Rise", "Sink", "Drift", "Tuck", "Lift", "Reach", "Settle"];
export const keyframes = NAMES.map((name, i) => ({ name, t: i * (D / FRAMES), pose: DRAWINGS[i] }));

export const act = {
  poses: [...DRAWINGS.map((pose, i) => [i * (D / FRAMES), pose]), [D, { ...RISE_POSE }]],
};

// The rise is the act itself: no effect art around him, the body in the air is everything.
export function draw() {}
