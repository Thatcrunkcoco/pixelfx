// Shared by the air set — movement/jump, movement/rise, movement/fall, movement/land and movement/hard-land
// (files starting with _ are helpers, not effects). The jump takeoff ends in RISE_POSE, where movement/rise starts
// and ends; movement/land and movement/hard-land both start from FALL_POSE, where movement/fall starts and ends.
// land settles into STAND_POSE and hard-land into CROUCH_POSE, so the air set meets idle and the crouch pair.

import { STAND_POSE } from "./_poses.js";

/**
 * Airborne and rising: chest slightly forward and lifted, head up, arms thrown up beside the head, the near leg
 * tucked under with its toe pointed and the far boot reaching forward with its toe pointed. The feet are 2-7 px
 * above the floor line so the pose reads as off the ground, while the pivot stays the feet line the engine moves.
 */
export const RISE_POSE = {
  ...STAND_POSE,
  crouch: 0,
  lean: 2,
  hy: -1, // head carried up, looking where he is going
  fx: -8, fy: -34, // near hand thrown up beside the head
  bx: 8, by: -35, // far hand up on the other side
  ffx: -3, ffy: -11, toeF: 40, // near leg tucked under, toe pointed down
  fbx: 4, fby: -6, toeB: 40, // far boot reaching forward and down, toe pointed
};

/**
 * Airborne and falling: chest tipped a little forward, arms spread out for balance, near leg reaching down and
 * forward, far leg trailing behind, both toes relaxed down. The feet are 2-3 px above the floor line.
 */
export const FALL_POSE = {
  ...STAND_POSE,
  crouch: 1,
  lean: 3,
  hy: 0,
  fx: -10, fy: -24, // near arm out to the side for balance
  bx: 11, by: -26, // far arm out and a little higher
  ffx: 4, ffy: -6, toeF: 20, // near leg reaching down and forward
  fbx: -3, fby: -7, toeB: 25, // far leg trailing behind
};
