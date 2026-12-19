import { STAND_POSE } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { FALL_POSE } from "./_air.js";
import { kick } from "./_dust.js";

// Touching down softly: the way out of movement/fall into idle. He starts in the airborne FALL_POSE, plants both
// boots on landing, lets his knees take the weight with his arms braced in front, then rises and settles upright in
// STAND_POSE. One shot, 18 frames at 60 fps (0.3 s), on the same 80x56 canvas and pivot as movement/walk. Frame 0 is
// FALL_POSE exactly (so it follows movement/fall without a jump) and the last key is STAND_POSE exactly (so it flows
// into movement/idle).

const FPS = 60;
const FRAMES = 18;
const D = FRAMES / FPS;
const CONTACT = 4 / FPS; // the frame the boots land and the dust kicks up
const ABSORB = 9 / FPS; // deepest squash
const SETTLE = 13 / FPS; // rising back up
const STAND = 17 / FPS; // upright, holding into idle

export const meta = {
  name: "Land",
  desc: "He comes down out of the air, plants both boots and lets his knees take the weight with his arms braced in front, then rises and settles upright with a little dust off his boots.",
  tags: ["movement", "land", "landing", "jump", "airborne", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The named keyframes stored with the asset: fall, contact, absorb, settle, stand.
const PLANT = { ...STAND_POSE, crouch: 4, lean: 4, hipX: -0.5, hy: 0.4, fx: 6, fy: -21, bx: 12, by: -23, ffx: -2, ffy: -4, toeF: 0, fbx: 3, fby: -4, toeB: 0 };
const DEEP = { ...STAND_POSE, crouch: 9, lean: 7, hipX: -1.2, hy: 0.7, fx: 8, fy: -16, bx: 14, by: -18, ffx: -2, ffy: -4, fbx: 3, fby: -4 };
const RISE = { ...STAND_POSE, crouch: 3.5, lean: 2, hipX: -0.3, hy: 0.2, fx: 3, fy: -15.5, bx: 9, by: -17, ffx: -2, ffy: -4, fbx: 3, fby: -4 };

export const keyframes = [
  { name: "Fall", t: 0, pose: { ...FALL_POSE } },
  { name: "Contact", t: CONTACT, pose: PLANT },
  { name: "Absorb", t: ABSORB, pose: DEEP },
  { name: "Settle", t: SETTLE, pose: RISE },
  { name: "Stand", t: STAND, pose: { ...STAND_POSE } },
];

// Per-frame keys at 60 fps: the contact arrives fast and settles; absorb and settle ease; `clean` despikes one-frame
// pixel flicker while keeping the FALL_POSE start and STAND_POSE end exact.
const KEYS = [
  [keyframes[0].t, keyframes[0].pose],
  [keyframes[1].t, keyframes[1].pose, "out"],
  [keyframes[2].t, keyframes[2].pose],
  [keyframes[3].t, keyframes[3].pose],
  [keyframes[4].t, keyframes[4].pose, "out"],
  [D, { ...STAND_POSE }], // holds standing into movement/idle
];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 || i === FRAMES || t >= STAND - 1e-9 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: a small puff of dust off each boot as it lands. Both hosts finish by 0.217 s, inside the
// 0.3 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: CONTACT, x: -3, y: -1, n: 5, life: 0.15, back: 18 }); // near boot
  kick(p, t, o, { t: CONTACT, x: 4, y: -1, n: 5, life: 0.15, back: 18 }); // far boot
}
