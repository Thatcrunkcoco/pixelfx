import { poseAt } from "../../core/index.js";
import {
  CLEAVER_BLADE, CLEAVER_HILT, CLEAVER_CHAIN, CLEAVER_STANCE, CLEAVER_ANGLES, CLEAVER_CHAIN_LOOPS,
  cleaverHandTargets, cleaverHands, cleaverPalette, cleaverChainPalette, cleaverPommel, slackChain, drawChain,
  drawCleaver,
} from "./_cleaver.js";

// Cleaver idle: breathing in the open V guard. The breath is a short sequence of held whole-pixel drawings — not a
// 60 fps sub-pixel interpolation — because the rig rounds every joint and the cleaver/chain renderer rasterizes
// whole pixels: slow sub-pixel drift makes blade edges crawl and then pops a whole cleaver a pixel at a time. Here
// each drawing is held for several frames, the chest leads and the hands follow, the blade angles stay fixed (the
// cleavers ride up and down with the hands instead of re-rasterizing every frame), and the near chain loop moves
// through a few discrete lag/settle shapes. Frame 0 is CLEAVER_STANCE, the same hub pose as movement/cleaver-stance,
// so swapping between them never jumps a pixel. The far chain stays tucked behind the body.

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
// Whole-pixel hand targets: the chest leads the breath, the hands follow a drawing later, and the chain loop lags
// behind the hand before settling. The cleaver angles never change in the idle, so the blades are the same crisp
// drawings throughout — only their hand positions move.
const REST = { ...CLEAVER_STANCE };
const H_UP = cleaverHandTargets([-7, -16], [10, -16]); // both hands lift 1 px
const H_PEAK = cleaverHandTargets([-8, -16], [11, -16]); // lifted and opened 1 px
const H_LOW = cleaverHandTargets([-7, -14], [10, -14]); // both hands drop 1 px

const P_REST = REST;
const P_INHALE_1 = { ...REST, crouch: 3.5, lean: 3.6, neck: 0.2, hy: -0.2, sway: 0.02, roll: 0.006, turn: REST.turn - 0.004 };
const P_INHALE_2 = { ...REST, crouch: 3.2, lean: 3.3, neck: 0.3, hy: -0.35, sway: 0.03, roll: 0.009, turn: REST.turn - 0.006, ...H_UP };
const P_PEAK = { ...REST, crouch: 3, lean: 3.2, neck: 0.4, hy: -0.5, sway: 0.04, roll: 0.012, turn: REST.turn - 0.008, ...H_PEAK };
const P_EXHALE_1 = { ...P_INHALE_1, ...H_PEAK }; // chest drops first, hands still at the top
const P_EXHALE_2 = { ...REST, ...H_UP }; // chest back at rest, hands draw in
const P_EXHALE_3 = { ...REST }; // chest at rest, hands down at rest
const P_EXHALE_4 = { ...REST, crouch: 4.5, lean: 4.3, neck: -0.15, hy: 0.25, sway: -0.02, roll: -0.006, turn: REST.turn + 0.005, ...H_LOW };
const P_LOW = { ...REST, crouch: 5, lean: 4.5, neck: -0.3, hy: 0.5, sway: -0.04, roll: -0.012, turn: REST.turn + 0.01, ...H_LOW };
const P_RECOVER_1 = P_EXHALE_4; // chest starts back up, hands still low
const P_RECOVER_2 = { ...REST, ...H_LOW }; // chest at rest, hands still low

// Near chain loop states: drop +1 lets the bottom hang low while the hand rises; drop -2 keeps it high while the
// hand drops; sway swings the bottom sideways. Each is held as its own drawing, so links never re-phase per frame.
const CHAIN = {
  rest: { drop: 0, sway: 0 },
  lagUp: { drop: 1, sway: 0.6 },
  swingRight: { drop: 0, sway: 1 },
  peakLag: { drop: 0, sway: 0.8 },
  peak: { drop: 0, sway: 0.2 },
  high: { drop: 0, sway: 0 },
  lagIn: { drop: 0, sway: -0.8 },
  lagDown: { drop: -1, sway: -0.8 },
  lagHigh: { drop: -2, sway: -0.8 },
  lowLag: { drop: -0.5, sway: -1 },
  low: { drop: 0, sway: -0.3 },
  lowRest: { drop: 0, sway: 0 },
  liftLag: { drop: 1, sway: 0.4 },
  swingBack: { drop: 0, sway: 0.8 },
  settleLeft: { drop: 0, sway: -0.4 },
};

