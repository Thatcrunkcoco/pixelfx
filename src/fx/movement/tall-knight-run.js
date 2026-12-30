// Tall Knight run: 60 drawings in a one-second loop at 60 fps. The 10 traced GIF key drawings stay pixel-exact on
// frames 0, 6, ... 54; five in-between drawings fill each key interval so every frame moves.
import { TRACE_NAMES } from "./_tall-knight-traced.js";

const FPS = 60, FRAMES = 60, D = FRAMES / FPS;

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
  t: (i * 6) / FPS,
  pose: { frame: i * 6 },
}));

export const act = {
  poses: [
    ...Array.from({ length: FRAMES }, (_, i) => [i / FPS, { frame: i }, i === 0 ? "smooth" : "snap"]),
    [D, { frame: 0 }, "snap"],
  ],
};

export function draw() {}
