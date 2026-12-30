// Tall Knight: a dedicated 2D pixel-part rig for the tall dual-cleaver knight. Unlike the stock 3D capsule rig,
// this one is built from layered armour parts (helmet, pauldrons, gauntlets, greaves, boots, two large cleavers)
// and a 2D bone solver, so the character can match the native-scale reference drawings while still moving smoothly
// at 60 fps. The pose is flat screen-space numbers: body points, hand and foot targets, and cleaver angles.
//
// Coordinates: x right, y up is negative, feet at (0, 0). All drawing is nearest-neighbour integer pixels.

const PAL = {
  ink: "#171521", ink2: "#242233",
  armorHi: "#c9ccda", armorLt: "#aeb2c6", armor: "#888da4", armorDk: "#5e6379", armorDp: "#3f4358",
  gem: "#c83788", gemHi: "#f07ab5",
  hilt: "#b9652a", hiltDk: "#7a3d1c", gold: "#e7a23c", goldHi: "#f6c86a",
  bladeHi: "#e6eaf4", bladeLt: "#c0c8dc", blade: "#98a2bc", bladeDk: "#6c7794", bladeDp: "#4b546e",
};
const C = Object.fromEntries(Object.entries(PAL).map(([k, v]) => {
  const h = v.replace("#", "");
  return [k, (255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)];
}));

// Arm and leg segment lengths, in local pixels at native reference scale.
const UPPER = 38, FORE = 34, THIGH = 50, SHIN = 48, SOLE = 10;

