import { drawPistol, PISTOL_ANCHORS, PISTOL_METAL, PISTOL_FURNITURE } from "../_weapons/_pistol.js";

export const meta = {
  name: "Pistol",
  desc: "A polymer-framed semi-auto pistol: steel slide with serrations and ejection port, exposed barrel tip, iron sights and a checkered grip. Static model facing right.",
  tags: ["weapon", "gun", "pistol", "handgun", "prop", "sprite"],
  static: true,
  size: [48, 24],
  origin: [12, 15], // the grip
  bg: "dark",
  options: { metal: PISTOL_METAL, furniture: PISTOL_FURNITURE },
  anchors: PISTOL_ANCHORS,
};

export function draw(p, t, o) {
  drawPistol(p, o);
}
