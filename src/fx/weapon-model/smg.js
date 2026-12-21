import { drawSmg, SMG_ANCHORS, SMG_METAL, SMG_FURNITURE } from "../_weapons/_smg.js";

export const meta = {
  name: "SMG",
  desc: "A compact submachine gun: boxy stamped receiver, short vented barrel shroud, straight magazine, wire stock, charging handle and polymer grip. Static model facing right.",
  tags: ["weapon", "gun", "smg", "submachine-gun", "prop", "sprite"],
  static: true,
  size: [60, 28],
  origin: [14, 16], // the grip
  bg: "dark",
  options: { metal: SMG_METAL, furniture: SMG_FURNITURE },
  anchors: SMG_ANCHORS,
};

export function draw(p, t, o) {
  drawSmg(p, o);
}
