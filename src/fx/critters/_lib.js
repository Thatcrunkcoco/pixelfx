// The critters' kit. A creature is built in a small offscreen grid from shaded parts, given a 1 px outline
// (picked per side, so it can be darker in shadow and break into a highlight), then put on the painter, opaque
// or translucent. Pure loops also get loop-safe noise, springs, closed-form flight with a floor, and the
// toolkit's own particle looks for particles whose state is a function of time.
// The flame tongue and fire puff recipes are adapted from Sprite Fusion's open-source fire
// (https://www.spritefusion.com/pixel-art-vfx/fire), and the bubble from its open-source bubbles
// (https://www.spritefusion.com/pixel-art-vfx/bubbles), MIT License, Copyright (c) 2026 Hugo Duprez.

import { Particles, Rng, Grid, hex, clamp, wrap, tileNoise, TAU, WHITE } from "../../core/index.js";
export { Grid };

/**
 * The loop time for this critter: seeds other than 1 start it at a different point in its loop, so a crowd of
 * the same critter doesn't move in lockstep.
 */
export const shift = (t, D, seed = 1) => wrap(t + (seed - 1) * 0.618 * D, D);

/** A curve through keyframes [[x, value], ...] that doesn't wrap: held flat before the first and after the last. */
export function curve(x, list) {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    const [x0, v0] = list[i - 1], [x1, v1] = list[i];
    if (x <= x1) {
      const u = (x - x0) / (x1 - x0 || 1);
      return v0 + (v1 - v0) * u * u * (3 - 2 * u);
    }
  }
  return list[list.length - 1][1];
}

/**
 * Smooth noise in -1..1 that repeats every D seconds: F bumps a loop (a whole number), off shifts it along,
 * so lnoise(t, D, F, r * 0.4) wobbles along a flame and still loops.
 */
export const lnoise = (t, D, F, off = 0, seed = 0) => tileNoise((t / D) * F + off, 0.5, F, 0, seed);

/** A damped spring's swing after a kick: 1 at age 0, ringing at hz, dying at rate damp. */
export const spring = (age, hz, damp) => (age < 0 ? 0 : Math.exp(-age * damp) * Math.cos(age * hz * TAU));

/**
 * A ballistic body thrown from (x, y) at (vx, vy) px/s under gravity g, stopping on the floor y = floor.
 * Returns { x, y, vx, vy, landed, at (time it landed), lx (where) }.
 */
export function toss(x, y, vx, vy, age, g, floor = 0) {
  const tl = g > 0 ? (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (floor - y)))) / g : Infinity;
  if (age < tl) return { x: x + vx * age, y: y + vy * age + 0.5 * g * age * age, vx, vy: vy + g * age, landed: false, at: tl, lx: x + vx * tl };
  return { x: x + vx * tl, y: floor, vx: 0, vy: 0, landed: true, at: tl, lx: x + vx * tl };
}

/** A creature-sized canvas in local coordinates: cells [x0, x0 + w) x [y0, y0 + h), each a color and an alpha. */
/**
 * The toolkit's particle looks for particles whose state is a function of time (pure loops): begin(t), then
 * add(kind, x, y, vx, vy, age, life, color, size, flag, seed) for each one alive now, then draw(p, layer).
 * opts as for core Particles: { sparks: [head..tail], haze }.
 */
export class Swarm {
  constructor(opts = {}) {
    this.ps = new Particles({ rng: new Rng(1), ...opts });
  }
  begin(t) {
    this.ps.list.length = 0;
    this.ps.t = t;
    return this;
  }
  add(k, x, y, vx, vy, age, life, col = WHITE, size = 1, flag = 0, seed = 0) {
    if (age < 0 || age >= life) return;
    this.ps.list.push({ k, x, y, vx, vy, life: life - age, max: life, col: col ? hex(col) : 0, size, seed, delay: 0, flag });
  }
  draw(p, layer) {
    this.ps.draw(p, layer);
  }
}

// Hugo's flame layers: [width, height, ramp step] from the widest dark outer flame to the white-hot heart
const LAYERS = [[1, 1, 6], [0.76, 0.86, 4], [0.54, 0.68, 2], [0.3, 0.42, 0]];

/**
 * A tongue of flame standing on (x, y), h tall, w half-wide at its root, its tip swaying sx px; four nested
 * layers down a 9-step fire ramp given bright-first (heat[0] white). n seeds its flicker; t, D keep it looping.
 * only: draw just that layer (0 outer .. 3 heart), so a bunch of tongues can be laid down layer by layer and
 * merge into one flame with one dark rim.
 */
