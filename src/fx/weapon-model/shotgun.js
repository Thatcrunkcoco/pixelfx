import { drawShotgun, DEFAULT_WOOD, DEFAULT_METAL, SHOTGUN_ANCHORS } from "../_weapons/_shotgun.js";

export const meta = {
  name: "Shotgun",
  desc: "A pump-action 12-gauge: walnut stock and ribbed fore-end, blued barrel and receiver, brass bead sight. A static weapon model facing right with grip and muzzle anchors.",
  tags: ["weapon", "gun", "shotgun", "pump", "prop", "sprite"],
  static: true,
  size: [64, 24],
  origin: [22, 15], // the grip, where a hand or mount attaches
  bg: "dark",
  options: { wood: DEFAULT_WOOD, metal: DEFAULT_METAL },
  anchors: SHOTGUN_ANCHORS,
};

export function draw(p, t, o) {
  drawShotgun(p, o);
}