// One 2 s breath, held on deliberate drawings: rest, inhale with the chest leading, a long top hold while the
// chain settles, exhale with the hands trailing a pixel at a time, a long low hold, then recovery and a short rest
// across the seam.
const PLAN = [
  { from: 0, to: 4, name: "Rest", pose: P_REST, chain: CHAIN.rest },
  { from: 4, to: 10, pose: P_INHALE_1, chain: CHAIN.rest },
  { from: 10, to: 16, name: "Rise", pose: P_INHALE_2, chain: CHAIN.lagUp },
  { from: 16, to: 22, pose: P_PEAK, chain: CHAIN.swingRight },
  { from: 22, to: 28, pose: P_PEAK, chain: CHAIN.peakLag },
  { from: 28, to: 40, name: "Peak", pose: P_PEAK, chain: CHAIN.peak },
  { from: 40, to: 46, pose: P_EXHALE_1, chain: CHAIN.high },
  { from: 46, to: 51, name: "Fall", pose: P_EXHALE_2, chain: CHAIN.lagIn },
  { from: 51, to: 56, pose: P_EXHALE_3, chain: CHAIN.lagDown },
  { from: 56, to: 61, pose: P_EXHALE_4, chain: CHAIN.lagHigh },
  { from: 61, to: 67, pose: P_LOW, chain: CHAIN.lowLag },
  { from: 67, to: 79, name: "Low", pose: P_LOW, chain: CHAIN.low },
  { from: 79, to: 85, pose: P_RECOVER_1, chain: CHAIN.lowRest },
  { from: 85, to: 91, pose: P_RECOVER_2, chain: CHAIN.lowRest },
  { from: 91, to: 97, pose: P_REST, chain: CHAIN.liftLag },
  { from: 97, to: 104, name: "Settle", pose: P_REST, chain: CHAIN.swingBack },
  { from: 104, to: 111, pose: P_REST, chain: CHAIN.settleLeft },
  { from: 111, to: 120, pose: P_REST, chain: CHAIN.rest },
];

export const keyframes = PLAN.filter((d) => d.name).map((d) => ({ name: d.name, t: d.from / FPS, pose: d.pose }));

// One "snap" key per drawing, at the frame each drawing starts: poseAt holds the earlier pose until the next key,
// so every drawing is held whole for its full duration and the body, cleavers and chain change on the same frame.
export const act = {
  poses: [...PLAN.map((d, i) => [d.from / FPS, d.pose, ...(i ? ["snap"] : [])]), [D, P_REST, "snap"]],
};

const FRAME_DRAWING = new Array(FRAMES);
for (const d of PLAN) for (let f = d.from; f < d.to; f++) FRAME_DRAWING[f] = d;

const pal = (o) => cleaverPalette(o.blade ?? CLEAVER_BLADE, o.hilt ?? CLEAVER_HILT);
const chainPal = (o) => cleaverChainPalette(o.chain ?? CLEAVER_CHAIN);

// The drawing shown at time t: poseAt gives the held pose the act body uses, and FRAME_DRAWING gives the chain
// state of the same drawing, so body, cleavers and chain always change on the same frame.
function armsAt(t) {
  const f = Math.min(FRAMES - 1, Math.max(0, Math.floor((t + 1e-9) * FPS)));
  return { hands: cleaverHands(poseAt(act.poses, t)), chain: FRAME_DRAWING[f].chain };
}

// The idle is the act itself; only the two chained cleavers are painted here, around the hands of the current pose.
export function drawBack(p, t, o) {
  const a = armsAt(t), far = a.hands.far;
  const loop = { ...CLEAVER_CHAIN_LOOPS.far, drop: CLEAVER_CHAIN_LOOPS.far.drop + 0.5 * a.chain.drop, sway: 0.35 * a.chain.sway };
  drawChain(p, slackChain(cleaverPommel(far, CLEAVER_ANGLES.far), loop), chainPal(o));
  drawCleaver(p, far[0], far[1], CLEAVER_ANGLES.far, pal(o));
}

export function draw(p, t, o) {
  const a = armsAt(t), near = a.hands.near;
  const loop = { ...CLEAVER_CHAIN_LOOPS.near, drop: CLEAVER_CHAIN_LOOPS.near.drop + a.chain.drop, sway: a.chain.sway };
  drawChain(p, slackChain(cleaverPommel(near, CLEAVER_ANGLES.near), loop), chainPal(o));
  drawCleaver(p, near[0], near[1], CLEAVER_ANGLES.near, pal(o));
}
