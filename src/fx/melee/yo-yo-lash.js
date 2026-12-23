// The pop's star follows Sprite Fusion's open-source impact, and the catch sparkle his sparkle
// (https://www.spritefusion.com/pixel-art-vfx), MIT License, Copyright (c) 2026 Hugo Duprez.
import { READY, fit, clamp, smooth, ease, TAU, WHITE, sparkle } from "../../core/index.js";
import { star } from "./_lib.js";

export const meta = {
  name: "Yo-yo lash",
  desc: "A toy yo-yo is flung out like a rope dart, bonks a dummy with a comic pop, rebounds and is yanked back to hand.",
  tags: ["melee", "yoyo", "yo-yo", "rope", "dart", "toy", "comic", "combat", "directional", "one-shot"],
  size: [308, 64],
  origin: [20, 56],
  duration: 1.5,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  // The gallery frames this tighter view so the long lash still reads large on screen.
  camera: { x0: -30, y0: -56, x1: 290, y1: 8 },
  options: {
    palette: ["#3a1620", "#8a2030", "#d83a3a", "#ff6a4a", "#ffb04a", "#ffe07a", "#fff8e0"],
    yoyo: ["#3a1620", "#a01f2e", "#e83b3b", "#ff7a5c", "#ffd0a0", "#fff3d6", "#ffffff"],
    seed: 7,
  },
};

const F = 1 / 30;
const COIL = 6 * F; // deepest wind-up
const REL = 11 * F; // the yo-yo leaves the hand
const HIT = 17 * F; // it reaches the dummy
const TUG = 21 * F; // the hold ends and the reel starts
const CATCH = 31 * F; // back in the hand
const YOYO_R = 4.5; // toy disk radius
const TX = 256, TY = -26; // where the dummy is struck; the string reaches across most of the frame

// The throw is one continuous beat: settle, coil away from the target, snap through, reach, jolt on impact,
// lean back against the string, yank it in, catch with an overshoot and return to guard.
const READY_POSE = { ...READY, weapon: "yoyo", x: -5, crouch: 4, lean: -1, fx: 7, fy: -19, sa: -0.5, bx: 11, by: -23, ffx: 8, fbx: -7 };
const COIL_POSE = { ...READY_POSE, x: -10, crouch: 6, lean: -5, fx: -5, fy: -33, sa: -2.25, bx: 15, by: -25, armsFront: true, ffx: 9, fbx: -8, toeB: true };
const RELEASE_POSE = { ...READY_POSE, x: 1, crouch: 3, lean: 5, fx: 16, fy: -25, sa: -0.4, bx: -7, by: -24, armsFront: true, ffx: 12, fbx: -10, toeB: true, ghost: 1 };
const EXTEND_POSE = { ...READY_POSE, x: 4, crouch: 4, lean: 7, fx: 24, fy: -23, sa: 0.05, bx: -10, by: -26, armsFront: true, ffx: 15, fbx: -11, toeB: true };
const IMPACT_POSE = { ...EXTEND_POSE, x: 3, crouch: 5, lean: 5, fx: 22, fy: -25, sa: -0.12, bx: -9, by: -26, ffx: 14, fbx: -11 };
const TUG_POSE = { ...READY_POSE, x: -2, crouch: 5, lean: -2, fx: 15, fy: -24, sa: -0.2, bx: 13, by: -25, armsFront: true, ffx: 9, fbx: -6, toeB: true };
const REEL_POSE = { ...READY_POSE, x: -9, crouch: 6, lean: -5, fx: 4, fy: -22, sa: 0.5, bx: 2, by: -25, armsFront: true, ffx: 7, fbx: -4, toeF: true };
const CATCH_POSE = { ...READY_POSE, x: -11, crouch: 5, lean: -6, fx: 0, fy: -24, sa: -0.2, bx: 5, by: -25, armsFront: true, ffx: 8, fbx: -5, toeF: true };
const OVERSHOOT_POSE = { ...READY_POSE, x: -4, crouch: 3, lean: 1, fx: 6, fy: -21, sa: -0.4, bx: 9, by: -23 };
const SETTLE_POSE = { ...READY_POSE, x: -5 };

