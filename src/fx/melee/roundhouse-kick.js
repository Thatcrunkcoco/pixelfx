import { Particles, P, PF, Rng, fit, hex, clamp, smooth, ease, rand, sparkle, TAU, WHITE, skeleton, DUMMY_PAL } from "../../core/index.js";
import { swing, onSwing, travel, smear, trace, glowAlong, stone } from "./_lib.js";
import { STAND_POSE } from "../movement/_poses.js";
import { perFramePoses } from "../movement/_anim.js";

// Roundhouse kick: a fake 360 turn (back to us, arms wide, knee up) unwinds into a high rear-leg roundhouse with the
// torso arched far back and the leg locked out on one straight line from hip to toe. The wind-up holds until frame 50;
// the kick runs from 50 to the overshoot. A small ink-outlined boot streak covers the last two frames of the stretch;
// the main streak is spin slash's full-turn ring ported to a diagonal plane for the kick (thick rimmed light-blue
// body, echo, white closure flare, dotted trace, shavings), and dust lifts off the pivot and landing feet.

const FPS = 60, FRAMES = 100, D = FRAMES / FPS, DEG = Math.PI / 180;
const TURN = 36 * DEG, LOOK = TURN * 0.9;
const KNEE_N = 0.34, KNEE_B = -0.34;

export const meta = {
  name: "Roundhouse kick",
  desc: "A fake 360 turn unwinds into a high rear-leg roundhouse: back turned, arms wide, knee up, then the boot whips across on a huge diagonal blue slash and folds back to guard.",
  tags: ["melee", "kick", "roundhouse", "spin", "fake-360", "slash", "kung-fu", "kickboxing", "heavy", "combat", "directional", "one-shot", "character"],
  size: [104, 72],
  origin: [42, 62],
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#0d2238", "#173d5e", "#245f8a", "#3a8fc0", "#67c3e8", "#9fe2fb", "#d4f4ff", "#ffffff"],
    dust: "#5a5268",
    seed: 1,
  },
};

// Every field named on every pose so nothing snaps on the first in-between frame.
const NEUTRAL = {
  ...STAND_POSE, x: 0, y: 0, hipTurn: TURN, sway: 0, roll: 0, neck: 0, hx: 0, hy: 0,
  fz: 4.5, bz: -4.5, fzz: 2.4, bzz: -2.4, ffyaw: 0, fbyaw: 0, ffroll: 0, fbroll: 0,
  ffknee: KNEE_N, fbknee: KNEE_B, ffkneeUp: 0, fbkneeUp: 0, ffstretch: 1, fbstretch: 1, ffboot: 1, fbboot: 1, ghost: 0, look: LOOK, toeF: 0, toeB: 0, ffx: 5.5, fbx: -6.5,
};

