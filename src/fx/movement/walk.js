import { hex } from "../../core/index.js";

// A walk cycle: what the character does between two places, on its own, as an asset. Like status/haste's run it is a
// short gait repeated by phase, so a loop of it never seams. Unlike the run it is a walk: a slower cadence, a longer
// stride, and the bob and the push-off that separate a walk from a body posing.
//
// He walks on the spot: the cycle is in the body alone, so it is the form an engine wants — a sheet you move yourself
// at the speed in `meta.locomotion` (41.25 px/s at 60 fps), or the planted foot skates. The gallery's own floor stands
// under him.
//
// Built from core's primitives only. Nothing here is borrowed from Sprite Fusion's files.
// One full loop: one stride (two steps) over 32 frames at 60 fps. The near foot lands at frame 0 and again at frame
// 32, the far one lands half-way between, so 32 frames already bring the body back to exactly where it began and the
// walk keeps going whichever way it is driven. 32 is also an exact frame count, so every key lands on a rendered frame.
const FPS = 60;
const FRAMES = 32;
const D = FRAMES / FPS;
const REACH = 5.5; // how far in front of and behind the hip a foot goes
const STEP = REACH * 2; // px a planted foot travels in one step (half a stride), from +REACH to -REACH
const STRIDE = STEP * 2; // px in one stride (two steps), the full loop
const SPEED = STRIDE / D; // px/s the sprite must move at so the planted foot does not skate: 41.25 at 60 fps
const SIDE = 40; // room for the stride either side of the feet
const TOP = 46; // room above the feet for the crown

export const meta = {
  name: "Walk",
  desc: `A walk cycle on the spot: heel down, weight down, the back leg swings through, the toe pushes off, then the other side. Move the sprite at ${SPEED} px/s.`,
  tags: ["movement", "walk", "gait", "locomotion", "character", "cycle", "loop", "directional"],
  size: [SIDE * 2, TOP + 10],
  origin: [SIDE, TOP + 10], // the feet, 10 px above the canvas's bottom
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  // The walk plays on the spot: move the sprite yourself at `speed` px/s or the planted foot skates. Published here
  // (and in a sprite sheet's `meta.pixelfx.locomotion`) because it is the one number an integrator cannot guess.
  locomotion: { speed: SPEED, step: STEP, stride: STRIDE, stepFrames: FRAMES / 2, strideFrames: FRAMES },
  options: {
    seed: 1,
    dust: "#a99dbb", // the grey of the boot's dust
  },
};

// ---- the gait
// An arm reaches about 15 px from its shoulder and a leg 17 px, and bones don't stretch, so every hand and foot here
// stays inside that reach. `lean` is what the chest takes from the hips. The rig turns a lean into an angle of
// atan2(lean, 13), so the walk's values are read as degrees: lean 1 is about 4.4°, lean 2 about 8.7°, lean 3 about
// 13°. A casual walk carries a little weight forward — the chest a touch ahead of the hips and the head stacked over
// the front foot — so the body sits around 8-9° and gives a few degrees more as the weight lands. Above about 20° it
// stops reading as a walk and starts reading as a lean into a run, which is `status/haste`'s job.
// The reference (Slynyrd's 8-frame cycle) holds its torso DEAD VERTICAL through the whole walk: the pelvis-to-neck
// column does not tilt at all, and the figure's height lives entirely in the legs. Ours leaned 9.3 degrees, which is
// what made it read as trudging rather than strolling. `lean` 0 is the rig's standing, upright value.
const BASE = { lean: 0, ffx: 7, fbx: -7, fx: 3, fy: -17, bx: -5, by: -17 };
const DEG = Math.PI / 180;
// The chest's default facing, from the rig (M.turn). Pinned here because the walk now rocks the chest against the
// hips, and leaving `turn` unset would let the rig infer it from the hands — which are the very thing that moves.
const TURN = 36 * DEG;

