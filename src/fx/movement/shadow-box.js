import { STAND_POSE } from "./_poses.js";
import { perFramePoses } from "./_anim.js";
import { punchSmear } from "./_smear.js";

// Shadow boxing: the combat-ready idle loop, on the same 80x56 canvas and pivot as movement/idle. He starts in
// STAND_POSE, brings his guard up, bounces on the spot, throws a left jab and a right cross, bob-and-weaves left ->
// low -> right (the right weave is a stance switch: right foot steps forward, left back, torso turned out toward the
// screen), throws a flat right hook and a high left uppercut, fires a quick left-right flurry, then settles and lowers
// back to STAND_POSE. Every punch carries a white smear streak. One 4.8 s loop, 288 frames at 60 fps, on the same
// pivot as movement/walk; frame 0 and the loop end are exact STAND_POSE.

const FPS = 60;
const FRAMES = 288;
const D = FRAMES / FPS;
const DEG = Math.PI / 180;
const TURN = STAND_POSE.turn;

export const meta = {
  name: "Shadow box",
  desc: "Combat-ready idle: tight guard, bounce, left jab, right cross, bob-and-weave, flat right hook, high left uppercut, quick flurry, then settle to stand. White smears trail punches.",
  tags: ["movement", "idle", "shadow-box", "boxing", "combat", "punch", "character", "cycle", "loop", "directional"],
  size: [80, 56],
  origin: [40, 56], // the feet, same pivot as movement/walk and movement/idle
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  actor: 2,
};

