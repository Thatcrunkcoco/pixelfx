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
2. Rig generator: `tools/tall-knight-rig.py` (run with the venv Python). It:
   - extracts the two cleavers per key from the blue-grey blade and orange gauntlet/hilt colour masks
     (splitting merged blades/gauntlets geodesically),
   - cuts the body into rigid parts — torso (head + chest + pauldrons + pelvis), arms, thighs, shins — from
     bone segments with overlapping joint caps,
   - poses each key's parts toward the next key (rigid rotation + translation per part, nearest-neighbour
     sampling, no pixel blending) to render 5 in-betweens per key interval,
   - writes `src/fx/movement/_tall-knight-inbetweens.js` (50 drawings, played after each traced key by
     `src/core/rig-tall-knight-traced.js`).
3. Manual limb joints live in the `LEGS` table at the top of `tools/tall-knight-rig.py` (knee/foot per key);
   torso/arm joints follow the chest gem and the detected gauntlets. Adjust `LEGS` if a leg bends oddly.
4. Regenerate after changing the rig:
   ```fish
   ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --sheet
   ```
   This also writes `records/keyframes/tall-knight-rig-midpoints.png` (midpoint contact sheet).
5. Validate and refresh the gallery:
   ```fish
   node tools/check.mjs movement/tall-knight-run
   node tools/act.mjs movement/tall-knight-run
   node tools/keyframes.mjs movement/tall-knight-run --art --zoom 1 --cols 5
   node tools/preview.mjs --no-open
   npm run verify -- movement/tall-knight-run
   ```
6. Mask proposal sheets from the exploration pass live under `records/keyframes/` (`tall-knight-hilt-proposals.png`,
   `tall-knight-blade-proposals.png`, `tall-knight-cutout-workbench.png`). SAM (`sam_vit_b`) is usable for
   coarse object masks, but colour masks + bone segmentation gave cleaner pixel-art cutouts here.

The 10 traced keys stay pixel-exact on frames 0, 6, ... 54 of the 60-frame loop; only the 50 in-betweens are
generated. Old stock hero assets (`cleaver-run`, `cleaver-stance`, `cleaver-idle`, stock `rig.js`) are
intentionally unchanged and must stay on the stock rig.
