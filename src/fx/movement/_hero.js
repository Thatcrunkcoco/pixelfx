// The high-fidelity hero renderer for the movement set. It reads the same solved skeleton as the rig, then
// rebuilds the character at a higher pixel density as a layered, per-pixel shaded sprite: a weathered hedge
// knight in dark plate, mail and a muted olive surcoat. Pose math is untouched; only the drawing changes.

import { Grid, skeleton, hex, mix, clamp, lerp, TAU } from "../../core/index.js";

const S = 1.37; // the knight fills the 80x56 frame: 52 px tall instead of the rig's 38
const P = {
  ink: hex("#05070c"),
  rim: hex("#9ec8e8"),
  steel: ["#0c1118", "#161f29", "#24313e", "#364757", "#4d6170", "#687d8a", "#8ca0aa", "#bccbcf"].map(hex),
  mail: ["#0b1017", "#18212c", "#273442", "#3c4c5b", "#596b78"].map(hex),
  cloth: ["#141a17", "#222b25", "#333f36", "#485746", "#5f705b", "#7b8a73", "#9ca78f"].map(hex),
  leather: ["#130e0b", "#281a12", "#422c1d", "#61432b", "#87603d"].map(hex),
  gold: ["#3e2e14", "#705524", "#9e7c3a", "#c7a55a"].map(hex),
};
const LX = -0.55, LY = -0.78; // key light from the upper left
const GRID = new Grid(-20, -56, 40, 58);

function pick(ramp, lit, bias = 0) {
  const t = clamp((lit + 1) * 0.5 + bias, 0, 0.9999);
  return ramp[Math.floor(t * ramp.length)];
}

// A shaded capsule between two joints. Light is evaluated across the round cross-section, so a limb turns
// from a lit top-left edge through a mid tone to a dark underside, with an optional cool rim on the back.
function limb(g, a, b, r0, r1, ramp, { bias = 0, rim = false, rimAmt = 0.5, texture } = {}) {
  const ax = a[0], ay = a[1], bx = b[0], by = b[1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, R = Math.max(r0, r1) + 1;
  g.shade(Math.min(ax, bx) - R, Math.min(ay, by) - R, Math.max(ax, bx) + R, Math.max(ay, by) + R, (x, y) => {
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1);
    const cx = ax + dx * t, cy = ay + dy * t, rr = lerp(r0, r1, t), ox = x - cx, oy = y - cy, d = Math.hypot(ox, oy);
    if (d > rr) return 0;
    const nx = ox / rr, ny = oy / rr, lit = nx * LX + ny * LY;
    let c = pick(ramp, lit, bias);
    if (texture) c = texture(x, y, c, nx, ny, lit);
    if (rim && d > rr * 0.7 && nx * 0.66 + ny * 0.3 > 0.74) c = mix(c, P.rim, rimAmt);
    return c;
  });
}

function blob(g, cx, cy, rx, ry, ramp, { bias = 0, rim = false, rimAmt = 0.45, fn } = {}) {
  g.shade(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
    const nx = (x - cx) / rx, ny = (y - cy) / ry;
    if (nx * nx + ny * ny > 1) return 0;
    const lit = nx * LX + ny * LY;
    let c = fn ? fn(x, y, nx, ny, lit) : pick(ramp, lit, bias);
    if (rim && nx * 0.66 + ny * 0.3 > 0.74 && lit < 0.35) c = mix(c, P.rim, rimAmt);
    return c;
  });
}

// Pixel-dither rings: a shaded mail surface that still reads as interlocked links at the new size.
function mailTex(x, y, c, nx, ny, lit) {
  const i = Math.max(0, P.mail.indexOf(c)), ring = (x + Math.round(y)) & 3;
  if (ring === 0 && lit > -0.45) return P.mail[Math.min(P.mail.length - 1, i + 1)];
  if (ring === 2 && lit < 0.55) return P.mail[Math.max(0, i - 1)];
  return c;
}
const mail = (g, a, b, r0, r1, opts = {}) => limb(g, a, b, r0, r1, P.mail, { ...opts, texture: mailTex });

