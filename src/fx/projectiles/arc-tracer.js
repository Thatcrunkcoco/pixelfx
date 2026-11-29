// The burn schedule, trace taper and sputter are adapted from Sprite Fusion's open-source impact ricochet
// (https://www.spritefusion.com/pixel-art-vfx/impact), MIT License, Copyright (c) 2026 Hugo Duprez.
// The bullet tracer's trail re-run along a ballistic arc, the way the homing missile owns its curve: the round
// flies itself from its origin, and its compound is laid on the flight path in the effect's own space, so it
// hangs where it burned rather than travelling with the slug.
import { fit, rand, noise, TAU, WHITE } from "../../core/index.js";
import { beat, wake, spark, turnSprite } from "./_lib.js";

export const meta = {
  name: "Arc tracer",
  desc: "A burning round lobbed from its origin: it flies its own arc, its compound left burning on the path it flew, from a white-hot taper through gold and red to a sputtering line, sparks and smoke hanging where they fell.",
  tags: ["projectile", "tracer", "gun", "ballistic", "arc", "directional", "loop"],
  // the extra room on the left keeps the head glow and the burn from clipping as the round leaves the bore
  size: [360, 132],
  origin: [80, 70],
  duration: 0.8,
  loop: true,
  fps: 30,
  bg: "sky",
  options: {
    palette: ["#4a1712", "#8a1f17", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"],
    speed: 330, // the run, px/s
    rise: 361, // the arc's lift, px/s
    gravity: 1122, // its fall, px/s^2
    length: 110,
    trail: 0.34, // how long the burned compound keeps burning on the path, seconds
    wobble: 0.35,
    seed: 4,
  },
};

const SLUG = ["..oyyp..", ".ypwwwwp", "ywwwwwww", ".ypwwwwp", "..oyyp.."];

// where the round is, t after launch, in the effect's own space relative to the muzzle
const at = (t, o) => [o.speed * t, -o.rise * t + 0.5 * o.gravity * t * t];

export function draw(p, t, o) {
  const F = fit(o.palette, 9), S = o.seed, V = o.speed, RI = o.rise, G = o.gravity, TT = Math.min(t, o.trail);
  const fr = Math.floor(t * 30 + 1e-6), ph = (TAU * t) / meta.duration;
  const [hx, hy] = at(t, o);
  // where the fire was, d px of flight back, relative to the head
  const back = (d) => {
    const [bx, by] = at(t - d / V, o);
    return [bx - hx, by - hy];
  };

  // the compound: burned on the path the round flew, laid from muzzle to head in the effect's own space, so it
  // hangs where it burned. The white-hot taper near the slug, gold and red behind, and past the taper a
  // one-pixel line out to where it has cooled — the bullet tracer's schedule. Sampled by flight distance, and
  // only as far back as the round has flown, so nothing trails off before the muzzle.
  const HOT = o.length * 0.32, D = Math.min(o.length, t * V);
  if (D > 2) {
    // the trace's vertical span, so the shade box never clips the bend
    let yTop = 0, yBot = -4;
    for (let d = 0; d <= D; d += 4) { const [x, y] = at(t - d / V, o); const yy = y - hy; if (yy < yTop) yTop = yy; if (yy > yBot) yBot = yy; }
    const y0 = yTop - 6 + hy, y1 = yBot + 6 + hy;
    const yAt = (d) => back(d)[1] + 0.5 + noise(d * 0.12 - t * 40, S) * o.wobble + Math.sin(d * 0.35 - ph * 9) * 0.25;
    const heat = (d) => 1 - Math.pow(d / o.length, 0.8) + noise(d * 0.12 - t * 40, S) * 0.12 + 0.08 * Math.sin(d * 0.35 - ph * 9);
    p.shade(hx - HOT - 1, y0, hx + 1, y1, (x, y) => {
      const d = hx - x;
      if (d < 0 || d > HOT || d > D) return;
      const u = d / HOT;
      const w = 0.7 + 2.3 * Math.pow(1 - u, 1.4) * (0.9 + 0.1 * Math.sin(d * 0.8 - ph * 12));
      const v = Math.abs(y - (hy + yAt(d))) / w;
      if (v > 1) return;
      const h = heat(d);
      return v < 0.38 ? (h > 0.8 ? WHITE : F[7]) : v < 0.7 ? (h > 0.75 ? F[7] : h > 0.6 ? F[6] : F[5]) : u < 0.5 ? F[5] : F[4];
    });
    for (let d = HOT; d <= D; d += 0.5) {
      const u = d / o.length, h = heat(d);
      if (u > 0.55 && rand(Math.floor(d / 3), fr, S) < (u - 0.55) * 1.6) continue;
      const c = h > 0.55 ? F[6] : h > 0.42 ? F[5] : h > 0.3 ? F[4] : h > 0.18 ? F[3] : h > 0.08 ? F[2] : F[1];
      p.dot(hx - d, hy + yAt(d), c, u < 0.85 ? 1 : (1 - u) / 0.15);
    }
  }

  // sparks of burning compound shedding off the path, dropping and cooling as they fall
  const SP = [F[7], F[6], F[4], F[3]];
  beat(t, meta.duration, 16, S + 2, (r) => r.range(0.1, 0.28), (age, life, r) => {
    const s = r.range(4, Math.min(o.length, t * V) * 0.5) / V;
    if (s > TT) return;
    const [ax, ay] = at(t - s, o);
    const [x, y, vx, wv] = wake(ax, ay + 0.5, -r.range(10, 80), r.range(-60, 50), age, V * 0.35, 3, 260);
    spark(p, x, y, vx, wv, 1 - age / life, SP, 0.45, 0.012, 6);
  });

  // the slug: a white-hot pointed round, pale-rimmed, nose tipped along the arc, a point of light
  turnSprite(p, SLUG, { w: WHITE, p: F[7], y: F[6], o: F[5] }, hx, hy + 1, Math.atan2(-RI + G * t, V), 3.5, 2);
  p.glow(hx + 2, hy + 1, 20, F[4], 0.45);
  p.glow(hx + 3, hy + 1, 8, WHITE, 0.5);
}
