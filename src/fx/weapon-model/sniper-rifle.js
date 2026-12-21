import { drawSniper, SNIPER_ANCHORS, SNIPER_METAL, SNIPER_FURNITURE } from "../_weapons/_sniper.js";

export const meta = {
  name: "Sniper rifle",
  desc: "A bolt-action sniper rifle: long free-floating barrel with muzzle brake, scope with lens glint, bolt handle, cheek-rest stock and folded bipod. Static model facing right.",
  tags: ["weapon", "gun", "sniper", "rifle", "scope", "prop", "sprite"],
  static: true,
  size: [96, 28],
  origin: [18, 17], // the grip
  bg: "dark",
  options: { metal: SNIPER_METAL, furniture: SNIPER_FURNITURE },
  anchors: SNIPER_ANCHORS,
};

export function draw(p, t, o) {
  drawSniper(p, o);
}
