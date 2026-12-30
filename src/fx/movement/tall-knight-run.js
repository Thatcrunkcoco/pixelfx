// Tall Knight run: the 10 traced GIF key drawings at native 1:1 scale, played as a one-second cycle. This is the
// pixel-perfect key-drawing foundation; the articulated part rig and 60 fps in-betweens come next.
import { TRACE_NAMES } from "./_tall-knight-traced.js";

const FPS = 60, FRAMES = 60, D = FRAMES / FPS, KEY_EVERY = 6;

export const meta = {
  name: "Tall Knight run",
  desc: "The tall dual-cleaver knight charges in a wide-striding run: both cleavers rock back into a high V, then cross and overlap as the arms swing forward. One-second loop.",
  tags: ["movement", "run", "charge", "gait", "locomotion", "tall-knight", "cleaver", "dual-wield", "character", "cycle", "loop", "directional"],
  rig: "tall-knight-traced",
  size: [320, 280],
  origin: [160, 248],
  duration: D,
  loop: true,
  fps: FPS,
  bg: "ground",
  locomotion: { speed: 180, step: 90, stride: 180, stepFrames: 30, strideFrames: 60 },
  options: {},
};

export const keyframes = TRACE_NAMES.map((name, i) => ({
  name,
  t: (i * KEY_EVERY) / FPS,
  pose: { frame: i },
}));

export const act = {
  poses: [
    ...TRACE_NAMES.map((_, i) => [i === 0 ? 0 : (i * KEY_EVERY) / FPS, { frame: i }, "snap"]),
    [D, { frame: 0 }, "snap"],
  ],
};

export function draw() {}
