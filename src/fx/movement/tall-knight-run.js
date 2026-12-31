// Tall Knight run: 60 frames in a one-second loop at 60 fps, posed from the canonical 17-part rigid rig
// (src/core/rig-tall-knight.js). The 10 traced GIF key drawings are the reference poses; both legs play one full
// stride half a cycle apart, the gauntlets follow the forearms and the cleavers pivot inside the fists, so the
// cycle alternates like a real run with no telescoping limbs, per-key pops or fragmented parts.
import { TRACE_NAMES } from "./_tall-knight-traced.js";

const FPS = 60, FRAMES = 60, D = FRAMES / FPS, KEY_EVERY = 6;

export const meta = {
  name: "Tall Knight run",
  desc: "The tall dual-cleaver knight charges in a wide-striding run: both cleavers rock back into a high V, then cross and overlap as the arms swing forward. One-second loop.",
  tags: ["movement", "run", "charge", "gait", "locomotion", "tall-knight", "cleaver", "dual-wield", "character", "cycle", "loop", "directional"],
  rig: "tall-knight",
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
  pose: { frame: i * KEY_EVERY },
}));

export const act = {
  poses: [
    ...Array.from({ length: FRAMES }, (_, i) => [i / FPS, { frame: i }, i === 0 ? "smooth" : "snap"]),
    [D, { frame: 0 }, "snap"],
  ],
};

export function draw() {}