// ---- poses
// Every pose is spread from the tight guard, and the full pose set is normalized before it is keyed (see below), so
// fields like sway, yaw, roll and neck ease between keys instead of snapping on the first frame after a key.
const GUARD = { ...STAND_POSE, crouch: 3.5, lean: 2.5, hipX: -0.8, hy: 0.5, ffx: -6, fbx: 5, fx: 0.5, fy: -26.5, bx: 6.5, by: -26 };
const BOUNCE_DOWN = { ...GUARD, crouch: 4.6, lean: 3.3, hipX: -0.8, hy: 0.62, fx: 0.5, fy: -25.3, bx: 6.5, by: -24.8 };
const BOUNCE_UP = { ...GUARD, crouch: 2.2, lean: 2.2, hipX: -0.4, hy: 0.35, fx: 0.5, fy: -27.4, bx: 6.5, by: -27 };
const JAB_HIT = { ...GUARD, crouch: 2.2, lean: 6, hipX: 2.8, hy: 0.35, ffx: -4, fbx: 7, toeF: 30, turn: 8 * DEG, roll: 0.1, fx: 10.5, fy: -27.5, bx: 24.5, by: -26.5 };
const CROSS_WIND = { ...GUARD, crouch: 3.6, lean: 2.2, hipX: -1.4, hy: 0.5, turn: TURN + 8 * DEG, roll: -0.1, fx: -4, fy: -24.5, bx: 6.5, by: -26 };
const CROSS_HIT = { ...GUARD, crouch: 2.5, lean: 6.5, hipX: 2.8, hy: 0.35, ffx: -4, fbx: 7, toeF: 30, turn: -8 * DEG, roll: 0.12, fx: 24.5, fy: -26.5, bx: 11.5, by: -27 };
const RECOVER = { ...GUARD, crouch: 3.4, lean: 2.7, hipX: 0, hy: 0.5, fx: 0.5, fy: -26.5, bx: 6.5, by: -26 };
const WEAVE_LEFT = { ...GUARD, crouch: 6, lean: 3.5, hipX: -2.2, sway: -5.5, turn: TURN + 10 * DEG, hipTurn: TURN - 8 * DEG, roll: -0.22, hy: 0.65, hx: -0.35, neck: 0.2, ffx: -6, fbx: 5, toeB: 18, fx: -2.5, fy: -24, bx: 2.5, by: -24 };
const WEAVE_LOW = { ...GUARD, crouch: 9.5, lean: 7, hipX: 0.5, sway: 0.5, turn: TURN - 4 * DEG, hipTurn: TURN + 4 * DEG, roll: 0.08, hy: 0.55, neck: 0.8, fx: 8.5, fy: -21, bx: 13, by: -21 };
const WEAVE_RIGHT = { ...GUARD, crouch: 4.5, lean: -7, hipX: 1, sway: -2, turn: -55 * DEG, hipTurn: TURN + 6 * DEG, roll: 0.6, hy: 0.4, hx: 0, neck: 0, yaw: 25 * DEG, ffx: 5, fbx: -4, fx: -2.9, fy: -25.1, bx: 1.1, by: -25.1 };
const WEAVE_RISE = { ...GUARD, crouch: 3.6, lean: -1.5, hipX: 0.5, sway: -0.5, turn: 0, yaw: 10 * DEG, hipTurn: TURN + 2 * DEG, roll: 0.3, hy: 0.45, hx: 0.05, neck: 0, ffx: -1, fbx: 1, fx: 1.1, fy: -26.6, bx: 5.1, by: -26.6 };
const GUARD_RISE = { ...GUARD, crouch: 2.8, lean: 2.6, sway: 0.5, hipX: 0, hy: 0.45, fx: 1, fy: -27, bx: 7, by: -26.5 };
const HOOK_WIND = { ...GUARD, crouch: 3.5, lean: 2, hipX: -1.2, hy: 0.5, turn: TURN + 10 * DEG, roll: -0.28, fx: -3, fy: -24.5, bx: 6.5, by: -26 };
const HOOK_SWING = { ...GUARD, crouch: 3.2, lean: 3, hipX: 0.3, sway: 0.2, turn: 0, hipTurn: 8 * DEG, roll: -0.2, hy: 0.45, hx: 0.1, neck: 0.05, ffx: -5, fbx: 6, toeF: 10, fx: 14, fy: -24.5, fz: -6, bx: 7.5, by: -26.5 };
const HOOK_HIT = { ...GUARD, crouch: 3.5, lean: 3.5, hipX: 1.2, hy: 0.4, ffx: -5, fbx: 6, toeF: 22, turn: -70 * DEG, hipTurn: -45 * DEG, roll: -0.6, fx: 18, fy: -24, fz: -10, bx: 8, by: -26.5 };
const UPPER_DIP = { ...GUARD, crouch: 8.5, lean: 6, hipX: 0, hy: 0.85, turn: TURN, roll: -0.1, fx: 8, fy: -22, bx: 7.5, by: -14 };
const UPPER_DRIVE = { ...GUARD, crouch: 6, lean: 7, hipX: 0.9, hy: -2.0, ffx: -7, fbx: 6.5, toeF: 7.5, turn: 30.5 * DEG, roll: 0.2, sway: -7, yaw: -2.5 * DEG, neck: 2.5, hx: -0.5, fx: 6.5, fy: -22.5, bx: 11, by: -30 };
const UPPER_HIT = { ...GUARD, crouch: 2.5, lean: 8, hipX: 1.8, hy: -2.6, ffx: -8, fbx: 8, toeF: 15, turn: 25 * DEG, roll: 0.4, sway: -14, yaw: -5 * DEG, neck: 3, hx: -0.8, fx: 5, fy: -23, bx: 8, by: -37 };
const UPPER_FOLLOW = { ...GUARD, crouch: 3, lean: 8, hipX: 1.8, hy: -2.4, ffx: -8, fbx: 8, toeF: 15, turn: 25 * DEG, roll: 0.4, sway: -14, yaw: -10 * DEG, neck: 3, hx: -0.8, fx: 5, fy: -23, bx: 7.5, by: -39 };
const FLURRY_JAB = { ...GUARD, crouch: 2.2, lean: 6, hipX: 2.6, hy: 0.35, ffx: -4, fbx: 7, toeF: 28, turn: 8 * DEG, roll: 0.1, fx: 10, fy: -27.5, bx: 23.5, by: -26.5 };
const FLURRY_CROSS_WIND = { ...GUARD, crouch: 3.4, lean: 2.3, hipX: -1.2, hy: 0.5, turn: TURN + 6 * DEG, roll: -0.1, fx: -3.5, fy: -24.5, bx: 6.5, by: -26 };
const FLURRY_CROSS = { ...GUARD, crouch: 2.5, lean: 6.5, hipX: 2.6, hy: 0.35, ffx: -4, fbx: 7, toeF: 30, turn: -6 * DEG, roll: 0.12, fx: 24, fy: -26.5, bx: 11, by: -27 };
const SETTLE = { ...GUARD, crouch: 2.8, lean: 2.5, hipX: -0.2, hy: 0.45, fx: 1, fy: -27, bx: 7, by: -26.5 };
const LOWER = { ...STAND_POSE, crouch: 1.5, lean: 1.2, hipX: -0.2, hy: 0.2, ffx: -4, fbx: 4, fx: -1, fy: -20, bx: 5, by: -20 };

