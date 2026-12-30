import { hex, skeleton, poseAt as poseAtTrack } from "../../core/index.js";
import { STAND_POSE } from "./_poses.js";
import { periodicCurve, resampleSwing } from "./_motion.js";
import {
  CLEAVER_BLADE, CLEAVER_HILT, cleaverHands, cleaverPalette, drawCleaver,
} from "./_cleaver.js";

// The dual-wield cleaver set's combat run: a hunched, heavy charge with both dragon cleavers held across the chest
// in a controlled guard. Where movement/run is a tall sprint with a long rear extension, this keeps the stride
// compact and under the body — the foot never reaches far behind the hip, the knee drives forward, and the guard
// rides the chest instead of pumping. The run plays on the spot, so an engine moves the sprite at
// `meta.locomotion.speed` (86.25 px/s at 60 fps) and the planted foot does not skate.
//
// One full loop is one stride (two steps) over 32 frames at 60 fps (0.533 s), the same cadence as movement/run.
const FPS = 60;
const FRAMES = 32;
const D = FRAMES / FPS;
const FRONT = 6.0; // how far in front of the hip a foot lands at touchdown
const BACK = 5.5; // how far behind the hip the leg reaches at toe-off — much shorter than the sprint's 10
// The figure is turned three-quarters to us, so the far hip sits ahead of the near one. Nudging the near foot back
// and the far foot forward gives both legs the same reach; a little wider than the sprint's offset for a planted,
// grounded base.
const FOOT_OFFSET = 1.5;
const STANCE_FRAMES = 8; // frames a foot is planted per step: 8 on the ground, then 8 of flight
const STANCE = STANCE_FRAMES / FRAMES;
const PLANTED = FRONT + BACK; // px a planted foot travels while it is on the floor: 11.5 px over 8 frames
const SPEED = (PLANTED * FPS) / STANCE_FRAMES; // px/s the sprite must move at so the planted foot does not skate: 86.25
const STRIDE = (SPEED * FRAMES) / FPS; // px in one stride (two steps, one full loop): 46
const STEP = STRIDE / 2; // px in one step (half a stride): 23