function drawSurcoatTail(g, J, phase) {
  const root = [J.waist[0] - 3.6 * S, J.waist[1] + 1.8 * S];
  const w1 = Math.sin(phase + 0.5), w2 = Math.sin(phase * 2 + 1.1);
  const p1 = [root[0] - 2.8 * S, root[1] + 2.0 * S + w1 * 0.6];
  const p2 = [root[0] - 4.9 * S, root[1] + 5.3 * S + w2 * 1.0];
  const p3 = [root[0] - 6.5 * S, root[1] + 8.8 * S + w1 * 1.55];
  g.tube([root, p1, p2, p3], (u) => lerp(3.0, 1.1, u), (u, v) => {
    if (v > 0.7) return P.cloth[1];
    if (v > 0.36) return u < 0.42 ? P.cloth[3] : P.cloth[2];
    return u < 0.5 ? P.cloth[4] : P.cloth[3];
  });
  // Worn, torn edge and a couple of lit fold pixels.
  const a = [Math.round(p1[0]), Math.round(p1[1] - 2.0)], b = [Math.round(lerp(p1[0], p2[0], 0.5)), Math.round(lerp(p1[1], p2[1], 0.5) - 1.6)];
  g.set(a[0], a[1], P.cloth[5]); g.set(a[0] - 1, a[1] + 2, P.cloth[4]);
  g.set(b[0], b[1], P.cloth[5]); g.set(b[0] - 1, b[1] + 2, P.cloth[4]);
  g.set(Math.round(lerp(p2[0], p3[0], 0.55)), Math.round(lerp(p2[1], p3[1], 0.55) - 0.9), P.cloth[4]);
  g.set(Math.round(p3[0]), Math.round(p3[1] + 0.8), P.cloth[0]);
  g.set(Math.round(p3[0] - 1), Math.round(p3[1] - 0.6), P.cloth[2]);
}

function drawArm(g, S_, E, H, far) {
  const bias = far ? -0.18 : -0.03, rim = !far;
  // Chainmail sleeve, steel couter, plate vambrace and segmented gauntlet.
  mail(g, S_, E, (far ? 2.0 : 2.3) * S, (far ? 1.6 : 1.8) * S, { bias, rim, rimAmt: 0.32 });
  blob(g, E[0], E[1], (far ? 1.75 : 2.0) * S, (far ? 1.7 : 1.95) * S, P.steel, { bias: bias - 0.02, rim, rimAmt: 0.35 });
  // Couter ridge and rivet.
  g.set(Math.round(E[0] - 1.0), Math.round(E[1] - 1.4), far ? P.steel[4] : P.steel[6]);
  g.set(Math.round(E[0] - 0.2), Math.round(E[1] - 1.7), far ? P.steel[3] : P.steel[5]);
  g.set(Math.round(E[0] + 0.9), Math.round(E[1] + 0.8), P.steel[1]);
  limb(g, E, H, (far ? 1.65 : 1.85) * S, (far ? 1.3 : 1.45) * S, P.steel, { bias: bias - 0.02, rim, rimAmt: 0.32 });
  // Wrist seam and gauntlet plates.
  const wx = lerp(E[0], H[0], 0.78), wy = lerp(E[1], H[1], 0.78);
  limb(g, [wx, wy], H, (far ? 1.5 : 1.65) * S, (far ? 1.35 : 1.5) * S, P.steel, { bias: bias - 0.05 });
  blob(g, H[0], H[1] + 1.1 * S, (far ? 1.55 : 1.75) * S, (far ? 1.4 : 1.55) * S, P.steel, { bias: bias - 0.03, rim, rimAmt: 0.28 });
  if (!far) {
    g.set(Math.round(H[0] - 1.0), Math.round(H[1] + 0.6), P.steel[6]);
    g.set(Math.round(H[0] - 0.4), Math.round(H[1] + 1.8), P.steel[5]);
    g.set(Math.round(H[0] + 1.0), Math.round(H[1] + 2.4), P.steel[1]);
    g.set(Math.round(wx - 0.4), Math.round(wy + 1.0), P.steel[0]);
  }
}

