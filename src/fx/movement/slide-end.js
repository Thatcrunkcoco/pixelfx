import { CROUCH_POSE } from "./_poses.js";
import { SKID } from "./_slide.js";
import { kick } from "./_dust.js";

// Sliding to a low crouch: the way out of movement/slide-loop. He starts in the shared SKID pose, plants his
// near hand and drags his feet under him, gathers himself upright and settles into the held crouch (CROUCH_POSE)
// — the same pose movement/crouch-idle holds and movement/crouch-walk starts from, so the slide can flow on into
// crouch-idle, crouch-walk or movement/stand-up. One shot, 9 frames at 30 fps (0.3 s), on the same 80x56 canvas
// and pivot as movement/walk.

const FRAMES = 9;
const D = FRAMES / 30;
const PLANT = 2 / 30; // the frame the hand goes down and the trailing boot scuffs the floor

export const meta = {
  name: "Slide end",
  desc: "He plants a hand and drags his feet under him out of the skid, rising out of the low slide and settling into the ready crouch. Play after slide-loop.",
  tags: ["movement", "slide", "slide-end", "skid", "crouch", "ground", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The plant: sitting up out of the skid, near hand reaching down to the floor, leading boot pulling back under
// him, trailing boot starting to come forward, chest turning back towards the front.
const PLANT_POSE = { ...SKID, crouch: 14, lean: 4, turn: 1.5, fx: 9, fy: -8, bx: -7, by: -12, ffx: 10, ffy: -4, toeF: -10, fbx: -4, fby: -4, toeB: 15 };
// Gathered: feet nearly under the hips, knees deep, chest still low and turning square, hands coming in.
const GATHER = { ...SKID, crouch: 11, lean: 4, hipX: -0.5, turn: 0.9, fx: 5, fy: -9, bx: 3, by: -11, ffx: 3, ffy: -4, toeF: 0, fbx: 0, fby: -4, toeB: 0 };
// Rising: almost in the crouch, hands finding their braced places, weight settling back onto the feet.
const RISE = { ...SKID, crouch: 10, lean: 3, hipX: -0.8, turn: 0.72, fx: 2, fy: -10, bx: 6, by: -12, ffx: -1, ffy: -4, toeF: 0, fbx: 2, fby: -4, toeB: 0 };

// Five drawings, each held two frames: skid, plant, gather, rise, crouch. The spans are shorter than the rig's
// 12 fps limb step, so each key lands exactly on its frame; the last key holds CROUCH_POSE into the crouch set.
export const act = {
  poses: [
    [0, { ...SKID }],
    [PLANT, PLANT_POSE],
    [4 / 30, GATHER],
    [6 / 30, RISE],
    [8 / 30, { ...CROUCH_POSE }],
    [D, { ...CROUCH_POSE }], // holds the crouch into crouch-idle / crouch-walk / stand-up
  ],
};

// The effect's own art: the trailing boot scuffs up a small puff of dust as it stops and comes under him. Gone
// by 0.267 s, inside the 0.3 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: PLANT, x: -4, y: -1, n: 8, life: 0.2, back: 18 });
}
