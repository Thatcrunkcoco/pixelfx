// Shared kit for the dual-wield cleaver character: the neutral stance pose, the compact 24 x 11 held cleaver
// (same palette and silhouette as weapon-model/dragon-cleaver), and the screen-space pixel rotation used to put
// one in each hand. The neutral stance is the hub future cleaver animations should start and end on.

import { fit, hex, skeleton, READY } from "../../core/index.js";

export const CLEAVER_BLADE = ["#6d758d", "#8b93af", "#b3b9d1", "#dae0ea"];
export const CLEAVER_HILT = ["#5b3138", "#71413b", "#bb7547", "#dba463", "#f4d29c"];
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
  ...cleaverHandTargets([-4, -12], [13, -12]), // near hand at the left hip, far hand extended right
  ffyaw: -0.9, fbyaw: 0.9,
};

/** Screen-space cleaver angles for the neutral stance: near blade slightly up, far slightly down. */
export const CLEAVER_ANGLES = { near: 0.05, far: -0.05 };

/** Whole-pixel hand positions in local space for a pose; the far hand is behind the body, the near hand in front. */
export function cleaverHands(pose = CLEAVER_STANCE) {
  const J = skeleton(pose).joints;
  return {
    near: [Math.round(J.handN[0]), Math.round(J.handN[1])],
    far: [Math.round(J.handF[0]), Math.round(J.handF[1])],
  };
}

export const CLEAVER_HANDS = cleaverHands();
