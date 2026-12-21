// A single rifle shot from a muzzle `height` px above the floor (the origin): a long, jagged white-cored flash with
// side tongues, a spray of sparks, a curl of gas hooking up and back, and a brass casing tumbling out. Follows the
// pistol and SMG muzzle recipes in projectiles/_lib.js.
import { Particles, P, Rng, rng, fit, mix, WHITE } from "../../core/index.js";
import { flashShape, flash, cloud, Smoke, casing, drawCasing } from "./_lib.js";

export const meta = {
  name: "Rifle shot",
  desc: "One rifle shot from a muzzle `height` px above the floor: a long white-cored flash with jagged side tongues, sparks, a curling gas cloud, and a brass casing tumbling out.",
  tags: ["projectile", "muzzle", "gun", "rifle", "flash", "smoke", "casing", "directional", "one-shot"],
  size: [176, 140],
  origin: [84, 124],
  duration: 2.2,
  loop: false,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#4a1712", "#8a1f17", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"],
    brass: ["#4a2e10", "#8c5c1c", "#d9a441", "#ffe39a"],
    smoke: ["#26222e", "#3b3644", "#544e5e", "#6f6979", "#8c8596", "#aca5b5", "#cbc4d2"],
    height: 26,
    eject: true,
    seed: 4,
  },
};

const F1 = 1 / 30;

export function create(o) {
  const F = fit(o.palette, 9), B = fit(o.brass, 4), SM = fit(o.smoke, 7), H = o.height, MY = -H, R = new Rng(o.seed);
  const ps = new Particles({ rng: R, ground: () => 0, sparks: [F[7], F[6], F[4], F[3]] }), smoke = new Smoke(R);
  const shapeSeed = R.int(0, 1e6), tilt = R.range(-0.04, 0.04);
  const showCasing = o.eject !== false;
  // sparks and unburnt powder spat forward
  for (let i = 0; i < 9; i++) {
    const a = R.range(-0.28, 0.28), sp = R.range(220, 480);
    ps.spawn(P.SPARK, 4, MY, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.07, 0.2));
  }
  for (let i = 0; i < 6; i++) {
    const a = R.range(-0.32, 0.22), sp = R.range(70, 180);
    ps.spawn(P.EMBER, 4, MY, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.3, 0.6), F[5]);
  }
  // gas forward, then wisps that slow, curl up and back over the muzzle
  for (let i = 0; i < 4; i++) smoke.add({ x: 4, y: MY, vx: R.range(80, 140), vy: R.range(-14, 8), r0: 1.8, r1: R.range(5, 7), life: R.range(0.9, 1.2), a: 0.55, drag: 3.4, rise: 11, warm: 0.9, delay: i * 0.014 });
  for (let i = 0; i < 16; i++) {
    const k = i / 15;
    smoke.add({ x: 3, y: MY, vx: 130 - 85 * k + R.range(-14, 14), vy: -8 - 12 * k + R.range(-6, 6), r0: 1.5, r1: (4 + k * 3) * R.range(0.75, 1.25), life: 1.25 + k * 0.35, a: 0.62, b: R.range(0.85, 1), drag: 2.2, rise: 6.5, curl: -4.6 + k * 1.9 + R.range(-0.5, 0.5), grow: 1.7, warm: 0.7, delay: 0.02 + i * 0.024 });
  }
  smoke.add({ x: -8, y: MY - 2, vx: -8, vy: -20, r0: 1.2, r1: 4.5, life: 1.15, a: 0.4, rise: 8, delay: 0.03 });
  const shell = { vx: -R.range(28, 50), vy: -R.range(105, 145), va: R.sign() * R.range(20, 30), a0: R.range(0, 6.28) };
  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      smoke.update(dt);
    },
    draw(p) {
      const pop = Math.exp(-(t + 0.008) / 0.04);
      const list = smoke.puffs();
      for (const q of list) q.w *= 0.35 + pop;
      cloud(p, list, SM, [SM[0], mix(F[1], SM[1], 0.5), mix(F[2], SM[2], 0.4), F[3], F[4], F[5], F[7]], { dens: 1.5, max: 0.82, lit: 1.4 });
      if (showCasing && t < meta.duration) drawCasing(p, casing(-10, MY - 1, shell.vx, shell.vy, shell.va, t, 850, -0.5, 0.42, shell.a0), B, Math.min(1, (meta.duration - 0.05 - t) / 0.3));
      if (t < 2 * F1) {
        const f = t < F1 ? 1 : 2, L = flashShape(rng(shapeSeed), f, { size: 1.35, spike: [19, 28], diag: [8, 14], cross: [5, 10], back: [3, 6.5] });
        flash(p, 0, MY, tilt, L, f === 1 ? [WHITE, F[7], F[6], F[3]] : [F[7], F[6], F[4], F[2]], f + o.seed);
      }
      ps.draw(p);
      p.glow(5, MY, 36, F[4], 0.9 * pop);
      p.glow(2, MY, 9, WHITE, 0.5 * pop);
      p.glow(5, 0, 18, F[4], 0.22 * pop);
    },
  };
}
