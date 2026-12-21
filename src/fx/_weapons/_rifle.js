// Assault rifle / carbine: a polymer-stocked rifle with a receiver, curved magazine, railed handguard, gas block,
// front sight and flash hider. Local origin (0, 0) is the grip; the muzzle points right at (51, -5).

import { Grid } from "../critters/_lib.js";
import { box, ramps, INK, DEFAULT_STEEL, DEFAULT_POLYMER, DEFAULT_BRASS } from "./_gun.js";

export const RIFLE_ANCHORS = { grip: [0, 0], muzzle: [51, -5], eject: [7, -4] };
export { DEFAULT_STEEL as RIFLE_METAL, DEFAULT_POLYMER as RIFLE_FURNITURE, DEFAULT_BRASS as RIFLE_BRASS };

const G = new Grid(-18, -17, 80, 28);

export function drawRifle(p, o, { dx = 0, dy = 0, bolt = 0 } = {}) {
  const { M, F } = ramps(o);
  G.clear();

  // stock: polymer/wood buttstock with cheek rest and butt pad
  box(G, -16, -5, -4, 2, (x, y) => {
    if (x <= -15) return y <= -4 ? M[4] : y >= 2 ? M[1] : M[2];
    if (y === -5) return F[5];
    if (y === 2) return F[1];
    if (y === -4) return F[4];
    return F[3];
  });
  G.set(-12, 0, F[2]), G.set(-11, 0, F[2]), G.set(-10, 0, F[2]); // sling slot
  // pistol grip
  for (let y = 1; y <= 8; y++) {
    const sh = Math.round((y - 1) * 0.3), x0 = -3 - sh, x1 = 2 - sh;
    for (let x = x0; x <= x1; x++) {
      let ci = x === x1 ? 2 : x === x0 ? 4 : y > 6 ? 2 : 3;
      if ((x - x0) % 3 === 1 && y % 2 === 1 && x > x0 && x < x1) ci = 2;
      G.set(x, y, F[ci]);
    }
  }
  // trigger guard and trigger
  box(G, 1, 3, 7, 3, () => M[2]);
  box(G, 8, 1, 8, 3, () => M[2]);
  G.set(3, 2, M[5]), G.set(3, 1, M[4]);

  // receiver: steel block with top rail, ejection port and controls
  box(G, -4, -7, 13, 1, (x, y) => {
    if (y === -7) return M[5];
    if (y === -6) return M[4];
    if (y <= 0) return M[3];
    return M[2];
  });
  box(G, -4, -8, 9, -8, (x) => (x % 3 === 0 ? M[5] : M[3])); // top rail
  box(G, 4, -5, 9, -2, (x, y) => (y === -5 ? M[0] : y === -4 ? M[1] : M[0]));
  G.set(3, -5, M[5]), G.set(10, -5, M[4]), G.set(10, -2, M[2]);
  G.set(-2, -3, M[6]), G.set(-2, -2, M[4]), G.set(11, -4, M[5]);
  // charging handle / bolt carrier, shifted back with `bolt`
  const bx = -Math.round(bolt);
  box(G, 0 + bx, -5, 3 + bx, -4, (x, y) => (y === -5 ? M[5] : M[2]));
  G.set(3 + bx, -4, M[5]);

  // curved magazine: steel box angled forward, ribs and base plate
  for (let y = 1; y <= 10; y++) {
    const sh = Math.round((y - 1) * 0.28), x0 = 5 + sh, x1 = 12 + sh;
    for (let x = x0; x <= x1; x++) {
      let ci = x === x1 ? 1 : x === x0 ? 4 : y % 2 === 0 ? 3 : 2;
      if (x === x0 + 1 && y < 4) ci = 4;
      G.set(x, y, M[ci]);
    }
  }
  box(G, 8, 10, 15, 10, () => M[1]);

  // handguard: polymer/wood sleeve with vents and a lower rail
  box(G, 13, -7, 31, 0, (x, y) => {
    if (y === -7) return F[5];
    if (y === 0) return F[1];
    if (y === -6) return F[4];
    if (y === -1) return F[2];
    return F[3];
  });
  for (let x = 16; x <= 28; x += 4) for (let y = -4; y <= -2; y++) G.set(x, y, F[1]);
  box(G, 13, 1, 28, 1, (x) => (x % 3 === 0 ? M[4] : M[2])); // lower rail

  // barrel, gas block, front sight and flash hider
  box(G, 31, -6, 46, -3, (x, y) => (y === -6 ? M[5] : y === -5 ? M[4] : y === -4 ? M[3] : M[1]));
  box(G, 41, -8, 43, -3, (x, y) => (y === -8 ? M[5] : y === -7 ? M[4] : M[2]));
  G.set(44, -10, M[4]), G.set(44, -9, M[4]), G.set(45, -9, M[3]);
  box(G, 47, -7, 50, -2, (x, y) => (y === -7 ? M[5] : y === -2 ? M[1] : (x + y) % 3 === 0 ? M[1] : M[3]));
  G.set(51, -7, M[4]), G.set(51, -6, M[0]), G.set(51, -5, M[0]), G.set(51, -4, M[0]), G.set(51, -3, M[2]);

  G.outline(INK);
  G.draw(p, 1, dx, dy);
}