function drawLeg(g, hip, knee, ankle, toe, far) {
  const bias = far ? -0.2 : -0.04, rim = !far;
  // Mail chausses under the surcoat, then steel poleyn, greave and sabaton.
  mail(g, hip, knee, (far ? 2.65 : 2.95) * S, (far ? 2.1 : 2.3) * S, { bias: bias - 0.04, rim, rimAmt: 0.3 });
  mail(g, knee, ankle, (far ? 2.05 : 2.25) * S, (far ? 1.65 : 1.8) * S, { bias: bias - 0.08, rim, rimAmt: 0.25 });
  // Poleyn with a raised fan plate and a dark lower edge.
  blob(g, knee[0], knee[1], (far ? 1.9 : 2.15) * S, (far ? 1.75 : 2.0) * S, P.steel, { bias: bias - 0.02, rim, rimAmt: 0.35 });
  g.set(Math.round(knee[0] - 1.0), Math.round(knee[1] - 1.4), far ? P.steel[4] : P.steel[6]);
  g.set(Math.round(knee[0] - 0.2), Math.round(knee[1] - 1.8), far ? P.steel[3] : P.steel[5]);
  g.set(Math.round(knee[0] + 1.2), Math.round(knee[1] + 1.3), P.steel[0]);
  // Greave over the shin: bright front ridge and a dark back edge.
  const gTop = [knee[0] + 0.25 * S, knee[1] + 1.0 * S];
  limb(g, gTop, ankle, (far ? 1.95 : 2.15) * S, (far ? 1.6 : 1.78) * S, P.steel, { bias: bias - 0.02, rim, rimAmt: 0.32 });
  for (const u of [0.25, 0.5, 0.72]) {
    const gx = lerp(gTop[0], ankle[0], u) - 1.2, gy = lerp(gTop[1], ankle[1], u) - 0.5;
    g.set(Math.round(gx), Math.round(gy), far ? P.steel[4] : P.steel[6]);
  }
  g.set(Math.round(lerp(gTop[0], ankle[0], 0.4) + 1.2), Math.round(lerp(gTop[1], ankle[1], 0.4) + 1.0), P.steel[0]);
  // Sabaton: plate boot with segmented toe and a dark sole.
  limb(g, ankle, toe, (far ? 2.15 : 2.35) * S, (far ? 1.8 : 2.0) * S, P.steel, { bias: bias - 0.02, rim, rimAmt: 0.3 });
  blob(g, toe[0], toe[1], (far ? 1.9 : 2.1) * S, (far ? 1.75 : 1.95) * S, P.steel, { bias: bias + 0.02 });
  blob(g, ankle[0], ankle[1] - 0.1 * S, (far ? 2.25 : 2.45) * S, (far ? 1.45 : 1.6) * S, P.steel, { bias: bias + 0.04 });
  // Segmented sabaton lames and a single cold toe highlight.
  for (const u of [0.35, 0.55, 0.75]) {
    const sx = Math.round(lerp(ankle[0], toe[0], u)), sy = Math.round(lerp(ankle[1], toe[1], u));
    g.set(sx, sy - 1, P.steel[0]); g.set(sx, sy, P.steel[1]); g.set(sx, sy + 1, P.steel[0]);
  }
  g.set(Math.round(toe[0] + 0.6), Math.round(toe[1] - 1.0), far ? P.steel[5] : P.steel[7]);
  g.set(Math.round(toe[0] - 0.2), Math.round(toe[1] - 1.4), far ? P.steel[4] : P.steel[6]);
  // The sole: the lowest filled pixel in each boot column, plus the row above it in the shadow tone.
  const x0 = Math.floor(Math.min(ankle[0], toe[0]) - 2.4 * S), x1 = Math.ceil(Math.max(ankle[0], toe[0]) + 2.4 * S);
  const yTop = Math.floor(Math.max(ankle[1], toe[1]) - 2.6 * S), yBot = Math.ceil(Math.max(ankle[1], toe[1]) + 2.6 * S);
  for (let x = x0; x <= x1; x++) {
    for (let y = yBot; y >= yTop; y--) {
      const c = g.get(x, y);
      if (!c || c === P.ink) continue;
      g.set(x, y, P.ink);
      if (y - 1 >= yTop && g.get(x, y - 1)) g.set(x, y - 1, far ? P.steel[0] : P.steel[1]);
      break;
    }
  }
}