// The four shapes of a step. The whole cycle is these eight times, in order: contact, down, pass, up, then the same
// four mirrored for the other foot. Each key is two 12 fps beats apart, which is what gives the step its rhythm.
//
// Contact: the near foot reaches out and lands, the far one is behind on its toe, and the arms are opposite the legs.
// This is the only moment both feet are down at once.
const CONTACT = { crouch: 2, lean: 3, ffx: 10, ffy: 0, fbx: -10, fby: -2, toeB: true, fx: -6, fy: -13, bx: 10, by: -14 };
// Down: the weight drops onto the near leg, the hips give under it, and the far heel lifts.
const DOWN = { crouch: 5, lean: 4, ffx: 10, ffy: 0, fbx: -6, fby: -4, toeB: true, fx: -2, fy: -15, bx: 8, by: -15 };
// Pass: the far leg swings through under the body with the knee up and the foot well clear of the floor, the hips
// ride highest, and the arms cross neutral.
const PASS = { crouch: 0, lean: 2, ffx: 2, ffy: 0, fbx: -3, fby: -7, toeF: true, fx: 3, fy: -17, bx: 2, by: -17 };
// Up: the far foot reaches forward for the second half's contact, the near one rolls onto its toe, the arms swing out
// the other way.
const UP = { crouch: 1, lean: 3, ffx: -2, ffy: -2, toeB: true, fbx: 7, fby: -2, fx: 9, fy: -15, bx: -5, by: -14 };

// The other half of the cycle: feet and hands traded, the toe flag with them. Write four poses, get eight.
function mirrored(p) {
  const out = { ...p, ffx: p.fbx, ffy: p.fby, fbx: p.ffx, fby: p.ffy, fx: p.bx, fy: p.by, bx: p.fx, by: p.fy };
  delete out.toeF;
  delete out.toeB;
  if (p.toeF) out.toeB = true;
  if (p.toeB) out.toeF = true;
  return out;
}
const SHAPES = [CONTACT, DOWN, PASS, UP, CONTACT]; // contact closes the step: the next half begins from it

// ---- the feet and hands, from the phase alone
// A walking foot does two things and only two: it is planted (and holds still in the world while the body passes over
// it), or it is in the air, travelling from behind the hip to in front of it. Blending four shapes' feet instead
// gives keys where a planted foot drifts a pixel and a swinging one stalls — motion in the numbers, the same picture
// on screen. So each foot is placed by where it is in its own stance, and a foot's stance is exactly half a stride.
//
// A leg is thigh + shin = 16.8 px, and the foot at rest already hangs 16.8 of that from the hip — so a foot can only
// travel as far as the body lets the hips sink. That sets the stride: with the feet further apart the legs hold the
// hips at one height for most of the stride and there is nowhere for the body's rise and fall to go.
// ±8 px gives a 16 px stride, a longer, more laid-back step than ±7's 14, and still leaves the hips their 2 px of bob
// (measured: 16.82 px of the leg's 16.9 at contact, so the leg is long but not locked — the knee still bends 14° at
// contact and 24° at pass). Going much past 8 buys distance by straightening the leg and stiffening the gait.
// The figure is turned three-quarters to us, so its hips are not side by side in x: the near hip sits about 1.65 px
// behind the far one. Feet placed at ±REACH therefore stretch the near leg further at a near-foot contact than the
// far leg at a far-foot contact (7.15 px vs 3.85 px), and the knees read differently on the two steps (11° vs 40°).
// Nudging each foot towards its own hip (near foot left, far foot right) splits the difference: about half the
// 1.65 px, which evens the knees to 21°/36° while keeping the stride widths close (9.6 vs 12.4 px instead of 7.7/14.3
// for the full offset, which read as a limp).
const FOOT_OFFSET = 0.7;
const STANCE = 0.5; // the share of a stride a foot is on the ground: half, so one lands as the other lifts
// A planted foot travels from +REACH to -REACH at a constant speed: STEP px over half a stride (stepFrames at 30 fps).
// The walk plays on the spot, so an engine that moves the sprite must match SPEED — the numbers are in `meta.locomotion`.
const LIFT = 4; // how high a swinging foot clears the floor: a casual walk skims, it does not pick its feet up
// The rig's own standing pose holds the foot 4 px above the floor (STAND: ffy -4). A foot dropped flat to 0 asks
// the leg to reach 4 px further than it has, which folds the knee right up and drags the hips down with it. Keeping
// the foot where the rig puts a standing foot keeps the legs long and the knees open.
const SOLE = -4;
// The hips stand where the rig puts a standing figure: a large crouch sinks him into a kneel, which is not a walk.
// The body belongs at its standing height and a little below, and the bob is written under that.
const SINK = 0; // standing height: the hips ride the bob, and never sink into a squat
const smooth = (u) => u * u * (3 - 2 * u);

