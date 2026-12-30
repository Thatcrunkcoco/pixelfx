import { hex, skeleton, poseAt as poseAtTrack } from "../../core/index.js";
import { STAND_POSE } from "./_poses.js";
import { periodicCurve, resampleSwing } from "./_motion.js";
import {
  CLEAVER_BLADE, CLEAVER_HILT, CLEAVER_ANGLES, CLEAVER_STANCE, CLEAVER_HANDS,
  cleaverHands, cleaverPalette, drawCleaver,
} from "./_cleaver.js";

// The dual-wield cleaver set's combat run: a low, three-quarter charge carrying the open V guard from cleaver-stance.
// The near cleaver lies low across the front thigh, the far cleaver is raised diagonally up-right, and both ride the
// chest with a small lag instead of swinging like runner's arms. The run plays on the spot, so an engine moves the
// sprite at `meta.locomotion.speed` (90 px/s at 60 fps) and the planted foot does not skate.
//
// One full loop is one stride (two steps) over 32 frames at 60 fps (0.533 s), the same cadence as movement/run.
const FPS = 60;
const FRAMES = 32;
const D = FRAMES / FPS;
const FRONT = 7.0; // how far in front of the hip a foot lands at touchdown
const BACK = 5.0; // how far behind the hip the leg reaches at toe-off — the stride stays 12 px for the same 90 px/s
// The figure is turned three-quarters to us, so the far hip sits ahead of the near one. Nudging the near foot back
// and the far foot forward gives both legs the same reach.
const FOOT_OFFSET = 1.5;
const STANCE_FRAMES = 8; // frames a foot is planted per step: 8 on the ground, then 8 of flight
const STANCE = STANCE_FRAMES / FRAMES;
const PLANTED = FRONT + BACK; // px a planted foot travels while it is on the floor: 12 px over 8 frames
const SPEED = (PLANTED * FPS) / STANCE_FRAMES; // px/s the sprite must move at so the planted foot does not skate: 90
const STRIDE = (SPEED * FRAMES) / FPS; // px in one stride (two steps, one full loop): 48
const STEP = STRIDE / 2; // px in one step (half a stride): 24