function drawTorso(g, J) {
  const sx = J.chest[0], topY = J.neck[1] + 1.6 * S, botY = J.pelvis[1] + 4.2 * S;
  const shHalf = Math.max(5.1 * S, Math.abs(J.shoulderF[0] - J.shoulderN[0]) * 0.5 + 2.2 * S);
  const hipHalf = 5.45 * S, waistY = J.waist[1];
  const pts = [
    [sx - shHalf, topY + 0.9 * S], [sx - shHalf - 0.3 * S, (topY + waistY) * 0.5], [sx - 5.0 * S, waistY + 0.5 * S],
    [sx - hipHalf, botY - 1.2 * S], [sx - hipHalf + 1.2 * S, botY], [sx + hipHalf - 1.2 * S, botY],
    [sx + hipHalf, botY - 1.2 * S], [sx + 5.0 * S, waistY + 0.5 * S], [sx + shHalf + 0.3 * S, (topY + waistY) * 0.5],
    [sx + shHalf, topY + 0.9 * S], [sx + 2.8 * S, topY - 0.3 * S], [sx - 2.8 * S, topY - 0.3 * S],
  ];
  const beltTop = waistY + 0.7 * S, beltBot = waistY + 2.8 * S;
  const crease = (ax, ay, bx, by, x, y) => {
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
  };
  const f1 = [sx - 2.4 * S, topY + 3.0 * S, sx + 0.8 * S, waistY - 0.4 * S];
  const f2 = [sx + 2.2 * S, topY + 3.8 * S, sx + 3.0 * S, waistY - 0.8 * S];
  const f3 = [sx - 0.8 * S, topY + 5.0 * S, sx - 2.2 * S, botY - 2.0 * S];
  g.poly(pts, (x, y) => {
    const nx = (x - sx) / shHalf, ny = (y - topY) / (botY - topY);
    const lit = nx * LX + (ny * 2 - 1) * LY;
    let c = pick(P.cloth, lit, -0.03);
    // Heavy cloth folds: a long diagonal pull, a shorter crease and a hanging fold in the skirt.
    if (y > topY + 2.3 * S && y < beltTop - 0.2 * S) {
      const d1 = crease(...f1, x, y), d2 = crease(...f2, x, y);
      if (d1 < 0.75) c = P.cloth[1];
      else if (d1 < 1.6 && lit > 0.05) c = P.cloth[Math.min(P.cloth.length - 1, P.cloth.indexOf(c) + 1)];
      if (d2 < 0.7) c = mix(c, P.cloth[1], 0.7);
    }
    if (y > beltBot + 0.2 * S && y < botY - 0.6 * S) {
      const d3 = crease(...f3, x, y);
      if (d3 < 0.65) c = P.cloth[1];
      else if (d3 < 1.4 && lit > 0.05) c = P.cloth[Math.min(P.cloth.length - 1, P.cloth.indexOf(c) + 1)];
    }
    // Dark steel breastplate edge showing under the surcoat at the sides.
    if (Math.abs(nx) > 0.84 && y > topY + 2 * S && y < waistY) c = pick(P.steel, lit, -0.05);
    // Leather belt with a lit top edge and shadowed bottom.
    if (y >= beltTop && y <= beltBot) {
      const bl = nx * LX + (y < beltTop + 1 ? -0.42 : 0.1);
      c = pick(P.leather, bl, -0.04);
      if (y < beltTop + 0.75) c = P.leather[4];
      else if (y > beltBot - 0.75) c = P.leather[0];
    }
    // Split surcoat hem.
    if (y > botY - 3.2 * S && Math.abs(x - sx + 0.3 * S) < 0.8 * S) c = P.cloth[1];
    // A few worn pixels along the hem.
    if (y > botY - 1.4 * S && ((Math.round(x) * 3 + Math.round(y)) & 7) === 0) c = P.cloth[0];
    return c;
  });
  // Iron buckle, hanging belt tail and faded ochre heraldic mark.
  const bx = Math.round(sx + 1.2 * S), by = Math.round((beltTop + beltBot) * 0.5 - 0.5);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const edge = Math.abs(dx) === 1 || Math.abs(dy) === 1;
      g.set(bx + dx, by + dy, edge ? (dy < 0 ? P.steel[5] : P.steel[2]) : P.leather[1]);
    }
  g.set(bx - 1, by - 1, P.steel[6]);
  g.set(bx - 3, by + 2, P.leather[2]); g.set(bx - 3, by + 3, P.leather[1]); g.set(bx - 2, by + 4, P.leather[1]);
  const ex = Math.round(sx + 1.2 * S), ey = Math.round(J.chest[1] - 1.0 * S);
  g.set(ex, ey - 2, P.gold[1]); g.set(ex - 1, ey - 1, P.gold[1]); g.set(ex, ey - 1, P.gold[2]); g.set(ex + 1, ey - 1, P.gold[1]);
  g.set(ex - 2, ey, P.gold[0]); g.set(ex - 1, ey, P.gold[2]); g.set(ex, ey, P.gold[3]); g.set(ex + 1, ey, P.cloth[4]);
  g.set(ex - 1, ey + 1, P.gold[1]); g.set(ex, ey + 1, P.gold[1]); g.set(ex + 1, ey + 1, P.gold[0]);
  g.set(ex, ey + 2, P.gold[0]);
  // A cool rim light on the far side of the surcoat.
  for (let y = Math.round(topY + 1); y < Math.round(waistY); y++) {
    const x = Math.round(sx + shHalf + 0.1);
    if (g.get(x, y)) g.set(x, y, mix(P.cloth[3], P.rim, 0.45));
  }
}

