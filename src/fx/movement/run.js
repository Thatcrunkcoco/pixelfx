import { hex, lerp } from "../../core/index.js";
import { STAND_POSE, TURN } from "./_poses.js";

// A sprint-style run cycle: the faster gait of the movement set, on the same 80x56 canvas and pivot as movement/walk.
// He runs on the spot, so the cycle is in the body alone: an engine moves the sprite at `meta.locomotion.speed`
// (160 px/s at 60 fps) and the planted foot does not skate.
//
// Where the walk is upright and easy, the run is a real sprint: a forefoot contact under the body, a long rear-leg
// extension, a clear flight phase, the trailing heel snapping up toward the butt, a high knee drive, and bent arms
// pumping from chest height back past the hip. One full loop is one stride (two steps) over 32 frames at 60 fps
// (0.533 s): the 30 fps key poses are smoothly upsampled with in-between frames, so the long stride and the
// follow-through of the arms and torso read more smoothly without changing the stride's speed or timing.
const FPS = 60;
const FRAMES = 32;
const D = FRAMES / FPS;
const FRONT = 6.0; // how far in front of the hip a foot lands at touchdown
const BACK = 10.0; // how far behind the hip the leg extends at toe-off
// The figure is turned three-quarters to us, so the far hip sits about 3.5 px ahead of the near one. Nudging the
// near foot back and the far foot forward by this much gives both legs the same reach at full extension.
const FOOT_OFFSET = 1.7;
const STANCE_FRAMES = 6; // frames a foot is planted per step: 6 on the ground, then 10 frames of flight
const STANCE = STANCE_FRAMES / FRAMES;
const PLANTED = FRONT + BACK; // px a planted foot travels while it is on the floor: 16 px over 6 frames
const SPEED = (PLANTED * FPS) / STANCE_FRAMES; // px/s the sprite must move at so the planted foot does not skate: 160
const STRIDE = (SPEED * FRAMES) / FPS; // px in one stride (two steps, one full loop): 85.33
const STEP = STRIDE / 2; // px in one step (half a stride): 42.67; the planted foot covers 16, the flight the rest
const SIDE = 40; // room for the stride either side of the feet
const TOP = 46; // room above the feet for the crown and the lifted arms

export const meta = {
  name: "Run",
  desc: `A sprint-style run cycle on the spot: long stride, forefoot landing, rear extension, heel recovery, high knee and a clear flight phase. Move at ${SPEED} px/s.`,
  tags: ["movement", "run", "sprint", "gait", "locomotion", "character", "cycle", "loop", "directional"],
  size: [SIDE * 2, TOP + 10],
  origin: [SIDE, TOP + 10], // the feet, same pivot as movement/walk
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  // The run plays on the spot: move the sprite yourself at `speed` px/s or the planted foot skates. `step` is the
  // distance covered in one step (half a stride) and `stepFrames` the frames between footfalls; the planted foot
  // itself covers 16 px of the 42.67 px step in its 6 stance frames, and the remaining 26.67 px is the flight phase.
  locomotion: { speed: SPEED, step: STEP, stride: STRIDE, stepFrames: FRAMES / 2, strideFrames: FRAMES },
  options: {
    seed: 1,
    dust: "#a99dbb", // the same boot grey as the walk's dust
  },
};

// ---- the gait
// A sprint reads from four things: a brief contact under the body, a long flight phase, a fully extended push-off
// behind the hip, and the heel snapping up as the knee drives through, with the arms pumping bent instead of hanging.
// The legs are placed by where they are in their own stride (as in the walk), the hands ride opposite them, and the
// body rises through flight and gives at mid-stance. The stride length comes from rear extension and flight, not from
// overreaching the front foot.
const DEG = Math.PI / 180;
const SOLE = -4; // the rig's own standing foot height, so the leg keeps its length instead of folding up

