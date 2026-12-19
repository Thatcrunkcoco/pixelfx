import { STAND_POSE, TURN } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { kick } from "./_dust.js";
import { act as runAct } from "./run.js";

// Running to a stop: the braking one-shot between movement/run and standing. He starts in movement/run's contact
// pose (frame 0 of the run cycle), digs both heels in and drops his hips while his chest rocks back against the
// momentum, arms out for balance and dust kicking off both boots, holds the brake for a beat, then straightens and
// settles into STAND_POSE — the same pose movement/idle holds and movement/crouch starts from. One shot, 24 frames
// at 60 fps (0.4 s), on the same 80x56 canvas and pivot as movement/walk.

const FPS = 60;
const FRAMES = 24;
const D = FRAMES / FPS;
const BRAKE = 5 / FPS; // the frame both boots dig in and the dust kicks up
const SCRAPE = 10 / FPS; // a small second scrape as he holds the brake
const SLOW = 14 / FPS; // weight starts coming back over the feet
const GATHER = 19 / FPS; // nearly upright, boots back under him
const STAND = 23 / FPS; // settled, holding into movement/idle
const RUN_CONTACT = runAct.poses[0][1]; // run's frame 0: near boot landing forward, far boot kicked up behind

export const meta = {
  name: "Skid",
  desc: "Running to a stop: both heels dig in, hips drop and the chest rocks back, arms out for balance, dust kicking off the boots, a brief brake, then he straightens up into standing.",
  tags: ["movement", "skid", "brake", "stop", "run", "ground", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The neutral stance with the run's secondary controls named explicitly, so every skid key interpolates them back
// to rest instead of dropping them at the brake key. Every value is the rig's own default, so this draws identically
// to STAND_POSE.
const NEUTRAL = { ...STAND_POSE, hipTurn: TURN, sway: 0, roll: 0, neck: 0, hx: 0, fz: 4.5, bz: -4.5, ffyaw: 0, fbyaw: 0, toeF: 0, toeB: 0 };

// The brake: both boots planted and staggered wide, heels dug in (toes lifted), hips dropped and shifted back,
// chest rocked back against the momentum, near arm thrown forward and far arm back for balance.
const BRAKE_POSE = { ...NEUTRAL, crouch: 8, lean: -4.5, hipX: -2.5, hy: 0.5, fx: 8, fy: -20.5, fz: 5.5, bx: -6.5, by: -13, bz: -5.5, ffx: 5.5, ffy: -4, toeF: -14, fbx: -5.5, fby: -4, toeB: -6 };
// The hold: the weight settles a touch deeper and the arms ease in as the brake reads for a beat.
const HOLD_POSE = { ...BRAKE_POSE, crouch: 8.5, lean: -4, hipX: -2.25, hy: 0.4, fx: 7.5, fy: -20, bx: -6, by: -13.5, toeF: -12, toeB: -4 };
// Slowing: weight coming back over the feet, knees still soft, boots drawing back under him, arms dropping.
const SLOW_POSE = { ...NEUTRAL, crouch: 5, lean: -1.8, hipX: -1.2, hy: 0.2, fx: 2.5, fy: -17.5, bx: -2.5, by: -14, ffx: 3.5, ffy: -4, toeF: -7, fbx: -3.5, fby: -4, toeB: -2 };
// Gathered: nearly upright, boots back in the standing stance, hands at his sides.
const GATHER_POSE = { ...NEUTRAL, crouch: 2, lean: 0, hipX: 0, fx: -2, fy: -15.2, bx: 4, by: -15, ffx: -1.5, ffy: -4, fbx: 2.5, fby: -4 };

// The named keyframes stored with the asset; the act below resamples them to one pose per 60 fps frame.
export const keyframes = [
  { name: "Run contact", t: 0, pose: { ...RUN_CONTACT } },
  { name: "Brake", t: BRAKE, pose: BRAKE_POSE },
  { name: "Hold", t: SCRAPE, pose: HOLD_POSE },
  { name: "Slow", t: SLOW, pose: SLOW_POSE },
  { name: "Gather", t: GATHER, pose: GATHER_POSE },
  { name: "Stand", t: STAND, pose: { ...STAND_POSE } },
];

// Per-frame keys at 60 fps: the old 30 fps beats stay as anchors and the odd frames are eased in-betweens. `clean`
// despikes one-frame pixel flicker while keeping the run-contact start and standing end poses exact.
const KEYS = [
  [0, { ...RUN_CONTACT }],
  [BRAKE, BRAKE_POSE, "out"], // heels dig in fast, then settle
  [SCRAPE, HOLD_POSE], // brief brake hold
  [SLOW, SLOW_POSE],
  [GATHER, GATHER_POSE],
  [STAND, { ...STAND_POSE }, "out"],
  [D, { ...STAND_POSE }], // holds standing into movement/idle
];

export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 || i === FRAMES ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: dust sprays off both digging boots — forward off the front boot, back off the trailing
// one — with a smaller second scrape as he holds the brake. All hosts finish by 0.327 s, inside the 0.4 s one-shot,
// so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: BRAKE, x: 5, y: -1, n: 8, life: 0.24, back: 26, dir: 1 }); // front boot, dust thrown forward
  kick(p, t, o, { t: BRAKE, x: -5, y: -1, n: 8, life: 0.24, back: 26 }); // trailing boot, dust thrown back
  kick(p, t, o, { t: SCRAPE, x: 3.5, y: -1, n: 3, life: 0.16, back: 12, dir: 1 }); // second small scrape
  kick(p, t, o, { t: SCRAPE, x: -3.5, y: -1, n: 3, life: 0.16, back: 12 });
}
