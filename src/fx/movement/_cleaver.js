// Shared kit for the dual-wield cleaver character: the neutral stance pose, the compact 24 x 11 held cleaver
// (same palette and silhouette as weapon-model/dragon-cleaver), and the screen-space pixel rotation used to put
// one in each hand. The neutral stance is the hub future cleaver animations should start and end on.

import { fit, hex, skeleton, READY } from "../../core/index.js";

export const CLEAVER_BLADE = ["#6d758d", "#8b93af", "#b3b9d1", "#dae0ea"];
export const CLEAVER_HILT = ["#5b3138", "#71413b", "#bb7547", "#dba463", "#f4d29c"];
export const CLEAVER_CHAIN = ["#222530", "#41485c", "#6c7590", "#aab2ca"];
const GLINT = hex("#ffffff");

// 64 x 29 Dragon cleaver compacted to a 24 x 11 held weapon: 0-3 blade dark to bright, a-e hilt dark to bright.
const ROWS = [
  ".......................3",
  "......................22",
  ".....................202",
  "......deccdd..3222222002",
  "dddeddcedbba22000000002.",
  "baaabbcdcb0000000000022.",
  "......db00000000000022..",
  ".....adbb111121010012...",
  ".....bcbb....1.0211.....",
  "......ab.......011......",
  "...............2........",
];
const GX = 4, GY = 5; // grip cell in the sprite
const CHARS = { 0: 0, 1: 1, 2: 2, 3: 3, a: 4, b: 5, c: 6, d: 7, e: 8, W: 9 };

/** The four blade and five hilt colors in the order the sprite map indexes them, plus the white glint. */
export function cleaverPalette(blade = CLEAVER_BLADE, hilt = CLEAVER_HILT) {
  const B = fit(blade, 4), H = fit(hilt, 5);
  return [B[0], B[1], B[2], B[3], H[0], H[1], H[2], H[3], H[4], GLINT];
}

/** The four chain colors, ink to highlight. */
export function cleaverChainPalette(chain = CLEAVER_CHAIN) {
  return fit(chain, 4);
}

const cache = new Map();
/** Pixel offsets of the cleaver rotated around its grip, whole-pixel nearest-neighbor like the hand sprites. */
function rotated(angle) {
  const key = Math.round(angle * 1e4);
  let list = cache.get(key);
  if (list) return list;
  const c = Math.cos(angle), s = Math.sin(angle), R = 24;
  list = [];
  for (let Y = -R; Y <= R; Y++)
    for (let X = -R; X <= R; X++) {
      const sx = c * X - s * Y + GX - 0.5, sy = s * X + c * Y + GY - 0.5;
      const col = Math.floor(sx), row = Math.floor(sy);
      if (col < 0 || col >= 24 || row < 0 || row >= 11) continue;
      const i = CHARS[ROWS[row][col]];
      if (i !== undefined) list.push([X, Y, i]);
    }
  cache.set(key, list);
  return list;
}

/** Draw one held cleaver at a local hand pixel, angle in screen radians (0 points right, positive tilts up). */
export function drawCleaver(p, x, y, angle, pal) {
  for (const [dx, dy, i] of rotated(angle)) p.px(x + dx, y + dy, pal[i]);
}

