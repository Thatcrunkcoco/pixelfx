// The blast half of explosions/grenade, reusable on its own: a grenade detonation centred on the origin, with a
// white flash and shock ring, a small fireball, shrapnel streaks, sparks, smoke, embers and shards. No lob or fuse
// is baked in, so a game can place it at whatever point its own grenade went off.
// The blast recipe is adapted from Sprite Fusion's open-source explosion
// (https://www.spritefusion.com/pixel-art-vfx/explosion), MIT License, Copyright (c) 2026 Hugo Duprez.
import { Particles, Bits, Lights, P, PF, B, Rng, fit, flare, TAU, WHITE, hex, mix } from "../../core/index.js";
import { fireRamp, drawPs, cull, fadeEdges } from "./_lib.js";

export const meta = {
  name: "Grenade blast",
  desc: "A grenade detonation centred on the origin: a white flash and shock ring, a small fireball, shrapnel streaks, sparks, smoke, embers and metal shards.",
  tags: ["explosion", "grenade", "shrapnel", "fire", "smoke", "one-shot"],
  size: [200, 180],
  origin: [100, 90],
  duration: 1.0,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#4a1712", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"],
    seed: 6,
  },
};

export function create(o) {
  const F = fit(o.palette, 8), FR = fireRamp(F), R = new Rng(o.seed), D = meta.duration;
  const [W, H] = meta.size, [OX, OY] = meta.origin, X0 = -OX + 3, X1 = W - OX - 3, Y0 = -OY + 3, Y1 = H - OY - 3;
  const ps = new Particles({ rng: R, sparks: [F[6], F[5], F[3], F[2]] }), lights = new Lights(), bits = new Bits();
  const METAL = [hex("#3a3c46"), hex("#6a6e7c"), hex("#a8acb8")], DUST = hex("#7d7280");

  lights.add(0, -8, 62, mix(F[3], F[6], 0.45), 0.85, 0.45);
  lights.add(0, 0, 28, WHITE, 0.7, 0.07);
  // shrapnel streaks flying straight out, sparks that fall, and a few slow burning grains
  for (let i = 0; i < 34; i++) {
    const a = R.range(0, TAU), sp = R.range(220, 400);
    ps.spawn(P.MOTE, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.12, 0.22), R.pick([F[7], F[6], F[5]]), R.range(0.6, 0.9));
  }
  for (let i = 0; i < 48; i++) {
    const a = R.range(0, TAU), sp = R.range(120, 300);
    ps.spawn(P.SPARK, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp - 50, R.range(0.18, 0.42));
  }
  for (let i = 0; i < 22; i++) {
    const a = R.range(0, TAU), sp = R.range(30, 100);
    ps.spawn(P.EMBER, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp - 40, R.range(0.45, 0.85), F[3]);
  }
  // a small fireball that cools into smoke
  for (let i = 0; i < 4; i++) ps.spawn(P.FIRE, R.range(-2, 2), R.range(-2, 2), R.range(-15, 15), R.range(-28, -8), R.range(0.15, 0.24), 0, R.range(6, 8));
  for (let i = 0; i < 16; i++) {
    const a = R.range(0, TAU), d = R.range(0, 5), sp = R.range(35, 110);
    ps.spawn(P.FIRE, Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * sp, Math.sin(a) * sp - 28, R.range(0.35, 0.68), 0, R.range(3.5, 6.5));
  }
  for (let i = 0; i < 10; i++) {
    const a = R.range(0, TAU), d = R.range(2, 9);
    ps.spawn(P.SMOKE, Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * 22, Math.sin(a) * 22 - 32, R.range(0.55, 0.82), 0, R.range(5, 9), R.range(0.03, 0.12), PF.BIG);
  }
  for (let i = 0; i < 16; i++) {
    const a = R.range(0, TAU), sp = R.range(60, 160);
    ps.spawn(P.GRIT, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.45, 0.85), R.pick([DUST, hex("#5a4f6b"), hex("#3e3650")]), R.chance(0.35) ? 2 : 1);
  }
  // metal casing shards
  for (let i = 0; i < 10; i++) {
    const a = R.range(0, TAU), sp = R.range(140, 300);
    bits.add({ kind: B.SHARD, x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 1, drag: 0.5, bounce: 0, life: R.range(0.65, 0.98), a: R.range(0, TAU), va: R.range(-24, 24), s: R.range(2, 3.5), c: R.pick(METAL) });
  }

  let t = 0;
  return {
    update(dt) {
      t += dt;
      bits.update(dt);
      for (let i = bits.list.length - 1; i >= 0; i--) if (bits.list[i].x < X0 || bits.list[i].x > X1 || bits.list[i].y < Y0 || bits.list[i].y > Y1) bits.list.splice(i, 1);
      ps.update(dt);
      cull(ps, X0, Y0, X1, Y1);
      fadeEdges(ps, X0, X1, 24, Y1);
      lights.update(dt);
    },
    drawBack(p) {
      drawPs(p, ps, "back", FR);
    },
    draw(p) {
      bits.draw(p);
      drawPs(p, ps, "front", FR);
      const u = t;
      // flash: a hot disc for two frames, a flare, a shock ring
      if (u < 0.07) {
        const k = 1 - u / 0.07, r = 11 * (0.8 + 0.2 * k);
        p.circle(0, 0, r + 1.2, F[2]);
        p.circle(0, 0, r, k > 0.45 ? F[6] : F[5]);
        p.circle(0, 0, r * 0.6, k > 0.45 ? WHITE : F[6]);
      }
      if (u < 0.2) flare(p, 0, 0, 40 * Math.pow(1 - u / 0.2, 1.4), 1 - u / 0.2, F);
      if (u < 0.3) {
        const k = u / 0.3, e = 1 - Math.pow(1 - k, 3), r = 8 + 40 * e;
        p.ring(0, 0, r, Math.max(1, 2.5 * (1 - k) + 0.4), F[5], (v, an) => Math.min(1, (1 - k) * 1.6));
      }
      if (u < 0.35) p.glow(0, 0, 30 * (1 - u / 0.35), F[4], 0.5 * (1 - u / 0.35));
      lights.draw(p);
    },
  };
}