// ---- the key drawings
const GUARD = { ...NEUTRAL, crouch: 2, lean: 2, hipX: 0.3, hipTurn: 0.72, turn: 0.68, look: 0.25, hy: 0.3, fx: 3.5, fy: -26.5, fz: 5.2, bx: 9.5, by: -25.5, bz: -3.8 };
const LOAD = {
  ...GUARD, hipX: 0.0, crouch: 5, lean: 4, hipTurn: 1.25, turn: 1.2, sway: 0.4, look: 0.14, hy: 0.4,
  toeB: 36, fbknee: -0.24, fx: 4, fy: -27.5, bx: -1, by: -21, bz: -4.5,
};
// the fake 360: back to us, arms flung wide, weight coiled on the lead leg
const TURN_BACK = {
  ...GUARD, hipX: -0.3, crouch: 6, lean: 4.5, sway: 0, roll: 0, neck: 0.2, hy: 0.35, hx: 0.1, ghost: 1,
  hipTurn: 2.15, turn: 2.2, look: 0.12, toeF: 38, ffyaw: 0.3, toeB: 38, fbknee: -0.3,
  fx: -9.5, fy: -24.5, fz: 4.5, bx: 10.5, by: -25.5, bz: -3.5,
};
// still turned away, knee up and arms pulled in for the whip
const COIL = {
  ...GUARD, hipX: 0.3, crouch: 3, lean: 2, sway: -1, roll: 0.12, neck: 0.3, hy: 0.25, hx: -0.1, ghost: 1,
  hipTurn: 2.5, turn: 2.45, look: 0.1, toeF: 42, ffyaw: 0.35,
  fbx: 6.5, fby: -16, bzz: 1.4, fbknee: 0.1, fbkneeUp: 1.05, fbyaw: -0.8, toeB: 35, fbroll: 0.5,
  fx: -3, fy: -25, fz: 5, bx: 6, by: -24, bz: -4.5,
};
// facing the target again, knee cocked high, far arm trailing: the beat before the kick
const CHAMBER = {
  ...GUARD, hipX: 1.0, crouch: 3, lean: 0, sway: -3, roll: 0.15, neck: 0.3, hy: 0.2, hx: -0.15, ghost: 1,
  hipTurn: 1.5, turn: 0.85, look: 0.1, toeF: 30, ffyaw: 0.1,
  fbx: 6.5, fby: -16.5, bzz: 1.4, fbknee: 0.25, fbkneeUp: 1.08, fbyaw: -0.8, toeB: 35, fbroll: 0.5,
  fx: -3.5, fy: -29.5, fz: 5, bx: -6.5, by: -20.5, bz: -5,
};
// the small beat at the top of the chamber: coiled low and tight before the kick lets go
const CHAMBER_HOLD = { ...CHAMBER, hipX: 1.1, crouch: 5, lean: 2, sway: -3.5, roll: 0.2, neck: 0.2, hy: 0.3, fby: -17.5, fbstretch: 1.03, ghost: 1, fx: -4.5, fy: -29.5, bx: -7.5, by: -20.5 };
const LAUNCH = {
  ...GUARD, hipX: 2.3, crouch: 1, lean: -6, sway: -4, roll: 0.3, neck: 0.4, hy: 0.2, hx: -0.2,
  hipTurn: 1.82, turn: 0.55, look: 0.07, toeF: 42, ffyaw: 0.2,
  fbx: 13.8, fby: -22.5, bzz: 1.6, fbknee: 0.2, fbkneeUp: 0.95, fbyaw: 0.35, toeB: -5, fbroll: 0, fbstretch: 1.15,
  fx: -9, fy: -28.5, fz: 5, bx: -13.5, by: -20.5, bz: -5,
};
// frame 53: the roundhouse arc — knee still high, shin whipping far out to the right before it rises to the contact
const SWEEP = {
  ...GUARD, hipX: 5.6, crouch: 0, lean: -16, sway: -6, roll: 0.35, neck: 0.35, hy: 0.2, hx: -0.2,
  hipTurn: 1.87, turn: 0.32, look: 0.06, toeF: 42, ffyaw: 0.22,
  fbx: 27.0, fby: -26.5, bzz: 1.0, fbknee: 0.15, fbkneeUp: 0.8, fbyaw: 0.55, toeB: -18, fbroll: 0, fbstretch: 1.38, fbboot: 1.06,
  fx: -14.5, fy: -28.5, fz: 5, bx: -23, by: -21.5, bz: -5,
};
// the hero frame: torso arched far back, far arm flung up-left like a crane wing, boot on the end of one huge line
const CONTACT = {
  ...GUARD, hipX: 9.7, crouch: -1, lean: -31, sway: -12, roll: 0.5, neck: 0.4, hy: -0.1, hx: -0.35,
  hipTurn: 1.95, turn: 0.15, look: 0.02, toeF: 45, ffyaw: 0.25,
  fbx: 32.6, fby: -37.5, bzz: 0.6, fbknee: 0.2, fbkneeUp: 0.35, fbyaw: 0.73, toeB: -40, fbroll: 0, fbstretch: 1.58, fbboot: 1.18,
  fx: -20, fy: -28.5, fz: 5, bx: -25, by: -24, bz: -5,
};
// the hang after the freeze: still fully stretched, torso just beginning to pull back before the rubber-band snap
const RECOIL = {
  ...CONTACT, hipX: 8.8, lean: -28, sway: -11, roll: 0.45, neck: 0.35, hy: 0.0, hx: -0.25,
  fbx: 31.0, fby: -36.5, toeB: -42, fbstretch: 1.52, fbboot: 1.15,
  fx: -19, fy: -28.5, bx: -24, by: -22.5,
};
const OVERSHOOT = {
  ...GUARD, hipX: 4.6, crouch: 2, lean: -13, sway: -5, roll: 0.3, neck: 0.3, hy: 0.3, hx: -0.1,
  hipTurn: 2.5, turn: -0.25, look: 0.1, toeF: 40, ffyaw: 0.2,
  fbx: 18.5, fby: -26.5, bzz: 1.6, fbknee: 0.4, fbkneeUp: 0.45, fbyaw: 0.2, toeB: 28, fbroll: 0.6, fbstretch: 1.22, fbboot: 1.06,
  fx: -14.5, fy: -28.5, fz: 5, bx: -21.5, by: -21, bz: -5,
};
const RECHAMBER = {
  ...GUARD, hipX: 1.2, crouch: 4, lean: 0, sway: -1, roll: 0.1, neck: 0.15, hy: 0.3,
  hipTurn: 1.45, turn: 0.5, look: 0.15, toeF: 26, ffyaw: 0.15,
  fbx: 6.5, fby: -17, bzz: 1.6, fbknee: 0.25, fbkneeUp: 1.05, fbyaw: -0.5, toeB: 35, fbroll: 0.4, fbstretch: 1.05,
  fx: 2.5, fy: -27.5, fz: 5.2, bx: 7, by: -22.5, bz: -4.2,
};
const PLANT = {
  ...GUARD, hipX: 0.4, crouch: 5, lean: 3, sway: 0, roll: 0, neck: 0.1, hy: 0.35,
  hipTurn: 0.75, turn: 0.68, look: 0.25, toeF: 0, ffyaw: 0, fbx: -6.5, fby: -4, bzz: -2.4, fbknee: -0.34, fbkneeUp: 0, fbyaw: 0, toeB: 0, fbroll: 0,
  fx: 3.8, fy: -26.5, fz: 5.2, bx: 9.3, by: -25.2, bz: -3.8,
};
const SETTLE = { ...GUARD, hipX: 0.16, crouch: 4.5, lean: 3.2, sway: 0, roll: 0, hy: 0.4, fx: 3.6, fy: -26.2, bx: 9.4, by: -25.2 };

