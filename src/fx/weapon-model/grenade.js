import { fit, hex } from "../../core/index.js";
import { Grid } from "../critters/_lib.js";

export const meta = {
  name: "Grenade",
  desc: "A pineapple hand grenade: grooved olive body lit from the top left, steel cap, pull ring and safety lever. A static weapon model facing upright, with center and pin anchors.",
  tags: ["weapon", "grenade", "explosive", "prop", "sprite"],
  static: true,
  size: [24, 24],
  origin: [12, 13], // the body centre
  bg: "dark",
  options: {
    body: ["#141a10", "#2c3a1e", "#4a5c30", "#6e8446", "#9ab06a"],
    metal: ["#2a2c36", "#5e6270", "#9a9eac", "#d0d4de"],
  },
  anchors: { center: [0, 0], pin: [-3, -8] },
};

const INK = hex("#0e100e");
const G = new Grid(-12, -13, 24, 24);

export function draw(p, t, o) {
  const B = fit(o.body, 5), M = fit(o.metal, 4);
  G.clear();

  // body: a knobbly oval, grooves cut horizontally and vertically, light from the top left
  G.shade(-6, -7, 6, 8, (px, py) => {
    const x = Math.floor(px), y = Math.floor(py), dx = x + 0.5, dy = y + 0.5 - 0.8;
    const e = (dx / 5.1) ** 2 + (dy / 6.4) ** 2;
    if (e > 1) return 0;
    const lit = -(dx * 0.6 + dy * 0.8) / 6;
    const gv = Math.abs(((dy + 30) % 3.1) - 1.55) < 0.45, gu = Math.abs(((dx + 30) % 3.4) - 1.7) < 0.45;
    const i = Math.max(0, Math.min(4, Math.round(2 + lit * 1.7 - (gv || gu ? 1 : 0) + (e < 0.3 && lit > 0.3 ? 1 : 0))));
    return B[i];
  });

  // steel cap and neck, with a lit left side and a dark top lip
  for (let y = -9; y <= -5; y++) {
    for (let x = -2; x <= 2; x++) {
      if (y === -9 && (x < -1 || x > 1)) continue;
      let ci = y === -9 ? 0 : x === -2 ? 0 : x === -1 ? 3 : x === 0 ? 2 : x === 1 ? 2 : 1;
      if (y === -6 && x <= 0) ci = Math.min(3, ci + 1);
      G.set(x, y, M[ci]);
    }
  }
  // pull ring, hanging from the cap on the left
  for (let y = -11; y <= -7; y++)
    for (let x = -7; x <= -2; x++) {
      const d = Math.hypot(x + 0.5 + 4.2, y + 0.5 + 9);
      if (d > 0.85 && d < 2.0) G.set(x, y, d > 1.7 ? M[1] : x < -4 ? M[3] : M[2]);
    }
  // safety lever bent down the right side of the body
  for (let y = -8; y <= 1; y++) {
    const x = y <= -4 ? 3 : 4;
    G.set(x, y, y <= -6 ? M[2] : y >= 0 ? M[0] : M[1]);
    if (y <= -5 && y >= -7) G.set(x - 1, y, M[2]);
  }

  G.outline(INK);
  G.draw(p, 1, 0, 0);
}
