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
   - extracts ONE canonical set of 17 rigid part sprites: torso (head + chest + waist), `shoulderR` (the right
     shoulder cap split off the torso so the far arm can cross in front of the chest under it), the left
     `pauldron`, upper/forearm arms, `handL`/`handR` (the orange gauntlets split off the cleavers, with the
     hilt bridged behind the fist), thighs, shins (cut at the ankle), boots (a flat planted boot from f04,
     scaled 1.25x for the near leg) and the two cleavers (blade + hilt + pommel);
   - builds the torso from a static consensus of all 10 keys (cleavers and the moving left pauldron excluded)
     and completes the arm capsules under the pauldron/gauntlet; the left pauldron's per-key pose is measured
     by masked NCC template matching;
   - builds the legs from a single 10-phase stride: the reference does not alternate its legs (the near leg
     only shows the back half of a stride, the far leg only the front half), so the generator assembles one
     full stride from both halves and plays it on both legs half a cycle apart. Thigh and shin lengths are
     fixed; 2-bone IK only bends the knee anatomically (positive flexion, heel toward butt); stance boots are
     pinned flat to the ground line (`GROUND_Y`) and swing boots take their own ankle angle;
   - poses the arms at the 10 reference key poses (2-bone IK to the gauntlet targets; gauntlets follow the
     forearms, cleavers pivot inside the fists using a 2-angle blade fit) and joins the key channels with a
     periodic Catmull-Rom spline; stance IK is solved per frame;
   - bakes 60 frames of rigid part transforms (anchor + angle, rounded to 3 decimals) into
     `src/fx/movement/_tall-knight-parts.js` (about 160 KB);
   - writes review sheets with `--sheet`: `records/keyframes/tall-knight-rig-keys.png` (traced key vs rig key
     for all 10 poses), `records/keyframes/tall-knight-rig-cycle.png` (12 frames across the cycle) and
     `records/keyframes/tall-knight-rig-legs.png` (lower body every 3 frames, 2x, with the ground line).
3. Runtime rig: `src/core/rig-tall-knight.js` (rig id `tall-knight`). It decodes the 17 sprites once and draws
   each frame on demand with nearest-neighbour rigid rotation + translation in `RIG.layers` order (far leg,
   near leg, torso, far arm/shoulder cap/cleaver/hand, near arm/pauldron/cleaver/hand). There is no runtime
   scaling or IK, so limbs never telescope. Poses are `{ frame: 0..59 }`; the 10 reference keys sit on frames
   0, 6, ... 54. Tiny detached specks (<= 10 px) are dropped after compositing.
4. Manual annotations live at the top of `tools/tall-knight-rig.py`: `LEGS` (reference knee/foot per key, used
   for mask extraction), `PAULDRON_POSE`, `HIP_ANIM`, the `LEG_DX`/`LEG_DY`/`LEG_BOOT` stride tables, and
   `BOB_SCALE`/`GROUND_Y`. Tweak those if a limb or the pauldron sits oddly, then regenerate.
5. Regenerate after changing the rig:
   ```fish
   ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --sheet
   ```
   `--check` prints the same stats without writing files (key IoU, blade fit, specks, frame diffs, leg knee
   flexion / reach shortfall / stance sole error, max per-frame angular jumps).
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

The 60-frame run cycle is built entirely from the canonical sprites, so the keys are close matches rather than
pixel copies. First-half keys (f00-f04) keep the traced leg roles; second-half keys (f05-f09) intentionally
swap which leg leads/tucks to get true alternation, and the tuck keys show a real heel-up knee bend instead of
the reference's shortened into-screen shin, so key silhouette IoU is lower there (about 0.54-0.79 overall).
Old stock hero assets (`cleaver-run`, `cleaver-stance`, `cleaver-idle`, stock `rig.js`) are intentionally
unchanged and must stay on the stock rig.