// The torso stays tall over the legs, the way the reference runner carries himself: a forward lean of about 10-13
// degrees with a small elastic change through the stride. The shoulder girdle is alive, driven by the arm swing:
// the shoulder on the forward-arm side comes forward and lifts while the opposite shoulder goes back and down, the
// chest turns against the hips with a one-frame follow-through, and the head counter-rolls a little behind it.
const LEAN = 2.7; // reference lean in rig units (about 12 degrees), used to counter-tilt the head
const LEAN_KEYS = [
  [0, 2.45], // contact: ~11 degrees
  [0.125, 2.35], // compression: ~10 degrees, tall over the support leg
  [0.375, 2.85], // toe-off: ~12 degrees
  [0.5, 3.0], // early flight: ~13 degrees
  [0.625, 2.95], // flight peak: ~13 degrees
  [0.8, 2.65], // late flight: ~11.5 degrees
];
const HEAD = -0.5;
const SWAY = 0.15; // px the hips shift over the planted foot, and back over the other
const SHOULDER_SWAY = 0.55; // px the shoulders follow the forward arm, with a slight counter-sway over the feet
const TWIST = 8.5 * DEG; // chest turn against the hips, driven by the arm swing
const HIP_TWIST = 4.5 * DEG; // hips turn with the legs, opposite the chest
const ROLL = 0.05; // radians the shoulder line rolls with the forward-arm drive
const HEAD_ROLL = 0.2; // how much the head counter-rolls to stay level, delayed behind the shoulders
const NECK = 0.35; // px the neck lifts over the compressed stance and sinks in flight, steadying the head over the bob
const BODY_LAG = 1 / FRAMES; // one 60 fps frame of follow-through: shoulders trail the arm drive
const BOOT_ALIGN = 0.8; // how much of the body's three-quarter turn the boots cancel to point down the lane

// Forefoot landing, heel dropping through the load, then rolling onto the toe for the drive. A sprint lands on the
// ball of the foot rather than reaching with the heel, so the contact starts with the heel already lifted. The curve
// is smooth through the 6 stance frames and meets the swing's 36 degree toe-off exactly.
const TOUCHDOWN_TOE = 20;
const smooth = (u) => u * u * (3 - 2 * u);
// Smooth periodic cubic through keys [[u, value], ...] in [0, 1): C1 continuous and seamless across the loop.
function periodicCurve(u, keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  u = ((u % 1) + 1) % 1;
  let i = n - 1;
  for (let j = 0; j < n; j++) if (u < xs[j]) { i = (j - 1 + n) % n; break; }
  const x0 = xs[i], x1 = i + 1 < n ? xs[i + 1] : xs[0] + 1, h = x1 - x0, t = (u - x0) / h;
  const y0 = ys[i], y1 = ys[(i + 1) % n];
  const slope = (j) => {
    const jj = (j + n) % n, xp = jj > 0 ? xs[jj - 1] : xs[n - 1] - 1, xn = jj + 1 < n ? xs[jj + 1] : xs[0] + 1;
    return ((jj + 1 < n ? ys[jj + 1] : ys[0]) - (jj > 0 ? ys[jj - 1] : ys[n - 1])) / (xn - xp);
  };
  const m0 = slope(i), m1 = slope(i + 1), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
}
function stanceToe(k) {
  if (k < 1 / 3) return 20 - 12 * smooth(k * 3); // forefoot touches, heel lowers as the weight comes onto it
  return 8 + 28 * smooth((k - 1 / 3) * 1.5); // heel lifts and rolls onto the toe for push-off
}

// The 30 fps key poses for the airborne swing, from toe-off to touchdown: [x from the hip, height above the floor,
// toe angle]. The leg holds its long extension behind the hip, folds the heel hard up toward the butt, then opens the
// knee as the thigh drives through: the shin hangs under the high knee instead of staying tucked against the thigh,
// and the foot reaches slightly ahead of its landing spot before pawing back under the body for the next forefoot
// landing. These 14 control rows are smoothly upsampled to 26 airborne frames at 60 fps, so the old 30 fps poses
// stay as the even frames and the odd frames are Catmull-Rom in-betweens.
const SWING_KEYS = [
  [-10.0, 2.6, 36], // toe-off: the leg is still long behind the hip, boot just off the floor
  [-10.2, 3.2, 42], // residual: hip extension finishes while the leg stays long
  [-10.0, 3.8, 44], // flight: the trailing leg stays extended behind the hip, heel just starting to lift
  [-6.8, 9.0, 40], // heel recovery: the knee folds and the boot snaps up
  [-3.2, 11.5, 32], // heel kick peaks as the thigh starts driving through
  [3.5, 7.0, 22], // passing: the knee comes forward and the shin begins to open
  [5.0, 6.2, 12], // knee drive: thigh rises while the shin stays folded
  [5.6, 6.6, 4], // peak knee lift: knee high, heel tucked under the thigh
  [4.7, 5.6, 8], // toe-off front leg: foot tucked back under the raised thigh
  [5.2, 5.2, 12], // shin begins to unfold as the thigh starts down
  [6.2, 4.2, 17], // flight: foot opens forward under the descending thigh
  [6.4, 2.8, 20], // foot reaches forward for the landing
  [6.1, 1.4, 21], // last airborne 30 fps pose before touchdown
  [FRONT, 0, TOUCHDOWN_TOE], // touchdown: the next stance begins
];
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function resampleSwing(keys, count) {
  const at = (i) => keys[Math.max(0, Math.min(keys.length - 1, i))];
  // the last key is touchdown, which is frame `count` of the swing, so new frame j sits at key index j*(n-1)/count
  return Array.from({ length: count }, (_, j) => {
    const s = (j * (keys.length - 1)) / count, i = Math.floor(s), f = s - i;
    return [0, 1, 2].map((c) => catmull(at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c], f));
  });
}
const SWING = resampleSwing(SWING_KEYS, FRAMES - STANCE_FRAMES);