export function tongue(p, x, y, h, w, sx, t, D, n, heat, only = -1) {
  if (h < 1) return;
  const F1 = Math.max(1, Math.round(9 * D)), F2 = Math.max(1, Math.round(4 * D));
  for (let li = 0; li < LAYERS.length; li++) {
    if (only >= 0 && li !== only) continue;
    const [lw, lh, ri] = LAYERS[li];
    const H = h * lh, col = heat[ri];
    for (let r = 0; r <= H; r++) {
      const u = r / Math.max(1, H);
      const half = w * lw * Math.pow(1 - u, 0.85) * Math.min(1, (r + 1.5) / 3.5) + lnoise(t, D, F1, r * 0.45, n) * 0.5;
      const cx = x + sx * u * u * lh + lnoise(t, D, F2, r * 0.2, n + 7) * u * 1.1;
      if (half < 0.3) continue;
      for (let px = Math.round(cx - half); px <= Math.round(cx + half); px++) p.px(px, Math.round(y - r), col);
    }
  }
}

/**
 * A puff of flame k of its life left (1 new .. 0 gone), size px, cooling down heat (bright-first, 9 steps):
 * a darker rim, a lit core, a tongue on top, light.
 */
export function firePuff(p, x, y, k, size, seed, heat) {
  const age = 1 - k, n = heat.length, hot = Math.min(0.999, Math.pow(age, 0.62) + (seed % 1) * 0.1);
  const idx = Math.min(n - 2, Math.floor(hot * (n - 1)));
  const r = size * (0.55 + 0.45 * Math.min(1, age * 7)) * (1 - age * 0.55), c = heat[idx];
  if (idx >= n - 2) return p.disc(x, y, r, c, Math.min(1, k * 3) * 0.85);
  p.circle(x, y, r, heat[Math.min(n - 1, idx + 2)]);
  p.circle(x - r * 0.16, y - r * 0.22, r * 0.78, c);
  if (r > 1.6) p.circle(x, y - r * 0.9, r * 0.42, c);
  if (idx <= 3 && r > 1.8) p.circle(x - r * 0.28, y - r * 0.34, r * 0.36, heat[Math.max(0, idx - 1)]);
  if (idx < 6) p.glow(x, y, r * 2.4 + 2, c, 0.18 * k);
}

/**
 * A bubble of radius r: a rim lit top-left and shaded bottom-right, a faint fill, a white glint, light.
 * cols: [highlight, lit, rim, shade]. Adapted from Sprite Fusion's open-source bubbles
 * (https://www.spritefusion.com/pixel-art-vfx/bubbles), MIT License, Copyright (c) 2026 Hugo Duprez.
 */
export function bubble(p, cx, cy, r, cols, a = 1, wob = 0) {
  const [HI, LIT, RIM, SHADE] = cols;
  if (r < 0.9) return p.dot(cx, cy, r < 0.7 ? RIM : LIT, a);
  if (r < 1.5) {
    const px = Math.floor(cx), py = Math.floor(cy);
    p.dot(px, py, HI, a); p.dot(px + 1, py, LIT, a); p.dot(px, py + 1, RIM, a); p.dot(px + 1, py + 1, SHADE, a);
    p.glow(cx + 0.5, cy + 0.5, 3, LIT, 0.12 * a);
    return;
  }
  const rx = r * (1 + wob), ry = r * (1 - wob);
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = Math.sqrt(dx * dx + dy * dy) * r;
      if (d > r + 0.5) continue;
      const l = (-dx - dy) / Math.SQRT2 / Math.max(0.01, d / r);
      if (d > r - 0.6) p.dot(x, y, l > 0.45 ? LIT : l < -0.55 ? SHADE : RIM, a);
    }
  const hx = Math.round(cx - rx * 0.45), hy = Math.round(cy - ry * 0.45);
  p.dot(hx, hy, HI, a);
  if (r >= 2.5) p.dot(hx + 1, hy, LIT, a), p.dot(hx, hy + 1, LIT, a);
  if (r >= 2) p.dot(Math.round(cx + rx * 0.5), Math.round(cy + ry * 0.5), LIT, a);
  p.glow(cx, cy, r * 2.4 + 2, RIM, 0.14 * a);
}

/** A soft shadow: an ellipse blended over what's there, a alpha at the center fading to nothing at the rim. */
export function shadow(p, cx, cy, rx, ry, c, a) {
  if (rx <= 0 || ry <= 0 || a <= 0) return;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (d < 1) p.blend(x, y, c, a * (1 - d) ** 0.7);
    }
}

/**
 * A ballistic body thrown from (x, y) at (vx, vy) under gravity g that bounces on the floor y = floor, keeping
 * e of its speed each bounce (and 70% of its run), until it rests. Returns { x, y, vx, vy, hops, rest }.
 */
export function bounce(x, y, vx, vy, age, g, floor = 0, e = 0.45) {
  let hops = 0;
  for (; hops < 6; hops++) {
    const f = toss(x, y, vx, vy, age, g, floor);
    if (!f.landed) return { x: f.x, y: f.y, vx: f.vx, vy: f.vy, hops, rest: false };
    const vl = vy + g * f.at;
    age -= f.at;
    x = f.lx; y = floor - 0.01; vx *= 0.7; vy = -vl * e;
    if (Math.abs(vy) < 25) break;
  }
  return { x, y: floor - 0.25, vx: 0, vy: 0, hops, rest: true };
}
