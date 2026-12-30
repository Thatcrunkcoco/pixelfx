// Character rig registry: effects default to the stock rig; a character asset can select its own rig with
// meta.rig. Each rig exports posed(pose), skeleton(pose), shortfall(pose) and STAND.
import * as stock from "./rig.js";
import * as tallKnight from "./rig-tall-knight.js";

export const rigs = { stock, "tall-knight": tallKnight };
export const rigFor = (meta) => rigs[meta?.rig] ?? stock;