/** Standing rest pose: all fields are flat numbers so the stock pose interpolation can move them. */
export const STAND = {
  pelX: 0, pelY: -86, chestX: 7, chestY: -120, headX: 10, headY: -155,
  handNX: -24, handNY: -80, handFX: 34, handFY: -82,
  footNX: -18, footNY: 0, footFX: 20, footFY: 0,
  cleaverN: 0.05, cleaverF: 0.35,
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const len = (a) => Math.hypot(a[0], a[1]) || 1e-6;
const unit = (a) => mul(a, 1 / len(a));

function ik(a, b, L1, L2, pole) {
  let to = sub(b, a), d = len(to);
  const reach = L1 + L2 - 0.05;
  if (d > reach) { to = mul(to, reach / d); d = reach; }
  const u = unit(to), along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
  let v = sub(pole, mul(u, pole[0] * u[0] + pole[1] * u[1]));
  v = len(v) < 1e-4 ? [-u[1], u[0]] : unit(v);
  return { joint: add(a, add(mul(u, along), mul(v, h))), end: add(a, to) };
}

function solve(pose) {
  const q = { ...STAND, ...pose };
  const pelvis = [q.pelX, q.pelY], chest = [q.chestX, q.chestY], head = [q.headX, q.headY];
  const shoulderN = [chest[0] - 34, chest[1] - 10], shoulderF = [chest[0] + 36, chest[1] - 12];
  const hipN = [pelvis[0] - 14, pelvis[1]], hipF = [pelvis[0] + 14, pelvis[1]];
  const handNT = [q.handNX, q.handNY], handFT = [q.handFX, q.handFY];
  const footN = [q.footNX, q.footNY], footF = [q.footFX, q.footFY];
  const ankleN = [footN[0] - 2, footN[1] - SOLE], ankleF = [footF[0] - 2, footF[1] - SOLE];
  const armN = ik(shoulderN, handNT, UPPER, FORE, [-1, 0.15]);
  const armF = ik(shoulderF, handFT, UPPER, FORE, [1, 0.15]);
  const legN = ik(hipN, ankleN, THIGH, SHIN, [1, 0.15]);
  const legF = ik(hipF, ankleF, THIGH, SHIN, [1, 0.15]);
  const J = {
    pelvis, chest, head,
    shoulderN, elbowN: armN.joint, handN: armN.end,
    shoulderF, elbowF: armF.joint, handF: armF.end,
    hipN, kneeN: legN.joint, ankleN: legN.end, footN,
    hipF, kneeF: legF.joint, ankleF: legF.end, footF,
  };
  return { q, J, ankleN, ankleF };
}

/** Joint positions in local pixels, for checks and tooling. */
export function skeleton(pose) {
  const { J } = solve(pose);
  const joints = Object.fromEntries(Object.entries(J).map(([k, v]) => [k, [v[0], v[1], 0]]));
  const bones = [["chest", "shoulderN"], ["shoulderN", "elbowN"], ["elbowN", "handN"], ["chest", "shoulderF"], ["shoulderF", "elbowF"], ["elbowF", "handF"], ["pelvis", "hipN"], ["hipN", "kneeN"], ["kneeN", "ankleN"], ["pelvis", "hipF"], ["hipF", "kneeF"], ["kneeF", "ankleF"]];
  return { joints, bones, handles: ["handN", "handF", "ankleN", "ankleF"] };
}

/** The rig's IK never stretches: hand/foot targets are clamped to reachable distance. */
export function shortfall(pose) {
  const q = { ...STAND, ...pose };
  const shoulderN = [q.chestX - 34, q.chestY - 10], shoulderF = [q.chestX + 36, q.chestY - 12];
  const dN = Math.hypot(q.handNX - shoulderN[0], q.handNY - shoulderN[1]);
  const dF = Math.hypot(q.handFX - shoulderF[0], q.handFY - shoulderF[1]);
  return Math.max(0, dN - (UPPER + FORE) + 0.05, dF - (UPPER + FORE) + 0.05);
}

// ---- pixel raster helpers: draw order is paint order into a sparse pixel map
class Grid {
  constructor() { this.px = new Map(); }
  set(x, y, c) { this.px.set((y + 400) * 1024 + (x + 400), [x, y, c]); }
  fillPoly(pts, c) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const ya = Math.floor(y0), yb = Math.ceil(y1);
    for (let y = ya; y <= yb; y++) {
      const sy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xa = Math.ceil(xs[i] - 0.5), xb = Math.floor(xs[i + 1] - 0.5);
        for (let x = xa; x <= xb; x++) this.set(x, y, c);
      }
    }
  }
  ellipse(cx, cy, rx, ry, c) {
    const pts = [];
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    this.fillPoly(pts, c);
  }
  thick(a, b, r, c) {
    const d = sub(b, a), L = len(d), n = Math.max(1, Math.ceil(L * 2));
    const ux = d[0] / L, uy = d[1] / L, nx = -uy, ny = ux;
    const pts = [
      [a[0] + nx * r, a[1] + ny * r], [b[0] + nx * r, b[1] + ny * r],
      [b[0] - nx * r, b[1] - ny * r], [a[0] - nx * r, a[1] - ny * r],
    ];
    this.fillPoly(pts, c);
    for (let i = 0; i <= n; i++) { const t = i / n; this.ellipse(a[0] + d[0] * t, a[1] + d[1] * t, r, r, c); }
  }
  shape(pts, fill, ink = 3) {
    this.thick(pts[pts.length - 1], pts[0], ink, C.ink);
    for (let i = 0; i < pts.length - 1; i++) this.thick(pts[i], pts[i + 1], ink, C.ink);
    this.fillPoly(pts, fill);
  }
  limb(a, b, r1, r2, fill, hi = C.armorLt) {
    this.thick(a, b, Math.max(r1, r2) + 3, C.ink);
    const d = sub(b, a), L = len(d), nx = -d[1] / L, ny = d[0] / L;
    const pts = [
      [a[0] + nx * r1, a[1] + ny * r1], [b[0] + nx * r2, b[1] + ny * r2],
      [b[0] - nx * r2, b[1] - ny * r2], [a[0] - nx * r1, a[1] - ny * r1],
    ];
    this.fillPoly(pts, fill);
    this.ellipse(a[0], a[1], r1, r1, fill);
    this.ellipse(b[0], b[1], r2, r2, fill);
    // highlight along the upper-left edge
    const k = 0.45;
    this.thick([a[0] + nx * r1 * k, a[1] + ny * r1 * k], [b[0] + nx * r2 * k, b[1] + ny * r2 * k], Math.max(1.2, r2 * 0.22), hi);
  }
}

