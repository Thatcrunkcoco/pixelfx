// Shared body poses for the movement set (files starting with _ are helpers, not effects). Every movement asset
// that starts or ends standing meets at STAND_POSE; every one that starts or ends crouched meets at CROUCH_POSE, so
// swapping between idle, walk, crouch, crouch-idle, crouch-walk and stand-up in place never jumps a pixel.

const DEG = Math.PI / 180;
// The chest's facing, pinned so the arms can move without swinging the torso round (the same value the rig infers
// for STAND and the walk pins for its stride).
export const TURN = 36 * DEG;

/** Standing easy: the rig's own STAND with its facing pinned, so every pose in the set interpolates cleanly. */
export const STAND_POSE = { lean: 0, crouch: 0, hipX: 0, hy: 0, yaw: 0, fx: -3, fy: -15, bx: 5, by: -15, ffx: -2, ffy: -4, fbx: 3, fby: -4, turn: TURN };

/**
 * The crouch he holds: hips sunk 9 px with the weight back a little, knees folded over feet planted where STAND puts
 * them, chest tipped 3 degrees over the toes, head level, hands forward to brace near the knees. The feet never move
 * from STAND's stance, so the transition can be played in place over an idle or a walk.
 */
export const CROUCH_POSE = { ...STAND_POSE, crouch: 9, lean: 3, hipX: -1, hy: 0, fx: 0, fy: -10, bx: 9, by: -12 };