function drawGorget(g, J) {
  const nx = J.neck[0], ny = J.neck[1] + 1.1 * S;
  // Mail aventail under a layered steel gorget.
  blob(g, nx, ny, 4.4 * S, 2.3 * S, P.mail, { bias: -0.02, fn: (x, y, sx, sy, lit) => mailTex(x, y, pick(P.mail, lit, -0.02), sx, sy, lit) });
  blob(g, nx - 0.1 * S, ny - 0.2 * S, 4.7 * S, 1.85 * S, P.steel, { bias: 0.02, rim: true, rimAmt: 0.35 });
  g.set(Math.round(nx - 2.6 * S), Math.round(ny - 0.8 * S), P.steel[6]);
  g.set(Math.round(nx - 1.8 * S), Math.round(ny - 1.0 * S), P.steel[5]);
  g.set(Math.round(nx + 2.8 * S), Math.round(ny + 0.4 * S), P.steel[1]);
  // A dark gorget seam.
  for (let x = Math.round(nx - 3.2 * S); x <= Math.round(nx + 2.2 * S); x++) g.set(x, Math.round(ny + 0.9 * S), P.steel[0]);
}

function drawHelm(g, J) {
  const hx = J.head[0], hy = J.head[1], cy = hy + 0.1 * S;
  // Rounded enclosed great helm.
  blob(g, hx - 0.1 * S, cy, 4.25 * S, 2.95 * S, P.steel, { bias: 0.01, rim: true, rimAmt: 0.42 });
  // Crown ridge and the lit upper-left face.
  for (const [dx, dy, c] of [[-0.5, -2.7, P.steel[7]], [-0.4, -2.1, P.steel[6]], [-0.3, -1.5, P.steel[6]], [-0.2, -1.0, P.steel[5]]])
    g.set(Math.round(hx + dx * S), Math.round(cy + dy * S), c);
  // Narrow dark visor slit, with a tiny cold glint at the far corner.
  const vy = Math.round(cy - 0.45 * S);
  const vx0 = Math.round(hx - 1.9 * S), vx1 = Math.round(hx + 3.5 * S);
  for (let x = vx0; x <= vx1; x++) g.set(x, vy, P.ink);
  for (let x = Math.round(hx - 1.2 * S); x <= Math.round(hx + 2.8 * S); x++) if (x !== Math.round(hx + 2.2 * S)) g.set(x, vy - 1, P.steel[6]);
  for (let x = vx0 + 1; x <= vx1 - 1; x++) if (x !== Math.round(hx + 2.4 * S)) g.set(x, vy + 1, P.steel[2]);
  g.set(Math.round(hx + 2.3 * S), vy, P.rim);
  // Breathing holes and rivets on the lower face plate.
  const bx = Math.round(hx + 2.0 * S), by = Math.round(cy + 1.0 * S);
  for (let dx = 0; dx <= 2; dx += 2) for (let dy = 0; dy <= 1; dy++) g.set(bx + dx, by + dy, P.ink);
  g.set(Math.round(hx + 0.9 * S), Math.round(cy + 1.9 * S), P.ink);
  g.set(Math.round(hx + 1.5 * S), Math.round(cy + 1.9 * S), P.ink);
  g.set(Math.round(hx - 2.6 * S), Math.round(cy + 1.2 * S), P.steel[5]);
  g.set(Math.round(hx - 2.0 * S), Math.round(cy + 1.8 * S), P.steel[1]);
  g.set(Math.round(hx - 3.0 * S), Math.round(cy - 0.1 * S), P.steel[3]);
}

