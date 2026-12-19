import { STAND_POSE } from "./_poses.js";
import { SKID } from "./_slide.js";
import { kick } from "./_dust.js";

// Standing to sliding: the way into movement/slide-loop. He starts upright in STAND_POSE, takes a quick coil
// (hips drop, chest pitches forward, hands pull back), throws himself flat into the low skid and boots dust up
// off the floor. One shot, 8 frames at 30 fps (0.27 s), on the same 80x56 canvas and pivot as movement/walk.
// It ends in the shared SKID pose, which is exactly where movement/slide-loop starts.

const FRAMES = 8;
const D = FRAMES / 30;
const LAUNCH = 4 / 30; // the frame he throws himself flat and the dust kicks off the boots

export const meta = {
  name: "Slide start",
  desc: "He coils, drops and throws himself flat into a low slide on his trailing boot, one leg out ahead, dust kicking off the floor. Play slide-loop next.",
  tags: ["movement", "slide", "slide-start", "dash", "ground", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The coil: a quick crouch, chest tipped forward over the knees, both hands pulled back ready to throw.
const COIL = { ...STAND_POSE, crouch: 9, lean: 8, hipX: -1, fx: -6, fy: -13, bx: 4, by: -12 };
// The throw: body dropping and twisting towards the viewer, near leg shooting out, trailing leg folding under,
// near hand swinging forward and far hand back — the shape that becomes SKID.
const THROW = { ...STAND_POSE, crouch: 12, lean: 5, turn: 1.6, fx: 7, fy: -17, bx: -7, by: -10, ffx: 11, ffy: -4, toeF: -15, fbx: -4, fby: -4, toeB: 20 };

// Four drawings, each held two frames: stand, coil, throw, skid. The spans are shorter than the rig's 12 fps
// limb step, so each key is a held drawing and lands exactly on its frame.
export const act = {
  poses: [
    [0, { ...STAND_POSE }],
    [2 / 30, COIL],
    [LAUNCH, THROW],
    [6 / 30, { ...SKID }],
    [D, { ...SKID }], // holds the skid into the loop
  ],
};

// The effect's own art: dust kicks off the trailing boot and under the leading boot as he throws himself flat.
// Both hosts finish by 0.253 s, inside the 0.267 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: LAUNCH, x: -4, y: -1, n: 9, life: 0.12, back: 24 }); // trailing boot, dust thrown back
  kick(p, t, o, { t: LAUNCH, x: 8, y: -1, n: 5, life: 0.11, back: 18 }); // leading boot, skimming forward
}
