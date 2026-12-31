import { hex, skeleton, poseAt as poseAtTrack } from "../../core/index.js";
import { STAND_POSE } from "./_poses.js";
import { periodicCurve, resampleSwing } from "./_motion.js";
import {
  CLEAVER_BLADE, CLEAVER_HILT, cleaverHands, cleaverPalette, cleaverPixels, despikeCleaverFrames, despikeLoop,
} from "./_cleaver.js";

// The dual-wield cleaver set's combat run: a grounded jog with both dragon cleavers carried in a natural bent-arm
// swing. Where movement/run is a tall sprint with a long rear extension, a high heel kick and a long flight phase,
// this is the steady jog in between: the torso leans a little over the hips, the back leg extends clearly behind
// but stays folded no higher than the thigh, the foot lifts just clear of the floor and the stride has a short
// flight after each push-off. The arms are bent at the elbow and pump opposite the legs like a runner's, with the
// two cleavers held at different angles so they read as two weapons instead of one level bar across the body.
// The run plays on the spot, so an engine moves the sprite at `meta.locomotion.speed` (90 px/s at 60 fps) and the
// planted foot does not skate.
//
// One full loop is one stride (two steps) over 32 frames at 60 fps (0.533 s), the same cadence as movement/walk and
// movement/run.
const FPS = 60;
const FRAMES = 32;
const D = FRAMES / FPS;
const FRONT = 6.0; // how far in front of the hip a foot lands at touchdown
const BACK = 9.0; // how far behind the hip the leg reaches at toe-off — between the walk's 5.5 and the sprint's 10
// The figure is turned three-quarters to us, so the far hip sits ahead of the near one. Nudging the near foot back
// and the far foot forward splits the difference so both steps land evenly, as in the walk and run.
const FOOT_OFFSET = 1.6;
const STANCE_FRAMES = 10; // frames a foot is planted per step: 10 on the ground, then 6 of flight
const STANCE = STANCE_FRAMES / FRAMES;
const PLANTED = FRONT + BACK; // px a planted foot travels while it is on the floor: 15 px over 10 frames
const SPEED = (PLANTED * FPS) / STANCE_FRAMES; // px/s the sprite must move at so the planted foot does not skate: 90
const STRIDE = (SPEED * FRAMES) / FPS; // px in one stride (two steps, one full loop): 48
const STEP = STRIDE / 2; // px in one step (half a stride): 24

