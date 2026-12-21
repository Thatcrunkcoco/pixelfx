// Compact SMG: a boxy steel receiver, short vented barrel shroud, straight magazine, wire stock and polymer grip.
// Local origin (0, 0) is the grip; the muzzle points right at (27, -4).

import { Grid } from "../critters/_lib.js";
import { box, ramps, INK, DEFAULT_STEEL, DEFAULT_POLYMER, DEFAULT_BRASS } from "./_gun.js";

export const SMG_ANCHORS = { grip: [0, 0], muzzle: [27, -4], eject: [7, -4] };
export { DEFAULT_STEEL as SMG_METAL, DEFAULT_POLYMER as SMG_FURNITURE, DEFAULT_BRASS as SMG_BRASS };

const G = new Grid(-14, -16, 60, 28);

export function drawSmg(p, o, { dx = 0, dy = 0, bolt = 0 } = {}) {
  const { M, F } = ramps(o);
  G.clear();

  // wire stock: two rods and a dark butt pad
  box(G, -12, -4, -5, -4, () => M[4]);
  box(G, -12, 1, -5, 1, () => M[2]);
  box(G, -13, -5, -12, 2, (x, y) => (y <= -4 ? M[5] : y >= 2 ? M[1] : M[3]));
  G.set(-9, -3, M[2]), G.set(-9, 0, M[2]);

  // receiver: boxy stamped steel with a top rail and lower lip
  box(G, -4, -8, 17, 1, (x, y) => {
    if (y === -8) return M[5];
    if (y === -7) return M[4];
    if (y <= 0) return M[3];
    return M[2];
  });
  box(G, -3, -9, 12, -9, (x) => (x % 3 === 0 ? M[5] : M[3]));
  // ejection port and controls
  box(G, 5, -5, 9, -2, (x, y) => (y === -5 ? M[0] : y === -4 ? M[1] : M[0]));
  G.set(4, -5, M[5]), G.set(10, -5, M[4]), G.set(10, -2, M[2]);
  G.set(-1, -4, M[6]), G.set(-1, -3, M[4]), G.set(13, -6, M[5]), G.set(14, -6, M[4]);
  // charging handle / bolt, shifted back with `bolt`
  const bx = -Math.round(bolt);
  box(G, 0 + bx, -5, 3 + bx, -4, (x, y) => (y === -5 ? M[5] : M[2]));
  G.set(3 + bx, -4, M[5]);

  // polymer grip and trigger guard
  for (let y = 1; y <= 8; y++) {
    const sh = Math.round((y - 1) * 0.3), x0 = -3 - sh, x1 = 2 - sh;
    for (let x = x0; x <= x1; x++) {
      let ci = x === x1 ? 2 : x === x0 ? 4 : y > 6 ? 2 : 3;
      if ((x - x0) % 3 === 1 && y % 2 === 1 && x > x0 && x < x1) ci = 2;
      G.set(x, y, F[ci]);
    }
  }
  box(G, 1, 3, 6, 3, () => M[2]);
  box(G, 7, 1, 7, 3, () => M[2]);
  G.set(3, 2, M[5]), G.set(3, 1, M[4]);

  // straight box magazine with ribs and a floor plate
  box(G, 5, 1, 10, 10, (x, y) => (x === 10 ? 1 : x === 5 ? 4 : y % 2 === 0 ? 3 : 2));
  box(G, 5, 10, 10, 10, () => M[1]);
  for (let y = 3; y <= 8; y += 2) G.set(7, y, M[4]), G.set(8, y, M[4]);

  // short vented barrel shroud, front sight and muzzle face
  box(G, 17, -6, 26, -2, (x, y) => {
    if (y === -6) return M[5];
    if (y === -2) return M[1];
    if (y === -5) return M[4];
    return (x === 20 || x === 23) && y > -5 && y < -2 ? M[1] : M[3];
  });
  G.set(21, -9, M[4]), G.set(21, -8, M[4]), G.set(21, -7, M[3]);
  G.set(27, -6, M[4]), G.set(27, -5, M[0]), G.set(27, -4, M[0]), G.set(27, -3, M[0]), G.set(27, -2, M[2]);
  // small under-barrel foregrip
  box(G, 18, 0, 21, 4, (x, y) => (x === 18 ? F[4] : x === 21 ? F[2] : y === 4 ? F[1] : F[3]));
  G.set(19, 5, M[2]), G.set(20, 5, M[2]);

  G.outline(INK);
  G.draw(p, 1, dx, dy);
}
