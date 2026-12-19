// Shared by the slide trio — movement/slide-start, movement/slide-loop and movement/slide-end (files starting
// with _ are helpers, not effects). The three meet at SKID: slide-start ends in it, slide-loop starts and ends
// in it, and slide-end starts from it, so an engine can chain start -> loop (for as long as the slide lasts) ->
// end without a pixel jumping. slide-start opens on STAND_POSE and slide-end settles into CROUCH_POSE, so the
// slide also meets idle and the crouch pair.

import { STAND_POSE } from "./_poses.js";

/**
 * The skid he holds through the slide: low on the trailing (far) boot folded under him, the near leg out
 * ahead with its toe up, chest turned towards us and tipped back a little, near hand up for balance and far
 * hand back. The trailing boot is at (-7, -4) on the floor; the slide dust streams back from it.
 */
export const SKID = {
  ...STAND_POSE,
  crouch: 14, // hips 14 px down: low, with the trailing knee folded to the floor
  lean: -4, // chest tipped back over the trailing boot, not hunched forward
  turn: 2.2, // chest turned towards the viewer so the low slide silhouette reads
  hy: 0,
  fx: 2, fy: -18, // near hand up by the chest, out of the way of the leading leg
  bx: -6, by: -10, // far hand back behind the hip for balance
  ffx: 16, ffy: -4, toeF: -25, // near leg extended forward, heel down, toe up: the leading boot skids on its heel
  fbx: -7, fby: -4, toeB: 35, // far boot tucked under the hips, rolled onto its toe: the trailing boot drags
};
