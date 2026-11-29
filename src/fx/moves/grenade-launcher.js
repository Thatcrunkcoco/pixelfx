import { chain, READY } from "../../core/index.js";
import * as muzzle from "../projectiles/muzzle-pistol.js";
import * as tracer from "../projectiles/arc-tracer.js";
import * as blast from "../spritefusion/sf-explosion.js";

// The bore, worked out from the fire pose: the hand is at (12, -20) with the barrel tipped 0.45 rad up and the
// tube tip 16 px out along it, so the bore lands at (26, -27) — where the flash centers and the tracer's head
// is born, so the round visibly leaves the tube rather than under it.
const FIRE = 0.8, FLY = 0.7, HIT = FIRE + FLY, TX = 265, MY = -26, MX = 17;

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

// The lob: y(t) = MY - v0*t + (g/2)*t^2 solved to land at the target's feet at t = FLY with the apex
// (TA = V0/G) ~58 px over the muzzle at 46% of the flight, and a ~48 degree launch: a real climb the eye can
// read, a short hang, then the plunge. The hero stands further left, leaving the right half to the blast.
const TA = 0.322, V0 = 361, G = 1122, LEFT = -28;

const REST_ = { ...READY, weapon: "gl", two: true, sa: -1, fx: 9, fy: -19, x: LEFT };
const SHOULDER = { ...REST_, crouch: 3, lean: 2, sa: -0.3, fx: 12, fy: -17, bx: 12, ffx: -7, fbx: 8 }; // barrel up with the shot
const THUMP = { ...SHOULDER, lean: -3, x: LEFT - 2, fy: -20, sa: -0.45, ffx: -8, fbx: 9 };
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
  // the flash sits a touch back of the bore so its bright core breaks out of the tube mouth, not beside it
  { fx: muzzle, t: FIRE, until: FIRE + 0.45, x: MX - 6, height: -MY },
  // the tracer flies its own arc now (homing-missile style): pinned at the muzzle and handed the same rise,
  // gravity and run the move's flight is solved from, its compound laid on the path in its own space. The trail
  // is as long as the whole flight, so the compound always reaches back to the bore and the round reads as one
  // burning streak launched from the tube.
  {
    fx: tracer, t: FIRE, until: HIT, trail: FLY, length: TX - MX - 12,
    x: MX, y: MY, speed: (TX - MX - 12) / FLY, rise: V0, gravity: G,
  },
  { fx: blast, t: HIT, x: TX },
]);
