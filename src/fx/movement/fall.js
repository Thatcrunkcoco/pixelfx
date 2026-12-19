import { FALL_POSE } from "./_air.js";
import { perFramePoses } from "./_anim.js";

// Falling: the airborne loop for coming down, between movement/rise and movement/land or movement/hard-land. He
// holds the FALL_POSE silhouette — chest slightly forward, arms raised with bent elbows above the head, legs
// extended downward — with a small flutter through the arms and legs as he drops. He falls on the spot: an engine
// drives the vertical motion itself (there is no baked y travel), and the loop plays for as long as he is in the
// air. One 24-frame loop at 60 fps (0.4 s), on the same 80x56 canvas and pivot as movement/walk. Frame 0 is
// FALL_POSE, so it meets land's and hard-land's first frame exactly, and frame 24 closes back onto it.

const FPS = 60;
const FRAMES = 24;
const D = FRAMES / FPS;

export const meta = {
  name: "Fall",
  desc: "Airborne and falling: looking down for the landing, arms raised with bent elbows above the head, legs extended downward, fluttering as he drops. A loop for the way down.",
  tags: ["movement", "fall", "jump", "airborne", "air", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
};

// ---- the loop
// Four approved keyframes, resampled to one pose per 60 fps frame with eased in-betweens. Drop is the FALL_POSE
// handoff; Balance lifts and spreads the arms a little; Reach extends the legs further toward the ground; Settle
// eases back toward the drop. `clean` adds a cyclic three-frame despike; frame 0 keeps the exact FALL_POSE handoff
// (`cleanKeep`).
const DROP = { ...FALL_POSE };
const BALANCE = { ...FALL_POSE, crouch: -1.0, lean: 3, hipX: 0.2, hy: 1.0, fx: 1, fy: -41, bx: 7, by: -42, ffy: -7, fby: -8, toeF: 20, toeB: 24 };
const REACH = { ...FALL_POSE, crouch: -1.4, lean: 2.5, hipX: -0.2, hy: 1.1, fx: 3, fy: -39, bx: 9, by: -41, ffy: -5.8, fby: -6.8, toeF: 10, toeB: 15 };
const SETTLE = { ...FALL_POSE, crouch: -1.2, lean: 2.2, hy: 0.9, fx: 2.5, fy: -39.5, bx: 8.5, by: -41.5, ffy: -6.3, fby: -7.3, toeF: 15, toeB: 19 };

export const keyframes = [
  { name: "Drop", t: 0, pose: DROP },
  { name: "Balance", t: 6 / FPS, pose: BALANCE },
  { name: "Reach", t: 12 / FPS, pose: REACH },
  { name: "Settle", t: 18 / FPS, pose: SETTLE },
];

const KEYS = [...keyframes.map((k) => [k.t, k.pose]), [D, DROP]];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The fall is the act itself: no effect art around him, the body in the air is everything.
export function draw() {}