// The approved key poses and times. `act` is built from this same list, and the effect uses the same timing
// constants, so the body, the string and the hit always agree.
const KEYS = [
  { name: "Ready", frame: 0, pose: READY_POSE },
  { name: "Coil", frame: 6, pose: COIL_POSE },
  { name: "Release", frame: 11, pose: RELEASE_POSE, ease: "snap" },
  { name: "Extend", frame: 14, pose: EXTEND_POSE },
  { name: "Impact", frame: 17, pose: IMPACT_POSE, ease: "snap" },
  { name: "Tug", frame: 21, pose: TUG_POSE },
  { name: "Reel", frame: 25, pose: REEL_POSE, ease: "snap" },
  { name: "Catch", frame: 31, pose: CATCH_POSE, ease: "snap" },
  { name: "Overshoot", frame: 37, pose: OVERSHOOT_POSE },
  { name: "Settle", frame: 42, pose: SETTLE_POSE },
];

export const keyframes = KEYS.map((k) => ({ name: k.name, t: k.frame * F, pose: k.pose }));

export const act = {
  target: { x: TX },
  poses: KEYS.map((k) => (k.ease ? [k.frame * F, k.pose, k.ease] : [k.frame * F, k.pose])),
  hits: [{ t: HIT, stop: 0.1, shake: 0.14, amp: 2, push: 2.4, straw: 14, y: TY }],
  dust: [{ t: HIT, x: TX - 6, n: 5, dir: 1 }],
};

// ---- the yo-yo effect: a pure function of the same clock the act uses

// The near hand's position from the key poses, so the string starts in the fist at every key. Between keys the
// arm eases like the rig does; exact pixel contact matters at the keys, where the string leaves and lands.
const HAND = KEYS.map((k) => ({ t: k.frame * F, x: k.pose.x + k.pose.fx, y: k.pose.fy }));
function handAt(t) {
  if (t <= HAND[0].t) return [HAND[0].x, HAND[0].y];
  for (let i = 1; i < HAND.length; i++) {
    if (t <= HAND[i].t) {
      const a = HAND[i - 1], b = HAND[i], u = clamp((t - a.t) / (b.t - a.t));
      const s = u * u * (3 - 2 * u);
      return [a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s];
    }
  }
  const z = HAND[HAND.length - 1];
  return [z.x, z.y];
}

// The disk hangs a little below the grip while it is in hand and bounces once when caught.
function heldAt(t) {
  const [hx, hy] = handAt(t);
  let bob = 0;
  if (t < REL) bob = Math.sin(clamp(t / COIL, 0, 1) * Math.PI) * 1.2;
  else if (t > CATCH) bob = -Math.sin(clamp((t - CATCH) / 0.18, 0, 1) * Math.PI) * 2;
  return [hx + 1.5, hy + 4 + bob];
}

const SPIN0 = 0.25 * Math.sin(REL * 4);
const REL_P = heldAt(REL), CATCH_P = heldAt(CATCH);
const REBOUND_X = TX - 3;

