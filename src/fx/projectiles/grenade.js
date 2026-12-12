import { fit, rand, smooth, TAU, WHITE } from "../../core/index.js";
import { beat, cloud, pixelShape, turnSprite } from "./_lib.js";

export const meta = {
  name: "Grenade",
  desc: "A fat grenade launcher shell lobbed along, nose pointing along its flight, a slow highlight breathing on its brass rim, a thin curl of spent smoke sagging off its back.",
  tags: ["projectile", "grenade", "explosive", "gun", "directional", "loop"],
  size: [120, 44],
  origin: [96, 22],
  duration: 0.8,
  loop: true,
  fps: 30,
  bg: "sky",
  options: {
    shell: ["#1a1814", "#3a382c", "#5a6a42", "#8a9a62", "#c2cc9a", "#e8f0c8"],
    brass: ["#4a2e10", "#8c5c1c", "#d9a441", "#ffe39a"],
    smoke: ["#2e2a36", "#46404f", "#625b6b", "#817a8a", "#a39caa"],
    speed: 340,
    seed: 4,
  },
};

// the shell: a stubby capsule with a rounded nose to the right, a rolling top light, a brass driving band and a dark base
const SHELL = pixelShape(-8, -4, 15, 9, (set) => {
  const tone = (x) => (x < -6.5 ? "d" : x <= -4 ? "h" : x >= 4.5 ? "6" : null);
  for (let y = -3; y <= 3; y++) for (let x = -7; x <= 6; x++) {
    const r = x > 4 ? Math.sqrt(((x - 4) * (x - 4)) / 5 + 1) : 1;
    if (x > 4 && Math.abs(y) > r * 3.2) continue;
    set(x, y, tone(x) ?? (y < -2.2 ? "4" : y > 2.2 ? "1" : "2"));
  }
  for (let x = 1; x <= 5; x++) set(x, -2, "4"); // the nose's top light
  set(-6, -2, "b"), set(-5, -2, "w"); // the band's glint
});

export function draw(p, t, o) {
  const SH = fit(o.shell, 6), B = fit(o.brass, 4), SM = fit(o.smoke, 5), S = o.seed, D = meta.duration, V = o.speed;
  const fr = Math.floor(t * 30 + 1e-6), left = -meta.origin[0] + 2, tilt = o.tilt ?? 0;

  // a thin curl of spent gas sagging off the back of the shell
  const puffs = [];
  beat(t, D, 14, S + 7, (r) => r.range(0.45, 0.65), (age, life, r) => {
    const k = age / life, x = -6 - age * r.range(30, 60), y = Math.sin(age * 5 + r.range(0, TAU)) * age * 2.5 - age * age * 10;
    if (x < left + 6) return;
    puffs.push({ x, y, r: 1 + age * 3.2, a: 0.5 * (1 - k) * Math.min(1, age * 8) * smooth(left, left + 24, x), b: 0.95 - k * 0.4, w: 0 });
  });
  cloud(p, puffs, SM, SM, { dens: 1.1, max: 0.55 });

  // a mote or two thrown off the shell, glinting and dropping away
  beat(t, D, 5, S + 3, (r) => r.range(0.3, 0.5), (age, life, r) => {
    if (rand(fr, r.int(0, 999)) < 0.4) return;
    const x = -3 - age * 90, y = 1 + 140 * age * age * r.sign();
    if (x < left + 5) return;
    p.px(x, y, age / life < 0.5 ? SH[5] : SH[3]);
  });

  // the shell itself, nose leading and pointing along its flight (tilt from the launcher's arc), no tumble;
  // the brass band's glint just breathes
  turnSprite(p, SHELL.rows, { o: SH[0], d: SH[1], 1: SH[1], 2: SH[2], 3: SH[3], 4: SH[4], 5: SH[5], 6: SH[5], h: SH[3], b: B[2], w: B[3] }, 0, 0.5, tilt, 8, 4);
  p.glow(2, 0.5, 5, B[3], 0.16);
  p.glow(-2, 0.5, 12, SH[3], 0.14);
}
