import { STAND_POSE } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { RISE_POSE } from "./_air.js";
import { kick } from "./_dust.js";

// Standing to airborne: the jump takeoff. He starts upright in STAND_POSE, drops into a deep coil with his arms
// swept back, drives up through a full-body extension with his heels lifting, throws his arms high as he leaves the
// floor on pointed toes, and rises into the RISE_POSE silhouette that movement/rise loops. One shot, 22 frames at
// 60 fps (0.367 s), on the same 80x56 canvas and pivot as movement/walk. He leaves the ground on the spot: the
// engine applies the vertical motion, so there is no baked y travel; the last pose is RISE_POSE exactly.

const FPS = 60;
const FRAMES = 22;
const D = FRAMES / FPS;
const COIL = 6 / FPS; // deepest anticipation
const DRIVE = 11 / FPS; // the push has started
const TOEOFF = 15 / FPS; // boots leave the floor, dust kicks up
const AIR = 20 / FPS; // airborne handoff pose, held into movement/rise

export const meta = {
  name: "Jump",
  desc: "He coils deep, drives up through pointed toes with his arms thrown high and rises into the airborne pose, dust kicking off his boots. Play rise next.",
  tags: ["movement", "jump", "takeoff", "launch", "airborne", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The coil: hips drop and shift back, chest pitches forward over the knees, arms sweep back and down, head stays up.
// `sway` and the toes are named so every field interpolates from the standing pose instead of popping at the key.
const COIL_POSE = { ...STAND_POSE, crouch: 10.5, lean: 7.5, hipX: -2.5, hy: -2, sway: 0, fx: -10, fy: -9, bx: 2, by: -8, ffx: -2, ffy: -4, toeF: 0, fbx: 3, fby: -4, toeB: 0 };
// The drive: hips rising, knees opening, heels lifting onto the toes, arms whipping forward and up.
const DRIVE_POSE = { ...STAND_POSE, crouch: 2, lean: 3.5, hipX: 0.5, hy: -1.6, sway: 0, fx: 4, fy: -25, bx: 9, by: -28, ffx: -2, ffy: -5, toeF: 45, fbx: 3, fby: -5, toeB: 45 };
// Toe-off: full stretch leaving the floor, pointed toes just clear the ground, body long, arms thrown high.
const TOEOFF_POSE = { ...STAND_POSE, crouch: -1, lean: 0.5, hipX: 0.2, hy: -1.6, sway: 0, fx: -1, fy: -37, bx: 9, by: -39, ffx: -4, ffy: -6, toeF: 50, fbx: 5, fby: -8, toeB: 46 };

// The approved keyframes, stored in the project for future reference and for the gallery scrubber. These are the
// exact poses and times that build the act below.
export const keyframes = [
  { name: "Ready", t: 0, pose: { ...STAND_POSE } },
  { name: "Coil", t: COIL, pose: COIL_POSE },
  { name: "Drive", t: DRIVE, pose: DRIVE_POSE },
  { name: "Toe-off", t: TOEOFF, pose: TOEOFF_POSE },
  { name: "Airborne", t: AIR, pose: { ...RISE_POSE } },
];

// Per-frame keys at 60 fps: the five approved key poses stay exact on their frames and the in-betweens ease between
// them. The coil arrives fast and settles; the drive accelerates out of it; toe-off snaps into full extension; the
// airborne handoff eases into RISE_POSE. `clean` despikes one-frame pixel flicker while keeping both boundary poses
// (STAND_POSE and RISE_POSE) pixel-exact.
const KEYS = [
  [keyframes[0].t, keyframes[0].pose],
  [keyframes[1].t, keyframes[1].pose, "out"],
  [keyframes[2].t, keyframes[2].pose, "in"],
  [keyframes[3].t, keyframes[3].pose, "out"],
  [keyframes[4].t, keyframes[4].pose],
  [D, { ...RISE_POSE }], // holds the airborne pose into movement/rise
];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 || i === FRAMES ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: dust kicks off both boots as he pushes off. Both hosts finish by 0.35 s, inside the 0.367 s
// one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: TOEOFF, x: -3, y: -1, n: 8, life: 0.1, back: 20 }); // near boot
  kick(p, t, o, { t: TOEOFF, x: 4, y: -1, n: 7, life: 0.1, back: 20 }); // far boot
}
