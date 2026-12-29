import { Particles, Lights, P, Rng, fit, hex, clamp, smooth, ease, band, TAU, WHITE, skeleton, DUMMY_PAL } from "../../core/index.js";
import { swing, onSwing, smear, trace, glowAlong, star, sliver, stone } from "./_lib.js";
import { STAND_POSE } from "../movement/_poses.js";
import { perFramePoses } from "../movement/_anim.js";

// Roundhouse kick: a fake 360 turn (back to us, arms wide, knee up) unwinds into a high rear-leg roundhouse with the
// torso arched far back and the leg locked out on one straight line from hip to toe. The wind-up holds until frame 50;
// the kick runs from 50 to the overshoot. A solid ink-outlined leg smear spans the five fastest frames, a jade crescent
// rides the boot, and contact lands with a held impact star, sparks, pivot dust and a floor ripple.
// One shot, 100 frames at 60 fps (1.67 s).

const FPS = 60, FRAMES = 100, D = FRAMES / FPS, DEG = Math.PI / 180;
const TURN = 36 * DEG, LOOK = TURN * 0.9;
const KNEE_N = 0.34, KNEE_B = -0.34;

export const meta = {
  name: "Roundhouse kick",
  desc: "A fake 360 turn unwinds into a high rear-leg roundhouse: back turned, arms wide, knee up, torso arched far back as the boot whips across at head height, then folds back to guard.",
  tags: ["melee", "kick", "roundhouse", "spin", "fake-360", "kung-fu", "kickboxing", "heavy", "combat", "directional", "one-shot", "character"],
  size: [108, 88],
  origin: [40, 76],
  duration: D,
  loop: false,
  fps: FPS,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#0b2426", "#0f3d3b", "#155c55", "#1f8a7c", "#3cc4ac", "#86ecd7", "#d2fff3", "#ffffff"],
    dust: "#5a5268",
    seed: 1,
  },
};

// Every field named on every pose so nothing snaps on the first in-between frame.
const NEUTRAL = {
  ...STAND_POSE, x: 0, y: 0, hipTurn: TURN, sway: 0, roll: 0, neck: 0, hx: 0, hy: 0,
  fz: 4.5, bz: -4.5, fzz: 2.4, bzz: -2.4, ffyaw: 0, fbyaw: 0, ffroll: 0, fbroll: 0,
  ffknee: KNEE_N, fbknee: KNEE_B, ffkneeUp: 0, fbkneeUp: 0, look: LOOK, toeF: 0, toeB: 0, ffx: 5.5, fbx: -6.5,
};

