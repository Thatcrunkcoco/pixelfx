#!/usr/bin/env python3
"""Tall Knight rigid part rig: generate the 50 in-between drawings for movement/tall-knight-run.

The 10 traced GIF key drawings in src/fx/movement/_tall-knight-traced.js stay pixel-exact on frames
0, 6, ... 54. This tool cuts each key into rigid parts and renders five rigid in-betweens per key interval
(key A's parts posed toward key B) with nearest-neighbour sampling, so nothing bends or stretches.

Parts:
  torso (head + chest + pauldrons + pelvis), armL/armR (whole arm), thighL/shinL, thighR/shinR,
  cleaverL/cleaverR (blade + hilt + gauntlet + pommel).
Cleavers are extracted from the blade (blue-grey) and gauntlet/hilt (orange) colour masks; body parts are
cut from bone segments (nearest-bone partition + overlapping joint caps). Limb joints are defined per key
(LEGS below); the torso and arm joints follow the chest gem and the detected gauntlets.

Usage (needs the pixelfx-tools venv: numpy, opencv, scipy, Pillow):
  ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py            # write _tall-knight-inbetweens.js
  ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --check    # stats only
  ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --sheet    # also write midpoint sheet
"""
import argparse
import json
import subprocess
import sys
from collections import deque
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_fill_holes, distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
TRACE_JS = ROOT / "src/fx/movement/_tall-knight-traced.js"
OUT_JS = ROOT / "src/fx/movement/_tall-knight-inbetweens.js"
SHEET_PNG = ROOT / "records/keyframes/tall-knight-rig-midpoints.png"

# Manual knee and foot (ankle/boot) annotations per key frame: [kneeL, footL, kneeR, footR].
# L = screen-left leg, R = screen-right leg. Coordinates are in the 249x242 traced-frame space.
LEGS = {
    0: [(88, 182), (78, 215), (124, 172), (142, 188)],
    1: [(78, 172), (42, 208), (152, 175), (135, 205)],
    2: [(72, 165), (28, 198), (158, 172), (152, 210)],
    3: [(62, 172), (45, 190), (150, 180), (145, 220)],
    4: [(72, 178), (58, 198), (122, 185), (112, 222)],
    5: [(90, 182), (85, 218), (145, 168), (132, 190)],
    6: [(82, 170), (48, 215), (140, 172), (128, 200)],
    7: [(66, 172), (30, 198), (152, 180), (155, 218)],
    8: [(66, 172), (48, 188), (145, 185), (140, 222)],
    9: [(66, 178), (52, 192), (125, 190), (105, 222)],
}

PARTS = ["torso", "armL", "armR", "thighL", "shinL", "thighR", "shinR", "cleaverL", "cleaverR"]
PID = {p: i + 1 for i, p in enumerate(PARTS)}
LAYER = ["shinL", "thighL", "shinR", "thighR", "armL", "armR", "torso", "cleaverL", "cleaverR"]


def load_frames():
    js = (
        "import {TRACE_FRAMES,TRACE_W,TRACE_H,TRACE_NAMES} from './src/fx/movement/_tall-knight-traced.js';"
        " console.log(JSON.stringify({w:TRACE_W,h:TRACE_H,names:TRACE_NAMES,"
        "frames:TRACE_FRAMES.map(f=>({p:f.palette,r:f.runs}))}));"
    )
    d = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", js], cwd=ROOT))
    W, H = d["w"], d["h"]
    frames = []
    for fr in d["frames"]:
        a = np.zeros((H, W, 4), np.uint8)
        for y, x0, ids in fr["r"]:
            for j, idx in enumerate(ids):
                c = fr["p"][idx]
                a[y, x0 + j] = [c[0], c[1], c[2], 255]
        frames.append(a)
    return frames, W, H, d["names"]


def classify(a):
    m = a[..., 3] > 0
    R, G, B = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    gem = (R > 120) & (B > 80) & (G < 90) & (R > G * 1.8) & (B > G * 1.3) & m
    orange = (R > 105) & (R > G * 1.1) & (G > B * 1.02) & (B < 155) & m & ~gem
    v = (R + G + B) / 3
    br = B - R
    blade = (br >= 20) & (v >= 70) & m & ~orange & ~gem
    return m, gem, orange, blade


def comps(mask, min_area=1, conn=8):
    n, lab, stats, cent = cv2.connectedComponentsWithStats(mask.astype(np.uint8), conn)
    out = []
    for k in range(1, n):
        if stats[k, 4] >= min_area:
            out.append({
                "area": int(stats[k, 4]),
                "cent": (float(cent[k][0]), float(cent[k][1])),
                "bbox": tuple(int(v) for v in stats[k, :4]),
                "lab": k,
            })
    return out, lab