// ---- clean rotation and loop despike for animated cleavers
// The compact sprite is only 24 x 11, so nearest-neighbour rotation can leave single stray pixels and 1px notches
// in the silhouette as the blade turns. cleanRotated() rotates into a pixel map, drops isolated pixels and fills
// 1px notches (an empty cell with at least three filled 4-neighbours takes their majority tone), then returns the
// cleaned list. makeCleanSprite() builds a cached pixel function for any sprite sheet, so a smaller held asset can
// share the same pipeline.
function cleanRotated(rows, gx, gy, angle, cache) {
  const key = Math.round(angle * 1e4);
  let list = cache.get(key);
  if (list) return list;
  const c = Math.cos(angle), s = Math.sin(angle), W = rows[0].length, H = rows.length, R = Math.max(W, H) + 12;
  const map = new Map(), off = 256, stride = 512;
  for (let Y = -R; Y <= R; Y++)
    for (let X = -R; X <= R; X++) {
      const sx = c * X - s * Y + gx - 0.5, sy = s * X + c * Y + gy - 0.5;
      const col = Math.floor(sx), row = Math.floor(sy);
      if (col < 0 || col >= W || row < 0 || row >= H) continue;
      const i = CHARS[rows[row][col]];
      if (i !== undefined) map.set((Y + off) * stride + (X + off), i);
    }
  const at = (x, y) => (y + off) * stride + (x + off);
  for (const key of [...map.keys()]) {
    const X = (key % stride) - off, Y = Math.floor(key / stride) - off;
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (map.has(at(X + dx, Y + dy))) n++;
    if (n === 0) map.delete(key);
  }
  const xs = [...map.keys()].map((k) => (k % stride) - off), ys = [...map.keys()].map((k) => Math.floor(k / stride) - off);
  const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
  const fill = new Map();
  for (let Y = y0; Y <= y1; Y++)
    for (let X = x0; X <= x1; X++) {
      if (map.has(at(X, Y))) continue;
      const votes = new Map();
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const v = map.get(at(X + dx, Y + dy));
        if (v !== undefined) { n++; votes.set(v, (votes.get(v) ?? 0) + 1); }
      }
      if (n < 3) continue;
      let best = -1, bestN = -1;
      for (const [v, cnt] of votes) if (cnt > bestN || (cnt === bestN && v < best)) { best = v; bestN = cnt; }
      fill.set(at(X, Y), best);
    }
  for (const [k, v] of fill) map.set(k, v);
  list = [...map].map(([k, i]) => [(k % stride) - off, Math.floor(k / stride) - off, i]);
  cache.set(key, list);
  return list;
}

/** A cached (angle) -> cleaned [dx, dy, paletteIndex] pixel list function for any sprite sheet using CHARS. */
export function makeCleanSprite(rows, gx, gy) {
  const cache = new Map();
  return (angle) => cleanRotated(rows, gx, gy, angle, cache);
}

const cleanCleaver = makeCleanSprite(ROWS, GX, GY);

/** Clean pixel offsets of the held cleaver at `angle`, as [dx, dy, paletteIndex] around the grip. */
export function cleaverPixels(angle) {
  return cleanCleaver(angle);
}

/**
 * Three-frame cyclic despike of cleaver pixel layers for a loop. Each frame is an array of [x, y, paletteIndex];
 * a pixel that differs for one frame from two matching neighbours settles to the neighbours, the same rule the rig
 * body's `clean` uses, so 1-frame blade flicker disappears while real motion passes untouched.
 */
export function despikeCleaverFrames(frames) {
  const n = frames.length, off = 256, stride = 512, at = (x, y) => (y + off) * stride + (x + off);
  const maps = frames.map((px) => {
    const m = new Map();
    for (const [x, y, i] of px) m.set(at(x, y), i);
    return m;
  });
  return maps.map((cur, k) => {
    const prev = maps[(k + n - 1) % n], next = maps[(k + 1) % n], out = [];
    const keys = new Set([...cur.keys(), ...prev.keys(), ...next.keys()]);
    for (const key of keys) {
      const a = prev.get(key) ?? -1, b = cur.get(key) ?? -1, c = next.get(key) ?? -1, v = a === c ? a : b;
      if (v >= 0) out.push([(key % stride) - off, Math.floor(key / stride) - off, v]);
    }
    return out;
  });
}

/** Three-frame cyclic despike of a loop of values (e.g. whole-pixel hand anchors): a lone value between two equal neighbours settles. */
export function despikeLoop(values) {
  const n = values.length;
  return values.map((v, i) => {
    const prev = values[(i + n - 1) % n], next = values[(i + 1) % n];
    return prev === next ? prev : v;
  });
}

/** Local point where a chain meets the pommel: `back` px behind the grip along the blade's axis. */
export function cleaverPommel(hand, angle, back = 3.5) {
  return [hand[0] - Math.cos(angle) * back, hand[1] + Math.sin(angle) * back];
}

/**
 * Points of a slack chain hanging in a U from `anchor` (local px, y negative up): a narrow loop that bows `width`
 * px to the left, drops `drop` px, and swings its bottom `sway` px sideways (positive = right).
 */