// ---- the key drawings
const GUARD = { ...NEUTRAL, crouch: 2, lean: 2, hipX: 0.3, hipTurn: 0.72, turn: 0.68, look: 0.25, hy: 0.3, fx: 3.5, fy: -26.5, fz: 5.2, bx: 9.5, by: -25.5, bz: -3.8 };
const LOAD = {
  ...GUARD, x: 0.7, hipX: 1.0, crouch: 5, lean: 4, hipTurn: 1.25, turn: 1.2, sway: 0.4, look: 0.14, hy: 0.4,
  toeB: 36, fbknee: -0.24, fx: 4, fy: -27.5, bx: -1, by: -21, bz: -4.5,
};
// the fake 360: back to us, arms flung wide, weight coiled on the lead leg
const TURN_BACK = {
  ...GUARD, x: 1.0, hipX: 1.0, crouch: 6, lean: 4.5, sway: 0, roll: 0, neck: 0.2, hy: 0.35, hx: 0.1,
  hipTurn: 2.15, turn: 2.2, look: 0.12, toeF: 38, ffyaw: 0.3, toeB: 38, fbknee: -0.3,
  fx: -9.5, fy: -24.5, fz: 4.5, bx: 10.5, by: -25.5, bz: -3.5,
};
// still turned away, knee up and arms pulled in for the whip
const COIL = {
  ...GUARD, x: 1.6, hipX: 1.3, crouch: 3, lean: 2, sway: -1, roll: 0.12, neck: 0.3, hy: 0.25, hx: -0.1,
  hipTurn: 2.5, turn: 2.45, look: 0.1, toeF: 42, ffyaw: 0.35,
  fbx: 6.5, fby: -16, bzz: 1.4, fbknee: 0.1, fbkneeUp: 1.05, fbyaw: -0.8, toeB: 35, fbroll: 0.5,
  fx: -3, fy: -25, fz: 5, bx: 6, by: -24, bz: -4.5,
};
// facing the target again, knee cocked high, far arm trailing: the beat before the kick
const CHAMBER = {
  ...GUARD, x: 1.8, hipX: 1.5, crouch: 2, lean: -2, sway: -3, roll: 0.15, neck: 0.4, hy: 0.15, hx: -0.15,
  hipTurn: 1.5, turn: 0.85, look: 0.1, toeF: 30, ffyaw: 0.1,
  fbx: 6.5, fby: -16, bzz: 1.4, fbknee: 0.25, fbkneeUp: 1.05, fbyaw: -0.8, toeB: 35, fbroll: 0.5,
  fx: -3.5, fy: -29.5, fz: 5, bx: -6.5, by: -20.5, bz: -5,
};
// frame 50: the kick starts here, hips rolling over, far arm flung open, leg unfolding
const LAUNCH = {
  ...GUARD, x: 2.6, hipX: 2.6, crouch: 1, lean: -7, sway: -4, roll: 0.3, neck: 0.4, hy: 0.2, hx: -0.2,
  hipTurn: 1.8, turn: 0.5, look: 0.07, toeF: 42, ffyaw: 0.2,
  fbx: 11.5, fby: -26.5, bzz: 1.8, fbknee: 0.2, fbkneeUp: 1.15, fbyaw: 0.1, toeB: 38, fbroll: 0.8,
  fx: -6.5, fy: -28.5, fz: 5, bx: 11, by: -23, bz: -4.5,
};
// the hero frame: torso arched far back, hip rolled over, boot on the end of one long line
const CONTACT = {
  ...GUARD, x: 8.5, hipX: 8.2, crouch: -1, lean: -20, sway: -8, roll: 0.5, neck: 0.4, hy: 0.2, hx: -0.2,
  hipTurn: 1.95, turn: 0.15, look: 0.05, toeF: 45, ffyaw: 0.25,
  fbx: 21.4, fby: -34.0, bzz: 0.6, fbknee: 0.2, fbkneeUp: 0.35, fbyaw: 0.73, toeB: -53, fbroll: 0,
  fx: -10.5, fy: -28.5, fz: 5, bx: -17.5, by: -16.5, bz: -5,
};
const OVERSHOOT = {
  ...GUARD, x: 6.8, hipX: 5.0, crouch: 2, lean: -11, sway: -4, roll: 0.3, neck: 0.3, hy: 0.3, hx: -0.1,
  hipTurn: 2.5, turn: -0.25, look: 0.1, toeF: 40, ffyaw: 0.2,
  fbx: 12, fby: -26, bzz: 1.6, fbknee: 0.4, fbkneeUp: 0.45, fbyaw: 0.2, toeB: 30, fbroll: 0.6,
  fx: -7, fy: -28.5, fz: 5, bx: -15, by: -17, bz: -5,
};
const RECHAMBER = {
  ...GUARD, x: 3.8, hipX: 2.2, crouch: 4, lean: 0, sway: -1, roll: 0.1, neck: 0.15, hy: 0.3,
  hipTurn: 1.45, turn: 0.5, look: 0.15, toeF: 26, ffyaw: 0.15,
  fbx: 6.5, fby: -17, bzz: 1.6, fbknee: 0.25, fbkneeUp: 1.05, fbyaw: -0.5, toeB: 35, fbroll: 0.4,
  fx: 2.5, fy: -27.5, fz: 5.2, bx: 7, by: -22.5, bz: -4.2,
};
const PLANT = {
  ...GUARD, x: 2.4, hipX: 1.2, crouch: 5, lean: 3, sway: 0, roll: 0, neck: 0.1, hy: 0.35,
  hipTurn: 0.75, turn: 0.68, look: 0.25, toeF: 0, ffyaw: 0, fbx: -6.5, fby: -4, bzz: -2.4, fbknee: -0.34, fbkneeUp: 0, fbyaw: 0, toeB: 0, fbroll: 0,
  fx: 3.8, fy: -26.5, fz: 5.2, bx: 9.3, by: -25.2, bz: -3.8,
};
const SETTLE = { ...GUARD, x: 0.8, hipX: 0.8, crouch: 4.5, lean: 3.2, sway: 0, roll: 0, hy: 0.4, fx: 3.6, fy: -26.2, bx: 9.4, by: -25.2 };

