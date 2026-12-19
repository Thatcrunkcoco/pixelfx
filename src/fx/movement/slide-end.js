import { CROUCH_POSE } from "./_poses.js";
import { SKID } from "./_slide.js";
import { kick } from "./_dust.js";

// Knee-sliding to a low crouch: the way out of movement/slide-loop. He starts in the shared SKID pose, rocks up
// off his knees, plants his near hand and drags his feet under him, gathers himself upright and settles into the
// held crouch (CROUCH_POSE) — the same pose movement/crouch-idle holds and movement/crouch-walk starts from, so
// the slide can flow on into crouch-idle, crouch-walk or movement/stand-up. One shot, 9 frames at 30 fps (0.3 s),
// on the same 80x56 canvas and pivot as movement/walk.

const FRAMES = 9;
const D = FRAMES / 30;
const PLANT = 2 / 30; // the frame the hand goes down and the shins scuff the floor

export const meta = {
  name: "Slide end",
  desc: "He rocks up off his knees, plants a hand and drags his feet under him out of the knee slide, settling into the ready crouch. Play after slide-loop.",
  tags: ["movement", "slide", "slide-end", "knee-slide", "skid", "crouch", "ground", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The plant: sitting up out of the knee slide, near hand reaching down to the floor in front, far arm coming down
// for balance, chest rocking forward, knees still down with the boots trailing.
const PLANT_POSE = {
  ...SKID,
  crouch: 11.5,
  lean: 6,
  turn: 0.75,
  hy: 0,
  fx: 10, fy: -4, // near hand planted on the floor ahead
  bx: -4, by: -18, // far arm swung back and down for balance
  ffx: -4, fbx: 0, // knees still down, feet swinging forward under him
};
// Gathered: feet swung under the hips, boots turned forward again, knees deep, chest still low, hands coming in.
const GATHER = {
  ...SKID,
  crouch: 11,
  lean: 5,
  hipX: -0.8,
  turn: 0.7,
  hy: 0,
  fx: 5, fy: -8,
  bx: 4, by: -10,
  ffx: 1, ffy: -4, fbx: 3, fby: -4,
  ffyaw: 0, fbyaw: 0,
};
// Rising: almost in the crouch, hands finding their braced places, weight settling back onto the feet.
const RISE = {
  ...SKID,
  crouch: 10,
  lean: 4,
  hipX: -0.9,
  turn: 0.65,
  hy: 0,
  fx: 1, fy: -10,
  bx: 8, by: -12,
  ffx: 0, ffy: -4, fbx: 3, fby: -4,
  ffyaw: 0, fbyaw: 0,
};

// The named keyframes stored with the asset: skid, plant, gather, rise, crouch.
export const keyframes = [
  { name: "Skid", t: 0, pose: { ...SKID } },
  { name: "Plant", t: PLANT, pose: PLANT_POSE },
  { name: "Gather", t: 4 / 30, pose: GATHER },
  { name: "Rise", t: 6 / 30, pose: RISE },
  { name: "Crouch", t: 8 / 30, pose: { ...CROUCH_POSE } },
];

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

// The effect's own art: the shins and boots scuff up a small puff of dust as they stop and come under him. Gone by
// 0.267 s, inside the 0.3 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: PLANT, x: -5, y: -1, n: 8, life: 0.2, back: 18 });
}
