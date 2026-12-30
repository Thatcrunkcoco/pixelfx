import {
  CLEAVER_BLADE, CLEAVER_HILT, CLEAVER_STANCE, CLEAVER_ANGLES, CLEAVER_HANDS,
  cleaverPalette, drawCleaver,
} from "./_cleaver.js";

// The neutral stance of the dual-wield cleaver set: a held keyframe, not a breathing loop yet. Frame 0 is
// CLEAVER_STANCE, so every future cleaver clip can start and end on this exact pose. The far cleaver is painted
// behind the body and the near one in front, which is the depth order the 60 degree stance gives the two hands.

const D = 1; // 60 held frames at 60 fps

export const meta = {
  name: "Cleaver stance",
  desc: "Dual-wield neutral stance: feet planted wide, knees loose, torso at a three-quarter angle, both dragon cleavers held forward across the waist. Base keyframe for the cleaver set.",
  tags: ["movement", "stance", "neutral", "cleaver", "dragon", "dual-wield", "character", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as the rest of the movement set
  duration: D,
  loop: true,
  fps: 60,
  bg: "ground",
  actor: 2,
  options: { blade: CLEAVER_BLADE, hilt: CLEAVER_HILT },
};

export const keyframes = [{ name: "Neutral", t: 0, pose: CLEAVER_STANCE }];
export const act = { poses: [[0, CLEAVER_STANCE], [D, CLEAVER_STANCE]] };

const pal = (o) => cleaverPalette(o.blade ?? CLEAVER_BLADE, o.hilt ?? CLEAVER_HILT);

// The stance is the act itself; only the two cleavers are painted here, around the posed hands.
export function drawBack(p, t, o) {
  drawCleaver(p, CLEAVER_HANDS.far[0], CLEAVER_HANDS.far[1], CLEAVER_ANGLES.far, pal(o));
}

export function draw(p, t, o) {
  drawCleaver(p, CLEAVER_HANDS.near[0], CLEAVER_HANDS.near[1], CLEAVER_ANGLES.near, pal(o));
}
