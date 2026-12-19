import { hex } from "../../core/index.js";
import { STAND_POSE, TURN } from "./_poses.js";

// A run cycle: the faster gait of the movement set, on the same 80x56 canvas and pivot as movement/walk. He runs
// on the spot, so the cycle is in the body alone: an engine moves the sprite at `meta.locomotion.speed` (112.5 px/s
// at 30 fps) and the planted foot does not skate.
//
// Where the walk is upright and easy, the run is driven forward: the chest leans into it, the arms pump bent at
// the elbow, the swing foot kicks up behind, and each step has a flight phase — both feet off the floor — between
// toe-off and the next heel strike. One full loop is one stride (two steps) over 12 frames at 30 fps (0.4 s).
const FRAMES = 12;
const D = FRAMES / 30;
const REACH = 7.5; // how far in front of and behind the hip a foot goes at contact and toe-off
const FOOT_OFFSET = 0.7; // near foot nudged towards its own hip, far foot towards its own: evens the two knees
const STANCE_FRAMES = 4; // frames a foot is planted per step: 4 of the 6, with 2 frames of flight between steps
const STANCE = STANCE_FRAMES / FRAMES;
const PLANTED = REACH * 2; // px a planted foot travels while it is on the floor: 15 px over 4 frames
const SPEED = (PLANTED * 30) / STANCE_FRAMES; // px/s the sprite must move at so the planted foot does not skate: 112.5
const STRIDE = (SPEED * FRAMES) / 30; // px in one stride (two steps, one full loop): 45
const STEP = STRIDE / 2; // px in one step (half a stride): 22.5; the planted foot covers 15, the flight the other 7.5
const SIDE = 40; // room for the stride either side of the feet
const TOP = 46; // room above the feet for the crown and the lifted arms

export const meta = {
  name: "Run",
  desc: `A run cycle on the spot: heel strike, compression, knee drive and a flight phase between steps, chest forward and arms pumping. Move the sprite at ${SPEED} px/s.`,
  tags: ["movement", "run", "gait", "locomotion", "character", "cycle", "loop", "directional"],
  size: [SIDE * 2, TOP + 10],
  origin: [SIDE, TOP + 10], // the feet, same pivot as movement/walk
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
  // The run plays on the spot: move the sprite yourself at `speed` px/s or the planted foot skates. `step` is the
  // distance covered in one step (half a stride) and `stepFrames` the frames between footfalls; the planted foot
  // itself covers 15 px of the 22.5 px step in its 4 stance frames, and the remaining 7.5 px is the flight phase.
  locomotion: { speed: SPEED, step: STEP, stride: STRIDE, stepFrames: FRAMES / 2, strideFrames: FRAMES },
  options: {
    seed: 1,
    dust: "#a99dbb", // the same boot grey as the walk's dust
  },
};

// ---- the gait
// A run reads from four things: the forward lean of the torso, the flight phase, the high heel kick of the swing
// foot, and the arms pumping bent instead of hanging. The legs are placed by where they are in their own stride
// (as in the walk), the hands ride opposite them, and the body bobs over the planted leg.
const DEG = Math.PI / 180;
const SOLE = -4; // the rig's own standing foot height, so the leg keeps its length instead of folding up
const LIFT = 8.5; // how high a swinging foot clears the floor at the top of its kick
const smooth = (u) => u * u * (3 - 2 * u);

// The torso is held forward through the whole stride: lean 4 is about 17 degrees, and the head is carried a little
// up (hy -1) so he looks ahead instead of at the floor. The chest counter-rotates against the hips over the stride
// (turn), which is what keeps the pumping arms and the legs from moving like one stiff block.
const LEAN = 4;
const HEAD = -1;
const SWAY = 0.6; // px the hips lean over the planted foot, and back over the other
const TWIST = 8 * DEG; // chest counter-rotation either side of the rig's own facing

// Toe roll: heel strike with the toe up, flat through the weight, heel lifts and drives onto the toe at push-off,
// then relaxes in the air and lifts ready for the next heel strike.
function toeAngle(u) {
  if (u < 0.08) return -14 * (1 - u / 0.08); // heel strike, toe up
  if (u < 0.2) return 0; // flat, taking the weight
  if (u < STANCE) return 55 * ((u - 0.2) / (STANCE - 0.2)); // heel lifts, rolling onto the toe
  if (u < STANCE + 0.14) return 55; // toe-off, heel well up
  if (u < 0.86) return 55 * (1 - (u - STANCE - 0.14) / (0.86 - STANCE - 0.14)); // relaxes in the air
  return -14 * ((u - 0.86) / 0.14); // toe lifts ready for the heel strike
}

