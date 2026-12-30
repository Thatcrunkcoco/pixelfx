// Character rig registry: effects default to the stock rig; a character asset can select its own rig with
// meta.rig. Each rig exports posed(pose), skeleton(pose), shortfall(pose) and STAND.
import * as stock from "./rig.js";
import * as tallKnight from "./rig-tall-knight.js";
import * as tallKnightTraced from "./rig-tall-knight-traced.js";

export const rigs = { stock, "tall-knight": tallKnight, "tall-knight-traced": tallKnightTraced };
export const rigFor = (meta) => rigs[meta?.rig] ?? stock;