/**
 * How far the boot is rolled at `u` through its own stride, in degrees: negative is the toe lifted for the heel strike,
 * positive is the heel lifted and the weight on the toe. The rig already accepts a number for `toeF`/`toeB` and keeps
 * the boot above the floor, so the foot can roll through the step instead of snapping flat-to-55°.
 * `u = 0` is landing, `u = STANCE` is toe-off, `u = 1` is the next landing.
 */
function toeAngle(u) {
  if (u < 0.12) return -18 * (1 - u / 0.12); // heel strike: toe up, rolling flat
  if (u < 0.34) return 0; // flat, taking the weight
  if (u < STANCE) return 42 * ((u - 0.34) / (STANCE - 0.34)); // heel lifts, rolling onto the toe
  if (u < 0.62) return 42; // toe-off, heel well up
  if (u < 0.86) return 42 * (1 - (u - 0.62) / (0.86 - 0.62)); // relaxes in the air
  return -18 * ((u - 0.86) / (1 - 0.86)); // toe lifts ready for the heel strike
}

/**
 * Where a foot is, `u` (0..1) through its own stride. It is planted for the first half, travelling back under the
 * body at a steady pace — the mirror of the world moving past — and in the air for the second, coming from behind
 * the hip, up over the top and out to the front, landing exactly where the next stance begins. `u = 0` is its
 * landing, and the other foot is half a stride away at every moment, so the two never drift apart.
 */
function foot(u) {
  const toe = toeAngle(u);
  if (u < STANCE) {
    const k = u / STANCE; // planted: from in front of the hip to REACH behind it
    return { x: REACH - k * REACH * 2, y: SOLE, toe };
  }
  const k = smooth((u - STANCE) / (1 - STANCE)); // in the air: from behind the hip to in front of it
  return { x: -REACH + k * REACH * 2, y: SOLE - Math.sin(Math.PI * k) * LIFT, toe };
}