// Where the disk is, how it is turned and how slack the string is. One state for the whole throw so the string,
// the spin and the impact always agree.
function diskAt(t) {
  const held = { scale: t > 1.38 ? 1 - smooth(1.38, 1.48, t) : 1, squash: 0, sag: 0.4 };
  if (t <= REL) {
    const [x, y] = heldAt(t);
    return { ...held, x, y, spin: 0.25 * Math.sin(t * 4), sag: 0.2 };
  }
  if (t < HIT) {
    const u = clamp((t - REL) / (HIT - REL)), e = ease.outCubic(u), arc = Math.sin(Math.PI * u) * 3;
    return {
      ...held, scale: 1, x: REL_P[0] + (TX - REL_P[0]) * e, y: REL_P[1] + (TY - REL_P[1]) * e - arc,
      spin: SPIN0 + u * 5 * TAU, sag: 0.6 + Math.sin(Math.PI * u) * 1.4,
    };
  }
  if (t < TUG) {
    const q = t - HIT, k = smooth(0.03, TUG - HIT, q);
    // squashed flat on contact, then stretched as it peels off the dummy and rebounds a few pixels
    const squash = q < 0.05 ? 1 - q / 0.05 : q < 0.14 ? -0.28 * Math.sin(((q - 0.05) / 0.09) * Math.PI) : 0;
    return {
      ...held, scale: 1, x: TX - k * 3, y: TY - Math.sin(k * Math.PI) * 1.5,
      spin: SPIN0 + 5 * TAU + k * 0.6, sag: 0.5, squash,
    };
  }
  if (t < CATCH) {
    const u = clamp((t - TUG) / (CATCH - TUG)), e = ease.inCubic(u), arc = Math.sin(Math.PI * u) * 9;
    return {
      ...held, scale: 1, x: REBOUND_X + (CATCH_P[0] - REBOUND_X) * e, y: TY + (CATCH_P[1] - TY) * e - arc,
      spin: SPIN0 + 5 * TAU - u * 6 * TAU, sag: 2 + Math.sin(Math.PI * u) * 9,
    };
  }
  const [x, y] = heldAt(t);
  return { ...held, x, y, spin: SPIN0, sag: 0.4 };
}

const SPIKES = [0, 0.8, 1.57, 2.35, 3.14, 3.93, 4.71, 5.5].map((a, i) => ({
  a: a + (i % 2 ? 0.1 : -0.08), len: i === 0 ? 22 : i % 2 ? 10 : 14, w: 2.3,
}));

// A quadratic string from the hand to the disk, sagging below the straight line.
function stringPoints(a, b, sag) {
  const cx = (a[0] + b[0]) * 0.5, cy = (a[1] + b[1]) * 0.5 + sag * 2, pts = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20, v = 1 - u;
    pts.push([v * v * a[0] + 2 * v * u * cx + u * u * b[0], v * v * a[1] + 2 * v * u * cy + u * u * b[1]]);
  }
  return pts;
}

function drawString(p, a, b, sag, C) {
  const pts = stringPoints(a, b, sag);
  for (let i = 1; i < pts.length; i++) p.line(pts[i - 1][0], pts[i - 1][1] + 1, pts[i][0], pts[i][1] + 1, C[1], 1);
  for (let i = 1; i < pts.length; i++) p.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], C[6], 1);
}

// The chunky toy disk: ink outline, two red faces, a cream stripe across the middle, gloss and a hub. Squash
// flattens it on impact, and the stripe turns with the spin so the throw reads as a spinning toy.
function drawDisk(p, x, y, spin, Y, scale = 1, squash = 0) {
  if (scale <= 0.05) return;
  const R = YOYO_R * scale, sx = 1 + squash * 0.32, sy = 1 - squash * 0.28;
  const cx = Math.round(x), cy = Math.round(y), line = Math.max(1, Math.min(1.6, R * 0.22));
  const bandW = Math.max(0.7, R * 0.17), c = Math.cos(spin), s = Math.sin(spin);
  const reach = Math.ceil(R * Math.max(sx, sy) + 1);
  for (let py = -reach; py <= reach; py++)
    for (let px = -reach; px <= reach; px++) {
      const lx = px / sx, ly = py / sy, r = Math.hypot(lx, ly);
      if (r > R + 0.9) continue;
      if (r > R - line) { p.px(cx + px, cy + py, Y[0]); continue; }
      const band = lx * s + ly * c;
      const cream = Math.abs(band) < bandW;
      let col = cream ? (Math.abs(band) < bandW * 0.38 ? Y[5] : Y[4]) : band < 0 ? Y[3] : Y[2];
      if (ly > R * 0.28 && r > R - line - 2) col = cream ? Y[4] : Y[1];
      p.px(cx + px, cy + py, col);
    }
  if (R > 4) {
    p.px(cx - Math.round(R * 0.38), cy - Math.round(R * 0.38), Y[6]);
    p.px(cx - Math.round(R * 0.38) + 1, cy - Math.round(R * 0.38), Y[5]);
  }
  if (R > 3) {
    p.px(cx - 1, cy - 1, Y[6]);
    p.px(cx, cy - 1, Y[5]);
    p.px(cx - 1, cy, Y[5]);
    p.px(cx, cy, Y[0]);
  }
}

