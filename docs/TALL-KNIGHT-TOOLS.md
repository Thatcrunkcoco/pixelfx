# Tall Knight tooling (installed on this machine)

These tools are installed for tracing, mask extraction, cutout rigging, and 60 fps baking for the native-scale
Tall Knight assets. They are optional developer tools; the library itself has no runtime dependency on them.

## Installed

- **Blender 5.3.1** (`blender` on PATH) — GPL. Headless Python (`bpy`) for 2D cutout rigs, bone/pivot
  animation, keyframe interpolation, and baking part transforms or frames.
- **LibreSprite 1.3** (`/usr/bin/libresprite`, package `libresprite`) — GPL pixel-art editor with animation
  timeline, onion skin, layers, and palette tools. Used for visual cleanup/checks.
- **Python venv** at `~/venvs/pixelfx-tools` (Python 3.14) with:
  - `numpy`, `Pillow`, `opencv-python-headless`, `scikit-image`, `scipy`
  - `torch` / `torchvision` (CPU)
  - `segment-anything` (SAM)
- **SAM checkpoint**: `~/.cache/pixelfx-tools/sam_vit_b_01ec64.pth` (downloaded separately; not in the repo).

## Fish shell activation

The shell is fish. Activate with `activate.fish`, or call the venv Python directly:

```fish
source ~/venvs/pixelfx-tools/bin/activate.fish
# or
~/venvs/pixelfx-tools/bin/python script.py
```

## Tall Knight pipeline

1. Reference key drawings: `src/fx/movement/_tall-knight-traced.js` (10 traced GIF frames, 249x242, native 1:1).
   They stay as the reference for poses and for the `keyframes` names of `movement/tall-knight-run`.
2. Rig generator: `tools/tall-knight-rig.py` (run with the venv Python). It:
   - extracts ONE canonical set of complete part sprites from the cleanest key (f02 for torso/pauldron/arms/
     cleavers, f07 for the four leg parts): torso (head + chest + waist + right shoulder), the left pauldron as
     its own part, upper/forearm arms, thighs, shins+boots, and the two cleavers (blade + hilt + gauntlet +
     pommel, with the dark handle bridged so the pommel never floats);
   - builds the torso from a static consensus of all 10 keys (cleavers and the moving left pauldron excluded)
     and completes the arm capsules under the pauldron/gauntlet; the left pauldron's per-key pose is measured
     by masked NCC template matching;
   - poses the canonical parts at the 10 reference key poses: gem anchor, 2-bone IK for the hands, reference
     knee/foot positions from the `LEGS` table, and a 2-angle silhouette fit for the cleavers;
   - joins the key poses with a periodic Catmull-Rom spline and bakes 60 frames of part transforms (rounded to
     3 decimals) into `src/fx/movement/_tall-knight-parts.js` (about 120 KB);
   - writes review sheets with `--sheet`: `records/keyframes/tall-knight-rig-keys.png` (traced key vs rig key
     for all 10 poses) and `records/keyframes/tall-knight-rig-cycle.png` (12 frames across the cycle).
3. Runtime rig: `src/core/rig-tall-knight.js` (rig id `tall-knight`). It decodes the 12 part sprites once and
   draws each frame on demand with nearest-neighbour transforms: rigid rotation + translation for torso,
   pauldron, arms and cleavers, and source-bone -> target-bone mapping (rotation + length foreshortening) for
   thighs/shins, so the legs hit the reference knee/foot positions without breaking apart. Poses are
   `{ frame: 0..59 }`; the 10 reference keys sit on frames 0, 6, ... 54. Tiny detached specks (<= 6 px) are
   dropped after compositing.
4. Manual annotations live at the top of `tools/tall-knight-rig.py`: `LEGS` (knee/foot per key) and
   `PAULDRON_POSE` (left shoulder plate rotation + offset per key). Tweak those if a limb or the pauldron sits
   oddly, then regenerate.
5. Regenerate after changing the rig:
   ```fish
   ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --sheet
   ```
   `--check` prints the same stats without writing files.
6. Validate and refresh the gallery:
   ```fish
   node tools/check.mjs movement/tall-knight-run
   node tools/act.mjs movement/tall-knight-run
   node tools/keyframes.mjs movement/tall-knight-run --art --zoom 1 --cols 5
   node tools/preview.mjs --no-open
   npm run verify -- movement/tall-knight-run
   ```
7. Mask proposal sheets from the exploration pass live under `records/keyframes/` (`tall-knight-hilt-proposals.png`,
   `tall-knight-blade-proposals.png`, `tall-knight-cutout-workbench.png`). SAM (`sam_vit_b`) is usable for
   coarse object masks, but colour masks + bone segmentation gave cleaner pixel-art cutouts here.

The 60-frame run cycle is built entirely from the canonical sprites, so the 10 key frames are close matches
(silhouette IoU 0.70-0.84 against the traced keys) rather than pixel copies, and every frame uses the same
shapes. Old stock hero assets (`cleaver-run`, `cleaver-stance`, `cleaver-idle`, stock `rig.js`) are
intentionally unchanged and must stay on the stock rig.
