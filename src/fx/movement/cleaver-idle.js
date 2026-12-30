import { poseAt } from "../../core/index.js";
import { perFramePoses } from "./_anim.js";
import {
  CLEAVER_BLADE, CLEAVER_HILT, CLEAVER_CHAIN, CLEAVER_STANCE, CLEAVER_ANGLES, CLEAVER_CHAIN_LOOPS,
  cleaverHandTargets, cleaverHands, cleaverPalette, cleaverChainPalette, cleaverPommel, slackChain, drawChain,
  drawCleaver,
} from "./_cleaver.js";

// Cleaver idle: breathing low in the open V guard. Five hand-keyed drawings — rest, rise, peak, fall and low —
// are resampled to one pose per 60 fps frame, so the stance breathes without the feet or boots moving. Frame 0 is
// CLEAVER_STANCE, the same hub pose as movement/cleaver-stance, so swapping between them never jumps a pixel. The
// chest leads the breath, the hands follow a beat later, the raised far blade rocks a touch with them, and the near
// chain loop lags behind the hand and settles. The far chain stays tucked behind the body.

const FPS = 60;
const FRAMES = 120;
const D = FRAMES / FPS;

export const meta = {
  name: "Cleaver idle",
  desc: "He breathes in the chained cleaver guard: chest opens, both cleavers lift, the near chain loop sways and settles, the far chain stays tucked. Frame 0 is Cleaver stance.",
  tags: ["movement", "stance", "idle", "breath", "cleaver", "dragon", "dual-wield", "chain", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/cleaver-stance and the rest of the movement set
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { blade: CLEAVER_BLADE, hilt: CLEAVER_HILT, chain: CLEAVER_CHAIN },
};

// ---- the drawings
// Whole-pixel hand targets: the chest leads the breath, the hands follow a beat later and the head last. Blade
// angles and chain lag ride on their own tracks alongside the pose keys, so the raised far cleaver can rock with
// the breath and the near loop can settle a beat after the hand.
const REST = { ...CLEAVER_STANCE };
const RISE = {
  ...REST, crouch: 3.5, lean: 3.6, neck: 0.3, hy: -0.3, sway: 0.02, roll: 0.006, turn: REST.turn - 0.004,
  ...cleaverHandTargets([-7.2, -14.6], [10.3, -14.6]),
};
const PEAK = {
  ...RISE, crouch: 3, lean: 3.2, hy: -0.6, neck: 0.5, sway: 0.04, roll: 0.012, turn: REST.turn - 0.008,
  ...cleaverHandTargets([-7.5, -14.2], [10.6, -14.2]),
};
const FALL = {
  ...REST, crouch: 4, lean: 3.6, neck: 0.2, hy: -0.3, sway: 0.025, roll: 0.008, turn: REST.turn - 0.006,
  ...cleaverHandTargets([-7.3, -14.6], [10.4, -14.6]),
};
const LOW = {
  ...REST, crouch: 4.6, lean: 4.4, neck: -0.25, hy: 0.4, sway: -0.02, roll: -0.006, turn: REST.turn + 0.005,
  ...cleaverHandTargets([-6.8, -15.5], [9.8, -15.4]),
};
const SETTLE = { ...REST };

// One breath over 2 s: rest, rise, peak, fall, low, then recover to rest for the last third of the loop.
const STEP = 1 / 12;
const DRAWINGS = [
  { name: "Rest", t: 0, pose: REST, aNear: CLEAVER_ANGLES.near, aFar: CLEAVER_ANGLES.far, sway: 0, drop: 0 },
  { name: "Rise", t: 2 * STEP, pose: RISE, aNear: -0.185, aFar: 0.76, sway: 0.4, drop: 0.25 },
  { name: "Peak", t: 5 * STEP, pose: PEAK, aNear: -0.17, aFar: 0.775, sway: 0.7, drop: 0.4 },
  { name: "Fall", t: 9 * STEP, pose: FALL, aNear: -0.19, aFar: 0.76, sway: 0.1, drop: 0.1 },
  { name: "Low", t: 12 * STEP, pose: LOW, aNear: -0.22, aFar: 0.72, sway: -0.5, drop: -0.15 },
  { name: "Settle", t: 17 * STEP, pose: SETTLE, aNear: CLEAVER_ANGLES.near, aFar: CLEAVER_ANGLES.far, sway: 0.25, drop: 0.1 },
];
export const keyframes = DRAWINGS.map(({ name, t, pose }) => ({ name, t, pose }));
const KEYS = [...DRAWINGS.map((d) => [d.t, d.pose]), [D, REST]];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// Scalar channels keyed on the same times, eased like the poses and closed at the loop seam.
const channel = (field) => [...DRAWINGS.map((d) => [d.t, d[field]]), [D, DRAWINGS[0][field]]];
const A_NEAR = channel("aNear"), A_FAR = channel("aFar"), SWAY = channel("sway"), DROP = channel("drop");
function keyAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t >= t1 - 1e-9) continue;
    const u = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
    return a + (b - a) * u * u * (3 - 2 * u);
  }
  return keys[keys.length - 1][1];
}

const pal = (o) => cleaverPalette(o.blade ?? CLEAVER_BLADE, o.hilt ?? CLEAVER_HILT);
const chainPal = (o) => cleaverChainPalette(o.chain ?? CLEAVER_CHAIN);

function armsAt(t) {
  return {
    hands: cleaverHands(poseAt(act.poses, t)),
    aNear: keyAt(A_NEAR, t),
    aFar: keyAt(A_FAR, t),
    sway: keyAt(SWAY, t),
    drop: keyAt(DROP, t),
  };
}

// The idle is the act itself; only the two chained cleavers are painted here, around the hands of the current pose.
export function drawBack(p, t, o) {
  const a = armsAt(t), far = a.hands.far;
  const loop = { ...CLEAVER_CHAIN_LOOPS.far, drop: CLEAVER_CHAIN_LOOPS.far.drop + 0.5 * a.drop, sway: 0.35 * a.sway };
  drawChain(p, slackChain(cleaverPommel(far, a.aFar), loop), chainPal(o));
  drawCleaver(p, far[0], far[1], a.aFar, pal(o));
}

export function draw(p, t, o) {
  const a = armsAt(t), near = a.hands.near;
  const loop = { ...CLEAVER_CHAIN_LOOPS.near, drop: CLEAVER_CHAIN_LOOPS.near.drop + a.drop, sway: a.sway };
  drawChain(p, slackChain(cleaverPommel(near, a.aNear), loop), chainPal(o));
  drawCleaver(p, near[0], near[1], a.aNear, pal(o));
}
