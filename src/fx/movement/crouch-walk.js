import { CROUCH_POSE, TURN } from "./_poses.js";
import { periodicCurve } from "./_motion.js";

// Crouch walk: the low, careful gait of the movement set, on the same 80x56 canvas and pivot as movement/walk.
// He stays sunk in the held crouch (hips 9 px down, chest tipped forward, hands braced) and takes short,
// flat-footed steps. Frame 0 is CROUCH_POSE itself — near boot back at -2, far boot forward at +3, both flat —
// so crouch -> crouch-idle -> crouch-walk and back meet pixel for pixel.
//
// He walks on the spot: the cycle is in the body alone, so an engine moves the sprite at the speed in
// `meta.locomotion` (25 px/s at 60 fps) or the planted foot skates. One full loop is one stride (two steps) over
// 24 frames at 60 fps (0.4 s).

const FPS = 60;
const FRAMES = 24;
const D = FRAMES / FPS;
const BACK = -2; // CROUCH_POSE's near boot, the back of every crouch-walk step
const FRONT = 3; // CROUCH_POSE's far boot, the front of every crouch-walk step
const STEP = FRONT - BACK; // px a planted foot travels in one step: 5
const STANCE_FRAMES = FRAMES / 2; // a foot is planted for half the stride, the other half swinging
const SPEED = (STEP * FPS) / STANCE_FRAMES; // px/s the sprite must move at so the planted foot does not skate: 25
const STRIDE = (SPEED * FRAMES) / FPS; // px in one stride (two steps, one full loop): 10

export const meta = {
  name: "Crouch walk",
  desc: `A low crouch-walk on the spot: he stays sunk in the ready crouch and takes short, flat-footed steps, hands braced, hips swaying as the weight passes. Move the sprite at ${SPEED} px/s.`,
  tags: ["movement", "crouch", "crouch-walk", "duck", "stealth", "gait", "locomotion", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  // The crouch-walk plays on the spot: move the sprite yourself at `speed` px/s or the planted foot skates.
  locomotion: { speed: SPEED, step: STEP, stride: STRIDE, stepFrames: STANCE_FRAMES, strideFrames: FRAMES },
};

// ---- the gait
// A crouch-walk is not a walk scaled down: the hips never leave the crouch, the feet stay flat and skim the floor
// (a 3 px lift, no heel roll), and the stride is one short step either way — from the back boot's -2 to the front
// boot's +3. The hands stay braced near the knees, swaying a little as the weight passes over each foot.
const SOLE = -4; // the rig's own standing foot height, and the floor both crouch boots rest on
const LIFT = 3; // how high a swinging boot skims over the floor: low and careful, not a walk's pick-up
const DEG = Math.PI / 180;
const smooth = (u) => u * u * (3 - 2 * u);

// Where a foot is, `phase` (0..1) through its own stride: phase 0 lands at the front (+3), planted for the first
// half travelling back to the rear (-2), then swinging forward over the floor to land again. At phase 0.5 it is
// at the rear with the boot flat on the floor; at phase 0 it is at the front, flat.
function foot(phase) {
  if (phase < 0.5) {
    const k = phase / 0.5; // planted: from in front of the hip to BACK behind it
    return { x: FRONT + (BACK - FRONT) * k, y: SOLE };
  }
  const k = (phase - 0.5) / 0.5; // in the air: from BACK to FRONT, skimming the floor
  // Ease the lift at both ends too, so the boot settles softly onto the floor instead of dropping onto it.
  return { x: BACK + smooth(k) * (FRONT - BACK), y: SOLE - LIFT * Math.sin(Math.PI * smooth(k)) };
}

// Secondary upper-body follow-through through one step, zero at the shared landing pose (v = 0) so the boundary
// with crouch/crouch-idle stays exact. Each channel trails the weight shift slightly, and the head trails further.
const SHOULDER_KEYS = [
  [0, 0], [0.2, 0.5], [0.45, 0.12], [0.7, -0.5], [0.92, -0.1],
];
const ROLL_KEYS = [
  [0, 0], [0.24, 0.55], [0.5, 0.1], [0.74, -0.55], [0.95, -0.08],
];
const HEAD_KEYS = [
  [0, 0], [0.28, 0.5], [0.52, 0.08], [0.78, -0.5], [0.97, -0.05],
];

// The body over the feet. At u = 0 the pose is exactly CROUCH_POSE: crouch 9, lean 3, hipX -1, hands braced.
// Over each step the hips sink a touch after the weight lands, ride up through the pass, and sway over the planted
// boot; the chest tips a hair further forward as the weight comes over it; the braced hands sway a pixel with it.
function pose(u) {
  // near foot starts at the rear (phase 0.5) and lands at the front at u = 0.5; far foot starts at the front
  const near = foot((u + 0.5) % 1), far = foot(u % 1);
  const v = (u % 0.5) / 0.5; // step phase: 0 at a landing, 0.5 at the pass
  const sway = Math.sin(v * Math.PI * 2); // 0 at contact, +1 a quarter step in, -1 at three-quarters
  const bob = Math.cos((v - 0.2) * Math.PI * 2) - Math.cos(-0.4 * Math.PI); // 0 at contact, +ve down, -ve up
  const shoulder = periodicCurve(v, SHOULDER_KEYS);
  const roll = periodicCurve(v, ROLL_KEYS);
  const head = periodicCurve(v, HEAD_KEYS);
  return {
    ...CROUCH_POSE,
    crouch: 9 + 0.45 * bob,
    lean: 3 + 0.25 * (1 - Math.cos(v * Math.PI * 2)), // 3 at contact, tips forward as the weight comes over
    hipX: -1 + 0.5 * sway,
    // Shoulders trail the braced hands and weight shift; the chest turns against the hips and the head follows late.
    sway: 0.26 * shoulder,
    roll: 0.035 * roll,
    hx: -0.1 * head,
    hy: 0.35 * sway + 0.1 * head,
    turn: TURN + 4 * DEG * sway + 1.6 * DEG * shoulder,
    ffx: near.x, ffy: near.y,
    fbx: far.x, fby: far.y,
    fx: 0 + 0.9 * sway + 0.12 * shoulder, fy: -10 + 0.3 * sway,
    bx: 9 - 0.9 * sway - 0.12 * shoulder, by: -12 + 0.3 * sway,
  };
}

// The named keyframes stored with the asset: the two landings and the two passes through the crouch-walk stride.
const PHASES = [
  [0, "Far landing"],
  [6, "Far pass"],
  [12, "Near landing"],
  [18, "Near pass"],
];
export const keyframes = PHASES.map(([frame, name]) => ({ name, t: frame * (D / FRAMES), pose: pose(frame / FRAMES) }));

// One key per frame of the loop, 24 at 60 fps. One stride leads with each foot and returns to exactly where it
// began, so frame 24 is frame 0 by construction and the crouch-walk continues the same however it is driven. The
// `clean` flag adds a cyclic three-frame despike; frame 0 is kept exact (`cleanKeep`) because it is the shared
// CROUCH_POSE boundary with crouch-idle and stand-up.
const STEPS = FRAMES;
export const act = {
  poses: Array.from({ length: STEPS + 1 }, (_, i) => {
    const u = (i % STEPS) / STEPS;
    const q = pose(u);
    return [i * (D / STEPS), i === 0 ? { ...q, clean: true, cleanKeep: true } : { ...q, clean: true }];
  }),
};

// The crouch-walk is the act itself: there is no separate effect art around him (no dust — he is keeping quiet),
// so the frame is empty and the body is everything. createAct draws the character from act.poses.
export function draw() {}
