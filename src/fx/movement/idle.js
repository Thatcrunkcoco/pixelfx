import { STAND_POSE, TURN } from "./_poses.js";
import { perFramePoses } from "./_anim.js";

// Idle: standing easy and breathing. The hub pose of the movement set — frame 0 is STAND_POSE, the same pose
// movement/crouch starts from and movement/stand-up ends on — so an engine can swap between idle and the crouch
// pair in place without a pixel jumping. One 2 s loop, 60 fps, on the same 80x56 canvas and pivot as movement/walk.

const FPS = 60;
const FRAMES = 120;
const D = FRAMES / FPS;

export const meta = {
  name: "Idle",
  desc: "He stands easy and breathes: chest and hands lift a pixel, shoulders open, then he settles a pixel below rest and comes back. The standing hub of the movement set.",
  tags: ["movement", "idle", "breath", "locomotion", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: FPS,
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
const DEG = Math.PI / 180;
// The chest leads the breath, the shoulders follow a beat later and the head counter-rolls last, so the five drawings
// overlap instead of every channel rising and falling together.
const REST = { ...STAND_POSE, sway: 0, roll: 0, hx: 0 };
const RISE = { ...REST, crouch: -1, fy: -16, by: -16, sway: 0.02, roll: 0.006, turn: TURN - 0.25 * DEG, hx: -0.01 };
const PEAK = { ...RISE, lean: -1, hy: -1, fx: -4, bx: 6, sway: 0.04, roll: 0.012, turn: TURN - 0.6 * DEG, hx: -0.03 };
const FALL = { ...REST, fx: -4, bx: 6, sway: 0.025, roll: 0.008, turn: TURN - 0.4 * DEG, hx: -0.02 };
const LOW = { ...REST, crouch: 1, lean: 1, hy: 1, fy: -14, by: -14, fx: -2, bx: 4, sway: -0.015, roll: -0.005, turn: TURN + 0.35 * DEG, hx: 0.02 };

// One breath over 2 s: the five drawings above stay as the anchor poses on their old 12 fps grid slots, and are
// smoothly resampled to one pose per 60 fps frame with eased in-betweens. He rests, breathes in (RISE, PEAK), holds
// the top, lets it out (FALL, LOW), holds the bottom, and recovers to rest for the last third of the loop. The
// `clean` flag adds a cyclic three-frame despike across the loop so the 60 fps outline does not flicker.
const STEP = 1 / 12;
export const keyframes = [
  { name: "Rest", t: 0, pose: REST },
  { name: "Rise", t: 2 * STEP, pose: RISE },
  { name: "Peak", t: 5 * STEP, pose: PEAK },
  { name: "Fall", t: 9 * STEP, pose: FALL },
  { name: "Low", t: 12 * STEP, pose: LOW },
  { name: "Settle", t: 17 * STEP, pose: REST },
];
const KEYS = [...keyframes.map((k) => [k.t, k.pose]), [D, { ...REST }]];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The idle is the act itself: there is no separate effect art around him, so the frame is empty and the body is
// everything. createAct draws the character from act.poses; an engine can read the poses or actTiming directly.
export function draw() {}
