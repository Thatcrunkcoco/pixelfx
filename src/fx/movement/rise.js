import { RISE_POSE } from "./_air.js";
import { perFramePoses } from "./_anim.js";

// Rising: the airborne loop for going up, between movement/jump and movement/fall. He holds the RISE_POSE
// silhouette — chest up, both legs tucked under, arms split — and floats through a small flutter as the air rushes
// past him. He rises on the spot: an engine drives the vertical motion itself (there is no baked y travel), and
// the loop plays for as long as he is still going up. One 24-frame loop at 60 fps (0.4 s), on the same 80x56 canvas
// and pivot as movement/walk. Frame 0 is RISE_POSE, so it meets jump's last frame exactly, and frame 24 closes back
// onto it.

const FPS = 60;
const FRAMES = 24;
const D = FRAMES / FPS;

export const meta = {
  name: "Rise",
  desc: "Airborne and rising: chest lifted, near knee high, legs tucked under, arms split for balance, floating through a small flutter. A loop for the upward part of a jump.",
  tags: ["movement", "rise", "jump", "airborne", "air", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
};

// ---- the loop
// Four approved keyframes, resampled to one pose per 60 fps frame with eased in-betweens. Tuck is the RISE_POSE
// handoff; Float sinks a little through the tucked legs; Reach lifts the chest and opens the arms and knees a touch;
// Settle eases back toward the tuck. `clean` adds a cyclic three-frame despike; frame 0 keeps the exact RISE_POSE
// handoff (`cleanKeep`).
const TUCK = { ...RISE_POSE };
const FLOAT = { ...RISE_POSE, crouch: 0.6, lean: 2.5, hipX: 0.3, hy: -1.2, fx: 5, fy: -33, bx: 10, by: -28, ffx: 1, ffy: -13, toeF: 42, fbx: 2, fby: -9, toeB: 48 };
const REACH = { ...RISE_POSE, crouch: -0.5, lean: 2, hipX: 0.3, hy: -1.8, fx: 4, fy: -35, bx: 12, by: -30, ffx: 3, ffy: -12, toeF: 35, fbx: 0, fby: -8, toeB: 50 };
const SETTLE = { ...RISE_POSE, crouch: 0.8, lean: 3.5, hy: -1.0, fx: 7, fy: -31, bx: 10, by: -26, ffx: 2, ffy: -15, toeF: 38, fbx: 1, fby: -11, toeB: 42 };

export const keyframes = [
  { name: "Tuck", t: 0, pose: TUCK },
  { name: "Float", t: 6 / FPS, pose: FLOAT },
  { name: "Reach", t: 12 / FPS, pose: REACH },
  { name: "Settle", t: 18 / FPS, pose: SETTLE },
];

const KEYS = [...keyframes.map((k) => [k.t, k.pose]), [D, TUCK]];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The rise is the act itself: no effect art around him, the body in the air is everything.
export function draw() {}