// named keyframes, on whole 60 fps frames
const f = (n) => n / FPS;
export const keyframes = [
  { name: "Guard", t: f(0), pose: GUARD },
  { name: "Load", t: f(10), pose: LOAD },
  { name: "Turn away", t: f(20), pose: TURN_BACK },
  { name: "Coil + knee", t: f(31), pose: COIL },
  { name: "Chamber", t: f(41), pose: CHAMBER },
  { name: "Chamber hold", t: f(44), pose: CHAMBER_HOLD },
  { name: "Launch", t: f(50), pose: LAUNCH },
  { name: "Sweep", t: f(53), pose: SWEEP },
  { name: "Contact", t: f(55), pose: CONTACT },
  { name: "Recoil", t: f(59), pose: RECOIL },
  { name: "Overshoot", t: f(64), pose: OVERSHOOT },
  { name: "Rechamber", t: f(73), pose: RECHAMBER },
  { name: "Plant", t: f(83), pose: PLANT },
  { name: "Settle", t: f(92), pose: SETTLE },
  { name: "Guard", t: f(100), pose: GUARD },
];

// one pose per 60 fps frame, the key drawings exact on their frames
const KEYS = [
  [f(0), GUARD],
  [f(10), LOAD],
  [f(20), TURN_BACK],
  [f(31), COIL],
  [f(41), CHAMBER],
  [f(44), CHAMBER_HOLD],
  [f(50), LAUNCH],
  [f(53), SWEEP],
  [f(55), CONTACT],
  [f(59), RECOIL],
  [f(64), OVERSHOOT, "out"],
  [f(73), RECHAMBER],
  [f(83), PLANT, "out"],
  [f(92), SETTLE],
  [f(100), GUARD],
];
const POSES = perFramePoses(KEYS, FRAMES, FPS);
export const act = {
  poses: POSES,
  hits: [{ t: f(55), stop: 0.11, shake: 0.2, amp: 2.5, target: false }],
};

