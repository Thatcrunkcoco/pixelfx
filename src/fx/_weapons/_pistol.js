// Service semi-auto pistol: a polymer-framed 9mm with a steel slide, exposed barrel tip, ejection port, sights and
// a checkered grip. Local origin (0, 0) is the grip; the muzzle points right at (20, -5).

import { Grid } from "../critters/_lib.js";
import { box, ramps, INK, DEFAULT_STEEL, DEFAULT_POLYMER, DEFAULT_BRASS } from "./_gun.js";

export const PISTOL_ANCHORS = { grip: [0, 0], muzzle: [20, -5], eject: [6, -6] };
export { DEFAULT_STEEL as PISTOL_METAL, DEFAULT_POLYMER as PISTOL_FURNITURE, DEFAULT_BRASS as PISTOL_BRASS };

const G = new Grid(-12, -15, 48, 24);

export function drawPistol(p, o, { dx = 0, dy = 0, slide = 0 } = {}) {
  const { M, F } = ramps(o);
  G.clear();

  // grip: slanted polymer/wood block, checkered on the side, metal base plate
  for (let y = 1; y <= 8; y++) {
    const sh = Math.round((y - 1) * 0.28), x0 = -6 - sh, x1 = 0 - sh;
    for (let x = x0; x <= x1; x++) {
      let ci = x === x1 ? 2 : x === x0 ? 4 : y > 6 ? 2 : 3;
      if ((x - x0) % 3 === 1 && (y % 2 === 1) && x > x0 && x < x1) ci = 2;
      if (x === x0 + 1 && y < 4) ci = 4;
      G.set(x, y, F[ci]);
    }
  }
  box(G, -8, 8, -2, 8, () => M[2]);

  // frame, trigger guard and trigger
  box(G, -5, -3, 13, 1, (x, y) => (y === -3 ? M[4] : y <= 0 ? M[3] : M[2]));
  box(G, 1, 4, 7, 4, () => M[2]);
  box(G, 8, 1, 8, 4, () => M[2]);
  G.set(3, 2, M[5]), G.set(3, 3, M[4]);

  // barrel: exposed at the front, with a recessed dark muzzle face
  box(G, 11, -7, 19, -4, (x, y) => (y === -7 ? M[5] : y === -6 ? M[4] : y === -5 ? M[3] : M[1]));
  G.set(20, -7, M[5]), G.set(20, -6, M[0]), G.set(20, -5, M[0]), G.set(20, -4, M[2]);

  // slide: recoils back with `slide`, carrying the serrations, ejection port and sights
  const sx = -Math.round(slide);
  box(G, -6 + sx, -9, 16 + sx, -4, (x, y) => {
    if (y === -9) return M[5];
    if (y === -8) return x > 10 + sx ? M[5] : M[4];
    if (y <= -5) return M[3];
    return M[1];
  });
  // rear serrations
  for (let x = -5 + sx; x <= -1 + sx; x++) if (((x - sx) & 1) === 0) for (let y = -8; y <= -5; y++) G.set(x, y, M[2]);
  // ejection port and extractor line
  box(G, 4 + sx, -7, 8 + sx, -5, (x, y) => (y === -7 ? M[0] : y === -6 ? M[1] : M[0]));
  G.set(3 + sx, -7, M[5]), G.set(9 + sx, -7, M[4]), G.set(9 + sx, -5, M[2]);
  // sights
  G.set(-5 + sx, -10, M[4]), G.set(-4 + sx, -10, M[4]), G.set(14 + sx, -10, M[4]), G.set(15 + sx, -10, M[4]);
  // a small slide-stop lever and takedown pin
  G.set(1, -2, M[4]), G.set(2, -2, M[4]), G.set(11, -2, M[5]);

  G.outline(INK);
  G.draw(p, 1, dx, dy);
}