function drawCleaver(g, hand, angle, back = false) {
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const u = [ca, -sa], v = [sa, ca]; // along blade, perpendicular (screen down-right)
  const P = (s, t) => [hand[0] + u[0] * s + v[0] * t, hand[1] + u[1] * s + v[1] * t];
  const blade = [P(15, -8), P(34, -16), P(68, -19), P(94, -15), P(113, -3), P(107, 3), P(82, 10), P(48, 14), P(22, 11), P(14, 4)];
  g.shape(blade, back ? C.bladeDk : C.blade, 3);
  g.thick(P(20, -6), P(68, -15), 2.2, back ? C.blade : C.bladeLt);
  g.thick(P(68, -15), P(104, -8), 2, back ? C.bladeLt : C.bladeHi);
  g.thick(P(24, 9), P(80, 7), 2, C.bladeDp);
  // fuller line down the blade
  g.thick(P(28, 0), P(86, -2), 1.4, back ? C.blade : C.bladeLt);
  // guard, hilt and pommel
  g.shape([P(10, -15), P(18, -16), P(20, 0), P(18, 16), P(10, 15), P(8, 0)], C.gold, 2.5);
  g.thick(P(11, -10), P(11, 10), 1.5, C.goldHi);
  g.thick(P(-17, 0), P(10, 0), 5.5, C.ink);
  g.thick(P(-17, 0), P(10, 0), 3.6, C.hilt);
  g.thick(P(-14, -2), P(4, -2), 1.3, C.goldHi);
  g.ellipse(P(-18, 0)[0], P(-18, 0)[1], 5.5, 5.5, C.ink);
  g.ellipse(P(-18, 0)[0], P(-18, 0)[1], 3.5, 3.5, C.gold);
}

function drawBoot(g, ankle, foot, near) {
  const fx = foot[0], fy = foot[1];
  const pts = [
    [fx - 13, fy - 2], [fx - 5, fy - 14], [fx + 9, fy - 15], [fx + 18, fy - 12],
    [fx + 30, fy - 4], [fx + 28, fy + 1], [fx + 7, fy + 2], [fx - 10, fy + 2],
  ];
  g.shape(pts, near ? C.armorDk : C.armorDp, 3);
  g.thick([fx - 5, fy - 9], [fx + 12, fy - 10], 2, C.armor);
  g.thick([fx + 4, fy], [fx + 22, fy - 2], 1.8, C.ink2);
  g.thick(ankle, [fx - 2, fy - 6], 8, C.ink);
  g.thick(ankle, [fx - 2, fy - 6], 5.5, C.armorDk);
}

function drawLeg(g, J, side, q) {
  const hip = side === "N" ? J.hipN : J.hipF, knee = side === "N" ? J.kneeN : J.kneeF;
  const ankle = side === "N" ? J.ankleN : J.ankleF, foot = side === "N" ? J.footN : J.footF;
  const near = side === "N";
  g.limb(hip, knee, 16, 12, near ? C.armorDk : C.armorDp, near ? C.armor : C.armorDk);
  g.limb(knee, ankle, 12, 9, near ? C.armor : C.armorDk, near ? C.armorLt : C.armor);
  // knee guard
  g.ellipse(knee[0], knee[1], 12, 12, C.ink);
  g.ellipse(knee[0] - 1, knee[1] - 1, 9, 9, near ? C.armorLt : C.armor);
  g.ellipse(knee[0] - 2, knee[1] - 2, 5, 5, near ? C.armorHi : C.armorLt);
  // greave ridge
  g.thick([knee[0] + 2, knee[1] + 6], [ankle[0] + 1, ankle[1] - 4], 2, near ? C.armorLt : C.armor);
  drawBoot(g, ankle, foot, near);
}