export const meta = {
  name: "Cleaver run",
  desc: `A grounded combat jog with two dragon cleavers carried in a natural bent-arm swing: moderate forward lean, clear rear extension, short flight, low feet. Move at ${SPEED} px/s.`,
  tags: ["movement", "run", "jog", "combat", "gait", "locomotion", "cleaver", "dragon", "dual-wield", "character", "cycle", "loop", "directional"],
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
// A jog sits between the walk and the sprint: the foot lands ahead of the hip and stays planted for ten frames,
// then the leg pushes back to a clear rear extension, folds under the hip without the sprint's hard heel kick,
// and swings forward again. The two steps leave six frames of flight between them, so there is a real float
// without the long airborne phase of a sprint. The foot lift is kept low — higher than the walk's skim, well
// below the sprint's high heel recovery.
const DEG = Math.PI / 180;
const SOLE = -4; // the rig's own standing foot height, so the leg keeps its length instead of folding up
const smooth = (u) => u * u * (3 - 2 * u);

// Midfoot/forefoot landing: the ball of the foot touches with the heel a little raised, lowers through the load,
// then rolls onto the toe for the drive. The curve is smooth through the 10 stance frames and meets the swing's
// 30 degree toe-off exactly.
const TOUCHDOWN_TOE = 12;
function stanceToe(k) {
  if (k < 1 / 3) return TOUCHDOWN_TOE - 8 * smooth(k * 3); // forefoot touches, heel lowers as the weight comes on
  return 4 + 26 * smooth((k - 1 / 3) * 1.5); // heel lifts and rolls onto the toe for push-off
}

// The swing, toe-off to touchdown: [x from the hip, height above the floor, toe angle]. The leg holds its
// extension for a beat after toe-off, folds up under the trailing thigh with a moderate heel lift, passes under
// the hip, then the knee drives through and the foot reaches slightly ahead of the landing spot and paws back into
// the forefoot landing. Resampled smoothly to the 22 airborne frames.
const SWING_KEYS = [
  [-BACK, 1.2, 30], // toe-off: boot rolling off the toe, still low behind the hip
  [-BACK - 0.1, 2.2, 32], // residual: hip extension finishes while the leg stays long
  [-7.8, 3.6, 30], // fold: knee bends and the boot starts to lift
  [-5.4, 5.6, 24], // heel recovery: boot comes up under the trailing thigh
  [-2.6, 6.4, 16], // passing: foot under the hip, at its highest
  [0.6, 6.3, 9], // knee drive: thigh comes through, foot starts forward
  [3.4, 5.7, 6], // knee in front, shin unfolding
  [5.2, 4.6, 6], // foot opens forward under the descending thigh
  [6.2, 3.4, 8], // reach: foot slightly ahead of the landing spot
  [6.6, 2.3, 10], // paw: foot starts back toward the landing spot
  [6.4, 1.2, 12], // last airborne pose: dropping in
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
// The jog carries the chest at a steady forward pitch of about 8-11 degrees — less than the sprint's drive and
// far less than a crouched charge — with the hips over the planted foot and the head carried up on a live neck,
// chin level and eyes ahead. The bob is keyed: a quick drop into compression, a short hold over the planted leg,
// a rise through toe-off, then a float at the top of the short flight before falling into the next contact. The
// shoulders rock and turn with the pumping arms and the head counter-rolls a beat behind them.
const LEAN_KEYS = [
  [0, 1.9], // contact: ~8 degrees
  [0.22, 1.75], // compression: chest dips a hair over the planted leg
  [0.5, 1.95], // mid-stance
  [0.625, 2.05], // toe-off: chest drives forward
  [0.8, 2.15], // flight peak
  [0.93, 2.0], // late flight: chest eases back for the next contact
];
// Vertical bob over one step, +1 at the low and -1 at the flight peak.
const BOB_KEYS = [
  [0, 0.0], // contact: mid height
  [0.16, 1.0], // compression: quick drop onto the planted leg
  [0.34, 0.85], // hold the low through mid-stance
  [0.62, 0.0], // toe-off: rising
  [0.8, -1.0], // flight peak
  [0.9, -0.8], // float at the top
  [0.96, -0.3], // falling into the next contact
];
const TURN = 0.55; // chest facing, a little more in profile than the sprint's 36 degrees
const SWAY = 0.25; // px the hips shift over the planted foot
const SHOULDER_SWAY = 0.4; // px the shoulders rock with the arm swing
const TWIST = 0.12; // radians the chest turns against the hips, driven by the arm swing
const HIP_TWIST = 0.10; // radians the hips turn with the legs, opposite the chest
const ROLL = 0.045; // radians the shoulder line rolls with the arm drive
const HEAD_ROLL = 0.18; // how much the head counter-rolls to stay level, delayed behind the shoulders
const NECK = 0.35; // px the neck carries the head up over the bob
const HY = -0.2; // chin level, eyes ahead
const BOB_MID = 0.85; // px of base crouch: upright enough to read as a jog, not a squat
const BOB_AMP = 0.7; // px the hips sink at mid-stance and rise through flight (1.4 px of bob)
const BODY_LAG = 1.2 / FRAMES; // frames the shoulders trail the arm drive
const HEAD_LAG = 2.0 / FRAMES; // frames the head trails the shoulders so the gaze stays steady

// The arms pump in strict opposition to the legs on a smooth periodic curve, one full swing per stride. The near
// arm is back at near contact, drives forward through toe-off and peaks in the flight after it, then returns
// through the other stance; the far arm does the same half a stride later.
const ARM_KEYS = [
  [0, -0.85], // near contact: near arm back, far arm forward
  [0.1, -0.5], // near compression: starting to drive forward
  [0.24, 0.45], // driving through stance
  [0.38, 0.95], // early flight: forward peak
  [0.5, 0.55], // far contact: still forward, returning
  [0.6, 0.1], // far compression: passing back
  [0.74, -0.55], // far toe-off: near arm swinging back
  [0.88, -0.95], // late flight: back peak
];
const armSwing = (u) => periodicCurve(u, ARM_KEYS);

function bodyAt(u) {
  const phase = u * Math.PI * 2;
  const v = (u * 2) % 1; // step phase, 0 at touchdown
  const wave = periodicCurve(v, BOB_KEYS); // +1 at compression, -1 at flight peak
  const lean = periodicCurve(v, LEAN_KEYS);
  const arm = armSwing(u - BODY_LAG); // shoulders trail the arm drive
  const headArm = armSwing(u - HEAD_LAG);
  return {
    crouch: BOB_MID + BOB_AMP * wave,
    lean,
    hipX: -Math.sin(phase) * SWAY,
    sway: arm * SHOULDER_SWAY,
    roll: arm * ROLL,
    hipTurn: TURN + Math.sin(phase) * HIP_TWIST,
    turn: TURN - arm * TWIST,
    hy: HY + 0.14 * Math.sin(phase - 0.45),
    hx: -HEAD_ROLL * headArm,
    neck: NECK + 0.1 * wave,
    x: 0,
  };
}

// The body and legs without the arms: the torso is solved from this alone, then the hands are placed.
function bodyPose(u) {
  const near = foot(u), far = foot((u + 0.5) % 1), body = bodyAt(u);
  // The boots follow the hips, but only partly: the feet point mostly down the lane instead of splaying out with
  // the three-quarter turn of the body.
  const footTurn = body.hipTurn * 0.6, BOOT_ALIGN = 0.85;
  return {
    ...STAND_POSE,
    clean: true, // three-frame despike across the loop: removes 1-frame pixel flicker at 60 fps
    ...body,
    ffx: near.x - FOOT_OFFSET, ffy: near.y, ffyaw: (footTurn + 10 * DEG) * BOOT_ALIGN,
    fbx: far.x + FOOT_OFFSET, fby: far.y, fbyaw: (footTurn - 10 * DEG) * BOOT_ALIGN,
    // always a number: leaving the 0 out makes the runtime fill the missing key from the next pose, popping the toe
    toeF: near.toe,
    toeB: far.toe,
  };
}

// Loop-average chest x: the hands follow only part of the chest's side-to-side sway, so the torso rock does not
// cancel the horizontal arm swing and both hands travel evenly.
const CHEST_X = (() => {
  let s = 0;
  for (let i = 0; i < FRAMES; i++) s += skeleton(bodyPose(i / FRAMES)).joints.chest[0];
  return s / FRAMES;
})();

// ---- the carry
// Natural bent-arm jog: the arms swing in opposite phase and mirror each other like the sprint's, both hands riding
// at waist/lower-rib height with the elbows bent around 80-115 degrees and each hand travelling on a shallow arc
// from behind the hip to in front of it opposite the legs. The far hand sits a little ahead of the near one for the
// three-quarter view. The cleavers are staggered in angle so they read as two weapons: the near cleaver is carried
// near level, tipped slightly up-forward like a staff held in the fist, while the far cleaver is raised diagonally
// up-forward behind the body. Both blades rock together with the stride, keeping a steady gap between them, and
// their tips lag the motion horizontally and vertically so the heavy blades follow through as the arms pump.
const CARRY = { near: { x: 0.5, y: 8.6, z: 4.8 }, far: { x: 3.2, y: 8.6, z: -4.2 } }; // offsets from the chest joint
const SWING_NEAR = 5.0; // px the near hand swings forward/back on the arc
const SWING_FAR = 5.0; // px the far hand swings — the same as the near, so the two arms pump symmetrically
const LIFT_NEAR = 1.6; // px the near hand rises as it drives forward
const LIFT_FAR = 1.6; // px the far hand rises — the same as the near, so the two arms pump symmetrically
const ARC_DIP = 0.6; // px the hand dips as it passes through the middle of the swing
const ARM_LAG_N = 0.03; // cycles the near hand trails the leg phase
const ARM_LAG_F = 0.03; // the far hand trails the same, so the two arms stay exact mirrors
const CHEST_X_FOLLOW = 0.4; // how much of the chest's x sway the hands ride along with
const BLADE_NEAR = 0.06; // radians: near blade carried near level, tipped slightly up-forward (about +3 degrees)
const BLADE_FAR = 0.78; // radians: far blade raised diagonally up-forward, clear of the near blade
const TILT = 0.1; // radians both blades rock up and down together with the stride, keeping a steady gap between them
const YAW = 0.05; // radians both blade tips lag the swing's horizontal motion
const DROOP = 0.04; // radians both blade tips rock with the body's vertical bounce
const ANGLE_STEP = 0.05; // radians (~2.9 degrees): blades snap to a few cleaned sprites, held for several frames
const snapAngle = (a) => Math.round(a / ANGLE_STEP) * ANGLE_STEP;

/** Hand offsets and blade angles at stride phase u (0..1): chest anchor plus the lagged arm/cleaver motion. */
function carryAt(u) {
  const phase = u * Math.PI * 2;
  const sN = armSwing(u - ARM_LAG_N), sF = -armSwing(u - ARM_LAG_F);
  const arcN = Math.max(0, 1 - sN * sN), arcF = Math.max(0, 1 - sF * sF);
  const velN = Math.sin(phase - ARM_LAG_N * Math.PI * 2); // the swing's forward speed, shared by both blades
  const rise = Math.sin(phase * 2 - 0.9); // the body's bounce, used to make the blade tips droop a beat behind
  return {
    near: [
      CARRY.near.x + SWING_NEAR * sN,
      CARRY.near.y - LIFT_NEAR * sN + ARC_DIP * arcN,
    ],
    far: [
      CARRY.far.x + SWING_FAR * sF,
      CARRY.far.y - LIFT_FAR * sF + ARC_DIP * arcF,
    ],
    aNear: BLADE_NEAR + TILT * sN + YAW * velN + DROOP * rise,
    aFar: BLADE_FAR + TILT * sN + YAW * velN + DROOP * rise,
  };
}

function poseAt(u) {
  const q = bodyPose(u), carry = carryAt(u);
  // The torso is solved from the body alone; the hands then follow the chest joint (only part of its x sway) and
  // carry their own bent-arm swing, so the carry stays natural while the shoulders pump with the stride.
  const chest = skeleton(q).joints.chest;
  const chestX = CHEST_X + CHEST_X_FOLLOW * (chest[0] - CHEST_X);
  q.fx = +(chestX + carry.near[0]).toFixed(3);
  q.fy = +(chest[1] + carry.near[1]).toFixed(3);
  q.fz = CARRY.near.z;
  q.bx = +(chestX + carry.far[0]).toFixed(3);
  q.by = +(chest[1] + carry.far[1]).toFixed(3);
  q.bz = CARRY.far.z;
  return q;
}

// The named keyframes stored with the asset: the contacts, compressions, toe-offs and flight peaks of both steps.
const PHASES = [
  [0, "Near contact"],
  [2, "Near compression"],
  [STANCE_FRAMES, "Near toe-off"],
  [13, "Flight (near)"],
  [16, "Far contact"],
  [18, "Far compression"],
  [16 + STANCE_FRAMES, "Far toe-off"],
  [29, "Flight (far)"],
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

// ---- clean cleaver layers
// The rig body gets a three-frame despike from `clean: true`, but the cleavers are drawn here, outside that pass.
// Pre-render each loop frame's two cleavers as cleaned pixel lists (notches filled, stray pixels dropped, blade
// angles snapped to ANGLE_STEP) at despiked whole-pixel hand anchors, then apply the same cyclic three-frame
// despike to the pixels. On exact frames the cleaned lists are replayed so the blades stay crisp and still; off-grid
// times fall back to the same cleaned sprites drawn live.
const CLEAN = (() => {
  const hands = Array.from({ length: FRAMES }, (_, i) => cleaverHands(poseAt(i / FRAMES)));
  const anchor = (get) => despikeLoop(hands.map(get));
  const nearX = anchor((h) => h.near[0]), nearY = anchor((h) => h.near[1]);
  const farX = anchor((h) => h.far[0]), farY = anchor((h) => h.far[1]);
  const layer = (side) => despikeCleaverFrames(Array.from({ length: FRAMES }, (_, i) => {
    const c = carryAt(i / FRAMES);
    const x = side === "near" ? nearX[i] : farX[i], y = side === "near" ? nearY[i] : farY[i];
    const a = snapAngle(side === "near" ? c.aNear : c.aFar);
    return cleaverPixels(a).map(([dx, dy, idx]) => [x + dx, y + dy, idx]);
  }));
  return { near: layer("near"), far: layer("far") };
})();
const frameOf = (t) => {
  const at = phaseOf(t) * FRAMES, fi = Math.round(at);
  return Math.abs(at - fi) < 1e-3 ? ((fi % FRAMES) + FRAMES) % FRAMES : -1;
};
const drawLayer = (p, pixels, C) => { for (const [x, y, i] of pixels) p.px(x, y, C[i]); };
const drawLive = (p, hand, angle, C) => {
  for (const [dx, dy, i] of cleaverPixels(snapAngle(angle))) p.px(hand[0] + dx, hand[1] + dy, C[i]);
};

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
  const C = pal(o), fi = frameOf(t);
  if (fi >= 0) { drawLayer(p, CLEAN.far[fi], C); return; }
  const h = handsAt(t);
  drawLive(p, h.far, carryAt(phaseOf(t)).aFar, C);
}

export function draw(p, t, o) {
  drawDust(p, t, o);
  const C = pal(o), fi = frameOf(t);
  if (fi >= 0) { drawLayer(p, CLEAN.near[fi], C); return; }
  const h = handsAt(t);
  drawLive(p, h.near, carryAt(phaseOf(t)).aNear, C);
}
