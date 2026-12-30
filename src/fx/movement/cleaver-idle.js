import { poseAt } from "../../core/index.js";
import { perFramePoses } from "./_anim.js";
import {
  CLEAVER_BLADE, CLEAVER_HILT, CLEAVER_STANCE, CLEAVER_ANGLES,
  cleaverHandTargets, cleaverHands, cleaverPalette, drawCleaver,
} from "./_cleaver.js";

// Cleaver idle: breathing low in the wide dual-wield stance. Five hand-keyed drawings — rest, rise, peak, fall
// and low — are resampled to one pose per 60 fps frame, so the stance breathes without the feet or boots moving.
// Frame 0 is CLEAVER_STANCE, the same hub pose as movement/cleaver-stance, so swapping between them never jumps
// a pixel. The cleavers stay at their fixed screen angles and ride up and down with the hands.

const FPS = 60;
const FRAMES = 120;
const D = FRAMES / FPS;

export const meta = {
  name: "Cleaver idle",
  desc: "He breathes in the wide cleaver stance: chest opens, both cleavers lift and spread a pixel, then settle back to the neutral pose. Frame 0 is Cleaver stance.",
  tags: ["movement", "stance", "idle", "breath", "cleaver", "dragon", "dual-wield", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/cleaver-stance and the rest of the movement set
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { blade: CLEAVER_BLADE, hilt: CLEAVER_HILT },
};

// ---- the drawings
// Whole-pixel hand targets: the chest leads the breath, the hands follow a beat later and the head last.
const REST = { ...CLEAVER_STANCE };
const RISE = {
  ...REST, crouch: 3, lean: 3.5, neck: 0.3, hy: -0.3, sway: 0.02, roll: 0.006, turn: REST.turn - 0.004,
  ...cleaverHandTargets([-4, -11], [13, -11]),
};
const PEAK = {
  ...RISE, lean: 3, hy: -0.6, neck: 0.5, sway: 0.04, roll: 0.012, turn: REST.turn - 0.008,
  ...cleaverHandTargets([-5, -11], [14, -11]),
};
const FALL = {
  ...REST, crouch: 4, lean: 3.6, neck: 0.2, hy: -0.3, sway: 0.025, roll: 0.008, turn: REST.turn - 0.006,
  ...cleaverHandTargets([-5, -12], [14, -12]),
};
const LOW = {
  ...REST, crouch: 5, lean: 4.5, neck: -0.3, hy: 0.5, sway: -0.02, roll: -0.006, turn: REST.turn + 0.005,
  ...cleaverHandTargets([-4, -13], [13, -13]),
};

// One breath over 2 s: rest, rise, peak, fall, low, then recover to rest for the last third of the loop.
const STEP = 1 / 12;
export const keyframes = [
  { name: "Rest", t: 0, pose: REST },
  { name: "Rise", t: 2 * STEP, pose: RISE },
  { name: "Peak", t: 5 * STEP, pose: PEAK },
  { name: "Fall", t: 9 * STEP, pose: FALL },
  { name: "Low", t: 12 * STEP, pose: LOW },
  { name: "Settle", t: 17 * STEP, pose: REST },
];
const KEYS = [...keyframes.map((k) => [k.t, k.pose]), [D, REST]];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

const pal = (o) => cleaverPalette(o.blade ?? CLEAVER_BLADE, o.hilt ?? CLEAVER_HILT);
const handsAt = (t) => cleaverHands(poseAt(act.poses, t));

// The idle is the act itself; only the two cleavers are painted here, around the hands of the current pose.
export function drawBack(p, t, o) {
  const h = handsAt(t);
  drawCleaver(p, h.far[0], h.far[1], CLEAVER_ANGLES.far, pal(o));
}

export function draw(p, t, o) {
  const h = handsAt(t);
  drawCleaver(p, h.near[0], h.near[1], CLEAVER_ANGLES.near, pal(o));
}