export function slackChain(anchor, { drop = 7, width = 4, sway = 0 } = {}) {
  const [x, y] = anchor, w = width, d = drop;
  return [
    [x, y],
    [x - w * 0.24, y + d * 0.18],
    [x - w * 0.58, y + d * 0.42],
    [x - w * 0.84, y + d * 0.68],
    [x - w * 0.82 + sway * 0.3, y + d * 0.9],
    [x - w * 0.52 + sway * 0.7, y + d],
    [x - w * 0.2 + sway, y + d * 0.92],
    [x - w * 0.04 + sway * 0.8, y + d * 0.68],
    [x + sway * 0.3, y + d * 0.4],
    [x, y + d * 0.15],
    [x, y],
  ];
}

/** Whole pixels along a polyline, in order, with no repeated pixels at the joints. */
function chainPixels(points) {
  const out = [];
  const push = (x, y) => {
    const n = out.length;
    if (!n || out[n - 1][0] !== x || out[n - 1][1] !== y) out.push([x, y]);
  };
  for (let i = 0; i < points.length - 1; i++) {
    let x0 = Math.floor(points[i][0]), y0 = Math.floor(points[i][1]);
    const x1 = Math.floor(points[i + 1][0]), y1 = Math.floor(points[i + 1][1]);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      push(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  return out;
}

/**
 * Draw a chain along a polyline in local pixels: each link is a bright-to-mid highlight followed by two dark steel
 * pixels, so the chain stays continuous over a dark background while the links still read as separate at 1x and
 * over armor. `phase` shifts the link pattern along the chain.
 */
export function drawChain(p, points, pal, phase = 0) {
  const px = chainPixels(points), pat = [3, 2, 1, 1];
  for (let i = 0; i < px.length; i++) p.px(px[i][0], px[i][1], pal[pat[(((i + Math.round(phase)) % 4) + 4) % 4]]);
}

// The stance is authored at a 60 degree body yaw. Hand targets are given in screen terms (x, y, depth from the
// body's centre plane) and converted back to the pose's pre-yaw coordinates, so the pose reads clearly at 3/4.
const YAW = Math.PI / 3, C = Math.cos(YAW), S = Math.sin(YAW);
const poseHand = (sx, sy, depth) => [C * sx + S * depth, sy, -S * sx + C * depth];

/** Pose fields placing the two hands at screen positions [x, y], keeping the stance's near-front / far-back depth. */
export function cleaverHandTargets(near, far, nearDepth = 4.5, farDepth = -2.5) {
  const [nx, ny, nz] = poseHand(near[0], near[1], nearDepth);
  const [fx, fy, fz] = poseHand(far[0], far[1], farDepth);
  return { fx: +nx.toFixed(3), fy: ny, fz: +nz.toFixed(3), bx: +fx.toFixed(3), by: fy, bz: +fz.toFixed(3) };
}

export const CLEAVER_STANCE = {
  ...READY,
  yaw: YAW, look: 0, neck: 0, hy: 0,
  ffx: 0, fbx: 0, ffy: -4, fby: -4, fzz: 8, bzz: -8,
  crouch: 4, ffstretch: 1.15, fbstretch: 1.15, turn: 0.15, lean: 4, hipX: 0,
  ...cleaverHandTargets([-7, -15], [10, -15]), // both hands at the hips, elbows bent
  ffyaw: -0.9, fbyaw: 0.9,
};

/** Screen-space cleaver angles for the neutral V guard: near blade low across the body, far blade raised. */
export const CLEAVER_ANGLES = { near: -0.2, far: 0.74 };

/** How the two slack chains hang in the neutral stance: the near loop reads clearly, the far one tucks behind. */
export const CLEAVER_CHAIN_LOOPS = {
  near: { drop: 8.2, width: 5.4 },
  far: { drop: 4.8, width: 2.8 },
};

/** Whole-pixel hand positions in local space for a pose; the far hand is behind the body, the near hand in front. */
export function cleaverHands(pose = CLEAVER_STANCE) {
  const J = skeleton(pose).joints;
  return {
    near: [Math.round(J.handN[0]), Math.round(J.handN[1])],
    far: [Math.round(J.handF[0]), Math.round(J.handF[1])],
  };
}

export const CLEAVER_HANDS = cleaverHands();
