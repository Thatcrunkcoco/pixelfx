// Shared pixel drawing for the standalone pump shotgun: a walnut stock and ribbed fore-end on a blued receiver,
// barrel and magazine tube, with a brass bead sight. Local origin (0, 0) is the grip; the muzzle points right at
// (38, -6). The firing animation slides the pump fore-end back along the magazine tube and kicks the whole model.

import { fit, hex } from "../../core/index.js";
import { Grid } from "../critters/_lib.js";

export const DEFAULT_WOOD = ["#1c0f08", "#2e190d", "#462413", "#5f331a", "#7c4824", "#9c6435", "#c08a50"];
export const DEFAULT_METAL = ["#07090d", "#10141c", "#1b2230", "#2a3445", "#3d4a5e", "#56657c", "#7a8ba2", "#b3c2d4"];
export const SHOTGUN_ANCHORS = { grip: [0, 0], muzzle: [38, -6] };

const INK = hex("#07090d"), BRASS = hex("#e8c46a"), BRASS_HI = hex("#fff1b0");
const G = new Grid(-22, -15, 64, 24);

function box(x0, y0, x1, y1, fn) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = fn(x, y);
    if (c) G.set(x, y, c);
  }
}

export function drawShotgun(p, o, { dx = 0, dy = 0, pump = 0 } = {}) {
  const W = fit(o.wood ?? DEFAULT_WOOD, 7), M = fit(o.metal ?? DEFAULT_METAL, 8);
  G.clear();

  // stock: comb slopes from the receiver down to the butt, the belly drops below it; the recoil pad sits at the back
  for (let x = -19; x <= -5; x++) {
    const k = Math.max(0, (-8 - x) / 11), top = -5 + Math.round(k * 2), bot = Math.round(k * 4), h = Math.max(1, bot - top);
    for (let y = top; y <= bot; y++) {
      const u = (y - top) / h;
      let ci = u < 0.12 ? 5 : u < 0.34 ? 4 : u < 0.64 ? 3 : u < 0.86 ? 2 : 1;
      if (x < -8 && (x + 20) % 6 === 0 && y > top + 1 && y < bot - 1) ci = Math.max(1, ci - 1); // grain
      G.set(x, y, W[ci]);
    }
  }
  // butt plate: dark rubber with a lit edge and a checkered face
  for (let y = -3; y <= 4; y++) {
    G.set(-20, y, y <= -2 ? M[5] : y >= 3 ? M[1] : (y & 1) ? M[2] : M[4]);
    G.set(-19, y, y <= -2 ? M[4] : y >= 3 ? M[1] : M[3]);
  }
  // grip checkering at the wrist
  for (const [x, y] of [[-7, -3], [-6, -2], [-7, -1], [-5, -3], [-6, 0], [-5, -1]]) G.set(x, y, W[2]);
  for (const [x, y] of [[-7, -2], [-6, -1], [-5, -2]]) G.set(x, y, W[4]);

  // receiver: blued block, bright top edge, dark lower tang, ejection port on the near side, pins and trigger guard
  box(-4, -6, 9, 1, (x, y) => {
    if (y === -6) return x >= -2 && x <= 4 ? M[6] : M[5];
    if (y === -5) return M[4];
    if (y <= -1) return M[3];
    if (y === 0) return M[2];
    return M[1];
  });
  // ejection port: dark recess with a bright upper lip and a shadowed lower lip
  box(1, -4, 6, -2, (x, y) => (y === -4 ? M[0] : y === -3 ? M[1] : M[0]));
  G.set(0, -4, M[5]), G.set(0, -2, M[4]), G.set(7, -4, M[4]), G.set(7, -2, M[2]);
  // loading port and lower tang
  box(-1, 0, 3, 0, () => M[0]);
  box(-1, 1, 3, 1, () => M[4]);
  // pins and a small stamped seam
  G.set(-2, -4, M[6]), G.set(-2, -3, M[4]), G.set(7, -5, M[5]), G.set(8, -3, M[4]);
  // trigger guard and trigger
  G.line(-2, 2, 4, 2, M[2]), G.set(-2, 1, M[2]), G.set(4, 1, M[2]);
  G.set(0, 1, M[5]), G.set(0, 2, M[4]);

  // barrel: long steel tube with a lit top flat and dark underside, ending in a recessed muzzle face
  box(9, -7, 37, -4, (x, y) => {
    if (y === -7) return x >= 35 ? M[5] : M[6];
    if (y === -6) return x >= 30 ? M[5] : M[5];
    if (y === -5) return M[3];
    return M[1];
  });
  G.set(38, -7, M[5]), G.set(38, -6, M[0]), G.set(38, -5, M[0]), G.set(38, -4, M[2]);
  // a small wear glint partway down the barrel
  G.set(26, -6, M[6]), G.set(27, -6, M[6]);

  // magazine tube under the barrel, capped in front; a clamp ties it to the barrel
  box(9, -3, 32, -1, (x, y) => (y === -3 ? M[4] : y === -2 ? M[2] : M[1]));
  box(33, -3, 35, -1, (x, y) => (y === -3 ? M[5] : y === -2 ? (x === 33 ? M[4] : M[3]) : M[1]));
  G.set(35, -2, M[4]);
  box(29, -4, 30, -1, (x, y) => (y === -4 ? (x === 29 ? M[5] : M[4]) : y === -3 ? M[3] : M[2]));

  // pump fore-end: ribbed walnut sleeve around the magazine tube, sliding back with `pump`
  const px = Math.round(-5 * pump), x0 = 14 + px, x1 = 25 + px;
  for (let y = -2; y <= 2; y++)
    for (let x = x0; x <= x1; x++) {
      if ((x === x0 || x === x1) && (y === -2 || y === 2)) continue;
      const rib = (x - x0) % 3 === 1;
      let ci = y === -2 ? 5 : y === 2 ? 1 : y === -1 ? 4 : 3;
      if (rib && y > -2 && y < 2) ci = 2;
      if (x === x0 || x === x1) ci = Math.min(ci, 3);
      G.set(x, y, W[ci]);
    }
  // a lighter top glint on the pump and a dark groove along its lower edge
  for (let x = x0 + 2; x <= x1 - 2; x++) if ((x - x0) % 3 !== 1) G.set(x, -2, W[5]);

  // bead sight
  G.set(36, -8, BRASS), G.set(37, -8, BRASS_HI);

  G.outline(INK);
  G.draw(p, 1, dx, dy);
}
