import { STAND_POSE } from "./_poses.js";
import { kick } from "./_dust.js";
import { act as runAct } from "./run.js";

// Running to a stop: the braking one-shot between movement/run and standing. He starts in movement/run's contact
// pose (frame 0 of the run cycle), digs both heels in and drops his hips while his chest rocks back against the
// momentum, arms out for balance and dust kicking off both boots, then straightens and settles into STAND_POSE —
// the same pose movement/idle holds and movement/crouch starts from. One shot, 9 frames at 30 fps (0.3 s), on the
// same 80x56 canvas and pivot as movement/walk.

const FRAMES = 9;
const D = FRAMES / 30;
const BRAKE = 2 / 30; // the frame both boots dig in and the dust kicks up
const RUN_CONTACT = runAct.poses[0][1]; // run's frame 0: near boot landing forward, far boot kicked up behind

export const meta = {
  name: "Skid",
  desc: "Running to a stop: both heels dig in, hips drop and the chest rocks back, arms out for balance, dust kicking off the boots, then he straightens up into standing.",
  tags: ["movement", "skid", "brake", "stop", "run", "ground", "character", "transition", "one-shot", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet line, same pivot as movement/walk
  duration: D,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// The brake: both boots planted and staggered wide, heels dug in (toes lifted), hips dropped and shifted back,
// chest rocked back against the momentum, near arm thrown forward and far arm back for balance.
const BRAKE_POSE = { ...STAND_POSE, crouch: 7, lean: -3, hipX: -2, hy: 0, fx: 6, fy: -20, bx: -4, by: -13, ffx: 5, ffy: -4, toeF: -12, fbx: -5, fby: -4, toeB: 0 };
// Slowing: weight coming back over the feet, knees still soft, boots drawing back under him, arms dropping.
const SLOW_POSE = { ...STAND_POSE, crouch: 4, lean: -1, hipX: -1, fx: 1, fy: -17, bx: -2, by: -14, ffx: 3, ffy: -4, toeF: -6, fbx: -3, fby: -4 };
// Gathered: nearly upright, boots back in the standing stance, hands at his sides.
const GATHER_POSE = { ...STAND_POSE, crouch: 2, lean: 0, hipX: 0, fx: -3, fy: -15, bx: 5, by: -15, ffx: -1, ffy: -4, fbx: 2, fby: -4 };

// Six drawings, each held two frames: run contact, brake, slow, gather, stand. The last key holds STAND_POSE
// into movement/idle.
export const act = {
  poses: [
    [0, { ...RUN_CONTACT }],
    [BRAKE, BRAKE_POSE],
    [4 / 30, SLOW_POSE],
    [6 / 30, GATHER_POSE],
    [8 / 30, { ...STAND_POSE }],
    [D, { ...STAND_POSE }], // holds standing into movement/idle
  ],
};

// The effect's own art: dust sprays off both digging boots — forward off the front boot, back off the trailing
// one. Both hosts finish by 0.267 s, inside the 0.3 s one-shot, so the frame is clean at t = D.
export function draw(p, t, o) {
  kick(p, t, o, { t: BRAKE, x: 5, y: -1, n: 7, life: 0.2, back: 22, dir: 1 }); // front boot, dust thrown forward
  kick(p, t, o, { t: BRAKE, x: -5, y: -1, n: 7, life: 0.2, back: 22 }); // trailing boot, dust thrown back
}
