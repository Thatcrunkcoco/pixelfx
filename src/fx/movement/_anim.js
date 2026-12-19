// Shared 60 fps helpers for the movement set (files starting with _ are helpers, not effects). The rig draws poses
// down to whole pixels, so a sparse key pose is a drawing; these helpers resample a track into one pose per 60 fps
// frame with smooth, overshoot-free in-betweens, and keep the old key drawings exact on their frames.
import { lerpPose } from "../../core/index.js";

const EASE = { out: (u) => 1 - (1 - u) * (1 - u), in: (u) => u * u, line: (u) => u };
const ease = (how, u) => (EASE[how] ?? ((v) => v * v * (3 - 2 * v)))(u);

/**
 * Resample pose keys ([t, pose, how?], times in seconds, `how` on the later key as in poseAt) to one key per frame:
 * frames + 1 keys from t = 0 to t = frames / fps. Between keys every numeric field eases smoothly; a "snap" holds
 * the earlier pose. The anchors themselves stay exact, so a loop's first and last keys and a transition's start/end
 * poses are pixel-identical to the sparse version.
 */
export function perFramePoses(keys, frames, fps) {
  const out = [], last = keys[keys.length - 1][0];
  for (let i = 0; i <= frames; i++) {
    const t = i / fps;
    let q;
    if (t <= keys[0][0]) q = { ...keys[0][1] };
    else if (t >= last - 1e-9) q = { ...keys[keys.length - 1][1] };
    else {
      let j = 0;
      while (j < keys.length - 1 && t >= keys[j + 1][0] - 1e-9) j++;
      const [t0, a] = keys[j], [t1, b, how] = keys[j + 1];
      q = how === "snap" ? { ...a } : lerpPose(a, b, ease(how, (t - t0) / (t1 - t0)));
    }
    out.push([t, q]);
  }
  return out;
}