// Where a foot is, u (0..1) through its own stride. Planted for the first STANCE of the stride, travelling back
// under the body at a steady pace; in the air for the rest, kicking up behind first, passing under the hip, then
// reaching out to land exactly where the next stance begins. The other foot is half a stride behind at all times,
// so the two never drift apart and the gap between one foot's stance and the other's is the flight phase.
function foot(u) {
  const toe = toeAngle(u);
  if (u < STANCE) {
    const k = u / STANCE; // planted: from in front of the hip to REACH behind it
    return { x: REACH - k * REACH * 2, y: SOLE, toe };
  }
  const k = (u - STANCE) / (1 - STANCE); // in the air: from behind the hip to in front of it
  // the foot kicks up behind early, hangs high through the pass, and drops to meet the floor at the landing
  const lift = LIFT * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.85)), 1.25);
  return { x: -REACH + smooth(k) * REACH * 2, y: SOLE - lift, toe };
}

// The arms pump opposite the legs and opposite each other: the near hand is back at the near foot's contact
// (u = 0), drives forward through the pass, and is full forward when the near foot is behind at toe-off; the far
// arm does the same half a stride later. Hands stay in a bent-elbow range near the shoulder — forward at chest
// height, back by the hip — rather than swinging straight like the walk's.
function arms(u) {
  const swing = -Math.cos(u * Math.PI * 2); // -1 when the near foot lands (near hand back), +1 when the far foot lands
  return {
    near: { x: -0.5 + 7.5 * swing, y: -19.5 - 3.5 * swing },
    far: { x: 3.5 - 7.0 * swing, y: -19.5 + 3.5 * swing },
  };
}

// The body bobs over each step: lowest through the compression just after contact (v = 0.2), riding up through
// push-off to its highest just before the flight phase (v = 0.7). One rise and fall per step, two per stride.
function pelvisAt(u) {
  const v = (u % 0.5) / 0.5; // step phase
  return {
    crouch: 1.8 + 1.6 * Math.cos((v - 0.2) * Math.PI * 2),
    hipX: -Math.sin(u * Math.PI * 2) * SWAY,
    x: 0,
  };
}

// One key per frame of the loop, 12 at 30 fps. One stride leads with each foot and returns to exactly where it
// began, so frame 12 is frame 0 by construction and the run continues the same however it is driven.
const STEPS = FRAMES;
export const act = {
  poses: Array.from({ length: STEPS + 1 }, (_, i) => {
    const u = (i % STEPS) / STEPS;
    const near = foot(u), far = foot((u + 0.5) % 1), arm = arms(u), pelvis = pelvisAt(u);
    const q = {
      ...STAND_POSE,
      crouch: pelvis.crouch,
      hipX: pelvis.hipX,
      x: pelvis.x,
      lean: LEAN,
      hy: HEAD,
      turn: TURN + Math.sin(u * Math.PI * 2) * TWIST,
      ffx: near.x - FOOT_OFFSET, ffy: near.y,
      fbx: far.x + FOOT_OFFSET, fby: far.y,
      fx: arm.near.x, fy: arm.near.y,
      bx: arm.far.x, by: arm.far.y,
      // always a number: leaving the 0 out makes the runtime fill the missing key from the next pose, popping the toe
      toeF: near.toe,
      toeB: far.toe,
    };
    return [i * (D / STEPS), q];
  }),
};

// A little dust kicked back off each boot at the heel strike: short-lived specks that drift back and die. Every
// puff is a function of the loop's phase, so t and t + D draw the same pixels and the loop has no seam.
const PUFFS = [
  { t: 0, x: REACH - FOOT_OFFSET }, // near boot lands forward
  { t: D / 2, x: REACH + FOOT_OFFSET }, // far boot lands forward, half a stride later
];
const PUFF_LIFE = 0.26;

// The effect's own art: the dust. The run itself is the act, and an engine exports that as the body's motion, so
// there is nothing else on the canvas to draw — no glow or particle over him to invent for the sake of it.
export function draw(p, t, o) {
  const C = hex(o.dust ?? "#a99dbb"), D_ = meta.duration;
  for (const host of PUFFS) {
    const age = (((t - host.t) % D_) + D_) % D_;
    if (age > PUFF_LIFE) continue;
    const k = age / PUFF_LIFE, fade = 1 - k;
    // six specks: the landing boot throws them up and back, each with its own little drift
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 ? -1 : 1, sp = 5 + i * 2.6;
      const x = host.x - k * (3 + sp) + dir * (1 + k * 2) + (i % 3) - 1;
      const y = -1 - k * (3 + (i % 4) * 0.8) + k * k * 1.8;
      p.dot(x, y, C, fade * (i < 2 ? 1 : 0.7));
    }
  }
}