// The arms swing opposite each other and opposite the legs — the near arm forward as the near LEG goes back. A
// walking hand hangs close to the hip and travels in a shallow arc, and the rig bends an elbow least when the hand
// is about 60-70% of the arm's length from the shoulder: hands held up at chest height (which the walk used to do)
// fold the elbow shut, so these sit low, near the hip, with the arm only gently bent.
//
// `back` is 0 when the near arm is at its most forward and 1 when it is most back.
// `footAt` is where the near foot is in its stride, 0..1. The arm is driven from the foot itself rather than from
// its own sine: a walk's arm swings once per step, the same rate as that foot, and the hand is full forward exactly
// as the foot is full back. Taking the value from the foot cannot drift out of step the way a hand-picked wave did.
//
// The swing is slightly narrowed, and the hand travels on an ARC, not a line. This is the one thing every animation
// source agrees on — "the arms swing on arcs from the shoulder, never in straight lines" — and our hand only bowed
// 1.9 px off a straight chord across a 12 px swing. A hand sliding on a line reads as a rod being pushed; a hand
// riding an arc reads as a limb.
//
// The arc's shape comes from the elbow, not from a sine. A straight arm pivots like a pendulum: highest at the ends of
// the swing, lowest at the middle. A bent arm shortens with that sag, so the hand comes inward and down at the extremes
// — which is the egg-shaped path a real walk makes. `sag` is that shortening: 0 at mid-swing, most at both ends.
//
// The two arms are not exact mirrors: the far hand swings shorter and sits closer in. Its shoulder is further round the
// turn, so the same hand position is much further from it, and at the near arm's swing the far arm ran to 14.98 of its
// 15 px — the solve straightened it and the bend pinned at 5 degrees. Held in, it keeps a hinge.
//
// The arm passes in front of the leg, and that is correct: the near hand sits at z 4.5 against the near knee's 2.4-4.2,
// so the depth buffer already draws the arm over the thigh exactly as the reference does (its near arm overlaps its near
// leg by 86 pixels on its pass frame). An earlier version pushed the hand towards the viewer to "clear" the leg, which
// only flattened the swing — the overlap was never a bug.
function hand(footAt) {
  // the near foot is furthest forward at footAt 0 and furthest back at footAt STANCE
  const phase = footAt * Math.PI * 2;
  const swing = -Math.cos(phase); // -1 when the foot is forward (hand back), +1 when it is back
  const sag = Math.abs(swing); // 0 at mid-swing, 1 at either extreme: how far round the arc the hand has come
  const lag = -Math.sin(phase); // the hinge's direction: the forearm extends going out, folds coming back
  return {
    // Forward and back on the arc, riding up at the ends of the swing and dropping through the middle. The swing is
    // measured from Slynyrd's cycle: its near hand travels -30..+51 px across a 399 px figure (20% of height), and the
    // sweep is not symmetric — the arm reaches well forward of the body and only a little behind it (its angle runs
    // -5 to +22 degrees from vertical). The shoulder now sways with the hips (the sway moved into `hipX`), which adds
    // to the arm's angle against the body, so the swing is trimmed to keep the same measured sweep: -8..22°.
    //
    // The hands ride a little higher than they used to (16 -> 15 px below the shoulder line, less lag and sag): held
    // low, the near hand came within 10.7 px of its shoulder at the back of the swing and the elbow folded to a 91°
    // right angle. Raised, the 3D elbow stays in a relaxed 105..136° (near) and 113..129° (far) instead of 91..132° and
    // 101..123°, and the swing and travel (18% of height) are unchanged.
    near: { x: -1.8 + swing * 3.6, y: -15 + lag * 1.2 - sag * 0.3, z: 4.5 },
    far: { x: 1.8 - swing * 3.6, y: -15 - lag * 0.6 - sag * 0.3, z: -4.5 },
  };
}

// ---- the keys
// One key per frame of the loop, 32 of them at 60 fps. One stride leads with each foot and returns to exactly where it
// began, so frame 32 is frame 0 by construction and the walk continues the same however it is driven. The feet are
// placed by their own stance (see `foot`), the hands swing opposite them, and the shapes supply only the rise and fall
// of the body over the top. `clean` adds a cyclic three-frame despike so the 60 fps outline does not flicker.
const STEPS = FRAMES; // one key per frame