// Where a foot is, u (0..1) through its own stride. Planted for the first STANCE of the stride, travelling back
// under the body at a steady pace; in the air for the rest, running through SWING and landing exactly where the
// next stance begins. The other foot is half a stride behind at all times, so the gap between one foot's stance and
// the other's is the flight phase.
function foot(u) {
  if (u < STANCE) {
    const k = u / STANCE; // planted: from FRONT of the hip to BACK behind it
    return { x: FRONT - k * (FRONT + BACK), y: SOLE, toe: stanceToe(k) };
  }
  const k = (u - STANCE) / (1 - STANCE); // in the air: from toe-off to the next touchdown
  if (k >= 1 - 1e-9) return { x: FRONT, y: SOLE, toe: TOUCHDOWN_TOE };
  const j = Math.min(SWING.length - 1, Math.round(k * SWING.length));
  const row = SWING[j];
  return { x: row[0], y: SOLE - row[1], toe: row[2] };
}

// The arms pump in strict opposition to the legs on a smooth periodic curve: no holds or snaps, the hands move
// through every frame. Each arm drives forward into toe-off, keeps moving through the flight, then returns through
// the other stance. The forward hand rides compact and high near chest height; the rear hand passes behind the hip.
// Both elbows stay bent around 75-100 degrees.
const ARM_KEYS = [
  [0, -0.8], // near contact: near arm back, far arm forward
  [0.0625, -0.5], // near compression: starting to drive forward
  [STANCE, 0.8], // near toe-off: near arm forward, far arm back
  [0.3125, 1.0], // flight (near): forward peak
  [0.5, 0.55], // far contact: still forward, returning
  [0.5625, 0.15], // far compression: passing back
  [0.6875, -0.65], // far toe-off: near arm back, far arm forward
  [0.8125, -0.98], // flight (far): back peak
];
const armSwing = (u) => periodicCurve(u, ARM_KEYS);
function arms(u) {
  const s = armSwing(u), f = -s; // near arm swing, far arm opposite
  const mid = (a) => (a + 1) * 0.5;
  const arc = Math.max(0, 1 - s * s); // passing hands dip a little instead of sliding on a straight chord
  return {
    // Near arm: back behind the hip -> compact high forward drive at chest height.
    near: { x: lerp(-3.0, 9.5, mid(s)), y: lerp(-20.5, -24.5, mid(s)) + arc * 0.7, z: 4.5 - 0.25 * s },
    // Far arm: behind the hip -> forward drive, a touch lower and wider in the three-quarter view. Passing close
    // to the torso keeps the elbow bent instead of straightening under the shoulder.
    far: { x: lerp(-1.0, 13.5, mid(f)) - arc * 3.5, y: lerp(-21.0, -21.0, mid(f)) + arc * 0.6, z: -4.5 + 0.25 * f },
  };
}

