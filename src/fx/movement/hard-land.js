import { CROUCH_POSE } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { FALL_POSE } from "./_air.js";
import { kick } from "./_dust.js";

// Landing hard: the heavy way out of movement/fall, down into the held crouch. He starts in the airborne
// FALL_POSE, slams into a three-point superhero landing — front foot planted wide, back knee dropping to the floor,
// near hand bracing on the ground and the free arm bent up behind the head — then pushes up and gathers into
// CROUCH_POSE — the same pose movement/crouch-idle holds, movement/crouch-walk starts from and movement/stand-up
// rises out of, so a heavy landing flows straight into the crouch set. One shot, 24 frames at 60 fps (0.4 s), on the
// same 80x56 canvas and pivot as movement/walk.

const FPS = 60;
const FRAMES = 24;
const D = FRAMES / FPS;
const IMPACT = 5 / FPS; // the frame the boots hit and the big puff of dust goes up
const ABSORB = 10 / FPS; // deepest compression in the three-point stance
const RECOIL = 16 / FPS; // pushes off the planted hand and front foot
const CROUCH = 22 / FPS; // settled into the ready crouch, holding into the crouch set

export const meta = {
  name: "Hard land",
  desc: "He slams down out of the air into a three-point superhero landing — one knee and a hand on the floor — with a heavy dust puff off his boots, then pushes up into the ready crouch.",
  tags: ["movement", "land", "hard-land", "landing", "crouch", "airborne", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The named keyframes stored with the asset: fall, impact, absorb, recoil, crouch.
const HIT = { ...CROUCH_POSE, crouch: 11, lean: 8, hipX: -1, hy: -0.5, fx: 8, fy: -3, bx: 2, by: -29, ffx: 6, ffy: -4, fbx: -6, fby: -4 };
const DEEP = { ...CROUCH_POSE, crouch: 12, lean: 9.5, hipX: -1.2, hy: -0.3, fx: 8, fy: -2, bx: 1, by: -28, ffx: 6, ffy: -4, fbx: -6, fby: -4 };
const REBOUND = { ...CROUCH_POSE, crouch: 10.5, lean: 6, hipX: -1, hy: -0.2, fx: 6, fy: -6, bx: 8, by: -18, ffx: 4, ffy: -4, fbx: -3, fby: -4 };

export const keyframes = [
  { name: "Fall", t: 0, pose: { ...FALL_POSE } },
  { name: "Impact", t: IMPACT, pose: HIT },
  { name: "Absorb", t: ABSORB, pose: DEEP },
  { name: "Recoil", t: RECOIL, pose: REBOUND },
  { name: "Crouch", t: CROUCH, pose: { ...CROUCH_POSE } },
];

// Per-frame keys at 60 fps: the impact arrives fast and settles into the deep three-point stance, then the recovery
// pushes up and settles into CROUCH_POSE. `clean` despikes one-frame pixel flicker while keeping the FALL_POSE start
// and CROUCH_POSE end exact.
const KEYS = [
  [keyframes[0].t, keyframes[0].pose],
  [keyframes[1].t, keyframes[1].pose, "out"],
  [keyframes[2].t, keyframes[2].pose],
  [keyframes[3].t, keyframes[3].pose, "out"],
  [keyframes[4].t, keyframes[4].pose, "out"],
  [D, { ...CROUCH_POSE }], // holds the crouch into the crouch set
];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 || i === FRAMES || t >= CROUCH - 1e-9 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: a heavy puff of dust off both boots at the impact. Both hosts finish by 0.323 s, inside the
// 0.4 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: IMPACT, x: 6, y: -1, n: 8, life: 0.24, back: 24, dir: 1 }); // front boot, dust thrown forward
  kick(p, t, o, { t: IMPACT, x: -6, y: -1, n: 8, life: 0.24, back: 24 }); // kneeling boot, dust thrown back
}