// ---- effect art
const T_LOAD = f(10), T_TURN = f(20), T_COIL = f(31), T_LAUNCH = f(50), T_HIT = f(55), T_PLANT = f(83);
const T_RING = f(47), RING_T = T_HIT - T_RING, SPAN = TAU, W = 11, WE = 3.2, FLARE = 0.3;
const PIVOT_X = 5.5, LAND_X = -6.5;
const SM_FROM = 50, SM_TO = 55, SM_WIN = 1;
const SM_INK = hex(DUMMY_PAL.k);

// the kicking leg on each frame of the sweep, for the hand-drawn smear: hip, knee, ankle, toe
const KICK_LEGS = Array.from({ length: SM_TO - SM_FROM + 1 }, (_, i) => {
  const J = skeleton(POSES[SM_FROM + i][1]).joints;
  return [J.hipF, J.kneeF, J.ankleF, J.toeF];
});

function capSD(px, py, a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-6;
  const u = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / l2, 0, 1);
  return Math.hypot(a[0] + dx * u - px, a[1] + dy * u - py) - (ra + (rb - ra) * u);
}
function bootSD(px, py, leg) {
  const [, , ankle, toe] = leg;
  return Math.min(capSD(px, py, ankle, toe, 2.0, 1.6), Math.hypot(px - ankle[0], py - ankle[1]) - 2.0);
}

/**
 * A small boot-only streak spanning the last two frames of the kick: just the heel-to-toe capsule, ink-rimmed,
 * light-blue with a white leading edge. Kept short so the huge leg stretch never leaves a solid fan behind it.
 */
function drawBootStreak(p, t, C) {
  if (t < T_LAUNCH) return;
  const fade = 1 - smooth(T_HIT + 0.015, T_HIT + 0.11, t);
  if (fade <= 0.01) return;
  const cur = clamp(Math.round(t * FPS), SM_FROM, SM_TO), start = Math.max(SM_FROM, cur - SM_WIN);
  if (cur <= start) return;
  const legs = [];
  for (let i = start; i <= cur; i++) legs.push(KICK_LEGS[i - SM_FROM]);
  const last = legs.length - 1;
  p.shade(8, -40, 40, -15, (x, y, out) => {
    let min = 99, recent = 2;
    for (let j = 0; j < legs.length; j++) {
      const sd = bootSD(x, y, legs[j]);
      if (sd < min) min = sd;
      if (sd < 0.6) {
        const age = (last - j) / last;
        if (age < recent) recent = age;
      }
    }
    if (min > 0.8) return;
    if (min > -0.55) { out.c = SM_INK; out.a = fade; return; }
    if (recent < 0.5) out.c = min < -1.3 ? WHITE : C[6];
    else out.c = C[5];
    out.a = fade;
  });
}

