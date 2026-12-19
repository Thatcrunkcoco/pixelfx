// Shared by the air set — movement/jump, movement/rise, movement/fall, movement/land and movement/hard-land
// (files starting with _ are helpers, not effects). The jump takeoff ends in RISE_POSE, where movement/rise starts
// and ends; movement/land and movement/hard-land both start from FALL_POSE, where movement/fall starts and ends.
// land settles into STAND_POSE and hard-land into CROUCH_POSE, so the air set meets idle and the crouch pair.

import { STAND_POSE, TURN } from "./_poses.js";

const DEG = Math.PI / 180;

/**
 * Airborne and rising: chest lifted and turned a little, near knee driven high with the boot tucked under it, far
 * leg tucked under the body with its toe pointed down, arms split (near reaching forward/up, far out for balance).
 * The feet are 6-10 px above the floor line so the pose reads as off the ground, while the pivot stays the feet line
 * the engine moves.
 */
export const RISE_POSE = {
  ...STAND_POSE,
  crouch: 0,
  lean: 3,
  hipX: 0.5,
  hy: -1.5, // head carried up, looking where he is going
  turn: TURN + 6 * DEG, // chest opens a touch towards the leading knee
  sway: 0.35,
  fx: 6, fy: -32, // near hand reaching forward and up
  bx: 11, by: -27, // far hand out for balance
  ffx: 2, ffy: -14, toeF: 40, // near knee driven high, boot tucked under, toe pointed down
  fbx: 1, fby: -10, toeB: 45, // far leg tucked under the body, toe pointed down
};

/**
 * Airborne and falling: chest slightly forward, head looking down for the landing, both arms raised with bent
 * elbows and hands above the head, legs extended downward under the body with pointed toes. The feet are 2-3 px
 * above the floor line so the pose reads as off the ground.
 */
export const FALL_POSE = {
  ...STAND_POSE,
  crouch: -1.2,
  lean: 2,
  hy: 0.9, // head angled down, looking for the ground
  fx: 2, fy: -40, // near arm raised, bent elbow, hand above the head
  bx: 8, by: -42, // far arm raised, bent elbow, hand above the head
  ffx: -2, ffy: -6.5, toeF: 15, // near leg extended down under the body, toe pointed
  fbx: 3, fby: -7.5, toeB: 20, // far leg extended down under the body, toe pointed
};