// named keyframes, on whole 60 fps frames
const f = (n) => n / FPS;
export const keyframes = [
  { name: "Guard", t: f(0), pose: GUARD },
  { name: "Load", t: f(10), pose: LOAD },
  { name: "Turn away", t: f(20), pose: TURN_BACK },
  { name: "Coil + knee", t: f(31), pose: COIL },
  { name: "Chamber", t: f(41), pose: CHAMBER },
  { name: "Launch", t: f(50), pose: LAUNCH },
  { name: "Contact", t: f(56), pose: CONTACT },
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
  [f(50), LAUNCH],
  [f(56), CONTACT, "in"],
  [f(64), OVERSHOOT, "out"],
  [f(73), RECHAMBER],
  [f(83), PLANT, "out"],
  [f(92), SETTLE],
  [f(100), GUARD],
];
const POSES = perFramePoses(KEYS, FRAMES, FPS);
export const act = {
  target: { x: 31 },
  poses: POSES,
  hits: [{ t: f(56), stop: 0.09, shake: 0.18, amp: 2, push: 3, straw: 20, y: -32 }],
};

// ---- effect art
const T_LOAD = f(10), T_TURN = f(20), T_LAUNCH = f(50), T_HIT = f(56), T_PLANT = f(83);
const SWEEP = T_HIT - T_LAUNCH, ARC_SPAN = 1.303, ARC_W = 5.8, ARC_TRAIL = 0.24, SLASH_SPAN = ARC_SPAN + 0.18;
const HX = 22, HY = -32, PIVOT_X = 5.5, LAND_X = -6.5;
const SM_FROM = 50, SM_TO = 56, SM_WIN = 5;
const SM_INK = hex(DUMMY_PAL.k), SM_A = hex(DUMMY_PAL.A), SM_C = hex(DUMMY_PAL.C), SM_D = hex(DUMMY_PAL.D);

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
function legSD(px, py, leg) {
  const [hip, knee, ankle, toe] = leg;
  return Math.min(capSD(px, py, hip, knee, 2.9, 2.2), capSD(px, py, knee, ankle, 2.2, 1.7), capSD(px, py, ankle, toe, 1.9, 1.5));
}

/**
 * One solid, ink-outlined smear spanning the last five frames of the kick: the union of the leg and boot over
 * those poses, lit jade-white along the newest edge and stepping down through the hero's own armor tones to a
 * dark tail. Drawn behind the crisp body; held through the hitstop and dithered away as the follow-through folds.
 */
function drawLegSmear(p, t, C) {
  if (t < T_LAUNCH) return;
  const fade = 1 - smooth(T_HIT + 0.015, T_HIT + 0.11, t);
  if (fade <= 0.01) return;
  const cur = clamp(Math.round(t * FPS), SM_FROM, SM_TO), start = Math.max(SM_FROM, cur - SM_WIN);
  if (cur <= start) return;
  const legs = [];
  for (let i = start; i <= cur; i++) legs.push(KICK_LEGS[i - SM_FROM]);
  const last = legs.length - 1;
  p.shade(-2, -39, 28, -9, (x, y, out) => {
    let min = 99, recent = 2;
    for (let j = 0; j < legs.length; j++) {
      const sd = legSD(x, y, legs[j]);
      if (sd < min) min = sd;
      if (sd < 0.6) {
        const age = (last - j) / last;
        if (age < recent) recent = age;
      }
    }
    if (min > 0.85) return;
    if (min > -0.65) { out.c = SM_INK; out.a = fade; return; }
    if (recent < 0.22) out.c = min < -2.2 ? WHITE : C[6];
    else if (recent < 0.48) out.c = SM_A;
    else if (recent < 0.74) out.c = SM_C;
    else out.c = SM_D;
    out.a = fade;
  });
}

