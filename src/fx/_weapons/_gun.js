// Shared kit for the high-detail 2x firearm models and their firing cycles: palettes, integer-cell box helper,
// recoil/action pulses, and brass casings.

import { fit, hex } from "../../core/index.js";
import { DEFAULT_METAL, DEFAULT_WOOD } from "./_shotgun.js";

export { DEFAULT_WOOD };
export const DEFAULT_STEEL = DEFAULT_METAL;
export const DEFAULT_POLYMER = ["#0b0c0f", "#14161b", "#1d2026", "#282c34", "#363b45", "#484e5b", "#606878"];
export const DEFAULT_BRASS = ["#4a2e10", "#8c5c1c", "#d9a441", "#ffe39a"];
export const INK = hex("#07090d");

export function box(g, x0, y0, x1, y1, fn) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = fn(x, y);
    if (c) g.set(x, y, c);
  }
}

export function ramps(o) {
  return {
    M: fit(o.metal ?? DEFAULT_STEEL, 8),
    F: fit(o.furniture ?? DEFAULT_POLYMER, 7),
    B: fit(o.brass ?? DEFAULT_BRASS, 4),
  };
}

// damped recoil kick summed over recent shots: negative dx pushes the gun back, negative dy lifts it
export function recoilAt(t, shotTimes, ampX = 3, ampY = 2, decay = 11, freq = 30) {
  let r = 0;
  for (const s of shotTimes) {
    const u = t - s;
    if (u >= 0 && u < 1.2) r += Math.exp(-u * decay) * Math.cos(u * freq);
  }
  r = Math.max(-1, Math.min(1.4, r));
  return { dx: -Math.round(ampX * r), dy: -Math.round(ampY * r), r };
}

// a quick 0..1..0 pulse after each shot, for slides and bolts
export function pulseAt(t, shotTimes, life = 0.14, peak = 0.02) {
  let v = 0;
  for (const s of shotTimes) {
    const u = t - s;
    if (u >= 0 && u < life) v = Math.max(v, u < peak ? u / peak : 1 - (u - peak) / (life - peak));
  }
  return Math.max(0, Math.min(1, v));
}
