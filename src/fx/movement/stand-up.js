import { STAND_POSE, CROUCH_POSE } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { dust } from "./_crouch.js";

// Crouch to standing: the way back out of movement/crouch. He starts in the held crouch, leans forward to bring his
// weight over his feet, pushes up with the hands off his knees and settles upright in the rig's standing pose. One
// shot, 40 frames at 60 fps, on the same 80x56 canvas and pivot as movement/walk.

const FPS = 60;
const FRAMES = 40;
const D = FRAMES / FPS;
const PUSH = 6 / FPS; // the frame he pushes off the boots and the dust kicks up

export const meta = {
  name: "Stand up",
  desc: "He leans forward out of the crouch, pushes up off his boots and settles upright, arms swinging back down to his sides. A little dust lifts as he rises.",
  tags: ["movement", "stand", "stand-up", "crouch", "rise", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb" }, // the same boot grey as the walk's dust
};

// The push: weight comes forward over the toes, chest tips further ahead and the head lifts to look up.
const PUSH_POSE = { ...CROUCH_POSE, lean: 5, hipX: 0.5, hy: -1, fx: 1, fy: -10, bx: 8, by: -12 };
// Half-way up: the hips rise, the knees open, the hands leave the knees and swing back down.
const RISE = { ...STAND_POSE, crouch: 3.5, lean: 2.5, hy: -0.5, fx: -2, fy: -13, bx: 6, by: -14 };
// The top: a hair taller than standing with the chest still a touch back, before settling easy.
const TOP = { ...STAND_POSE, crouch: -0.6, lean: -1, hy: -0.5, fx: -4, fy: -15.5, bx: 6.5, by: -15.5 };

// The named keyframes stored with the asset; the act below resamples them to one pose per 60 fps frame.
export const keyframes = [
  { name: "Crouch", t: 0, pose: { ...CROUCH_POSE } },
  { name: "Push", t: PUSH, pose: PUSH_POSE },
  { name: "Rise", t: 16 / FPS, pose: RISE },
  { name: "Top", t: 30 / FPS, pose: TOP },
  { name: "Stand", t: D, pose: { ...STAND_POSE } },
];

// The keys are resampled to one pose per 60 fps frame, keeping the old 30 fps poses exact on the even frames and
// easing the in-betweens; `clean` despikes one-frame pixel flicker while keeping the start and end poses exact.
const KEYS = [
  [0, { ...CROUCH_POSE }],
  [PUSH, PUSH_POSE],
  [16 / FPS, RISE, "out"], // pushes up fast, then eases into the top
  [30 / FPS, TOP, "out"],
  [D, { ...STAND_POSE }], // settles the last hair into standing
];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 || i === FRAMES ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: dust off both boots as he pushes off. The rise itself is the act.
export function draw(p, t, o) {
  dust(p, t, o, [
    { t: PUSH, x: -2, dir: -1, n: 3 }, // near boot, puffing out to the left
    { t: PUSH, x: 3, dir: 1, n: 3 }, // far boot, out to the right
  ]);
}
