import { fit, hex, mix, clamp, wrap, lerp, smooth, ease, rng, cycle, TAU } from "../../core/index.js";
import { Grid, shift } from "./_lib.js";

export const meta = {
  name: "Dangling spider",
  desc: "A violet spider drops on a silk thread, bounces, scuttles with eight jointed legs, then hauls itself back up to the ceiling. Ember hourglass, glinting eyes, drifting cave dust.",
  tags: ["critter", "spider", "insect", "cave", "hanging", "spooky", "loop"],
  size: [104, 120],
  origin: [52, 12],
  duration: 3.2,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#08060c", "#1a1222", "#2c1d3a", "#412b52", "#5c3e6c", "#82598f", "#c49acb"],
    marking: ["#5a1812", "#c43a1e", "#ff8a3a"],
    seed: 1,
  },
};

const D = meta.duration, GRID = new Grid(-34, -4, 68, 114);
const T_DROP = 0.45, T_HANG = 0.85, T_CLIMB = 2.25, TOP = 27, LOW = 82;
const SILK = hex("#aeb6c8"), SILK_HI = hex("#eef2ff");

// The spider's silhouette: hip, raised knee and foot for four leg pairs, in body-relative coordinates.
// The front pair reaches furthest; the rear pair is shorter and tucks under the abdomen.
const LEGS = [
  { hx: 5.8, hy: -8.2, kx: 15.5, ky: -15.5, fx: 23.5, fy: -8.5 },
  { hx: 6.4, hy: -4.5, kx: 19.0, ky: -8.5, fx: 27.0, fy: 0.5 },
  { hx: 6.2, hy: -0.5, kx: 17.5, ky: 1.5, fx: 25.0, fy: 9.5 },
  { hx: 5.2, hy: 4.5, kx: 13.5, ky: 9.5, fx: 19.0, fy: 16.0 },
];

function pose(t) {
  t = wrap(t, D);
  let y, drag = 0, scuttle = 0, walk = 0, sway = 0, tuck = 0;
  if (t < T_DROP) {
    const u = t / T_DROP;
    y = lerp(TOP, LOW, ease.outCubic(u));
    drag = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.8;
  } else if (t < T_HANG) {
    const age = t - T_DROP;
    y = LOW + 2.6 * Math.exp(-age * 6) * Math.sin(age * TAU * 2.4);
  } else if (t < T_CLIMB) {
    const u = t - T_HANG, span = T_CLIMB - T_HANG;
    scuttle = smooth(0, 0.12, u) * (1 - smooth(span - 0.16, span, u));
    walk = u * TAU * 2.2;
    sway = 1.6 * Math.sin(walk) * scuttle;
    y = LOW + 1.0 * Math.sin(u * TAU * 1.4) + 0.6 * Math.sin(walk * 2) * scuttle;
  } else {
    const u = (t - T_CLIMB) / (D - T_CLIMB);
    y = lerp(LOW, TOP, ease.inOutSine(u));
    tuck = Math.sin(Math.PI * u);
    walk = u * TAU * 1.8;
    sway = 1.0 * Math.sin(walk) * tuck;
  }
  return { t, y, drag, scuttle, walk, sway, tuck };
}

// One leg's three points for the current pose. Steps alternate in two tetrapod groups while scuttling; during
// the drop the legs trail up and inward, and during the climb the front pairs reach up to grip the thread.
function legPts(i, s, P, by, sx) {
  const L = LEGS[i], near = s > 0;
  let hx = sx + s * L.hx, hy = by + L.hy;
  let kx = sx + s * L.kx, ky = by + L.ky;
  let fx = sx + s * L.fx, fy = by + L.fy;

  if (P.scuttle > 0) {
    const group = (i + (near ? 0 : 1)) & 1, ph = P.walk + group * Math.PI;
    const lift = Math.max(0, Math.sin(ph)) * P.scuttle, reach = Math.cos(ph) * P.scuttle;
    fx += s * reach * 3.0;
    fy -= lift * (i < 2 ? 4.6 : 3.6);
    kx += s * reach * 1.1;
    ky -= lift * (i < 2 ? 2.6 : 1.8);
  }
  if (P.drag > 0) {
    const k = P.drag;
    kx = sx + s * (L.kx * (1 - 0.18 * k));
    ky = by + L.ky - (i < 2 ? 6.0 : 3.5) * k;
    fx = sx + s * (L.fx * (1 - 0.28 * k));
    fy = by + L.fy - (i < 2 ? 9.0 : 5.5) * k;
  }
  if (P.tuck > 0) {
    const k = P.tuck, ph = P.walk + (near ? 0 : Math.PI);
    if (i < 2) {
      // Front legs reach above the head and grip the silk alternately.
      const grip = Math.sin(ph) * 3.2;
      kx = lerp(kx, sx + s * 10.5, k);
      ky = lerp(ky, by - 11.0 + (i ? 3.0 : -1.5) - grip * 0.4, k);
      fx = lerp(fx, sx + s * 2.2, k);
      fy = lerp(fy, by - 17.0 + (i ? 4.0 : 0.0) - grip, k);
    } else {
      // Rear legs tuck up under the abdomen while it climbs.
      kx = lerp(kx, sx + s * 10.0, k);
      ky = lerp(ky, by + 3.0 + (i - 2) * 3.0, k);
      fx = lerp(fx, sx + s * 8.0, k);
      fy = lerp(fy, by + 12.0 + (i - 2) * 2.0, k);
    }
  }
  return [[hx, hy], [kx, ky], [fx, fy]];
}

