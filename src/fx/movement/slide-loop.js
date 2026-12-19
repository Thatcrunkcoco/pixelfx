import { cycle } from "../../core/index.js";
import { SKID } from "./_slide.js";
import { colors } from "./_dust.js";

// Sliding: the loop in the middle of the slide, between movement/slide-start and movement/slide-end. He holds the
// low SKID pose on his trailing boot while the ground tears past behind him — dust puffs roll off the boot, thin
// streaks whip back along the floor and tiny sparks skitter where the boot drags. He slides on the spot: an
// engine moves the sprite at `meta.locomotion.speed` (180 px/s at 30 fps), so the dust streams past at the right
// pace for however long the slide lasts. One 12-frame loop at 30 fps (0.4 s), on the same 80x56 canvas and pivot
// as movement/walk. Frame 0 is SKID, so it meets slide-start's last frame and slide-end's first frame exactly.

const FRAMES = 12;
const D = FRAMES / 30;
const SPEED = 180; // px/s the sprite must move at while sliding; the slide's ground streaks stream back at this pace

export const meta = {
  name: "Slide loop",
  desc: `A low skid on the spot: he holds the slide on his trailing boot while dust puffs and thin streaks tear back along the floor. Move the sprite at ${SPEED} px/s.`,
  tags: ["movement", "slide", "skid", "dash", "ground", "locomotion", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/crouch
  duration: D,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
  // A slide has no steps, only travel: move the sprite yourself at `speed` px/s and the skid matches the ground.
  locomotion: { speed: SPEED },
  options: { seed: 1, dust: "#a99dbb", spark: "#efe3d6" },
};

// ---- the skid
// The loop is the held SKID pose breathing with the skid: the body sinks a pixel and rocks forward over the
// trailing boot, rebounds through neutral, lifts a pixel and rocks back, then settles into the hold. Every pose
// is a whole-pixel step from SKID (the rig rounds and caches on whole pixels anyway), so each drawing is exact
// and there is no sub-pixel drift. Holds are written as repeated poses: frames 1-2 sink, 6-7 rise, 10-11 SKID.
const DRAWINGS = [
  SKID, // 0 neutral: SKID, the shared boundary pose
  { ...SKID, crouch: 15, lean: -3, hipX: 1, hy: 1, fx: 3, fy: -17, bx: -7, by: -9 }, // 1 sink and rock forward
  { ...SKID, crouch: 15, lean: -3, hipX: 1, hy: 1, fx: 3, fy: -17, bx: -7, by: -9 }, // 2 hold
  { ...SKID, crouch: 16, lean: -2, hipX: 1, hy: 1, fx: 4, fy: -17, bx: -7, by: -9 }, // 3 bottom
  { ...SKID, crouch: 15, lean: -2, hipX: 0, hy: 0, fx: 3, fy: -18, bx: -6, by: -10 }, // 4 rebound
  { ...SKID, crouch: 14, lean: -3, hipX: 0, hy: 0, fx: 2, fy: -18, bx: -6, by: -10 }, // 5 through neutral
  { ...SKID, crouch: 13, lean: -4, hipX: -1, hy: -1, fx: 1, fy: -18, bx: -5, by: -11 }, // 6 lift and rock back
  { ...SKID, crouch: 13, lean: -4, hipX: -1, hy: -1, fx: 1, fy: -18, bx: -5, by: -11 }, // 7 hold
  { ...SKID, crouch: 13, lean: -5, hipX: -1, hy: -1, fx: 1, fy: -19, bx: -5, by: -11 }, // 8 top
  { ...SKID, crouch: 13, lean: -4, hipX: -1, hy: -1, fx: 1, fy: -18, bx: -6, by: -10 }, // 9 settle
  SKID, // 10 back in the hold
  SKID, // 11 hold into the loop point
];

export const act = {
  poses: [...DRAWINGS.map((pose, i) => [i * (D / FRAMES), pose]), [D, { ...SKID }]],
};

// The effect's own art: the ground tearing past behind the trailing boot. Everything is a closed-form function
// of the loop phase through `cycle`, so t and t + D draw the same pixels and the loop has no seam.
export function draw(p, t, o) {
  const { dust, spark } = colors(o), seed = o.seed ?? 1, T = meta.duration;
  const bootX = -4; // just behind the trailing boot at (-7, -4)

  // 1) thin streaks: short dashes of dust racing back along the floor from the dragging boot
  cycle(t, T, 9, seed + 11, (r) => r.range(0.08, 0.14), (age, life, r) => {
    const u = age / life, fade = 1 - u;
    const x = bootX - age * SPEED * r.range(0.85, 1.05);
    const y = -1 - r.range(0, 1.6) - age * r.range(0, 3);
    const len = Math.round(r.range(2, 4) * (0.6 + 0.4 * (1 - u)));
    for (let d = 0; d < len; d++) p.dot(x - d, y, d === 0 ? spark : dust, fade * (d === 0 ? 1 : Math.max(0.2, 0.65 - d * 0.12)));
  });

  // 2) dust puffs: soft puffs rolling off the trailing boot, slower than the ground so they hang and thin behind
  cycle(t, T, 6, seed + 23, (r) => r.range(0.22, 0.34), (age, life, r) => {
    const u = age / life, fade = Math.pow(1 - u, 1.2) * Math.min(1, u * 8);
    const x = bootX - 1 - age * SPEED * r.range(0.28, 0.45);
    const y = -1.4 - age * r.range(4, 12) - r.range(0, 1.2);
    const rad = r.range(1.6, 2.6) * (0.7 + u * 0.9);
    // keep the puff's soft edge on the canvas: the floor line is the canvas's bottom edge
    const yy = Math.min(y, -(rad + 0.8));
    p.disc(x, yy, rad, dust, fade * 0.32);
    p.disc(x + 0.2, yy - 0.3, rad * 0.65, dust, fade * 0.28);
    p.dot(x + rad * 0.4, yy - rad * 0.5, spark, fade * 0.45);
  });

  // 3) sparks: tiny bright flecks skittering off the boot along the floor
  cycle(t, T, 5, seed + 37, (r) => r.range(0.1, 0.16), (age, life, r) => {
    const u = age / life, fade = 1 - u;
    const x = bootX - age * SPEED * r.range(0.7, 0.95);
    const y = -1 - Math.sin(Math.PI * u) * r.range(0.8, 2.2);
    p.dot(x, y, spark, fade);
    if (u < 0.5) p.dot(x + 1, y, spark, fade * 0.6);
  });

  // a little light where the boot grinds along the floor
  p.glow(bootX, -2, 5, dust, 0.22);
}
