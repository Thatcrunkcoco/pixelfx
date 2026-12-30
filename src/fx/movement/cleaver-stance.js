import {
  CLEAVER_BLADE, CLEAVER_HILT, CLEAVER_CHAIN, CLEAVER_STANCE, CLEAVER_ANGLES, CLEAVER_HANDS,
  CLEAVER_CHAIN_LOOPS, cleaverPalette, cleaverChainPalette, cleaverPommel, slackChain, drawChain, drawCleaver,
} from "./_cleaver.js";

// The neutral stance of the dual-wield cleaver set: a held keyframe, not a breathing loop yet. Frame 0 is
// CLEAVER_STANCE, so every future cleaver clip can start and end on this exact pose. The cleavers form an open V:
// the near cleaver lies low across the front thigh with its chain loop hanging from the pommel, while the far
// cleaver is raised diagonally at the right hip and its chain is tucked behind the body. The far cleaver and its
// chain are painted behind the body, the near chain and cleaver in front.

const D = 1; // 60 held frames at 60 fps

export const meta = {
  name: "Cleaver stance",
  desc: "Neutral chained-cleaver guard: feet planted wide, near cleaver low across the thigh with its chain loop hanging, far cleaver raised at the hip. Base keyframe for the cleaver set.",
  tags: ["movement", "stance", "neutral", "cleaver", "dragon", "dual-wield", "chain", "character", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as the rest of the movement set
  duration: D,
  loop: true,
  fps: 60,
  bg: "ground",
  actor: 2,
  options: { blade: CLEAVER_BLADE, hilt: CLEAVER_HILT, chain: CLEAVER_CHAIN },
};

export const keyframes = [{ name: "Neutral", t: 0, pose: CLEAVER_STANCE }];
export const act = { poses: [[0, CLEAVER_STANCE], [D, CLEAVER_STANCE]] };

const pal = (o) => cleaverPalette(o.blade ?? CLEAVER_BLADE, o.hilt ?? CLEAVER_HILT);
const chainPal = (o) => cleaverChainPalette(o.chain ?? CLEAVER_CHAIN);

// The stance is the act itself; only the two chained cleavers are painted here, around the posed hands.
export function drawBack(p, t, o) {
  const far = CLEAVER_HANDS.far;
  drawChain(p, slackChain(cleaverPommel(far, CLEAVER_ANGLES.far), CLEAVER_CHAIN_LOOPS.far), chainPal(o));
  drawCleaver(p, far[0], far[1], CLEAVER_ANGLES.far, pal(o));
}

export function draw(p, t, o) {
  const near = CLEAVER_HANDS.near;
  drawChain(p, slackChain(cleaverPommel(near, CLEAVER_ANGLES.near), CLEAVER_CHAIN_LOOPS.near), chainPal(o));
  drawCleaver(p, near[0], near[1], CLEAVER_ANGLES.near, pal(o));
}
