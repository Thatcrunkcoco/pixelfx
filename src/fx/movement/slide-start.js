import { STAND_POSE } from "./_poses.js";
import { SKID } from "./_slide.js";
import { kick } from "./_dust.js";

// Standing to knee-sliding: the way into movement/slide-loop. He starts upright in STAND_POSE, takes a quick coil
// (hips drop, chest pitches forward, arms swing back), throws himself down onto both knees with his chest and head
// snapping back and his arms flung up and out, and boots dust up off the floor. One shot, 8 frames at 30 fps
// (0.27 s), on the same 80x56 canvas and pivot as movement/walk. It ends in the shared SKID pose, which is
// exactly where movement/slide-loop starts.

const FRAMES = 8;
const D = FRAMES / 30;
const LAUNCH = 4 / 30; // the frame his knees hit the floor and the dust kicks up

export const meta = {
  name: "Slide start",
  desc: "He coils, drops onto both knees and throws his chest, head and arms back into a comedic knee slide, dust kicking up under him. Play slide-loop.",
  tags: ["movement", "slide", "slide-start", "knee-slide", "dash", "ground", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The coil: a quick crouch, chest tipped forward over the knees, both hands pulled back ready to throw up.
const COIL = { ...STAND_POSE, crouch: 8, lean: 7, hipX: -1, fx: -6, fy: -13, bx: 4, by: -12 };
// The drop: knees folding under him, chest already rocking back, arms swinging up and back overhead, boots
// swinging round behind him into the trailing position.
const DROP = {
  ...STAND_POSE,
  crouch: 11,
  lean: -9,
  turn: 0.72,
  hy: -1,
  fx: -12, fy: -14, // near arm flung out wide to the back
  bx: -4, by: -26, // far arm flung up overhead
  ffx: -4, ffy: -4.2, fbx: -4, fby: -4.2,
  ffyaw: 2.4, fbyaw: 2.4, // boots halfway round to trailing
};

// The named keyframes stored with the asset: stand, coil, drop, skid.
export const keyframes = [
  { name: "Stand", t: 0, pose: { ...STAND_POSE } },
  { name: "Coil", t: 2 / 30, pose: COIL },
  { name: "Drop", t: LAUNCH, pose: DROP },
  { name: "Skid", t: 6 / 30, pose: { ...SKID } },
];

// Four drawings, each held two frames: stand, coil, drop, skid. The spans are shorter than the rig's 12 fps
// limb step, so each key is a held drawing and lands exactly on its frame; the last key holds SKID into the loop.
export const act = {
  poses: [
    [0, { ...STAND_POSE }],
    [2 / 30, COIL],
    [LAUNCH, DROP],
    [6 / 30, { ...SKID }],
    [D, { ...SKID }], // holds the knee slide into movement/slide-loop
  ],
};

// The effect's own art: dust kicks up off the floor as both knees and shins drop onto it. Both hosts finish by
// 0.253 s, inside the 0.267 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: LAUNCH, x: 1, y: -1, n: 8, life: 0.12, back: 22 }); // under the knees
  kick(p, t, o, { t: LAUNCH, x: -6, y: -1, n: 6, life: 0.11, back: 20 }); // off the trailing shins
}