export function create(o) {
  const C = fit(o.palette, 8), n = C.length, R = new Rng(o.seed), st = stone(o.dust), floor = () => 0;
  const ps = new Particles({ rng: R, ground: floor, sparks: [C[7], C[6], C[4], C[3]] }), lights = new Lights();
  // the jade crescent rides the boot's own path: launch toe (14.2, -21.3), bowing under the leg to contact toe (23.2, -33.7)
  const ARC = swing({ cx: 10.515, cy: -33.364, R: 12.65, sy: 1, rot: 0, a0: 1.276, dir: -1 });
  const ECHO = { ...ARC, R: ARC.R - 1.8 };
  // the white cartoon slash sits just outside the jade crescent and shoots a little past the boot at contact
  const SLASH = swing({ cx: ARC.cx, cy: ARC.cy, R: ARC.R + 2.4, sy: 1, rot: 0, a0: ARC.a0 + 0.02, dir: -1 });
  const headAt = (tt) => ease.inQuad(clamp((tt - T_LAUNCH) / SWEEP));
  const passedAt = (fr) => T_LAUNCH + SWEEP * Math.sqrt(clamp(fr));
  const spikes = [-3.0, -2.55, -2.05, -1.55, -1.05, -0.55, -0.05, 0.45, 0.95, 1.45].map((a, i) => ({
    a: a + R.range(-0.08, 0.08), len: (i % 2 ? 8.5 : 13.5) + R.range(0, 2.5), w: i % 2 ? 1.25 : 1.85,
  }));
  const rays = [-2.6, -2.05, -1.45, -0.85, -0.25, 0.3, 0.85].map((a, i) => ({
    a: a + R.range(-0.08, 0.08), r: 6 + R.range(0, 3), v: 10 + R.range(0, 12), arc: (i % 2 ? 0.32 : 0.5) + R.range(0, 0.1),
  }));
  let t = 0, scuffed = false, turned = false, hit = false, planted = false;

  // the crescent: thickest behind the boot, tapering to points at both ends, hottest along its leading rim
  const arc = (p, s, w0, lag, rim) => {
    const tt = t - lag, U = ARC_SPAN * headAt(tt), after = smooth(T_HIT, T_HIT + ARC_TRAIL, tt), T = ARC_SPAN * after;
    if (U < 0.03 || T >= U - 0.02) return;
    smear(p, s, T, U, w0, (u, r, out) => {
      const v = (u - T) / (U - T), w = w0 * (1 - 0.5 * after) * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.8)), 0.55);
      if (w < 0.35) return;
      const q = (s.R - r) / w;
      if (q < 0 || q > 1) return;
      const age = Math.max(0, tt - passedAt(u / ARC_SPAN));
      const ci = rim && q < 0.24 && age < 0.15 ? 0 : Math.round(q * (n - 1) * 0.72 + age * 9 + (1 - v) * 1.8 + 0.4);
      out.c = C[n - 1 - clamp(ci, 0, n - 1)];
      out.a = Math.min(1, 0.3 + v / 0.22) * (1 - after * 0.15);
    });
    if (rim)
      glowAlong(p, s, s.R - w0 * 0.42, T, U, 9, C[4], (u) => 0.2 * (1 - after) * Math.exp(-Math.max(0, tt - passedAt(u / ARC_SPAN)) / 0.22) * ((u - T) / (U - T)), 0, 0.35);
  };

  // the white slash: a sharp, ink-rimmed crescent tracing the same boot path, overshooting the toe and dissolving
  // faster than the jade arc; one thin echo streak rides outside it for the hand-drawn double line
  const slashArc = (p, s, w0, outline, lag, alphaK) => {
    const tt = t - lag, U = SLASH_SPAN * headAt(tt), after = smooth(T_HIT, T_HIT + 0.2, tt), T = SLASH_SPAN * after;
    if (U < 0.03 || T >= U - 0.02) return;
    const pass = (ss, ww, outlinePass) =>
      smear(p, ss, T, U, ww, (u, r, out) => {
        const v = (u - T) / (U - T), w = ww * (1 - 0.35 * after) * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.55)), 0.62);
        if (w < 0.28) return;
        const q = (ss.R - r) / w;
        if (q < 0 || q > 1) return;
        out.c = outlinePass ? C[1] : q > 0.78 && v < 0.7 ? C[6] : WHITE;
        out.a = Math.min(1, 0.35 + v / 0.2) * (1 - after * 0.25) * alphaK;
      });
    if (outline > 0) pass({ ...s, R: s.R + outline }, w0 + outline * 2, true);
    pass(s, w0, false);
  };

  // a thin jade wind that coils round the waist while the fake 360 turns him away and back
  const wind = (p) => {
    const wk = smooth(0.23, 0.36, t) * (1 - smooth(0.62, 0.78, t));
    if (wk <= 0.01) return;
    for (let j = 0; j < 4; j++) {
      const a0 = t * 10.5 + j * (TAU / 4), cx = 2.4 + 0.8 * smooth(0.2, 0.5, t), cy = -21 + (j % 3) * 1.7, rx = 14 - (j % 3) * 1.2, ry = 5.6 + (j % 2) * 0.5, tilt = -0.24;
      for (let d = 0; d < 2.3; d += 0.09) {
        const a = a0 + d, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
        const x = cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), y = cy + ex * Math.sin(tilt) + ey * Math.cos(tilt);
        const k = wk * Math.pow(1 - d / 2.3, 1.1) * Math.min(1, d / 0.18);
        p.dot(x, y, d < 0.32 ? C[6] : d < 1.0 ? C[5] : C[3], k * 1.1);
      }
    }
  };

  // the floor ring under the pivoting lead foot, far half behind the body and near half in front
  const ring = (p, half) => {
    const q = t - T_HIT;
    if (q < 0 || q >= 0.32) return;
    const k = q / 0.32, r = 4 + 15 * ease.outCubic(k), th = Math.max(1, 1.8 * (1 - k));
    band(p, PIVOT_X, 0.5, r, 0.16, th, 0.72 - k * 0.66, [st.shade, C[3], C[4], C[6]], (g) => (half < 0 ? Math.sin(g) < 0 : Math.sin(g) >= 0));
  };

  return {
    update(dt) {
      t += dt;
      // the lead foot scuffs as it takes the weight and pivots
      if (!scuffed && t >= T_LOAD) {
        scuffed = true;
        for (let i = 0; i < 4; i++) ps.spawn(P.DUST, PIVOT_X + R.range(-2, 2), -R.range(0.5, 1.8), R.range(-24, 24), -R.range(4, 12), R.range(0.26, 0.4), st.dust, R.range(1.2, 1.9));
      }
      if (!turned && t >= T_TURN) {
        turned = true;
        for (let i = 0; i < 5; i++) ps.spawn(P.DUST, PIVOT_X + R.range(-2.5, 2.5), -R.range(0.5, 2), R.range(-34, 34), -R.range(4, 14), R.range(0.28, 0.44), st.dust, R.range(1.3, 2.2));
      }
      if (!hit && t >= T_HIT) {
        hit = true;
        lights.add(HX, HY, 58, C[4], 0.62, 0.36);
        lights.add(HX, HY, 22, WHITE, 0.85, 0.12);
        // jade sparks and motes fly off the boot
        for (let i = 0; i < 20; i++) {
          const a = R.range(-1.95, 0.55), sp = R.range(70, 160);
          ps.spawn(P.SPARK, HX + R.range(-2, 2), HY + R.range(-2, 2), Math.cos(a) * sp, Math.sin(a) * sp - R.range(0, 12), R.range(0.14, 0.26));
        }
        for (let i = 0; i < 6; i++) {
          const a = R.range(-2.2, 0.6), d = R.range(3, 9), sp = R.range(50, 130);
          ps.spawn(P.MOTE, HX + Math.cos(a) * d, HY + Math.sin(a) * d, Math.cos(a) * sp, Math.sin(a) * sp - 15, R.range(0.22, 0.4), R.chance(0.5) ? C[5] : C[6], 0.7);
        }
        // twinkles hang round the impact
        for (let i = 0; i < 7; i++) {
          const a = R.range(0, TAU), d = R.range(5, 15);
          ps.spawn(P.STAR, HX + Math.cos(a) * d, HY + Math.sin(a) * d * 0.85, Math.cos(a) * 14, Math.sin(a) * 14 - 8, R.range(0.25, 0.42), R.chance(0.5) ? C[5] : WHITE, R.range(1.2, 2.3), R.range(0.02, 0.1));
        }
        // dust rolls off the pivot foot
        for (let i = 0; i < 10; i++) {
          const s = i % 2 ? -1 : 1;
          ps.spawn(P.DUST, PIVOT_X + R.range(-2.5, 2.5), -R.range(0.6, 2.2), s * R.range(18, 75) + R.range(-12, 12), -R.range(4, 20), R.range(0.3, 0.52), st.dust, R.range(1.7, 3.0));
        }
        for (let i = 0; i < 3; i++) {
          const s = i % 2 ? -1 : 1;
          ps.spawn(P.SMOKE, PIVOT_X + s * R.range(0, 3), -R.range(1, 3), s * R.range(18, 50), -R.range(5, 15), R.range(0.42, 0.58), st.dust, R.range(3.4, 4.8), R.range(0.02, 0.06));
        }
      }
      if (!planted && t >= T_PLANT) {
        planted = true;
        for (let i = 0; i < 4; i++) ps.spawn(P.DUST, LAND_X + R.range(-2, 2), -R.range(0.4, 1.5), R.range(-20, 20), -R.range(3, 9), R.range(0.16, 0.23), st.dust, R.range(1.1, 1.7));
      }
      ps.update(dt);
      lights.update(dt);
    },

    drawBack(p) {
      wind(p);
      ring(p, -1);
      ps.draw(p, "back");
      drawLegSmear(p, t, C);
    },

    draw(p) {
      ring(p, 1);
      const q = t - T_HIT;
      // dotted jade trace lingering where the crescent passed
      const tr = smooth(T_HIT + 0.02, T_HIT + 0.56, t), traceT = ARC_SPAN * tr, th = 0.9 * (1 - tr);
      if (traceT > 0.03 && th > 0.01) {
        trace(p, ARC, ARC.R - 0.5, 0, traceT, C[4], (u) => th * (0.3 + 0.7 * u / ARC_SPAN));
        trace(p, ARC, ARC.R - 2.8, 0, traceT, C[3], (u) => th * 0.45 * (0.25 + 0.75 * u / ARC_SPAN));
      }
      arc(p, ECHO, 2.2, 0.012, false);
      arc(p, ARC, ARC_W, 0, true);
      slashArc(p, SLASH, 3.2, 0.9, 0, 1);
      slashArc(p, { ...SLASH, R: SLASH.R + 1.6 }, 0.9, 0, 0.02, 0.75);
      // light riding the boot through the sweep
      const alive = 1 - smooth(T_HIT + 0.02, T_HIT + 0.12, t);
      if (t >= T_LAUNCH && alive > 0.01) {
        const [gx, gy] = onSwing(ARC, ARC.R - 2.5, ARC_SPAN * headAt(t));
        p.glow(gx, gy, 20, C[4], 0.38 * alive);
        p.glow(gx, gy, 8, WHITE, 0.22 * alive);
      }
      // the impact star holds through the freeze, then widens, thins and cools
      if (q >= 0 && q < 0.24) {
        const out = 1 - smooth(0.04, 0.24, q), sc = 1 + 0.2 * (1 - out), thk = q < 0.04 ? 1 : Math.max(0.3, 1 - ((q - 0.04) / 0.2) * 0.75);
        star(p, HX, HY, spikes, sc, thk, q < 0.1 ? WHITE : C[7], C[5], C[6], q < 0.1 ? C[1] : C[2]);
        p.glow(HX, HY, 28, C[4], 0.55 * out);
        p.glow(HX, HY, 10, WHITE, 0.45 * out);
      }
      // curved speed slivers thrown off the impact
      if (q >= 0 && q < 0.24) {
        const k = clamp(q / 0.24), out = 1 - k;
        for (const b of rays) {
          const r0 = b.r + b.v * ease.outCubic(k);
          sliver(p, HX, HY, b.a, r0, b.arc * (1 - 0.35 * k), k < 0.35 ? WHITE : k < 0.65 ? C[6] : C[4], out);
        }
      }
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
