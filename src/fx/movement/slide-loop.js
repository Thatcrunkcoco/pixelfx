import { cycle } from "../../core/index.js";
import { perFramePoses } from "./_anim.js";
import { periodicCurve } from "./_motion.js";
import { SKID } from "./_slide.js";
import { colors } from "./_dust.js";

// Knee-sliding: the loop in the middle of the slide, between movement/slide-start and movement/slide-end. He holds
// the comedic SKID pose — down on both knees, shins and boots trailing behind, chest and head thrown back, arms
// flung up and out — while the ground tears past behind him: dust puffs roll off his knees and shins, thin streaks
// whip back along the floor and tiny sparks skitter where he drags. He slides on the spot: an engine moves the
// sprite at `meta.locomotion.speed` (180 px/s at 60 fps), so the dust streams past at the right pace for however
// long the slide lasts. One 24-frame loop at 60 fps (0.4 s), on the same 80x56 canvas and pivot as movement/walk.
// Frame 0 is SKID, so it meets slide-start's last frame and slide-end's first frame exactly.

const FPS = 60;
const FRAMES = 24;
const D = FRAMES / FPS;
const SPEED = 180; // px/s the sprite must move at while sliding; the slide's ground streaks stream back at this pace

export const meta = {
  name: "Slide loop",
  desc: `A comedic knee slide on the spot: he rocks back on both knees, arms flung up and out, while dust and thin streaks tear back along the floor. Move the sprite at ${SPEED} px/s.`,
  tags: ["movement", "slide", "knee-slide", "skid", "dash", "ground", "locomotion", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
  // A slide has no steps, only travel: move the sprite yourself at `speed` px/s and the skid matches the ground.
  locomotion: { speed: SPEED },
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// ---- the knee slide
// The loop is the held SKID pose rocking and breathing on his knees while the two arms windmill behind his head,
// out of phase: the near arm sweeps back and down then up and in, the far arm sweeps up then back and down, like
// comedic flailing for balance. The hips sink a pixel and the chest rocks back and forward underneath, and the
// head tips. Every pose is a whole-pixel step from SKID (the rig rounds and caches on whole pixels anyway), so
// each drawing is exact and there is no sub-pixel drift.
const RAW_DRAWINGS = [
  SKID, // 0 neutral: SKID, the shared boundary pose
  { ...SKID, crouch: 12, lean: -19, hy: -3, fx: -26, fy: -19, bx: -19, by: -27 }, // 1 sink; near back, far up
  { ...SKID, crouch: 12, lean: -19, hy: -3, fx: -27, fy: -17, bx: -17, by: -29 }, // 2 near back extreme, far up
  { ...SKID, crouch: 12, lean: -18, hy: -3, fx: -27, fy: -17, bx: -17, by: -29 }, // 3 bottom hold
  { ...SKID, crouch: 11.5, lean: -18, hy: -2, fx: -26, fy: -18, bx: -18, by: -28 }, // 4 rebound
  { ...SKID, crouch: 11.5, lean: -17, hy: -2, fx: -25, fy: -19, bx: -19, by: -27 }, // 5 through neutral
  { ...SKID, crouch: 11, lean: -17, hy: -1, fx: -25, fy: -20, bx: -20, by: -26 }, // 6 rise; arms crossing mid
  { ...SKID, crouch: 11, lean: -17, hy: -1, fx: -24, fy: -21, bx: -21, by: -24 }, // 7 near up, far back
  { ...SKID, crouch: 11, lean: -16, hy: -1, fx: -23, fy: -23, bx: -22, by: -23 }, // 8 near up extreme, far back
  { ...SKID, crouch: 11.5, lean: -17, hy: -2, fx: -21, fy: -24, bx: -22, by: -22 }, // 9 top; near up, far back extreme
  { ...SKID, crouch: 11.5, lean: -17, hy: -2, fx: -23, fy: -23, bx: -21, by: -23 }, // 10 settle back toward mid
  { ...SKID, crouch: 11.5, lean: -18, hy: -2, fx: -24, fy: -21, bx: -20, by: -25 }, // 11 approaching mid
];

// Secondary upper-body follow-through around the windmilling arms: the shoulders roll and turn a beat behind the
// flailing hands, and the head counter-rolls behind the shoulders. All channels are zero at neutral (u = 0), so the
// shared SKID boundary with slide-start and slide-end stays exact.
const FOLLOW_KEYS = [
  [0, 0], [0.2, 0.45], [0.42, 0.1], [0.65, -0.45], [0.88, -0.1],
];
const HEAD_KEYS = [
  [0, 0], [0.26, 0.5], [0.48, 0.1], [0.7, -0.5], [0.93, -0.08],
];
const NAMES = ["Neutral", "Sink", "Back", "Bottom", "Rebound", "Through", "Rise", "Near up", "Near up extreme", "Top", "Settle", "Approach"];
const N = RAW_DRAWINGS.length;
const SKID0 = { ...SKID, sway: 0, roll: 0, hx: 0 };
const DRAWINGS = RAW_DRAWINGS.map((pose, i) => {
  if (i === 0) return SKID0;
  const u = i / N, follow = periodicCurve(u, FOLLOW_KEYS), head = periodicCurve(u, HEAD_KEYS);
  return { ...pose, sway: 0.2 * follow, roll: 0.03 * follow, turn: (pose.turn ?? SKID.turn) + 2.5 * (Math.PI / 180) * follow, hx: -0.12 * head };
});
export const keyframes = DRAWINGS.map((pose, i) => ({ name: NAMES[i], t: i * (D / N), pose }));

// The old 30 fps drawings stay exact on the even 60 fps frames and the odd frames ease between them. `clean` adds a
// cyclic three-frame despike; frame 0 keeps the exact SKID handoff (`cleanKeep`).
const KEYS = [...keyframes.map((k) => [k.t, k.pose]), [D, { ...SKID0 }]];
export const act = {
  poses: perFramePoses(KEYS, FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// The effect's own art: the ground tearing past under his knees and trailing shins. Everything is a closed-form
// function of the loop phase through `cycle`, so t and t + D draw the same pixels and the loop has no seam.
export function draw(p, t, o) {
  const { dust, spark } = colors(o), seed = o.seed ?? 1, T = meta.duration;
  const kneeX = 1; // under the knees, just ahead of the dragging shins
  const shinX = -6; // the trailing shins and boots

  // 1) thin streaks: short dashes of dust racing back along the floor from under the knees and shins
  cycle(t, T, 9, seed + 11, (r) => r.range(0.08, 0.14), (age, life, r) => {
    const u = age / life, fade = 1 - u;
    const ox = r.range(0, 1) < 0.5 ? kneeX : shinX;
    const x = ox - age * SPEED * r.range(0.85, 1.05);
    const y = -1 - r.range(0, 1.6) - age * r.range(0, 3);
    const len = Math.round(r.range(2, 4) * (0.6 + 0.4 * (1 - u)));
    for (let d = 0; d < len; d++) p.dot(x - d, y, d === 0 ? spark : dust, fade * (d === 0 ? 1 : Math.max(0.2, 0.65 - d * 0.12)));
  });

  // 2) dust puffs: soft puffs rolling off the knees and trailing shins, slower than the ground so they hang and
  // thin behind
  cycle(t, T, 6, seed + 23, (r) => r.range(0.22, 0.34), (age, life, r) => {
    const u = age / life, fade = Math.pow(1 - u, 1.2) * Math.min(1, u * 8);
    const ox = r.range(0, 1) < 0.5 ? kneeX : shinX;
    const x = ox - 1 - age * SPEED * r.range(0.28, 0.45);
    const y = -1.4 - age * r.range(4, 12) - r.range(0, 1.2);
    const rad = r.range(1.6, 2.6) * (0.7 + u * 0.9);
    // keep the puff's soft edge on the canvas: the floor line is the canvas's bottom edge
    const yy = Math.min(y, -(rad + 0.8));
    p.disc(x, yy, rad, dust, fade * 0.32);
    p.disc(x + 0.2, yy - 0.3, rad * 0.65, dust, fade * 0.28);
    p.dot(x + rad * 0.4, yy - rad * 0.5, spark, fade * 0.45);
  });

  // 3) sparks: tiny bright flecks skittering off the knees and shins along the floor
  cycle(t, T, 5, seed + 37, (r) => r.range(0.1, 0.16), (age, life, r) => {
    const u = age / life, fade = 1 - u;
    const ox = r.range(0, 1) < 0.5 ? kneeX : shinX;
    const x = ox - age * SPEED * r.range(0.7, 0.95);
    const y = -1 - Math.sin(Math.PI * u) * r.range(0.8, 2.2);
    p.dot(x, y, spark, fade);
    if (u < 0.5) p.dot(x + 1, y, spark, fade * 0.6);
  });

  // a little light where the knees and shins grind along the floor
  p.glow(-2, -2, 5, dust, 0.22);
}