function drawLeg(g, pts, C, near, i) {
  const c0 = near ? C[3] : C[2], c1 = near ? C[5] : C[3], c2 = near ? C[4] : C[3], c3 = near ? C[2] : C[1];
  g.tube(pts, (u) => (u < 0.5 ? lerp(2.15, 1.7, u * 2) : lerp(1.7, 0.68, (u - 0.5) * 2)), (u, v) => {
    if (v > 0.68) return c3;
    if (v > 0.32) return u < 0.5 ? c2 : c0;
    return u < 0.25 ? c1 : u < 0.8 ? c1 : c0;
  });
  const [kx, ky] = pts[1], [fx, fy] = pts[2];
  // Raised knee cap and a darker pointed foot.
  g.ellipse(kx, ky, 2.0, 1.9, (nx, ny) => (nx * -0.5 + ny * -0.8 > 0.2 ? c1 : c0));
  g.ellipse(fx, fy, 1.15, 1.05, c3);
  if (i === 0) g.set(fx - (near ? 0.5 : -0.5), fy - 0.8, c1);
}

function spider(g, C, M, P) {
  g.clear();
  const by = P.y, sx = P.sway, nearOrder = [3, 2, 1, 0];

  // Far-side legs sit behind the body.
  for (const i of nearOrder) drawLeg(g, legPts(i, -1, P, by, sx), C, false, i);

  // ---- abdomen: large, glossy, with an ember hourglass marking
  const ax = sx + 0.5 * Math.sin(P.walk - 0.7) * P.scuttle, ay = by + 8.0 + 0.5 * Math.sin(P.walk * 2 - 0.5) * P.scuttle;
  const arx = 10.6, ary = 12.6;
  g.shade(ax - arx - 1, ay - ary - 1, ax + arx + 1, ay + ary + 1, (x, y) => {
    const nx = (x - ax) / arx, ny = (y - ay) / ary;
    if (nx * nx + ny * ny > 1) return 0;
    const light = nx * -0.55 + ny * -0.72;
    const edge = nx * nx + ny * ny;
    let c = light > 0.5 ? C[5] : light > 0.14 ? C[4] : light > -0.38 ? C[3] : C[2];
    if (edge > 0.78 && ny > 0.2) c = C[1];
    if (edge > 0.72 && nx > 0.45 && ny > 0.15) c = C[3];
    // Ember hourglass: two triangles meeting at the waist, with a dark rim and a hot core.
    const mx = x - ax, my = y - (ay + 2.0);
    const hw = 2.9 * Math.min(1, Math.abs(my) / 4.2);
    if (Math.abs(my) <= 4.5 && Math.abs(mx) <= hw + 0.65) {
      if (Math.abs(mx) > hw) c = C[1];
      else c = Math.abs(mx) < hw * 0.45 && my < 2.2 ? M[2] : M[1];
    }
    // Glossy streak on the upper-left of the abdomen.
    const gx = x - (ax - 3.8), gy = y - (ay - 5.8);
    if ((gx / 2.0) ** 2 + (gy / 3.4) ** 2 < 1) c = C[6];
    else if ((gx / 3.0) ** 2 + ((gy - 0.6) / 4.5) ** 2 < 1 && light > 0.1) c = C[5];
    return c;
  });

  // ---- cephalothorax: smaller front body, lit from the upper left
  const cx = sx, cy = by - 5.2, crx = 7.2, cry = 6.8;
  g.shade(cx - crx - 1, cy - cry - 1, cx + crx + 1, cy + cry + 1, (x, y) => {
    const nx = (x - cx) / crx, ny = (y - cy) / cry;
    if (nx * nx + ny * ny > 1) return 0;
    const light = nx * -0.55 + ny * -0.75;
    let c = light > 0.48 ? C[5] : light > 0.1 ? C[4] : light > -0.42 ? C[3] : C[2];
    if (nx * nx + ny * ny > 0.76 && ny > 0.25) c = C[1];
    if (y > cy - 1 && y < cy + 2 && Math.abs(x - cx) < 2.2) c = C[2];
    return c;
  });

  // Pedipalps and chelicerae: small feelers and two short fangs under the front.
  const tw = Math.sin(P.t * TAU * 5.2) * 0.7 * (1 - P.tuck * 0.6);
  for (const s of [-1, 1]) {
    g.tube([[cx + s * 5.2, cy + 2.2], [cx + s * (7.2 + tw * s), cy + 5.6], [cx + s * 5.6, cy + 7.2]], (u) => lerp(1.25, 0.65, u), (u, v) => (v > 0.55 ? C[2] : u < 0.45 ? C[4] : C[3]));
    g.tube([[cx + s * 1.8, cy + 3.2], [cx + s * 2.5, cy + 6.4]], (u) => lerp(1.25, 0.5, u), (u, v) => (v > 0.5 ? C[1] : C[2]));
  }

  // ---- eyes: four pairs of glinting dots, the front pair largest
  const EYES = [[-2.8, -2.4, 1.45], [2.8, -2.4, 1.45], [-5.0, -1.0, 1.0], [5.0, -1.0, 1.0], [-1.2, -4.7, 0.85], [1.2, -4.7, 0.85], [-4.2, -3.9, 0.72], [4.2, -3.9, 0.72]];
  for (const [ex, ey, er] of EYES) {
    const x = cx + ex, y = cy + ey;
    g.ellipse(x, y, er + 0.7, er + 0.7, C[0]);
    g.ellipse(x, y, er, er, (nx, ny) => (nx * -0.4 + ny * -0.6 > 0.1 ? M[2] : M[1]));
    if (er > 0.9) g.set(x - 0.5, y - 0.5, hex("#fff1c8"));
  }

  // Near-side legs cross in front of the body's lower edge.
  for (const i of nearOrder) drawLeg(g, legPts(i, 1, P, by, sx), C, true, i);

  // Side-aware ink: darker below and to the left, lighter where the light grazes the top-right.
  g.outline((x, y, nx, ny) => (ny > 0 && nx < 0 ? C[0] : C[1]));
}

