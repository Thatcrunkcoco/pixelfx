import { drawRifle, RIFLE_ANCHORS, RIFLE_METAL, RIFLE_FURNITURE } from "../_weapons/_rifle.js";

export const meta = {
  name: "Assault rifle",
  desc: "A carbine-length assault rifle: polymer stock and railed handguard, curved magazine, ejection port, gas block, front sight and flash hider. Static model facing right.",
  tags: ["weapon", "gun", "rifle", "assault-rifle", "carbine", "prop", "sprite"],
  static: true,
  size: [80, 28],
  origin: [18, 17], // the grip
  bg: "dark",
  options: { metal: RIFLE_METAL, furniture: RIFLE_FURNITURE },
  anchors: RIFLE_ANCHORS,
};

export function draw(p, t, o) {
  drawRifle(p, o);
}