export function draw(p, t, o) {
  if (t >= meta.duration) return;
  const C = fit(o.palette, 7), Y = fit(o.yoyo, 7);
  const hand = handAt(t), d = diskAt(t);

  // outbound speed lines: short dashes streaking back from the disk
  if (t > REL && t < HIT) {
    const u = clamp((t - REL) / (HIT - REL)), k = Math.sin(Math.PI * u);
    for (const [off, len, c] of [[-3, 6, C[5]], [-0.75, 10, C[6]], [0.75, 8, C[5]], [3, 5, C[4]]]) {
      const x0 = d.x - 6 - len * 0.35, x1 = x0 - len * k;
      p.line(x0, d.y + off, x1, d.y + off, c, 0.55 + 0.4 * k);
    }
    // echo of the disk a frame and two back
    for (const lag of [F, F * 2]) {
      const g = diskAt(t - lag);
      for (let a = 0; a < TAU; a += 0.9) p.dot(g.x + Math.cos(a) * (YOYO_R - 1.5), g.y + Math.sin(a) * (YOYO_R - 1.5), Y[2], 0.45 * k);
    }
  }

  // impact pop behind the disk: a bold ink-outlined star, a quick ring and a few flying ticks
  const q = t - HIT;
  if (q >= 0 && q < 0.2) {
    if (q < 0.055) star(p, TX, TY, SPIKES, 1.15, 1, WHITE, C[3], C[5], C[0]);
    else {
      const k = (q - 0.055) / 0.145;
      star(p, TX, TY, SPIKES, 1.2 - k * 0.45, 0.7 * (1 - k), C[6], C[4], C[5], C[1]);
    }
    const r = 9 + 20 * ease.outCubic(clamp(q / 0.2));
    for (let a = 0; a < TAU; a += 0.55 / r)
      p.dot(TX + Math.cos(a) * r, TY + Math.sin(a) * r * 0.82, q < 0.05 ? WHITE : C[5], 1 - q / 0.2);
  }

  // the string always starts in the hand and ends at the disk
  drawString(p, hand, [d.x, d.y], d.sag, C);

  // return speed lines trail to the right as the disk is yanked back
  if (t > TUG && t < CATCH) {
    const u = clamp((t - TUG) / (CATCH - TUG)), k = Math.sin(Math.PI * u);
    for (const [off, len, c] of [[-3, 5, C[4]], [-1, 9, C[5]], [2, 7, C[6]], [4, 4, C[4]]]) {
      const x0 = d.x + 5 + len * 0.2, x1 = x0 + len * k;
      p.line(x0, d.y + off, x1, d.y + off + k * 2, c, 0.5 + 0.4 * k);
    }
    for (const lag of [F, F * 2]) {
      const g = diskAt(t - lag);
      for (let a = 0; a < TAU; a += 0.9) p.dot(g.x + Math.cos(a) * (YOYO_R - 1.5), g.y + Math.sin(a) * (YOYO_R - 1.5), Y[2], 0.4 * k);
    }
  }

  drawDisk(p, d.x, d.y, d.spin, Y, d.scale, d.squash);

  // catch: a quick twinkle where it lands in the palm
  const c = t - CATCH;
  if (c >= 0 && c < 0.18) {
    const k = 1 - c / 0.18;
    sparkle(p, hand[0] + 5, hand[1] - 4, 5 * ease.outBack(clamp(c / 0.05)) * k, C[6], C[5], 0.5);
    sparkle(p, hand[0] - 3, hand[1] + 7, 3 * ease.outBack(clamp(c / 0.05)) * k, C[5], C[4], 0.4);
  }
}