function drawArm(g, J, side) {
  const sh = side === "N" ? J.shoulderN : J.shoulderF, el = side === "N" ? J.elbowN : J.elbowF, hand = side === "N" ? J.handN : J.handF;
  const near = side === "N";
  g.limb(sh, el, 11, 9, near ? C.armorDk : C.armorDp, near ? C.armor : C.armorDk);
  g.limb(el, hand, 11, 9, near ? C.armor : C.armorDk, near ? C.armorLt : C.armor);
  g.ellipse(el[0], el[1], 10, 10, C.ink);
  g.ellipse(el[0] - 1, el[1] - 1, 7, 7, near ? C.armorLt : C.armor);
  // gauntlet cuff
  g.thick([hand[0] - (hand[0] - el[0]) * 0.2, hand[1] - (hand[1] - el[1]) * 0.2], hand, 11, C.ink);
  g.thick([hand[0] - (hand[0] - el[0]) * 0.2, hand[1] - (hand[1] - el[1]) * 0.2], hand, 8, near ? C.armorDk : C.armorDp);
  g.ellipse(hand[0], hand[1], 8.5, 8.5, C.ink);
  g.ellipse(hand[0], hand[1], 6, 6, near ? C.armor : C.armorDk);
}

function drawTorso(g, J) {
  const { pelvis, chest, head } = J;
  const nx = chest[0] - 34, fx = chest[0] + 36, cy = chest[1];
  const torso = [
    [nx + 4, cy - 4], [fx - 6, cy - 8], [fx - 2, cy + 18], [pelvis[0] + 22, pelvis[1] + 4],
    [pelvis[0] + 18, pelvis[1] + 22], [pelvis[0] - 18, pelvis[1] + 22], [pelvis[0] - 24, pelvis[1] + 2],
    [nx - 2, cy + 18],
  ];
  g.shape(torso, C.armorDk, 4);
  // breastplate
  g.shape([[nx + 10, cy + 2], [fx - 12, cy - 2], [fx - 8, cy + 24], [chest[0] + 6, cy + 42], [chest[0] - 18, cy + 40], [nx + 2, cy + 20]], C.armor, 3);
  g.thick([nx + 12, cy + 8], [fx - 16, cy + 5], 4, C.armorLt);
  g.thick([nx + 8, cy + 20], [fx - 14, cy + 16], 2.5, C.armorHi);
  // belt and fauld
  g.thick([pelvis[0] - 21, pelvis[1] + 10], [pelvis[0] + 21, pelvis[1] + 10], 6, C.ink);
  g.thick([pelvis[0] - 18, pelvis[1] + 10], [pelvis[0] + 18, pelvis[1] + 10], 3.5, C.gold);
  g.shape([[pelvis[0] - 20, pelvis[1] + 18], [pelvis[0] + 20, pelvis[1] + 18], [pelvis[0] + 16, pelvis[1] + 34], [pelvis[0] - 14, pelvis[1] + 34]], C.armorDk, 3);
  // chest gem
  g.ellipse(chest[0] + 10, cy + 24, 8.5, 9.5, C.ink);
  g.ellipse(chest[0] + 10, cy + 24, 5.8, 6.6, C.gem);
  g.ellipse(chest[0] + 8.5, cy + 22, 2.4, 2.8, C.gemHi);
  // neck and helmet
  g.thick([chest[0] + 2, cy - 10], [head[0], head[1] + 14], 10, C.ink);
  g.thick([chest[0] + 2, cy - 10], [head[0], head[1] + 14], 7, C.armorDk);
  g.ellipse(head[0], head[1], 25, 26, C.ink);
  g.ellipse(head[0] - 1, head[1] - 1, 22, 23, C.armorLt);
  g.ellipse(head[0] - 6, head[1] - 8, 13, 12, C.armorHi);
  g.ellipse(head[0] + 1, head[1] + 3, 19, 18, C.armor);
  // visor slit and brow
  g.shape([[head[0] + 2, head[1] - 2], [head[0] + 20, head[1] - 4], [head[0] + 19, head[1] + 5], [head[0] + 4, head[1] + 6]], C.ink, 2);
  g.thick([head[0] + 4, head[1] - 8], [head[0] + 19, head[1] - 10], 3, C.armorHi);
  // crest / crown ridge
  g.shape([[head[0] - 8, head[1] - 20], [head[0] + 4, head[1] - 31], [head[0] + 12, head[1] - 22], [head[0] + 2, head[1] - 20]], C.armorLt, 3);
  g.thick([head[0] - 6, head[1] - 23], [head[0] + 4, head[1] - 28], 2, C.armorHi);
  // cheek / jaw guard
  g.shape([[head[0] - 18, head[1] + 8], [head[0] - 4, head[1] + 14], [head[0] + 2, head[1] + 25], [head[0] - 12, head[1] + 21]], C.armorDk, 2.5);
}