export function draw(p, time, o) {
  const t = shift(time, D, o.seed), C = fit(o.palette, 7), M = fit(o.marking, 3), P = pose(t);
  const g = GRID, by = P.y, sx = P.sway;
  const ex = sx * 0.3, ey = by - 10.5;

  // A faint cave glow behind the spider and the silk thread running up to the ceiling knot.
  p.glow(sx, by + 2, 25, C[3], 0.11);
  const qx = sx * 0.16 + 0.55 * Math.sin(P.walk * 2) * P.scuttle, qy = ey * 0.52;
  p.line(0, 0, qx, qy, C[2]);
  p.line(qx, qy, ex, ey, SILK);
  p.line(qx + 1, qy, ex + 1, ey, C[2]);
  // Silk glints sliding down the strand.
  for (let k = 0; k < 3; k++) {
    const u = ((t / D) * 2 + k / 3) % 1, ix = lerp(lerp(0, qx, u), lerp(qx, ex, u), u), iy = lerp(lerp(0, qy, u), lerp(qy, ey, u), u);
    p.dot(ix, iy, SILK_HI, 0.35 + 0.45 * Math.sin(u * Math.PI));
  }
  // Small silk tuft where the thread meets the ceiling.
  p.px(-2, 0, C[3]); p.px(-1, 0, SILK); p.px(0, 0, SILK_HI); p.px(1, 0, SILK); p.px(2, 0, C[3]);
  p.px(-1, 1, C[2]); p.px(0, 1, SILK); p.px(1, 1, C[2]); p.px(0, -1, C[3]);

  spider(g, C, M, P);
  g.draw(p);

  // Warm glints on the two big eyes, and a few dust motes drifting through the cave air.
  p.glow(sx - 2.8, by - 7.6, 4, M[2], 0.3);
  p.glow(sx + 2.8, by - 7.6, 4, M[2], 0.3);
  cycle(t, D, 9, o.seed * 7 + 2, (r) => r.range(1.6, 2.8), (age, L, r) => {
    const x0 = r.range(-42, 42), y0 = r.range(12, 102), v = r.range(2, 6);
    const x = x0 + Math.sin(age * 1.3 + r.next() * 6) * 2.2, y = y0 - age * v;
    const a = Math.min(1, age * 2, (L - age) * 2) * (0.25 + 0.25 * Math.sin(age * 4 + r.next() * 6));
    p.dot(x, y, C[4], a);
    if (r.next() > 0.72) p.glow(x, y, 3, C[4], 0.1 * a);
  });
}