// The named keyframes stored with the asset, in order. The same objects and times build act.poses below.
const RAW_KEYFRAMES = [
  { name: "Stand", t: 0, pose: { ...STAND_POSE } },
  { name: "Guard", t: 17 / FPS, pose: GUARD },
  { name: "Bounce down", t: 25 / FPS, pose: BOUNCE_DOWN },
  { name: "Bounce up", t: 33 / FPS, pose: BOUNCE_UP },
  { name: "Guard set", t: 48 / FPS, pose: GUARD },
  { name: "Jab", t: 54 / FPS, pose: JAB_HIT },
  { name: "Cross wind", t: 77 / FPS, pose: CROSS_WIND },
  { name: "Cross", t: 84 / FPS, pose: CROSS_HIT },
  { name: "Recover", t: 95 / FPS, pose: RECOVER },
  { name: "Weave left", t: 106 / FPS, pose: WEAVE_LEFT },
  { name: "Weave low", t: 117 / FPS, pose: WEAVE_LOW },
  { name: "Weave right", t: 128 / FPS, pose: WEAVE_RIGHT },
  { name: "Weave rise", t: 138 / FPS, pose: WEAVE_RISE },
  { name: "Guard rise", t: 144 / FPS, pose: GUARD_RISE },
  { name: "Hook wind", t: 151 / FPS, pose: HOOK_WIND },
  { name: "Hook swing", t: 156 / FPS, pose: HOOK_SWING },
  { name: "Hook", t: 159 / FPS, pose: HOOK_HIT },
  { name: "Uppercut dip", t: 179 / FPS, pose: UPPER_DIP },
  { name: "Uppercut drive", t: 181 / FPS, pose: UPPER_DRIVE },
  { name: "Uppercut", t: 183 / FPS, pose: UPPER_HIT },
  { name: "Uppercut follow", t: 187 / FPS, pose: UPPER_FOLLOW },
  { name: "Guard again", t: 198 / FPS, pose: RECOVER },
  { name: "Flurry jab", t: 206 / FPS, pose: FLURRY_JAB },
  { name: "Flurry cross wind", t: 212 / FPS, pose: FLURRY_CROSS_WIND },
  { name: "Flurry cross", t: 218 / FPS, pose: FLURRY_CROSS },
  { name: "Settle", t: 240 / FPS, pose: SETTLE },
  { name: "Lower", t: 268 / FPS, pose: LOWER },
  { name: "Stand", t: D, pose: { ...STAND_POSE } },
];

// Fill every field any key uses so lerpPose eases it between keys (a field missing on the earlier key would snap to
// the later key's value on the first frame). hipTurn defaults to the rig's own follow from the chest turn.
const DEFAULTS = { sway: 0, roll: 0, yaw: 0, neck: 0, hx: 0, fz: 4.5, bz: -4.5, toeF: 0, toeB: 0 };
const normalize = (p) => {
  const q = { ...STAND_POSE, ...p };
  for (const k of Object.keys(DEFAULTS)) if (q[k] === undefined) q[k] = DEFAULTS[k];
  if (q.hipTurn === undefined) q.hipTurn = TURN + ((q.turn ?? TURN) - TURN) * 0.45;
  return q;
};

export const keyframes = RAW_KEYFRAMES.map((k) => ({ ...k, pose: normalize(k.pose) }));

// Per-frame poses at 60 fps, keeping each keyframe exact on its frame and easing the in-betweens; `clean` despikes
// one-frame pixel flicker while frame 0 keeps the exact STAND_POSE handoff (`cleanKeep`).
export const act = {
  poses: perFramePoses(keyframes.map((k) => [k.t, k.pose]), FRAMES, FPS).map(([t, pose], i) => [t, i === 0 ? { ...pose, clean: true, cleanKeep: true } : { ...pose, clean: true }]),
};

// Punch smears: one white crescent per punch, timed to the hit/swing frame. Pure in t; each ends well before the
// next key, so the loop's last frames are clean.
const HOSTS = [
  { t: 54 / FPS, from: [13, -26.2], via: [18.5, -27.2], to: [24, -26.4], width: 2.8, life: 0.085 }, // jab
  { t: 84 / FPS, from: [13, -26.5], via: [18.5, -27.5], to: [24, -26.4], width: 2.8, life: 0.09 }, // cross
  { t: 156 / FPS, from: [-6, -23.5], via: [3, -24.5], to: [13, -24], width: 2.6, life: 0.085 }, // hook (flat)
  { t: 181 / FPS, from: [8, -23], via: [12, -30], to: [7.5, -36], width: 4.5, life: 0.1 }, // uppercut (big)
  { t: 206 / FPS, from: [12.5, -26.2], via: [17.5, -27.1], to: [23, -26.4], width: 2.7, life: 0.08 }, // flurry jab
  { t: 218 / FPS, from: [12.5, -26.5], via: [17.5, -27.5], to: [23.5, -26.4], width: 2.7, life: 0.08 }, // flurry cross
];

export function draw(p, t) {
  for (const h of HOSTS) punchSmear(p, t, h);
}