// The body rises through flight and gives at mid-stance: lowest at compression (v = 0.125), highest at flight peak
// (v = 0.625). The stance is taller than a squat: the hips stay close to standing height through contact and
// compression, so the support leg bends without folding under him, while the torso lean follows its own curve.
const BOB_MID = 0.8;
const BOB_AMP = 0.65;
function bodyAt(u) {
  const phase = u * Math.PI * 2;
  const v = (u * 2) % 1; // step phase, 0 at touchdown
  const wave = Math.cos((v - 0.125) * Math.PI * 2);
  const lean = periodicCurve(v, LEAN_KEYS);
  // Shoulders follow the arm swing with one frame of follow-through; the head trails the shoulder roll a little more.
  const arm = armSwing(u - BODY_LAG);
  const headArm = armSwing(u - BODY_LAG * 1.7);
  return {
    crouch: BOB_MID + BOB_AMP * wave,
    lean,
    hipX: -Math.sin(phase) * SWAY,
    sway: arm * SHOULDER_SWAY,
    roll: arm * ROLL,
    hipTurn: TURN + Math.sin(phase) * HIP_TWIST,
    turn: TURN - arm * TWIST,
    hy: HEAD + 0.16 * Math.sin(phase - 0.45) - (lean - LEAN) * 0.05,
    hx: -HEAD_ROLL * headArm,
    neck: NECK * wave,
    x: 0,
  };
}

function poseAt(u) {
  const near = foot(u), far = foot((u + 0.5) % 1), arm = arms(u), body = bodyAt(u);
  // The boots follow the hips, but only partly: a sprinter's feet point down the lane rather than splaying out
  // with the three-quarter turn of the body.
  const footTurn = body.hipTurn * 0.6;
  return {
    ...STAND_POSE,
    clean: true, // three-frame despike across the loop: removes 1-frame pixel flicker at 60 fps
    crouch: body.crouch,
    hipX: body.hipX,
    x: body.x,
    lean: body.lean,
    sway: body.sway,
    roll: body.roll,
    neck: body.neck,
    hipTurn: body.hipTurn,
    turn: body.turn,
    hy: body.hy,
    hx: body.hx,
    ffx: near.x - FOOT_OFFSET, ffy: near.y, ffyaw: (footTurn + 8 * DEG) * BOOT_ALIGN,
    fbx: far.x + FOOT_OFFSET, fby: far.y, fbyaw: (footTurn - 8 * DEG) * BOOT_ALIGN,
    fx: arm.near.x, fy: arm.near.y, fz: arm.near.z,
    bx: arm.far.x, by: arm.far.y, bz: arm.far.z,
    // always a number: leaving the 0 out makes the runtime fill the missing key from the next pose, popping the toe
    toeF: near.toe,
    toeB: far.toe,
  };
}

// The named keyframes stored with the asset: the contacts, compressions, toe-offs and flight peaks of both steps.
const PHASES = [
  [0, "Near contact"],
  [2, "Near compression"],
  [6, "Near toe-off"],
  [10, "Flight (near)"],
  [16, "Far contact"],
  [18, "Far compression"],
  [22, "Far toe-off"],
  [26, "Flight (far)"],
];
export const keyframes = PHASES.map(([frame, name]) => ({ name, t: frame * (D / FRAMES), pose: poseAt(frame / FRAMES) }));

// One key per frame of the loop, 32 at 60 fps. One stride leads with each foot and returns to exactly where it
// began, so frame 32 is frame 0 by construction and the run continues the same however it is driven.
const STEPS = FRAMES;
export const act = {
  poses: Array.from({ length: STEPS + 1 }, (_, i) => [i * (D / STEPS), poseAt((i % STEPS) / STEPS)]),
};

// A little dust kicked off each boot at touchdown and again as the toe drives off the floor: short-lived specks
// that drift back and die. Every puff is a function of the loop's phase, so t and t + D draw the same pixels and
// the loop has no seam.
// The push-off puff fires two-thirds of the way through stance, at the same instant as the 30 fps version.
const PUSH_U = STANCE * (2 / 3);
const PUSH_T = PUSH_U * D;
const PUSH_X = FRONT - (2 / 3) * (FRONT + BACK);
const PUFFS = [
  { t: 0, x: FRONT - FOOT_OFFSET, n: 5, sp: 5 }, // near boot lands forward
  { t: PUSH_T, x: PUSH_X - FOOT_OFFSET, n: 4, sp: 7 }, // near boot pushes off
  { t: D / 2, x: FRONT + FOOT_OFFSET, n: 5, sp: 5 }, // far boot lands forward, half a stride later
  { t: D / 2 + PUSH_T, x: PUSH_X + FOOT_OFFSET, n: 4, sp: 7 }, // far boot pushes off
];
const PUFF_LIFE = 0.24;

// The effect's own art: the dust. The run itself is the act, and an engine exports that as the body's motion, so
// there is nothing else on the canvas to draw — no glow or particle over him to invent for the sake of it.
export function draw(p, t, o) {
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
