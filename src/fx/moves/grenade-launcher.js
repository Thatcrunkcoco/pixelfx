import { chain, READY } from "../../core/index.js";
import * as muzzle from "../projectiles/muzzle-pistol.js";
import * as tracer from "../projectiles/arc-tracer.js";
import * as blast from "../spritefusion/sf-explosion.js";

// The shot is aimed by the pose, not by numbers beside it. The near hand holds the launcher at `sa` radians
// (negative tips the barrel up, 0 points forward), so the bore direction and the round's launch are the same
// angle: change the pose and the round still leaves along the tube.
const SA = -0.45;                     // the fire pose's barrel angle: up and a little forward
const ANGLE = -SA;                    // elevation above horizontal, radians
const HAND = [12, -20];               // the near hand at the fire key (THUMP fx, fy)
// How far out along the bore the round is born. The gl's geometry runs to local i=16, but its barrel is a thin
// dark line in the background and reads as ending around i=6, so the round is born there: on the gun the eye
// sees, rather than at a mouth 10 px further out that the art does not visibly reach. The launch angle is the
// bore's either way, so only the birth point moves.
const MOUTH = 6;
const BORE_X = HAND[0] + Math.cos(ANGLE) * MOUTH;
const BORE_Y = HAND[1] - Math.sin(ANGLE) * MOUTH;

const FIRE = 0.8, TX = 265, G = 1122, ANG_TAN = Math.tan(ANGLE);
// A cue lands on the frame whose time is FIRE, but chain.update tests `t < cue.t` against an accumulated t
// (0.7999999999999999 at that frame), so a cue exactly on FIRE waits one more frame and the fire frame draws a
// bare gun. Sit the cues a hair inside the frame they belong to.
const AT = FIRE - 1e-6;
// The flight is solved, not tuned. arc-tracer takes `speed` as its horizontal rate and `rise` as its first
// vertical rate (its y counts downwards), and draws the round along atan2(-rise, speed), so setting
// rise = speed*tan(angle) points the round exactly along the bore. The flight time then follows from landing
// at the target's feet: what it gains along the bore (TAN*SPAN) must be given back by gravity (-BORE_Y is the
// drop still owed), which is
//   (g/2)t^2 = TAN*SPAN - BORE_Y
// and the span fixes the horizontal speed. Change the pose and the round leaves along the tube, still lands.
const SPAN = TX - BORE_X;
const FLY = Math.sqrt((2 * (ANG_TAN * SPAN - BORE_Y)) / G);
const SPEED = SPAN / FLY;
const RISE = SPEED * ANG_TAN;
const HIT = FIRE + FLY;
export const meta = {
  name: "Grenade launcher",
  desc: "He sets his feet wide, tips the stubby launcher up and thumps a burning round out: its trail burns along the arc, then it drops into Sprite Fusion's explosion far across the range.",
  tags: ["move", "gun", "launcher", "grenade", "projectile", "explosion", "one-shot"],
  size: [480, 244],
  origin: [178, 198],
  duration: HIT + 3.4,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: { seed: 1 },
};

// The lob is solved from the barrel, not tuned beside it: it leaves the tube at ANGLE, climbs for a beat and
// drops into the target's feet. The hero stands further left, leaving the right half to the blast.
const LEFT = -28;

const REST_ = { ...READY, weapon: "gl", two: true, sa: -1, fx: 9, fy: -19, x: LEFT };
const SHOULDER = { ...REST_, crouch: 3, lean: 2, sa: -0.3, fx: 12, fy: -17, bx: 12, ffx: -7, fbx: 8 }; // barrel up with the shot
const THUMP = { ...SHOULDER, lean: -3, x: LEFT - 2, fy: HAND[1], sa: SA, ffx: -8, fbx: 9 };
export const act = {
  poses: [
    [-0.5, REST_],
    [-0.22, SHOULDER],
    [FIRE - 0.001, { ...SHOULDER, crouch: 4 }],
    [FIRE, THUMP, "snap"],
    [FIRE + 0.5, { ...SHOULDER, sa: -0.2 }],
    [HIT + 0.25, { ...SHOULDER, sa: -0.1 }],
    [HIT + 0.9, { ...SHOULDER, crouch: 2 }],
    [HIT + 1.6, REST_, "snap"],
    [HIT + 3.4, REST_],
  ],
  hits: [
    { t: FIRE, stop: 0.05, shake: 0.18, amp: 2, target: false },
    { t: HIT, stop: 0.22, shake: 0.5, amp: 4 },
    { t: HIT + 2.5, flash: 0 },
  ],
  dust: [{ t: FIRE, x: -14, n: 9, dir: -1 }],
};

export const create = chain([
  // the flash sits a touch back of the bore so its bright core breaks out of the tube mouth, not beside it.
  // `height` is measured UP from the cue's y, not in effect space, so BORE_Y's sign has to flip back.
  { fx: muzzle, t: AT, until: FIRE + 0.45, x: BORE_X - 6, height: -BORE_Y },
  // the tracer flies its own arc (homing-missile style): born at the tube mouth and handed the speed, rise and
  // gravity the move's flight is solved from, its compound laid on the path in its own space. The trail is as
  // long as the whole flight, so the compound always reaches back to the bore and the round reads as one
  // burning streak launched from the tube.
  {
    fx: tracer, t: AT, until: HIT, trail: FLY, length: TX - BORE_X,
    x: BORE_X, y: BORE_Y, speed: SPEED, rise: RISE, gravity: G,
  },
  { fx: blast, t: HIT, x: TX },
]);