export const meta = {
  name: "Cleaver run",
  desc: `A low three-quarter combat charge: the open V guard rocks with the arms, opening at the drive and closing across the front at contact. Move at ${SPEED} px/s.`,
  tags: ["movement", "run", "combat", "charge", "gait", "locomotion", "cleaver", "dragon", "dual-wield", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as the rest of the movement set
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  locomotion: { speed: SPEED, step: STEP, stride: STRIDE, stepFrames: FRAMES / 2, strideFrames: FRAMES },
  options: {
    blade: CLEAVER_BLADE,
    hilt: CLEAVER_HILT,
    dust: "#a99dbb", // the same boot grey as the run's dust
  },
};

// ---- the gait
// The stride is compact but readable: the foot lands ahead of the hip, rolls through a planted stance, then folds
// up under the trailing thigh and drives forward with the knee below hip height. Eight stance frames and eight
// flight frames per step keep the ground contact heavy and the loop grounded rather than floaty.
const DEG = Math.PI / 180;
const SOLE = -4; // the rig's own standing foot height, so the leg keeps its length instead of folding up
const smooth = (u) => u * u * (3 - 2 * u);

// Forefoot landing, heel dropping through the load, then rolling onto the toe for the drive.
const TOUCHDOWN_TOE = 16;
function stanceToe(k) {
  if (k < 1 / 3) return TOUCHDOWN_TOE - 10 * smooth(k * 3); // forefoot touches, heel lowers as the weight comes on
  return 6 + 24 * smooth((k - 1 / 3) * 1.5); // heel lifts and rolls onto the toe for push-off
}

// The swing, toe-off to touchdown: [x from the hip, height above the floor, toe angle]. The leg holds its
// extension for a beat after toe-off, folds the boot up under the trailing thigh, passes under the hip at its
// highest, then drives the knee through and paws down into the next forefoot landing. Resampled to 24 frames.
const SWING_KEYS = [
  [-BACK, 1.0, 28], // toe-off: boot rolling off the toe, still low behind the hip
  [-BACK - 0.1, 2.2, 34], // drive: the leg holds its extension for a beat as the boot leaves
  [-6.2, 3.8, 32], // trailing fold: knee folds, boot still well behind the hip
  [-6.0, 5.0, 28], // fold: boot tucks up under the trailing thigh
  [-5.2, 6.2, 22], // trailing pass: foot still behind the hip while the knee comes through
  [-3.0, 7.0, 14], // passing: boot sweeps under the hip
  [0.0, 7.2, 6], // knee drive: thigh comes through, foot sweeps forward
  [2.8, 7.5, 4], // knee high in front, boot tucked under the raised thigh
  [4.8, 6.6, 8], // shin starts unfolding from the high knee
  [6.3, 4.8, 12], // reach: foot opens ahead of the landing spot
  [6.9, 2.7, 14], // paw: foot starts back toward the landing spot
  [FRONT, 0, TOUCHDOWN_TOE], // touchdown: the next stance begins
];
const SWING = resampleSwing(SWING_KEYS, FRAMES - STANCE_FRAMES);

// Where a foot is, u (0..1) through its own stride: planted for the first STANCE, travelling back under the body
// at a steady pace, then in the air through SWING and landing exactly where the next stance begins. The other foot
// is half a stride behind, so the two alternate without ever drifting apart.
function foot(u) {
  if (u < STANCE) {
    const k = u / STANCE;
    return { x: FRONT - k * (FRONT + BACK), y: SOLE, toe: stanceToe(k) };
  }
  const k = (u - STANCE) / (1 - STANCE);
  if (k >= 1 - 1e-9) return { x: FRONT, y: SOLE, toe: TOUCHDOWN_TOE };
  const j = Math.min(SWING.length - 1, Math.round(k * SWING.length));
  const row = SWING[j];
  return { x: row[0], y: SOLE - row[1], toe: row[2] };
}

// ---- the body
// Low and forward-driving, in the three-quarter view of the cleaver stance rather than the side-on sprint profile.
// The chest faces more towards us than the hips, the body sinks onto the planted leg and rises through flight, and
// the head stays level and looking down the lane. The torso stays calm over the legs so the V guard reads clearly.
const LEAN_KEYS = [
  [0, 5.2], // contact: already pitched forward over the lead leg
  [0.2, 5.7], // compression: chest dips over the planted leg
  [0.45, 5.3], // toe-off: chest starts to rise
  [0.7, 4.8], // flight: chest opens a touch
  [0.9, 5.0], // late flight: settling into the next contact
];
const BOB_KEYS = [
  [0, 0.05], // contact: taller over the lead leg so the stride opens
  [0.2, 1.0], // compression: lowest point of the step
  [0.32, 0.9], // hold the low through mid-stance
  [0.5, 0.05], // toe-off: rising
  [0.7, -1.0], // flight peak
  [0.82, -0.82], // float at the top
  [0.93, -0.15], // falling into the next contact
];
const TURN = 0.70; // chest facing: open enough for the three-quarter guard
const HIP_TURN = 0.62; // hips stay closer to the lane than the chest
const SWAY = 0.45; // px the hips shift over the planted foot
const SHOULDER_SWAY = 0.22; // px the shoulders rock with the stride
const TWIST = 0.06; // radians the chest turns against the hips
const HIP_TWIST = 0.10; // radians the hips turn with the legs, opposite the chest
const ROLL = 0.04; // radians the shoulder line rolls with the stride
const HEAD_ROLL = 0.16; // how much the head counter-rolls to stay level, delayed behind the shoulders
const NECK = 0.35; // px the neck carries the head up over the bob
const HY = 0.04; // chin level, eyes ahead
const BOB_MID = 4.4; // px of base crouch: low enough to read as a charge, tall enough to show the stride
const BOB_AMP = 1.35; // px the hips sink at compression and rise through flight
const BODY_LAG = 1.2 / FRAMES; // frames the chest twist/sway/roll trails the hips
const HEAD_LAG = 2.0 / FRAMES; // the head trails the shoulders so the gaze stays steady
const BOOT_ALIGN = 0.75; // how much the boots follow the hips' turn
const LEG_STRETCH = 0.88; // slightly shorter legs than the tall sprint rig, still long enough to read the stride
const LEG_THICK = 1.22; // stockier armoured thighs, knees and shins
const BOOT_SCALE = 1.12; // heavier boots to anchor the wide stride
const KNEE_SPLAY = 0.55; // radians: knees open outward in the three-quarter view, keeping the two legs readable

function bodyAt(u) {
  const phase = u * Math.PI * 2;
  const v = (u * 2) % 1; // step phase, 0 at touchdown
  const wave = periodicCurve(v, BOB_KEYS); // +1 at compression, -1 at flight peak
  const lean = periodicCurve(v, LEAN_KEYS);
  const stride = Math.cos((u - BODY_LAG) * Math.PI * 2); // +1 at near contact, lagged behind the hips
  const headStride = Math.cos((u - HEAD_LAG) * Math.PI * 2);
  return {
    crouch: BOB_MID + BOB_AMP * wave,
    lean,
    hipX: Math.sin(phase) * SWAY,
    sway: stride * SHOULDER_SWAY,
    roll: stride * ROLL,
    hipTurn: HIP_TURN - Math.cos(phase) * HIP_TWIST,
    turn: TURN + stride * TWIST,
    look: 0.06, // head stays mostly down the lane while the chest opens to us
    hy: HY + 0.12 * Math.sin(phase - 0.5),
    hx: -HEAD_ROLL * headStride,
    neck: NECK + 0.12 * wave,
    x: 0,
  };
}

// The body and legs without the guard hands: the torso is solved from this alone, then the hands are placed.
function bodyPose(u) {
  const near = foot(u), far = foot((u + 0.5) % 1), body = bodyAt(u);
  const footTurn = body.hipTurn * 0.45;
  return {
    ...STAND_POSE,
    clean: true, // three-frame despike across the loop: removes 1-frame pixel flicker at 60 fps
    ...body,
    ffstretch: LEG_STRETCH, fbstretch: LEG_STRETCH,
    ffthick: LEG_THICK, fbthick: LEG_THICK,
    ffboot: BOOT_SCALE, fbboot: BOOT_SCALE,
    ffknee: KNEE_SPLAY, fbknee: -KNEE_SPLAY,
    ffx: near.x - FOOT_OFFSET, ffy: near.y, ffyaw: (footTurn + 10 * DEG) * BOOT_ALIGN,
    fbx: far.x + FOOT_OFFSET, fby: far.y, fbyaw: (footTurn - 10 * DEG) * BOOT_ALIGN,
    // always a number: leaving the 0 out makes the runtime fill the missing key from the next pose, popping the toe
    toeF: near.toe,
    toeB: far.toe,
  };
}

// ---- the guard
// The open V of movement/cleaver-stance, rocked with the stride: both arms swing back and out as the body drives
// forward, opening the cleavers into a wide V, then swing forward and down as the next foot lands, closing the
// cleavers almost horizontal across the front. The two arms rock together (one rock per step, like the reference
// run), not in opposite phase like a normal arm pump. Hands are anchored to the chest; the blade angles trail the
// hand rock by a frame or two so the heavy cleavers keep rotating after the arms reverse.
const STANCE_CHEST = skeleton(CLEAVER_STANCE).joints.chest;
const GUARD = {
  near: [CLEAVER_HANDS.near[0] - STANCE_CHEST[0], CLEAVER_HANDS.near[1] - STANCE_CHEST[1]],
  far: [CLEAVER_HANDS.far[0] - STANCE_CHEST[0], CLEAVER_HANDS.far[1] - STANCE_CHEST[1]],
};
// +1 is the open V at the drive, -1 the closed horizontal carry at contact. One cycle per step.
const ROCK_KEYS = [
  [0.0, -1.0], // contact: arms forward and down, cleavers closed across the front
  [0.12, -0.85], // hold the closed carry through the first load
  [0.28, 0.15], // arms start swinging back and out
  [0.42, 0.95], // opening into the V
  [0.55, 1.0], // fully open at the drive
  [0.68, 0.85], // hold the open V a beat through flight
  [0.84, 0.05], // arms swing forward and down
  [0.94, -0.75], // nearly back at the contact carry
];
// Midpoint angles at rock = 0. Closed (rock = -1): near ~-0.05, far ~+0.25, both nearly horizontal across the
// front. Open (rock = +1): near ~-0.42, far ~+1.15, the wide V of the drive.
const GUARD_ANGLES = { near: -0.235, far: 0.70 };
const GUARD_OPEN = { near: -0.185, far: 0.45 };

const rockAt = (v) => periodicCurve(v, ROCK_KEYS);

/** Guard offsets and blade angles at stride phase u (0..1): chest anchor plus the stride-synced arm rock. */
function guardAt(u) {
  const phase = u * Math.PI * 2, stepP = phase * 2, v = (u * 2) % 1;
  const rockN = rockAt(v), rockF = rockAt(v - 0.025); // far arm trails the near one slightly
  const rockAN = rockAt(v - 0.04), rockAF = rockAt(v - 0.05); // blade tips trail the hands
  return {
    near: [
      GUARD.near[0] - 0.6 - 2.5 * rockN + 0.12 * Math.sin(phase - 0.3),
      GUARD.near[1] - 0.4 + 1.0 * rockN + 0.18 * Math.sin(stepP - 1.2),
    ],
    far: [
      GUARD.far[0] - 0.2 + 2.8 * rockF + 0.12 * Math.sin(phase - 0.8),
      GUARD.far[1] + 0.4 - 1.2 * rockF + 0.18 * Math.sin(stepP - 1.55),
    ],
    aNear: GUARD_ANGLES.near + GUARD_OPEN.near * rockAN,
    aFar: GUARD_ANGLES.far + GUARD_OPEN.far * rockAF,
  };
}

function poseAt(u) {
  const q = bodyPose(u), guard = guardAt(u);
  // The torso is solved from the body alone; the guard hands then follow the chest joint, so the V guard stays
  // together while the shoulders heave and rock underneath it.
  const chest = skeleton(q).joints.chest;
  q.fx = +(chest[0] + guard.near[0]).toFixed(3);
  q.fy = +(chest[1] + guard.near[1]).toFixed(3);
  q.fz = 4.5;
  q.bx = +(chest[0] + guard.far[0]).toFixed(3);
  q.by = +(chest[1] + guard.far[1]).toFixed(3);
  q.bz = -2.5;
  return q;
}

// The named keyframes stored with the asset: contact, compression/pass and drive of both steps.
const PHASES = [
  [0, "Near contact"],
  [5, "Near compression"],
  [10, "Near drive"],
  [16, "Far contact"],
  [21, "Far compression"],
  [26, "Far drive"],
];
export const keyframes = PHASES.map(([frame, name]) => ({ name, t: frame * (D / FRAMES), pose: poseAt(frame / FRAMES) }));

// One key per frame of the loop, 32 at 60 fps. One stride leads with each foot and returns to exactly where it
// began, so frame 32 is frame 0 by construction and the run continues the same however it is driven.
export const act = {
  poses: Array.from({ length: FRAMES + 1 }, (_, i) => [i * (D / FRAMES), poseAt((i % FRAMES) / FRAMES)]),
};

const pal = (o) => cleaverPalette(o.blade ?? CLEAVER_BLADE, o.hilt ?? CLEAVER_HILT);
const handsAt = (t) => cleaverHands(poseAtTrack(act.poses, t));
const phaseOf = (t) => (((t % D) + D) % D) / D;

// A little dust kicked off each boot at touchdown and again as the toe drives off the floor: short-lived specks
// that drift back and die. Every puff is a function of the loop's phase, so t and t + D draw the same pixels and
// the loop has no seam.
const PUSH_U = STANCE * (2 / 3);
const PUSH_T = PUSH_U * D;
const PUSH_X = FRONT - (2 / 3) * PLANTED;
const PUFFS = [
  { t: 0, x: FRONT - FOOT_OFFSET, n: 5, sp: 4 }, // near boot lands forward
  { t: PUSH_T, x: PUSH_X - FOOT_OFFSET, n: 4, sp: 6 }, // near boot pushes off
  { t: D / 2, x: FRONT + FOOT_OFFSET, n: 5, sp: 4 }, // far boot lands forward, half a stride later
  { t: D / 2 + PUSH_T, x: PUSH_X + FOOT_OFFSET, n: 4, sp: 6 }, // far boot pushes off
];
const PUFF_LIFE = 0.22;

function drawDust(p, t, o) {
  const C = hex(o.dust ?? "#a99dbb"), D_ = meta.duration;
  for (const host of PUFFS) {
    const age = (((t - host.t) % D_) + D_) % D_;
    if (age > PUFF_LIFE) continue;
    const k = age / PUFF_LIFE, fade = 1 - k;
    // each speck is placed deterministically from its index: the boot throws it up and back, then it falls a little
    for (let i = 0; i < host.n; i++) {
      const dir = i % 2 ? -1 : 1, sp = host.sp + i * 2.6;
      const x = host.x - k * (3 + sp) + dir * (1 + k * 2) + (i % 3) - 1;
      const y = -1 - k * (3 + (i % 4) * 0.8) + k * k * 1.8;
      p.dot(x, y, C, fade * (i < 2 ? 1 : 0.7));
    }
  }
}

// The run itself is the act; the effect's own art is the far cleaver behind the body, the near cleaver in front
// (anchored to the current pose's hands) and the dust off the boots.
export function drawBack(p, t, o) {
  const h = handsAt(t);
  drawCleaver(p, h.far[0], h.far[1], guardAt(phaseOf(t)).aFar, pal(o));
}

export function draw(p, t, o) {
  drawDust(p, t, o);
  const h = handsAt(t);
  drawCleaver(p, h.near[0], h.near[1], guardAt(phaseOf(t)).aNear, pal(o));
}