// ---- the body's movement over the legs
// A walk's hips are not driven by the four shapes; they ride the body up and down over the stance leg and lean once
// from side to side over the foot that is carrying it, which is most of what makes a walk look like a walk rather
// than a body posing.
//
//   · the bob has one rise and one fall a step: LOWEST at contact and through the down, HIGHEST at pass, and half-way
//     back at the swing
//   · the sway has one: the body leans over the foot that is carrying it
//
// How much bob is measured, not guessed. Slynyrd's Pixelblog 50 8-frame reference moves its head 8 px on a 399 px
// figure — 2.0% of its height — with the low at contact/down, the peak at pass and the swing half-way down. Slynyrd
// notes the shape is a TRIANGLE wave, not a sine: a sine's even rise and fall reads as floating, while a linear rise
// and fall reads as energy.
//
// The low is not free: the leg reaches the outstretched foot at contact, which puts the hips BOB_LOW below standing.
// The high is set by the leg's straightness, not by the reference's 2.0%: at pass the hip-to-ankle distance is only
// 16.1 px of the leg's 16.9, so holding the hips at BOB_HIGH 0.36 folded the stance knee 30-43° all through stance
// (3D interior 131-158°) while the reference's planted leg is straight (a few degrees). Raising the pass to -0.39
// (hips 0.39 px above standing) puts the knee at the rig's straight-leg limit (169°) at pass and keeps it ~145-169°
// through stance; BOB_LOW 0.87 is where the contact leg already reaches its limit, so the solver does not have to
// sink the pelvis. The bob is then 1.24 px = 3.3% of height, but the drawn head still moves 1 px, the same as before.
const BOB_LOW = 0.87; // px below standing at contact — the leg's reach to the outstretched front foot
const BOB_HIGH = -0.39; // px below standing at pass — negative: the hips ride just above standing to straighten the leg
const SWAY = 0.4; // px the hips lean over the planted foot, and back over the other
// Upper-body follow-through: the shoulders trail the arm swing by a frame, the chest turns against the hips, and the
// head counter-rolls a little behind them. Kept subtle for an easy stroll rather than a sprint pump.
const BODY_LAG = 1 / FRAMES; // one 60 fps frame
const SHOULDER_SWAY = 0.45; // px the shoulders follow the forward arm
const TWIST = 5.5 * DEG; // chest turn against the hips, driven by the arm swing
const ROLL = 0.04; // radians the shoulder line rolls with the arm drive
const HEAD_ROLL = 0.12; // how much the head counter-rolls, delayed behind the shoulders
const LEAN_BREATH = 0.35; // rig lean units (~1.5 degrees) of elastic rise through each pass
/**
 * How high the hips ride at `u` through a step, 0 (contact) to 1 (pass). A pure triangle, per Slynyrd: the hips rise
 * from the moment the foot lands, because any time spent flat at the low while the foot is coming under the body
 * leaves the leg slack and folds the knee.
 */
