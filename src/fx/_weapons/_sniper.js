// Bolt-action sniper rifle: a long free-floating barrel, muzzle brake, scope with a lens glint, bolt handle, cheek-rest
// stock and a folded bipod. Local origin (0, 0) is the grip; the muzzle points right at (71, -4).

import { Grid } from "../critters/_lib.js";
import { box, ramps, INK, DEFAULT_STEEL, DEFAULT_POLYMER, DEFAULT_BRASS } from "./_gun.js";

export const SNIPER_ANCHORS = { grip: [0, 0], muzzle: [71, -4], eject: [8, -4], sight: [12, -11] };
export { DEFAULT_STEEL as SNIPER_METAL, DEFAULT_POLYMER as SNIPER_FURNITURE, DEFAULT_BRASS as SNIPER_BRASS };

const G = new Grid(-18, -17, 96, 28);

export function drawSniper(p, o, { dx = 0, dy = 0, bolt = 0 } = {}) {
  const { M, F } = ramps(o);
  G.clear();

  // stock: long cheek-rest buttstock with a recoil pad
  box(G, -16, -5, -2, 2, (x, y) => {
    if (x <= -15) return y <= -4 ? M[5] : y >= 2 ? M[1] : M[3];
    if (y === -5) return F[5];
    if (y === -4) return F[4];
    if (y === 2) return F[1];
    return F[3];
  });
  // raised cheek rest
  box(G, -13, -6, -5, -5, (x, y) => (y === -6 ? F[5] : F[4]));
  G.set(-11, 0, F[2]), G.set(-10, 0, F[2]), G.set(-9, 0, F[2]); // sling slot
  // grip and trigger guard
  for (let y = 1; y <= 8; y++) {
    const sh = Math.round((y - 1) * 0.28), x0 = -1 - sh, x1 = 4 - sh;
    for (let x = x0; x <= x1; x++) {
      let ci = x === x1 ? 2 : x === x0 ? 4 : y > 6 ? 2 : 3;
      if ((x - x0) % 3 === 1 && y % 2 === 1 && x > x0 && x < x1) ci = 2;
      G.set(x, y, F[ci]);
    }
  }
  box(G, 3, 3, 8, 3, () => M[2]);
  box(G, 9, 1, 9, 3, () => M[2]);
  G.set(5, 2, M[5]), G.set(5, 1, M[4]);

  // receiver and floor plate
  box(G, -2, -7, 15, 1, (x, y) => {
    if (y === -7) return M[5];
    if (y === -6) return M[4];
    if (y <= 0) return M[3];
    return M[2];
  });
  box(G, 5, -5, 10, -2, (x, y) => (y === -5 ? M[0] : y === -4 ? M[1] : M[0]));
  G.set(4, -5, M[5]), G.set(11, -5, M[4]), G.set(11, -2, M[2]);
  G.set(0, -3, M[6]), G.set(13, -5, M[5]), G.set(14, -5, M[4]);
  // bolt handle, shifted back with `bolt`
  const bx = -Math.round(bolt);
  box(G, 7 + bx, -2, 10 + bx, 0, (x, y) => (y === -2 ? M[5] : y === 0 ? M[2] : M[3]));
  G.set(11 + bx, 0, M[6]), G.set(11 + bx, 1, M[5]);

  // scope: eyepiece, tube, objective bell, rings and a cool lens glint
  box(G, -2, -13, 24, -9, (x, y) => {
    if (y === -13) return M[5];
    if (y === -12) return M[4];
    if (y === -9) return M[1];
    return M[3];
  });
  box(G, -2, -14, 1, -8, (x, y) => (y <= -13 ? M[5] : y >= -9 ? M[1] : M[3]));
  box(G, 22, -14, 25, -8, (x, y) => (x === 25 ? (y === -12 || y === -11 ? M[7] : M[1]) : y <= -13 ? M[5] : y >= -9 ? M[1] : M[3]));
  G.set(25, -12, M[7]), G.set(24, -12, M[6]);
  box(G, 5, -9, 6, -7, () => M[2]), box(G, 17, -9, 18, -7, () => M[2]); // scope rings
  G.set(5, -9, M[4]), G.set(17, -9, M[4]);

  // fore-end / free-float handguard and long barrel
  box(G, 15, -6, 36, 0, (x, y) => {
    if (y === -6) return F[5];
    if (y === 0) return F[1];
    if (y === -5) return F[4];
    return F[3];
  });
  for (let x = 19; x <= 33; x += 5) for (let y = -4; y <= -2; y++) G.set(x, y, F[1]);
  box(G, 36, -6, 67, -3, (x, y) => {
    if (y === -6) return M[5];
    if (y === -5) return x % 9 === 0 ? M[3] : M[4];
    if (y === -4) return M[3];
    return M[1];
  });
  // muzzle brake with ports
  box(G, 68, -7, 70, -2, (x, y) => {
    if (y === -7) return M[5];
    if (y === -2) return M[1];
    return (x === 69 && y > -6 && y < -3) ? M[0] : M[3];
  });
  G.set(71, -7, M[4]), G.set(71, -6, M[0]), G.set(71, -5, M[0]), G.set(71, -4, M[0]), G.set(71, -3, M[2]);

  // folded bipod under the fore-end
  box(G, 44, 1, 58, 2, (x, y) => (x === 44 || x === 58 ? M[4] : y === 1 ? M[3] : M[2]));
  box(G, 44, 0, 46, 3, (x, y) => (y === 0 ? M[5] : M[2]));
  G.set(59, 1, M[4]), G.set(59, 2, M[2]);

  G.outline(INK);
  G.draw(p, 1, dx, dy);
}
