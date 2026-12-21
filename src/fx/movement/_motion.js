// Shared motion curves for the movement set: smooth periodic channels and Catmull-Rom resampling for looping
// gaits and secondary motion. Keeping them here lets walk, run, crouch-walk and the idles share the same feel.

/** Smooth periodic cubic through keys [[u, value], ...] in [0, 1): C1 continuous and seamless across the loop. */
export function periodicCurve(u, keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  u = ((u % 1) + 1) % 1;
  let i = n - 1;
  for (let j = 0; j < n; j++) if (u < xs[j]) { i = (j - 1 + n) % n; break; }
  const x0 = xs[i], x1 = i + 1 < n ? xs[i + 1] : xs[0] + 1, h = x1 - x0, t = (u - x0) / h;
  const y0 = ys[i], y1 = ys[(i + 1) % n];
  const slope = (j) => {
    const jj = (j + n) % n, xp = jj > 0 ? xs[jj - 1] : xs[n - 1] - 1, xn = jj + 1 < n ? xs[jj + 1] : xs[0] + 1;
    return ((jj + 1 < n ? ys[jj + 1] : ys[0]) - (jj > 0 ? ys[jj - 1] : ys[n - 1])) / (xn - xp);
  };
  const m0 = slope(i), m1 = slope(i + 1), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
}

/** Catmull-Rom between four control rows (each an array of columns); t in 0..1. */
export function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3));
}

/**
 * Resample control rows through Catmull-Rom into `count` frames, where the last control row is the frame after the
 * final sample. Used for airborne legs and other curved trajectories.
 */
export function resampleSwing(keys, count) {
  const at = (i) => keys[Math.max(0, Math.min(keys.length - 1, i))];
  return Array.from({ length: count }, (_, j) => {
    const s = (j * (keys.length - 1)) / count, i = Math.floor(s), f = s - i;
    return catmull(at(i - 1), at(i), at(i + 1), at(i + 2), f);
  });
}