function liftAt(u) {
  const v = u % STANCE; // one step, half a stride
  const half = STANCE / 2; // pass is half-way through the step
  return v < half ? v / half : 1 - (v - half) / half;
}
function pelvisAt(u) {
  const lift = liftAt(u);
  // The lean is over the NEAR foot during the near half of the stride (u 0..0.5), so it is negative then and positive
  // over the far foot. It lives in `hipX`, which moves the pelvis over the feet — `x` moves the feet too, and a foot
  // that shifts while planted is the one thing a walk cycle must not do (it used to sway the whole sprite ±0.5 px,
  // rounded to a whole pixel, which hitched the planted foot by a pixel at mid-stance).
  return {
    crouch: BOB_LOW + (BOB_HIGH - BOB_LOW) * lift,
    hipX: -Math.sin(u * Math.PI * 2) * SWAY,
    x: 0,
  };
}
function poseAt(u) {
  // one stride per loop, the far foot half a stride behind the near: each is a continuous function of the phase,
  // so no key ever renames a foot and nothing jumps
  const near = foot(u), far = foot((u + 0.5) % 1);
  // The arms swing with the OPPOSITE foot: the near arm is forward when the near foot is back, and the near foot
  // is at its most back half a stride into its stance. Taking that straight from the foot's own phase means the
  // two can never drift into step, which is what a hand-picked sine got wrong before.
  const swing = hand(u), pelvis = pelvisAt(u);
  // Arm-driven shoulder follow-through: near arm forward (swing +1) turns the chest away from the viewer and lifts
  // the near shoulder; the head trails a little further behind.
  const arm = -Math.cos((u - BODY_LAG) * Math.PI * 2);
  const headArm = -Math.cos((u - BODY_LAG * 1.7) * Math.PI * 2);
  const q = {
    ...BASE,
    crouch: pelvis.crouch,
    hipX: pelvis.hipX,
    x: pelvis.x,
    // The lean is the walk's posture, not part of its bounce: it holds through the stride and tips a couple of
    // degrees further as the weight lands (contact), easing back as the hips ride up over the planted foot (pass).
    // `bob` is -1 at contact and +1 at pass, so the lean is greatest where the bob is lowest.
    // The spine stays nearly upright with a small elastic lift through each pass; no trudging forward lean.
    lean: BASE.lean + LEAN_BREATH * (0.5 - 0.5 * Math.cos(u * Math.PI * 4)),
    // The chest turns against the hips, driven by the arm swing with a frame of follow-through; the shoulder line
    // rolls and shifts slightly with the forward arm instead of the torso moving as one rigid block.
    sway: arm * SHOULDER_SWAY,
    roll: arm * ROLL,
    turn: TURN - arm * TWIST,
    // The head stays level, counter-rolling slightly behind the shoulders.
    hy: 0,
    hx: -HEAD_ROLL * headArm,
    ffx: near.x - FOOT_OFFSET, ffy: near.y,
    fbx: far.x + FOOT_OFFSET, fby: far.y,
    fx: swing.near.x, fy: swing.near.y, fz: swing.near.z,
    bx: swing.far.x, by: swing.far.y, bz: swing.far.z,
  };
  // toeF is the near foot and toeB the far one (the rig used to cross them; see rig's footAt). Always a number:
  // leaving the 0 out made the runtime's lerpPose fill the missing key from the NEXT pose, popping the toe 0.72 px.
  q.toeF = near.toe;
  q.toeB = far.toe;
  return q;
}

// The named keyframes stored with the asset: the four classic walk shapes on each side of the stride.
const PHASES = [
  [0, "Contact (near)"],
  [4, "Down (near)"],
  [8, "Pass (near)"],
  [12, "Up (near)"],
  [16, "Contact (far)"],
  [20, "Down (far)"],
  [24, "Pass (far)"],
  [28, "Up (far)"],
];
export const keyframes = PHASES.map(([frame, name]) => ({ name, t: frame * (D / FRAMES), pose: poseAt(frame / FRAMES) }));

export const act = {
  poses: Array.from({ length: STEPS + 1 }, (_, i) => {
    const u = (i % STEPS) / STEPS; // 0..1 around the whole loop, wrapping at STEPS so frame 0 and the last agree
    return [i * (D / STEPS), { ...poseAt(u), clean: true }];
  }),
};

// a little dust kicked off the planted boot at each heel strike: a block of short-lived specks that drift back and die
const PUFFS = [0, D / 2].map((t) => ({ t, x: 8 }));
const PUFF_LIFE = 0.3;

// The effect's own art: the dust. The walk itself is the act, and an engine exports that as the body's motion, so
// there is nothing else on the canvas to draw — no glow or particle over him to invent for the sake of it.
// Every puff is a function of the loop's phase, so t and t + D draw the same pixels and the loop has no seam.
export function draw(p, t, o) {
  const C = hex(o.dust ?? "#a99dbb"), D_ = meta.duration;
  for (const host of PUFFS) {
    const age = (((t - host.t) % D_) + D_) % D_;
    if (age > PUFF_LIFE) continue;
    const k = age / PUFF_LIFE, fade = 1 - k;
    // five specks, each with its own little drift, placed deterministically from its index
    for (let i = 0; i < 5; i++) {
      const dir = i % 2 ? -1 : 1, sp = 6 + i * 3;
      const x = host.x + dir * (2 + k * sp) + (i % 3) - 1;
      const y = -1 - k * (3 + i) + k * k * 2;
      p.dot(x, y, C, fade * (i < 2 ? 1 : 0.7));
    }
  }
}


