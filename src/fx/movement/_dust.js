// Shared boot dust for the movement set (files starting with _ are helpers, not effects). One-shot transitions
// kick dust off the floor with `kick`; the looping skid in movement/slide-loop draws its own streaming dust.

import { hex } from "../../core/index.js";

export const DUST = "#a99dbb"; // the same boot grey as the rest of the movement set
export const SPARK = "#efe3d6"; // pale warm highlight for the leading edge of a dust speck and for sparks

/** The dust and spark colours from the effect's options. */
export function colors(o) {
  return { dust: hex(o.dust ?? DUST), spark: hex(o.spark ?? SPARK) };
}

/**
 * Dust kicked off the floor at one moment of a one-shot: `host` = { t, x, y, n, life, back, dir }. Draws a soft
 * puff swelling low at the boot plus `n` short-lived specks thrown up and back; every speck is gone by
 * host.t + host.life and the whole puff by host.life * 0.9, so a one-shot whose duration passes that ends clean.
 * Pure in t and deterministic by speck index (no rng state), so scrubbing shows the same dust every time.
 */
export function kick(p, t, o, host) {
  const age = t - host.t;
  if (age < 0 || age >= host.life) return;
  const { dust, spark } = colors(o), n = host.n ?? 8, dir = host.dir ?? -1, back = host.back ?? 22;
  const k = age / host.life;
  // the soft puff at the boot: swells and thins, always gone before the last speck
  p.disc(host.x + dir * k * back * 0.25, host.y - 0.5 - k * 2.2, 1.4 + k * 2.4, dust, 0.4 * (1 - k));
  // specks, each with its own drift and share of the host's life
  for (let i = 0; i < n; i++) {
    const f = 0.55 + 0.45 * (((i * 37) % 11) / 10);
    const life = host.life * f;
    if (age >= life) continue;
    const kk = age / life, fade = 1 - kk;
    const sp = back * (0.45 + ((i * 53) % 11) / 14);
    const x = host.x + dir * kk * sp + ((i % 3) - 1) * 0.7;
    const y = host.y - kk * (2.2 + (i % 4) * 0.9) + kk * kk * 1.6;
    p.dot(x, y, i % 3 === 0 ? spark : dust, fade * (i < 2 ? 1 : 0.72));
    if (i % 4 === 0) p.dot(x - dir, y - 1, spark, fade * 0.5);
  }
}