export function create(o) {
  const C = fit(o.palette, 8), n = C.length, R = new Rng(o.seed), st = stone(o.dust), floor = () => 0;
  const ps = new Particles({ rng: R, ground: floor, sparks: [C[7], C[6], C[4], C[3]] });
  // spin-slash's ring on a flatter diagonal plane: tilted -0.3, squashed 0.38, R 38, so the top sits at standing
  // head height (-38) and the bottom just above the floor; a full turn over 8 frames (f47-f55) closes on the toe
  const A = swing({ cx: 9.08, cy: -20.22, R: 38, sy: 0.38, rot: -0.3, a0: -0.7, dir: -1 });
  const E = { ...A, R: A.R * 0.8 };
  const TIP = onSwing(A, A.R - 3, SPAN);
  // the far half of the ring sits deeper in the ramp, as in spin slash
  const DIM = [C[0], C[0], C[1], C[2], C[3], C[4], C[5], C[6]];
  // spin slash's turn curve and its inverse: fast out of the gate, settling into the close
  const ringHead = (tt) => 1 - Math.pow(1 - clamp((tt - T_RING) / RING_T), 1.6);
  const ringPassed = (fr) => T_RING + RING_T * (1 - Math.pow(1 - clamp(fr), 1 / 1.6));
  let t = 0, scuffed = false, turned = false, coiled = false, struck = false, planted = false, lastU = 0;

  // spin-slash's smear body: thickest just behind the edge, white rim while fresh, cooling inward and toward the tail
  const body = (p, s, w0, lag, half, rim) => {
    const tt = t - lag, U = SPAN * ringHead(tt), ramp = half < 0 ? DIM : C;
    if (U < 0.02 || tt > T_HIT + 0.02) return;
    smear(p, s, 0, U, w0, (u, r, out) => {
      const age = Math.max(0, tt - ringPassed(u / SPAN)), lead = U - u;
      // a little hand-drawn wobble in the body's width so the ring never reads as a perfect vector ellipse
      const wob = rim ? 1 + 0.09 * Math.sin(u * 9 + 0.7) + 0.045 * Math.sin(u * 17.3) : 1;
      const w = w0 * wob * Math.pow(clamp(lead / 0.85, 0, 1), 0.5) * (0.3 + 0.7 * Math.exp(-age / 0.075)) * Math.pow(clamp(u / 1.3, 0, 1), 0.7);
      if (w < 0.45) return;
      const q = (s.R - r) / w;
      if (q < 0 || q > 1) return;
      const ci = rim && q < 0.26 && age < 0.06 ? 0 : Math.round(q * (n - 1) * 0.7 + age * 13 + (rim ? 0.4 : 1.4));
      out.c = ramp[n - 1 - clamp(ci, 0, n - 1)];
      out.a = Math.min(1, u / 1.1 + 0.2);
    }, half);
  };

  const ring = (p, half) => {
    // the swept smear and its echo, exactly as spin slash layers them
    body(p, E, WE, 0.025, half, false);
    body(p, A, W, 0, half, true);
    if (t < T_HIT + 0.04)
      glowAlong(p, A, A.R - 3, 0, SPAN * ringHead(t), 11, C[3], (u) => (half < 0 ? 0.2 : 0.3) * Math.exp(-Math.max(0, t - ringPassed(u / SPAN)) / 0.08), half, 0.35);
    if (t < T_HIT) return;
    // closure: the closed ring flares white through the freeze, swells, thins, cools and breaks into dots
    const f = (t - T_HIT) / FLARE, ramp = half < 0 ? DIM : C;
    if (f < 1) {
      const Rf = A.R + 3.5 * ease.outCubic(f), th = f < 0.13 ? 6.8 : Math.max(1, 5 * Math.pow(1 - f, 1.5) + 0.6), S = { ...A, R: Rf };
      const step = f < 0.13 ? 6 : f < 0.3 ? 5 : f < 0.55 ? 4 : 3;
      smear(p, S, 0, SPAN, th, (u, r, out) => {
        const q = (Rf - r) / th;
        if (q < 0 || q > 1) return;
        out.c = f < 0.13 ? (q < 0.6 ? WHITE : ramp[5]) : q < 0.45 ? ramp[step] : ramp[step - 1];
        out.a = f < 0.4 ? 1 : 1.3 - f;
      }, half);
      glowAlong(p, S, Rf - 2, 0, SPAN, 11, C[4], 0.32 * (1 - f) * (1 - f), half, 0.35);
    }
    const k = 1 - clamp((t - T_HIT - 0.06) / 0.4);
    if (k > 0) trace(p, A, A.R - 0.5, 0, SPAN, ramp[4], (u) => clamp(k * 1.5 - rand(Math.floor(u * 30), 5) * 0.8) * 0.95, half);
  };

  // two thin comic speed arcs chasing the leading edge just outside the ring, held through the freeze and fading
  const speedArcs = (p) => {
    if (t < T_RING) return;
    const alive = 1 - smooth(T_HIT + 0.02, T_HIT + 0.22, t);
    if (alive <= 0.01) return;
    const U = SPAN * ringHead(Math.min(t, T_HIT));
    for (const [dr, w0, len, lag, col] of [[3.4, 1.2, 0.9, 0.08, C[6]], [5.2, 0.8, 0.65, 0.2, C[5]]]) {
      const S = { ...A, R: A.R + dr }, u1 = U - lag, u0 = Math.max(0, u1 - len);
      if (u1 - u0 < 0.05) continue;
      smear(p, S, u0, u1, w0, (u, r, out) => {
        const v = (u - u0) / (u1 - u0), w = w0 * Math.pow(Math.sin(Math.PI * v), 0.6);
        if (w < 0.25) return;
        const q = (S.R - r) / w;
        if (q < 0 || q > 1) return;
        out.c = col;
        out.a = alive * Math.min(1, v / 0.2);
      });
    }
  };

  // a bolder blue wind that coils round the waist while the fake 360 turns him away, tightening as the chamber loads
  const wind = (p) => {
    const wk = smooth(0.2, 0.34, t) * (1 - smooth(0.64, 0.8, t));
    if (wk <= 0.01) return;
    const prog = smooth(0.35, 0.78, t);
    for (let j = 0; j < 5; j++) {
      const a0 = t * 10.5 + j * (TAU / 5), cx = 2.4 + 0.8 * smooth(0.2, 0.5, t), cy = -21 + (j % 3) * 1.7;
      const rx = 16.5 - 4.5 * prog - (j % 3) * 1.1, ry = 6.5 - 1.5 * prog + (j % 2) * 0.5, tilt = -0.24;
      for (let d = 0; d < 2.4; d += 0.065) {
        const a = a0 + d, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
        const x = cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), y = cy + ex * Math.sin(tilt) + ey * Math.cos(tilt);
        const k = wk * Math.pow(1 - d / 2.4, 1.1) * Math.min(1, d / 0.16);
        p.dot(x, y, d < 0.25 ? C[7] : d < 0.75 ? C[6] : d < 1.5 ? C[5] : C[3], k * 1.55);
        if (d < 0.2) p.glow(x, y, 4, C[4], 0.2 * k);
      }
    }
  };

  // short comic energy tips bristling off the ring near the closure, held through the freeze then fading
  const energyTips = (p) => {
    const g = t - T_HIT;
    if (g < 0 || g > 0.26) return;
    const out = 1 - smooth(0.05, 0.26, g);
    const tips = [
      [SPAN - 0.1, 7.2, 1.7, 0.1], [SPAN - 0.42, 5.2, 1.4, 0.35], [SPAN - 0.82, 6.2, 1.5, 0.5],
      [SPAN - 1.35, 4.4, 1.2, 0.65], [0.35, 5.0, 1.25, 0.5], [1.2, 4.0, 1.1, 0.4],
    ];
    for (const [u, len, w, lean] of tips) {
      const [bx, by] = onSwing(A, A.R + 1.2, u), [tx, ty] = onSwing(A, A.R + 1.2, u + 0.03);
      const rx = bx - A.cx, ry = by - A.cy, rl = Math.hypot(rx, ry) || 1;
      let dx = rx / rl + (tx - bx) * 0.8, dy = ry / rl + (ty - by) * 0.8;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      const L = len * out, nx = -dy, ny = dx;
      const x0 = bx - nx * w * 0.5, y0 = by - ny * w * 0.5, x1 = bx + nx * w * 0.5, y1 = by + ny * w * 0.5;
      const px = bx + dx * L + nx * lean, py = by + dy * L + ny * lean;
      p.tri(x0 - nx * 0.7 + dx * 0.3, y0 - ny * 0.7 + dy * 0.3, x1 + nx * 0.7 + dx * 0.3, y1 + ny * 0.7 + dy * 0.3, px + dx * 0.7, py + dy * 0.7, C[1], out);
      p.tri(x0, y0, x1, y1, px, py, C[6], out);
    }
  };

  // radial comic action lines behind the hero through the freeze, fading with the flare
  const actionLines = (p) => {
    const g = t - T_HIT;
    if (g < 0 || g > 0.3) return;
    const out = 1 - smooth(0.04, 0.3, g);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + 0.22, ca = Math.cos(a), sa = Math.sin(a);
      const r0 = 20 + (i % 3) * 2.5, r1 = r0 + 9 + (i % 4) * 3.5;
      let x0 = A.cx + ca * r0, y0 = A.cy + sa * r0 * 0.8, x1 = A.cx + ca * r1, y1 = A.cy + sa * r1 * 0.8;
      if (y1 > 7) { const f = (7 - y0) / (y1 - y0); x1 = x0 + (x1 - x0) * f; y1 = 7; }
      if (y1 < -58) { const f = (-58 - y0) / (y1 - y0); x1 = x0 + (x1 - x0) * f; y1 = -58; }
      if (x1 < -40) { const f = (-40 - x0) / (x1 - x0); y1 = y0 + (y1 - y0) * f; x1 = -40; }
      if (x1 > 60) { const f = (60 - x0) / (x1 - x0); y1 = y0 + (y1 - y0) * f; x1 = 60; }
      p.line(x0, y0, x1, y1, i % 3 === 0 ? C[3] : C[2], out * (i % 2 ? 0.75 : 0.55));
    }
  };

  return {
    update(dt) {
      t += dt;
      // shavings peel off the edge as it goes round, flung along its path (as spin slash)
      const U = SPAN * ringHead(t);
      if (t < T_HIT) {
        for (let u = lastU; u < U; u += 0.3) {
          const tr = travel(A, u), ox = tr.x - A.cx, oy = tr.y - A.cy, l = Math.hypot(ox, oy) || 1, sp = R.range(28, 80);
          ps.spawn(P.MOTE, tr.x, tr.y, tr.dx * sp + (ox / l) * sp * 0.35, tr.dy * sp * 0.6 + (oy / l) * sp * 0.35 - R.range(4, 14), R.range(0.2, 0.38), C[4 + R.int(0, 1)], 0.55, 0, Math.sin(A.a0 + A.dir * u) < 0 ? PF.BACK : 0);
        }
        lastU = U;
      }
      // the lead foot scuffs as it takes the weight and pivots
      if (!scuffed && t >= T_LOAD) {
        scuffed = true;
        for (let i = 0; i < 4; i++) ps.spawn(P.DUST, PIVOT_X + R.range(-2, 2), -R.range(0.5, 1.8), R.range(-24, 24), -R.range(4, 12), R.range(0.26, 0.4), st.dust, R.range(1.2, 1.9));
      }
      if (!turned && t >= T_TURN) {
        turned = true;
        for (let i = 0; i < 7; i++) ps.spawn(P.DUST, PIVOT_X + R.range(-2.5, 2.5), -R.range(0.5, 2), R.range(-38, 38), -R.range(4, 15), R.range(0.28, 0.44), st.dust, R.range(1.3, 2.3));
      }
      if (!coiled && t >= T_COIL) {
        coiled = true;
        for (let i = 0; i < 4; i++) ps.spawn(P.DUST, PIVOT_X + R.range(-2.5, 2.5), -R.range(0.5, 2), R.range(-32, 32), -R.range(4, 14), R.range(0.26, 0.4), st.dust, R.range(1.2, 2.0));
      }
      if (!struck && t >= T_HIT) {
        struck = true;
        // twinkles left hanging on the loop, and a few sparks off the leading tip (spin slash's closure, scaled down)
        for (let i = 0; i < 5; i++) {
          const u = R.range(0, SPAN), [x, y] = onSwing(A, A.R + R.range(-1, 2), u);
          ps.spawn(P.STAR, x, y, 0, -R.range(2, 8), R.range(0.25, 0.42), R.chance(0.5) ? C[5] : WHITE, R.range(1.2, 2.3), R.range(0.04, 0.14), Math.sin(A.a0 + A.dir * u) < 0 ? PF.BACK : 0);
        }
        const end = travel(A, SPAN);
        for (let i = 0; i < 6; i++) {
          const a = Math.atan2(end.dy, end.dx) + R.range(-0.5, 0.35), sp = R.range(40, 90);
          ps.spawn(P.SPARK, end.x, end.y, Math.cos(a) * sp, Math.sin(a) * sp - R.range(6, 22), R.range(0.12, 0.2));
        }
        // dust rolls off the pivot foot as the force goes through it
        for (let i = 0; i < 14; i++) {
          const s = i % 2 ? -1 : 1;
          ps.spawn(P.DUST, PIVOT_X + R.range(-2.5, 2.5), -R.range(0.6, 2.2), s * R.range(22, 85) + R.range(-12, 12), -R.range(4, 22), R.range(0.3, 0.52), st.dust, R.range(1.8, 3.2));
        }
        for (let i = 0; i < 4; i++) {
          const s = i % 2 ? -1 : 1;
          ps.spawn(P.SMOKE, PIVOT_X + s * R.range(0, 3), -R.range(1, 3), s * R.range(20, 55), -R.range(5, 16), R.range(0.42, 0.58), st.dust, R.range(3.8, 5.2), R.range(0.02, 0.06));
        }
      }
      if (!planted && t >= T_PLANT) {
        planted = true;
        for (let i = 0; i < 4; i++) ps.spawn(P.DUST, LAND_X + R.range(-2, 2), -R.range(0.4, 1.5), R.range(-20, 20), -R.range(3, 9), R.range(0.16, 0.23), st.dust, R.range(1.1, 1.7));
      }
      ps.update(dt);
    },

    drawBack(p) {
      actionLines(p);
      wind(p);
      ring(p, -1);
      ps.draw(p, "back");
      drawBootStreak(p, t, C);
    },

    draw(p) {
      speedArcs(p);
      ring(p, 1);
      energyTips(p);
      // a crisp 8-point cartoon glint where the ring closes on the toe, held through the freeze then fading
      const g = t - T_HIT;
      if (g >= 0 && g < 0.26) {
        const out = 1 - smooth(0.03, 0.26, g);
        p.glow(TIP[0], TIP[1], 14, C[4], 0.45 * out);
        sparkle(p, TIP[0], TIP[1], 9 * out, C[6], C[2], 0.6 * out);
        const d = 4.5 * out, dd = 2.4 * out;
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
          p.line(TIP[0] + dx * dd, TIP[1] + dy * dd, TIP[0] + dx * (dd + d), TIP[1] + dy * (dd + d), dx * dy > 0 ? C[5] : WHITE, out);
      }
      ps.draw(p, "front");
    },
  };
}
