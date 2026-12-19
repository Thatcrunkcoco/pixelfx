import { hex } from "../../core/index.js";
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

// The torso is held forward through the whole stride: lean 4.4 is about 19 degrees, and the head is carried a little
// up (hy -0.5) so he looks ahead instead of at the floor. It is not a plank: the chest twists against the hips, the
// hips shift over the planted foot while the shoulders counter-sway to stay over the feet, the shoulder line rolls
// slightly toward the stance side, and the forward lean breathes a little behind the vertical bob.
const LEAN = 4.4;
const LEAN_SWING = 0.6; // how much the forward lean deepens at compression and lifts in flight
const LEAN_LAG = 0.6; // radians the lean breathes behind the bob (about three-quarters of a frame)
const HEAD = -0.5;
const SWAY = 0.55; // px the hips shift over the planted foot, and back over the other
const SHOULDER_SWAY = 0.65; // px the shoulders counter-sway relative to the hips, keeping them over the feet
const SWAY_LAG = 0.22; // radians of lag in the shoulder sway and roll (about half a frame)
const TWIST = 11 * DEG; // chest turn against the legs, either side of the rig's own facing
const HIP_TWIST = 6 * DEG; // hips turn with the legs, opposite the chest
const CHEST_LAG = 0.35; // radians the chest twist trails the hips (about nine-tenths of a frame)
const ROLL = 0.07; // radians the shoulder line rolls toward the stance side (4 degrees, enough to read at pixel size)
const HEAD_ROLL = 0.24; // how much the head counter-rolls to stay level
const NECK = 0.45; // px the neck lifts over the compressed stance and sinks in flight, steadying the head over the bob
const ARM_LAG = 1 / FRAMES; // one 60 fps frame of follow-through: the arms trail the legs instead of snapping with them
const BOOT_ALIGN = 0.8; // how much of the body's three-quarter turn the boots cancel to point down the lane

// Forefoot landing, heel dropping through the load, then rolling onto the toe for the drive. A sprint lands on the
// ball of the foot rather than reaching with the heel, so the contact starts with the heel already lifted. The curve
// is smooth through the 6 stance frames and meets the swing's 36 degree toe-off exactly.
const TOUCHDOWN_TOE = 20;
const smooth = (u) => u * u * (3 - 2 * u);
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
  [-10.5, 3.6, 42], // residual: hip extension finishes as the leg starts to fold
  [-8.5, 7.5, 44], // heel recovery: the knee folds and the boot snaps up
  [-5.0, 11.5, 40], // heel near the butt, thigh still under the hip
  [-2.5, 11.5, 32], // heel kick peaks as the thigh starts driving through
  [3.5, 7.0, 22], // passing: the knee comes forward and the shin begins to open
  [5.5, 5.5, 12], // knee drive: the shin unfolds under the rising thigh
  [8.0, 5.5, 4], // peak knee lift: knee high, shin hanging open under it
  [8.0, 5.0, 6], // switch: the thigh starts down as the foot stays ahead
  [7.8, 4.5, 12], // pawing back: the foot retracts toward the landing spot
  [7.25, 3.5, 18], // foot descends under the body
  [6.5, 2.25, 21], // almost down
  [6.0, 1.2, 22], // last airborne 30 fps pose before touchdown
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

// The arms pump opposite the legs and opposite each other, with both elbows staying bent through the whole swing:
// the near hand is back by the hip at the near foot's touchdown (u = 0), drives forward through the pass, and is full
// forward at chest height when the near foot is behind at toe-off; the far arm does the same half a stride later. The
// hands ride an oval path so the driving hand goes forward and up while the returning one passes lower by the hip;
// neither arm reaches straight back or folds shut in front of the chest.
function arms(u) {
  const phase = (u - ARM_LAG) * Math.PI * 2;
  const swing = -Math.cos(phase); // -1 when the near foot lands (near hand back), +1 when the far foot lands
  const lag = Math.sin(phase); // +1 as the near hand drives forward, -1 as it draws back: gives each hand an oval path
  return {
    // Targets tuned so both elbows stay in a compact sprint pump, about 65-105 degrees through the whole stride.
    near: { x: 2.2 + 7.5 * swing + 1.2 * lag, y: -20 - 2.3 * swing - 1.0 * lag, z: 4.5 - 0.35 * swing },
    far: { x: 7.3 - 7.0 * swing - 1.2 * lag, y: -18.6 + 1.8 * swing + 0.7 * lag, z: -4.5 + 0.35 * swing },
  };
}

// The body rises through flight and gives at mid-stance: lowest just after touchdown (v = 0.125), highest half-way
// through the flight phase (v = 0.625). One rise and fall per step, two per stride. The forward lean breathes with
// it, a touch deeper through the compressed stance and taller in the air, trailing the bob by about a frame.
const BOB_MID = 1.5;
const BOB_AMP = 1.1;
function bodyAt(u) {
  const phase = u * Math.PI * 2;
  const v = (u * 2) % 1; // step phase, 0 at touchdown
  const wave = Math.cos((v - 0.125) * Math.PI * 2);
  const leanWave = Math.cos((v - 0.125) * Math.PI * 2 - LEAN_LAG);
  const side = Math.sin(phase - SWAY_LAG);
  return {
    crouch: BOB_MID + BOB_AMP * wave,
    lean: LEAN + LEAN_SWING * leanWave,
    hipX: -Math.sin(phase) * SWAY,
    sway: side * SHOULDER_SWAY,
    roll: side * ROLL,
    hipTurn: TURN + Math.sin(phase) * HIP_TWIST,
    turn: TURN - Math.sin(phase - CHEST_LAG) * TWIST,
    hy: HEAD + 0.16 * Math.sin(phase - 0.45),
    hx: -HEAD_ROLL * Math.sin(phase - SWAY_LAG - 0.3),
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