function drawPauldrons(g, J) {
  const { shoulderN, shoulderF } = J;
  const plate = (c, pts, fill, hi) => {
    const P = pts.map(([x, y]) => [c[0] + x, c[1] + y]);
    g.shape(P, fill, 3.5);
    g.thick([c[0] + pts[0][0] + 4, c[1] + pts[0][1] + 4], [c[0] + pts[1][0] - 4, c[1] + pts[1][1] + 5], 3, hi);
    g.thick([c[0] + pts[4][0], c[1] + pts[4][1]], [c[0] + pts[5][0], c[1] + pts[5][1]], 3, C.armorDk);
  };
  // far pauldron: a sloped plate over the back shoulder
  plate([shoulderF[0] + 2, shoulderF[1] + 1], [[-24, -2], [-8, -17], [16, -15], [27, 0], [17, 15], [-8, 16], [-22, 7]], C.armor, C.armorLt);
  // near pauldron: larger layered plate on the front shoulder
  plate([shoulderN[0] - 2, shoulderN[1] + 2], [[-26, -2], [-10, -18], [14, -17], [27, -1], [16, 16], [-7, 18], [-23, 8]], C.armorLt, C.armorHi);
  g.thick([shoulderN[0] - 16, shoulderN[1] + 13], [shoulderN[0] + 10, shoulderN[1] + 12], 2.5, C.armorDp);
  g.thick([shoulderN[0] - 8, shoulderN[1] - 12], [shoulderN[0] + 10, shoulderN[1] - 12], 2, C.armorHi);
}
const CACHE = new Map();
const keyOf = (p) => Object.keys(p).sort().map((k) => `${k}:${typeof p[k] === "number" ? p[k].toFixed(2) : p[k]}`).join(",");

/** Render the Tall Knight pose to local pixels: { n, xs, ys, color, x0, y0, x1, y1 }. */
export function posed(pose) {
  const q = { ...STAND, ...pose }, key = keyOf(q);
  let r = CACHE.get(key);
  if (r) return r;
  if (CACHE.size > 400) CACHE.clear();
  const S = solve(q), J = S.J, g = new Grid();
  // far side first: cleaver, arm, leg; then torso/head; then near leg/arm; pauldrons; near cleaver.
  drawCleaver(g, J.handF, q.cleaverF, true);
  drawArm(g, J, "F");
  drawLeg(g, J, "F", q);
  drawTorso(g, J);
  drawLeg(g, J, "N", q);
  drawArm(g, J, "N");
  drawPauldrons(g, J);
  drawCleaver(g, J.handN, q.cleaverN, false);
  const xs = [], ys = [], color = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y, c] of g.px.values()) {
    xs.push(x); ys.push(y); color.push(c);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  r = { n: xs.length, xs, ys, color, x0, y0, x1, y1 };
  CACHE.set(key, r);
  return r;
}