def rot(ang):
    c, s = np.cos(ang), np.sin(ang)
    return np.array([[c, -s], [s, c]])


def seg_dist(yy, xx, a, b):
    ax, ay = a
    bx, by = b
    vx, vy = bx - ax, by - ay
    L2 = vx * vx + vy * vy
    if L2 < 1e-6:
        return np.hypot(xx - ax, yy - ay)
    t = np.clip(((xx - ax) * vx + (yy - ay) * vy) / L2, 0, 1)
    return np.hypot(xx - (ax + t * vx), yy - (ay + t * vy))


def geodesic_split(mask, seeds):
    H, W = mask.shape
    lab = np.zeros((H, W), np.int8)
    dq = deque()
    for k, s in enumerate(seeds, 1):
        sy, sx = np.where(s & mask)
        for y, x in zip(sy, sx):
            if lab[y, x] == 0:
                lab[y, x] = k
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        k = lab[y, x]
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                ny, nx = y + dy, x + dx
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and lab[ny, nx] == 0:
                    lab[ny, nx] = k
                    dq.append((ny, nx))
    return lab


def analyze(a, fi):
    m, gem, orange, blade = classify(a)
    H, W = m.shape
    yy, xx = np.mgrid[0:H, 0:W]
    ys, xs = np.where(gem)
    gemc = np.array([xs.mean(), ys.mean()])
    # head / helmet centre (for reference only; the torso is kept upright)
    hm = m & (xx > gemc[0] - 35) & (xx < gemc[0] + 32) & (yy < gemc[1] - 18)
    ys2, xs2 = np.where(hm)
    topy = ys2.min()
    hm2 = hm & (yy < topy + 40)
    hy, hx = np.where(hm2)
    headc = np.array([hx.mean(), hy.mean()])

    bcomps, blab = comps(blade, 200)
    bmask = np.isin(blab, [c["lab"] for c in bcomps])
    ocomps, olab = comps(orange, 25)

    # --- cleavers: blades + their gauntlet/hilt/pommel orange ---
    blade_masks = []
    if len(bcomps) == 2:
        for bc in sorted(bcomps, key=lambda c: c["cent"][0]):
            blade_masks.append(blab == bc["lab"])
    elif len(bcomps) == 1:
        # two blades touch/overlap: split from the two adjacent gauntlets
        adj = [oc for oc in ocomps if ((olab == oc["lab"]) & (cv2.dilate(bmask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0)).any()]
        adj = sorted(adj, key=lambda c: c["cent"][0])[:2]
        seeds = []
        for oc in adj:
            om = olab == oc["lab"]
            od = cv2.dilate(om.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
            seeds.append(bmask & od)
        lab = geodesic_split(bmask, seeds)
        for k in range(2):
            blade_masks.append(lab == k + 1)
    else:
        raise RuntimeError(f"frame {fi}: {len(bcomps)} blade comps")

    bmask_all = blade_masks[0] | blade_masks[1]
    byall, bxall = np.where(bmask_all)
    adj, nonadj = [], []
    for oc in ocomps:
        oy, ox = np.where(olab == oc["lab"])
        dmin = np.sqrt(((ox[:, None] - bxall[None, :]) ** 2 + (oy[:, None] - byall[None, :]) ** 2).min())
        (adj if dmin <= 5 else nonadj).append((oc, olab == oc["lab"], float(dmin)))
    if len(adj) == 2:
        hand_oranges = [adj[0][1], adj[1][1]]
        cs = [np.mean(np.where(h)[1]) for h in hand_oranges]
        order = np.argsort(cs)
        hand_oranges = [hand_oranges[i] for i in order]
    elif len(adj) == 1:
        # both gauntlets touch (merged orange comp): split between the two blades
        om = adj[0][1]
        seeds = []
        for bm in blade_masks:
            od = cv2.dilate(bm.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            seeds.append(om & od)
        lab = geodesic_split(om, seeds)
        hand_oranges = [lab == 1, lab == 2]
        cs = [np.mean(np.where(h)[1]) for h in hand_oranges]
        order = np.argsort(cs)
        hand_oranges = [hand_oranges[i] for i in order]
    else:
        raise RuntimeError(f"frame {fi}: {len(adj)} adjacent orange comps")

    if len(blade_masks) == 2:
        def hb_dist(h, bm):
            hy, hx = np.where(h)
            by, bx = np.where(bm)
            return np.sqrt(((hx[:, None] - bx[None, :]) ** 2 + (hy[:, None] - by[None, :]) ** 2).min())
        d00 = hb_dist(hand_oranges[0], blade_masks[0])
        d01 = hb_dist(hand_oranges[0], blade_masks[1])
        d10 = hb_dist(hand_oranges[1], blade_masks[0])
        d11 = hb_dist(hand_oranges[1], blade_masks[1])
        blade_masks = [blade_masks[0], blade_masks[1]] if d00 + d11 <= d01 + d10 else [blade_masks[1], blade_masks[0]]
    else:
        bm = blade_masks[0]
        seeds = []
        for h in hand_oranges:
            hd = cv2.dilate(h.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
            seeds.append(bm & hd)
        lab = geodesic_split(bm, seeds)
        blade_masks = [lab == 1, lab == 2]

    cleaver_o = [h.copy() for h in hand_oranges]
    hands = [np.array([np.where(h)[1].mean(), np.where(h)[0].mean()]) for h in hand_oranges]
    hand_anchor = [h.copy() for h in hands]
    for oc, om, dmin in nonadj:
        oy, ox = np.where(om)
        c = np.array([ox.mean(), oy.mean()])
        d = [np.hypot(*(c - hands[k])) for k in range(2)]
        cleaver_o[int(np.argmin(d))] |= om

    Rc, Gc, Bc = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    vmax = a[..., :3].max(2)
    br = Bc - Rc
    edge = (vmax < 95) | (vmax >= 150) | (br >= 14)
    cleavers = []
    for k in range(2):
        bm = blade_masks[k]
        om = cleaver_o[k]
        hand = hand_anchor[k].copy()
        by, bx = np.where(bm)
        d2 = (bx - hand[0]) ** 2 + (by - hand[1]) ** 2
        ti = int(np.argmax(d2))
        tip = np.array([bx[ti], by[ti]], float)
        cm = bm | om
        cm2 = cm.copy()
        for _ in range(2):
            d = cv2.dilate(cm2.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            cm2 = cm2 | (d & m & edge & ~orange & ~gem)
        cm2 = binary_fill_holes(cm2)
        n, lab, stats, cent = cv2.connectedComponentsWithStats(cm2.astype(np.uint8), 8)
        keep = np.zeros_like(cm2)
        for kk in range(1, n):
            if stats[kk, 4] >= 15:
                keep |= lab == kk
        ang = np.arctan2(tip[1] - hand[1], tip[0] - hand[0])
        cleavers.append({"bmask": bm, "omask": om, "hand": hand, "tip": tip, "mask": keep, "ang": ang})
    cleavers.sort(key=lambda c: c["hand"][0])
    cleaver_mask = cleavers[0]["mask"] | cleavers[1]["mask"]
    labels = np.zeros((H, W), np.int8)
    for k, c in enumerate(cleavers):
        labels[c["mask"]] = PID["cleaverL" if k == 0 else "cleaverR"]

    # --- joints ---
    shoulderL = gemc + np.array([-38, 24])
    shoulderR = gemc + np.array([28, 20])
    hipL = gemc + np.array([-20, 66])
    hipR = gemc + np.array([12, 66])
    knL, ftL, knR, ftR = [np.array(p, float) for p in LEGS[fi]]
    handL, handR = cleavers[0]["hand"], cleavers[1]["hand"]
    neck = gemc + np.array([0, -28])
    pelvis = gemc + np.array([0, 52])
    body_ok = m & ~cleaver_mask

    def disc(c, r):
        return ((xx - c[0]) ** 2 + (yy - c[1]) ** 2) <= r * r

    # base partition: weighted nearest-bone with pauldron discs owned by torso
    d_torso = seg_dist(yy, xx, neck, pelvis) * 0.45
    pL = disc(gemc + np.array([-40, 0]), 30)
    pR = disc(gemc + np.array([28, 0]), 24)
    d_torso[pL | pR] = 0
    d_armL = seg_dist(yy, xx, shoulderL, handL)
    d_armR = seg_dist(yy, xx, shoulderR, handR)
    d_thighL = seg_dist(yy, xx, hipL, knL)
    d_shinL = seg_dist(yy, xx, knL, ftL)
    d_thighR = seg_dist(yy, xx, hipR, knR)
    d_shinR = seg_dist(yy, xx, knR, ftR)
    dists = np.stack([d_torso, d_armL, d_armR, d_thighL, d_shinL, d_thighR, d_shinR], 0)
    best = np.argmin(dists, 0)
    masks = {p: (labels == PID[p]) for p in ["cleaverL", "cleaverR"]}
    for k, p in enumerate(PARTS[:7]):
        masks[p] = body_ok & (best == k)
    # joint overlaps (parent drawn on top hides them; child keeps coverage when rotating)
    masks["torso"] |= body_ok & (disc(shoulderL, 9) | disc(shoulderR, 9) | disc(hipL, 10) | disc(hipR, 10))
    masks["armL"] |= body_ok & disc(shoulderL, 8)
    masks["armR"] |= body_ok & disc(shoulderR, 8)
    masks["thighL"] |= body_ok & (disc(hipL, 9) | disc(knL, 9))
    masks["shinL"] |= body_ok & disc(knL, 9)
    masks["thighR"] |= body_ok & (disc(hipR, 9) | disc(knR, 9))
    masks["shinR"] |= body_ok & disc(knR, 9)
    for p in PARTS[:7]:
        mm = masks[p].astype(np.uint8)
        n, lab, stats, cent = cv2.connectedComponentsWithStats(mm, 8)
        keep = np.zeros_like(mm, bool)
        for k in range(1, n):
            if stats[k, 4] >= 10:
                keep |= lab == k
        masks[p] = keep

    geo = dict(
        masks=masks, gem=gemc, head=headc, shoulderL=shoulderL, shoulderR=shoulderR,
        hipL=hipL, hipR=hipR, kneeL=knL, footL=ftL, kneeR=knR, footR=ftR,
        handL=handL, handR=handR, cleavers=cleavers,
    )
    return masks, geo


def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi


def pose_of(geo):
    cl = geo["cleavers"]
    return {
        "torso": (geo["gem"], 0.0),
        "armL": (geo["shoulderL"], np.arctan2(*(geo["handL"] - geo["shoulderL"])[::-1])),
        "armR": (geo["shoulderR"], np.arctan2(*(geo["handR"] - geo["shoulderR"])[::-1])),
        "thighL": (geo["hipL"], np.arctan2(*(geo["kneeL"] - geo["hipL"])[::-1])),
        "shinL": (geo["kneeL"], np.arctan2(*(geo["footL"] - geo["kneeL"])[::-1])),
        "thighR": (geo["hipR"], np.arctan2(*(geo["kneeR"] - geo["hipR"])[::-1])),
        "shinR": (geo["kneeR"], np.arctan2(*(geo["footR"] - geo["kneeR"])[::-1])),
        "cleaverL": (cl[0]["hand"], cl[0]["ang"]),
        "cleaverR": (cl[1]["hand"], cl[1]["ang"]),
    }


def render_pose(aA, masksA, poseA, poseB, t, aB=None, masksB=None):
    """Render one in-between at t in [0,1] from key A's rigid parts, posed toward key B."""
    H, W = aA.shape[:2]
    out = np.zeros((H, W, 4), np.uint8)

    def paint_part(img, masks, part, fromA):
        a0, ang0 = poseA[part]
        a1, ang1 = poseB[part]
        ang = ang0 + t * wrap(ang1 - ang0)
        anc = a0 + t * (a1 - a0)
        aref, th0 = (a0, ang0) if fromA else (a1, ang1)
        dth = ang - th0
        pmask = masks[part]
        if abs(dth) < 1e-9:
            out[pmask] = img[pmask]
            return
        Rm = rot(-dth)
        Rf = rot(dth)
        sy, sx = np.where(pmask)
        if len(sy) == 0:
            return
        pts = np.stack([sx, sy], 1).astype(float)
        dst = (pts - aref) @ Rf.T + anc
        x0 = max(0, int(np.floor(dst[:, 0].min())) - 1)
        x1 = min(W - 1, int(np.ceil(dst[:, 0].max())) + 1)
        y0 = max(0, int(np.floor(dst[:, 1].min())) - 1)
        y1 = min(H - 1, int(np.ceil(dst[:, 1].max())) + 1)
        gy, gx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        q = np.stack([gx.ravel() - anc[0], gy.ravel() - anc[1]], 1)
        src = q @ Rm.T + aref
        ix = np.rint(src[:, 0]).astype(int)
        iy = np.rint(src[:, 1]).astype(int)
        ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H)
        ix2 = np.clip(ix, 0, W - 1)
        iy2 = np.clip(iy, 0, H - 1)
        sel = ok & pmask[iy2, ix2]
        dx = gx.ravel()[sel]
        dy = gy.ravel()[sel]
        out[dy, dx] = img[iy2[sel], ix2[sel]]

    for part in LAYER:
        # heavily occluded limb in key A: use its key-B shape at the same interpolated pose
        if part in ("thighL", "shinL", "thighR", "shinR") and masksB is not None and aB is not None:
            na = int(masksA[part].sum())
            nb = int(masksB[part].sum())
            if nb > 0 and na < 0.55 * nb:
                paint_part(aB, masksB, part, False)
                continue
        paint_part(aA, masksA, part, True)

    # fill enclosed transparent cracks with the nearest opaque pixel
    opaque = out[..., 3] > 0
    if opaque.any() and not opaque.all():
        tm = opaque.astype(np.uint8)
        ff = tm.copy()
        mask = np.zeros((H + 2, W + 2), np.uint8)
        for x in range(W):
            for y in (0, H - 1):
                if ff[y, x] == 0:
                    cv2.floodFill(ff, mask, (x, y), 2)
        for y in range(H):
            for x in (0, W - 1):
                if ff[y, x] == 0:
                    cv2.floodFill(ff, mask, (x, y), 2)
        interior = ff == 0
        if interior.any():
            ind = distance_transform_edt(~opaque, return_distances=False, return_indices=True)
            out[interior] = out[ind[0][interior], ind[1][interior]]
    # drop tiny detached islands
    op = (out[..., 3] > 0).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(op, 8)
    for k in range(1, n):
        if stats[k, 4] <= 6:
            out[lab == k] = 0
    return out


def encode_frames(frames):
    """Encode RGBA frames as { palette, runs } pixel maps (same format as _tall-knight-traced.js)."""
    out = [
        "// Tall Knight rigid-rig in-between drawings: five frames per traced-key interval, in cycle order.",
        "// Generated by tools/tall-knight-rig.py; do not edit by hand.",
        "export const INBETWEEN_FRAMES = [",
    ]
    for img in frames:
        a = img[..., :3]
        al = img[..., 3] > 0
        cols = a[al]
        uniq = np.unique(cols, axis=0)
        pal = [[int(c[0]), int(c[1]), int(c[2])] for c in uniq]
        lut = {tuple(int(v) for v in c): n for n, c in enumerate(pal)}
        runs = []
        H, W = al.shape
        for y in range(H):
            x = 0
            while x < W:
                if not al[y, x]:
                    x += 1
                    continue
                st = x
                while x < W and al[y, x]:
                    x += 1
                runs.append([y, st, [lut[tuple(int(v) for v in a[y, xx2])] for xx2 in range(st, x)]])
        out.append("  { palette: " + json.dumps(pal, separators=(",", ":")) + ", runs: " + json.dumps(runs, separators=(",", ":")) + " },")
    out.append("];\n")
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser(description="Generate Tall Knight rigid-rig in-betweens")
    ap.add_argument("--check", action="store_true", help="print stats only, do not write files")
    ap.add_argument("--sheet", action="store_true", help="also write the midpoint contact sheet")
    args = ap.parse_args()

    frames, W, H, names = load_frames()
    geos = [analyze(a, i) for i, a in enumerate(frames)]
    inbetweens = []
    mids = []
    for i in range(10):
        j = (i + 1) % 10
        mA, gA = geos[i]
        mB, gB = geos[j]
        pA = pose_of(gA)
        pB = pose_of(gB)
        for q in range(1, 6):
            img = render_pose(frames[i], mA, pA, pB, q / 6.0, frames[j], mB)
            inbetweens.append(img)
            if q == 3:
                mids.append(img)
        print(f"interval {i}->{j}: cleavers L/R {int(gA['cleavers'][0]['mask'].sum())}/{int(gA['cleavers'][1]['mask'].sum())} px")
    print(f"{len(inbetweens)} in-betweens rendered ({W}x{H})")
    if args.check:
        return
    OUT_JS.write_text(encode_frames(inbetweens))
    print(f"wrote {OUT_JS.relative_to(ROOT)} ({OUT_JS.stat().st_size} bytes)")
    if args.sheet:
        PAD = 4
        sheet = np.full((2 * (H + PAD) + PAD, 5 * (W + PAD) + PAD, 3), (15, 14, 20), np.uint8)
        for i, img in enumerate(mids):
            rgb = img[..., :3].copy()
            rgb[img[..., 3] == 0] = (18, 17, 24)
            r, c = divmod(i, 5)
            sheet[PAD + r * (H + PAD):PAD + r * (H + PAD) + H, PAD + c * (W + PAD):PAD + c * (W + PAD) + W] = rgb
        im = Image.fromarray(sheet)
        d = ImageDraw.Draw(im)
        for i in range(10):
            r, c = divmod(i, 5)
            d.text((PAD + c * (W + PAD) + 4, PAD + r * (H + PAD) + 4), f"mid {i}->{(i + 1) % 10}", fill=(255, 240, 120))
        SHEET_PNG.parent.mkdir(parents=True, exist_ok=True)
        im.save(SHEET_PNG)
        print(f"wrote {SHEET_PNG.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