export const meta = {
  name: "Cleaver run",
  desc: `A hunched, heavy combat run with both dragon cleavers held across the chest: compact stride under the body, no rear extension, guard steady. Move at ${SPEED} px/s.`,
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
// The combat run keeps the feet under the body: a planted foot travels only 11.5 px from FRONT to BACK, the swing
// folds the boot up under the trailing thigh instead of kicking the heel to the butt, the knee drives high in front
// and the foot paws down under the hip. With 8 stance frames and 8 flight frames per step the ground contact is
// long and the flight short — heavy and grounded rather than floaty.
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
// extension for a beat after toe-off, folds up under the trailing thigh, passes under the hip at its highest, then
// the knee drives through: the foot sweeps forward and down continuously (no hanging at the top), reaches slightly
// ahead of the landing spot and paws back into the forefoot landing. Resampled smoothly to the 24 airborne frames.
const SWING_KEYS = [
  [-BACK, 1.2, 30], // toe-off: boot rolling off the toe, still low behind the hip
  [-BACK - 0.1, 2.6, 34], // drive: the leg holds its extension for a beat as the boot leaves
  [-4.2, 5.2, 32], // fold: knee folds, boot tucks up under the trailing thigh
  [-1.4, 6.8, 22], // passing: foot under the hip, at its highest
  [1.8, 6.8, 12], // knee drive: thigh comes through, foot starts forward
  [4.0, 6.0, 6], // knee high in front, shin unfolding
  [5.4, 5.0, 10], // foot opens forward and down
  [6.4, 4.2, 12], // reach: foot ahead of the landing spot
  [6.8, 3.4, 14], // paw: foot starts back toward the landing spot
  [6.4, 1.6, 16], // last airborne pose: dropping in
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
// Hunched and heavy: the chest is pitched forward about 25-28 degrees, the neck is sunk so the head sits low
// between the shoulders, and the torso heaves and rocks with every step while the guard stays level. The stride
// drives the upper body: shoulders sway over the planted side, the shoulder line rolls, the chest twists against
// the counter-rotating hips, and the head counter-rolls a little behind them.
const LEAN_KEYS = [
  [0, 6.1], // contact: ~25 degrees
  [0.25, 5.8], // compression: chest dips over the planted leg
  [0.5, 6.7], // toe-off: chest drives forward
  [0.625, 7.1], // early flight
  [0.75, 7.2], // flight peak
  [0.9, 6.6], // late flight: chest eases back for the next contact
];
const TURN = 0.55; // chest facing, a little more open than the sprint's 36 degrees
const SWAY = 0.30; // px the hips shift over the planted foot
const SHOULDER_SWAY = 0.5; // px the shoulders rock with the stride (kept modest so both steps land even)
const TWIST = 0.12; // radians the chest turns against the hips
const HIP_TWIST = 0.11; // radians the hips turn with the legs, opposite the chest
const ROLL = 0.09; // radians the shoulder line rolls with the stride
const HEAD_ROLL = 0.22; // how much the head counter-rolls to stay level, delayed behind the shoulders
const NECK = -1.2; // px the neck sinks the head into the hunched shoulders
const HY = 0.45; // chin tipped down, glaring forward from under the brow
const BOB_MID = 4.1; // px of base crouch: lower than a run, nowhere near a crouch-walk
const BOB_AMP = 1.05; // px the hips sink at mid-stance and rise through flight
const BODY_LAG = 1 / FRAMES; // one 60 fps frame of follow-through

function bodyAt(u) {
  const phase = u * Math.PI * 2;
  const v = (u * 2) % 1; // step phase, 0 at touchdown
  // Lowest at mid-stance (v = 0.25) as the weight comes onto the planted leg, highest at mid-flight (v = 0.75).
  const wave = Math.cos((v - 0.25) * Math.PI * 2); // +1 at compression, -1 at flight peak
  const lean = periodicCurve(v, LEAN_KEYS);
  const stride = Math.cos((u - BODY_LAG) * Math.PI * 2); // +1 at near contact, lagged one frame
  const headStride = Math.cos((u - BODY_LAG * 1.7) * Math.PI * 2);
  return {
    crouch: BOB_MID + BOB_AMP * wave,
    lean,
    hipX: Math.sin(phase) * SWAY,
    sway: stride * SHOULDER_SWAY,
    roll: stride * ROLL,
    hipTurn: TURN - Math.cos(phase) * HIP_TWIST,
    turn: TURN + stride * TWIST,
    hy: HY + 0.15 * Math.sin(phase - 0.4),
    hx: -HEAD_ROLL * headStride,
    neck: NECK + 0.35 * wave,
    x: 0,
  };
}

// ---- the guard
// The cross-chest carry: both hands are anchored to the chest joint in screen space, so the cleavers ride the torso
// as one controlled load instead of swinging with the arms. The near hand sits at the left of the belly and the
// near blade runs diagonally up across the chest; the far hand sits right of the ribs and its blade points forward
// and slightly up behind the near one. On top of that anchor the arms and blades carry their own small, lagged
// secondary motion — the guard rocks with the stride, bounces a beat behind the chest, and the blade tips pitch a
// few degrees with the hands' weight, so the carry feels alive without ever looking loose.
const GUARD = { near: [-2.4, 5.1, 6.0], far: [6.6, 6.1, -5.0] }; // offsets from the chest joint: [dx, dy, depth]
const GUARD_ANGLES = { near: 0.60, far: 0.25 };

/** Guard offsets and blade angles at stride phase u (0..1): chest anchor plus the small lagged arm/cleaver motion. */
function guardAt(u) {
  const phase = u * Math.PI * 2, stepP = phase * 2;
  return {
    // hands drift with the stride (the far hand trailing the near one), so the guard rocks and opens a hair
    near: [GUARD.near[0] + 0.35 * Math.cos(phase - 0.3), GUARD.near[1] + 0.45 * Math.sin(stepP - 0.8)],
    far: [GUARD.far[0] + 0.35 * Math.cos(phase - 0.9), GUARD.far[1] + 0.40 * Math.sin(stepP - 1.2)],
    // blade tips lag the hands by a couple of frames: they droop as the hands come up and lift as they drop
    aNear: GUARD_ANGLES.near + 0.05 * Math.sin(stepP - 1.5),
    aFar: GUARD_ANGLES.far + 0.045 * Math.sin(stepP - 1.9),
  };
}

function poseAt(u) {
  const near = foot(u), far = foot((u + 0.5) % 1), body = bodyAt(u), guard = guardAt(u);
  // The boots follow the hips, but only partly, and are planted wider and turned out a touch more than the sprint.
  const footTurn = body.hipTurn * 0.6, BOOT_ALIGN = 0.9;
  const q = {
    ...STAND_POSE,
    clean: true, // three-frame despike across the loop: removes 1-frame pixel flicker at 60 fps
    ...body,
    ffx: near.x - FOOT_OFFSET, ffy: near.y, ffyaw: (footTurn + 12 * DEG) * BOOT_ALIGN,
    fbx: far.x + FOOT_OFFSET, fby: far.y, fbyaw: (footTurn - 12 * DEG) * BOOT_ALIGN,
    // always a number: leaving the 0 out makes the runtime fill the missing key from the next pose, popping the toe
    toeF: near.toe,
    toeB: far.toe,
  };
  // The torso is solved from the body alone; the guard hands then follow the chest joint in screen space, so they
  // stay level while the shoulders heave and rock underneath them.
  const chest = skeleton(q).joints.chest;
  q.fx = +(chest[0] + guard.near[0]).toFixed(3);
  q.fy = +(chest[1] + guard.near[1]).toFixed(3);
  q.fz = GUARD.near[2];
  q.bx = +(chest[0] + guard.far[0]).toFixed(3);
  q.by = +(chest[1] + guard.far[1]).toFixed(3);
  q.bz = GUARD.far[2];
  return q;
}

// The named keyframes stored with the asset: the contacts, compressions, toe-offs and flight peaks of both steps.
const PHASES = [
  [0, "Near contact"],
  [2, "Near compression"],
  [STANCE_FRAMES, "Near toe-off"],
  [12, "Flight (near)"],
  [16, "Far contact"],
  [18, "Far compression"],
  [16 + STANCE_FRAMES, "Far toe-off"],
  [28, "Flight (far)"],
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
