// Shared by the slide trio — movement/slide-start, movement/slide-loop and movement/slide-end (files starting
// with _ are helpers, not effects). The three meet at SKID: slide-start ends in it, slide-loop starts and ends
// in it, and slide-end starts from it, so an engine can chain start -> loop (for as long as the slide lasts) ->
// end without a pixel jumping. slide-start opens on STAND_POSE and slide-end settles into CROUCH_POSE, so the
// slide also meets idle and the crouch pair.

import { STAND_POSE } from "./_poses.js";

/**
 * The comedic knee slide he holds through the slide: both knees down on the floor, shins flat behind him and the
 * boots trailing back (ffyaw / fbyaw turn each boot round to point behind the ankle), chest and head thrown back
 * low over the knees, both arms flung way up and back above the head. Both hands are placed at near-full arm
 * reach so the arms stay extended instead of folding the forearm behind the upper arm. The near knee is a little
 * ahead of the far one so both read, and the slide dust streams back from the knees and trailing shins.
 */
export const SKID = {
  ...STAND_POSE,
  crouch: 13, // hips 13 px down, sitting low on both knees
  lean: -18, // chest thrown well back, torso over 50 degrees off vertical
  turn: 0.75, // near profile so the leaned-back torso and trailing shins read
  hy: -2, // head tilted back
  fx: -18, fy: -26, // near arm flung up and back over the head
  bx: -6, by: -33, // far arm flung up and back above the head too
  ffx: -7, ffy: -3.8, // near shin flat along the floor behind the near knee
  fbx: -9, fby: -3.8, // far shin flat behind, a little further back
  ffyaw: Math.PI, fbyaw: Math.PI, // boots turned right round to trail behind the ankles
};