function drawPauldron(g, J) {
  const s = J.shoulderN;
  // Main cap, a second lame below and a small top plate edge.
  blob(g, s[0] - 0.3 * S, s[1] - 0.5 * S, 3.1 * S, 2.4 * S, P.steel, { bias: 0.04, rim: true, rimAmt: 0.38 });
  blob(g, s[0] - 0.1 * S, s[1] + 1.0 * S, 2.6 * S, 1.25 * S, P.steel, { bias: -0.04 });
  // Lame seam, rivets and sharp speculars.
  for (let x = Math.round(s[0] - 2.4 * S); x <= Math.round(s[0] + 1.4 * S); x++) g.set(x, Math.round(s[1] + 0.4 * S), P.steel[0]);
  g.set(Math.round(s[0] - 1.6 * S), Math.round(s[1] - 1.6 * S), P.steel[7]);
  g.set(Math.round(s[0] - 1.0 * S), Math.round(s[1] - 2.0 * S), P.steel[6]);
  g.set(Math.round(s[0] - 0.3 * S), Math.round(s[1] - 2.1 * S), P.steel[5]);
  g.set(Math.round(s[0] + 1.3 * S), Math.round(s[1] + 0.7 * S), P.steel[1]);
  g.set(Math.round(s[0] - 0.5 * S), Math.round(s[1] + 1.0 * S), P.steel[4]);
  g.set(Math.round(s[0] + 0.8 * S), Math.round(s[1] - 1.0 * S), P.steel[3]);
}

function drawFarPauldron(g, J) {
  const s = J.shoulderF;
  blob(g, s[0] + 0.2 * S, s[1] - 0.3 * S, 2.4 * S, 1.8 * S, P.steel, { bias: -0.14 });
  g.set(Math.round(s[0] + 1.0 * S), Math.round(s[1] - 0.9 * S), P.steel[4]);
  g.set(Math.round(s[0] + 0.3 * S), Math.round(s[1] - 1.3 * S), P.steel[3]);
}

function toSprite(g) {
  const xs = [], ys = [], color = [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let iy = 0; iy < g.h; iy++)
    for (let ix = 0; ix < g.w; ix++) {
      const c = g.c[iy * g.w + ix];
      if (!c) continue;
      const x = g.x0 + ix, y = g.y0 + iy;
      if (y >= 0) continue; // the floor is the canvas edge: never paint below it
      xs.push(x); ys.push(y); color.push(c);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  return { n: xs.length, xs: Int16Array.from(xs), ys: Int16Array.from(ys), color: Uint32Array.from(color), x0, y0, x1, y1 };
}

/**
 * Draw the knight for a pose at loop time t (seconds), returning the same pixel list the rig's posed() returns.
 * The character faces +x; createAct handles flipping. ctx is optional and supplies the effect meta/options.
 */
export function renderHero(pose, t = 0, ctx = {}) {
  const g = GRID, raw = skeleton(pose).joints, D = ctx.meta?.duration ?? 1, phase = (t / D) * TAU;
  const J = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, [v[0] * S, v[1] * S, v[2] * S]]));
  g.clear();
  drawSurcoatTail(g, J, phase);
  drawFarPauldron(g, J);
  drawArm(g, J.shoulderF, J.elbowF, J.handF, true);
  drawLeg(g, J.hipF, J.kneeF, J.ankleF, J.toeF, true);
  drawLeg(g, J.hipN, J.kneeN, J.ankleN, J.toeN, false);
  drawTorso(g, J);
  drawGorget(g, J);
  drawHelm(g, J);
  drawArm(g, J.shoulderN, J.elbowN, J.handN, false);
  drawPauldron(g, J);
  // Selective ink outline: a little lighter on the lit upper-left, deepest under the feet and on the far side.
  g.outline((x, y, nx, ny) => (ny < 0 && nx < 0 ? mix(P.ink, P.steel[1], 0.4) : P.ink));
  return toSprite(g);
}
