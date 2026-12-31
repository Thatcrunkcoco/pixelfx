#!/usr/bin/env python3
"""Tall Knight canonical part rig: build reusable rigid part sprites and a 60-frame run cycle.

The 10 traced GIF keys in src/fx/movement/_tall-knight-traced.js are the reference. This tool cuts ONE
canonical set of complete rigid part sprites (no per-key fragments), poses them, and bakes 60 frames of
part transforms for the runtime rig src/core/rig-tall-knight.js. Nothing is scaled at runtime.

Parts (17):
  torso (head + chest + waist), shoulderR (right shoulder cap, split off the torso so the far arm can draw
  in front of the chest), pauldron (left shoulder plate), armL/armR upper/forearm, handL/handR (orange
  gauntlets split off the cleavers), thighL/shinL/bootL, thighR/shinR/bootR, cleaverL/cleaverR (blade + hilt
  + pommel, with the hilt bridged behind the gauntlet).
Legs: the reference does not alternate its legs - the near leg only shows the back half of a stride and the
far leg only the front half. This tool assembles one full 10-phase stride from both halves and plays it on
both legs 0.5 s apart (true alternation). Fixed thigh/shin lengths, 2-bone IK that only bends the knee
anatomically (heel toward butt), stance boots pinned flat to the ground, and separate boots with their own
ankle angle so the foot keeps its size and never shrinks into the screen. Arms use 2-bone IK to the
reference gauntlet targets at the 10 keys; gauntlets follow the forearms and cleavers pivot inside the fists
(2-angle blade fit). Angles/positions are joined with a periodic Catmull-Rom spline; stance IK is solved per
frame.

Usage (needs the pixelfx-tools venv: numpy, opencv, scipy, Pillow):
  ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py            # write the rig data module
  ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --check    # stats only, do not write files
  ~/venvs/pixelfx-tools/bin/python tools/tall-knight-rig.py --sheet    # also write review sheets
"""
import argparse
import json
import subprocess
from collections import deque
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_fill_holes, distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
TRACE_JS = ROOT / "src/fx/movement/_tall-knight-traced.js"
OUT_JS = ROOT / "src/fx/movement/_tall-knight-parts.js"
KEYS_PNG = ROOT / "records/keyframes/tall-knight-rig-keys.png"
CYCLE_PNG = ROOT / "records/keyframes/tall-knight-rig-cycle.png"
LEGS_PNG = ROOT / "records/keyframes/tall-knight-rig-legs.png"

# Manual knee and ankle/foot annotations per key frame: [kneeL, footL, kneeR, footR].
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

# Left shoulder plate pose per key, measured by masked NCC template matching of the f02 plate:
# (rotation deg, anchor offset from the chest gem). f06-f08 are partly covered by the cleavers, so their
# poses follow the reliable f05/f09 trend instead of the noisy match.
PAULDRON_POSE = {
    0: (23.0, -60.9, 9.4), 1: (7.0, -68.7, 3.5), 2: (0.0, -71.3, 0.8), 3: (4.0, -69.8, 1.3),
    4: (16.0, -64.2, 6.8), 5: (26.0, -55.2, 11.9), 6: (30.0, -47.5, 15.5), 7: (30.0, -47.0, 14.5),
    8: (30.0, -47.2, 14.2), 9: (28.0, -50.4, 10.4),
}

SHOULDER_OFF = {"L": (-38.0, 24.0), "R": (28.0, 20.0)}
HIP_OFF = {"L": (-20.0, 66.0), "R": (12.0, 66.0)}       # reference hip anchors (sprite extraction from f07)
HIP_ANIM = {"L": (-20.0, 60.0), "R": (12.0, 72.0)}      # posed hip anchors (hidden under the torso)
UPPER = {"L": 29.0, "R": 22.0}
FORE = {"L": 26.0, "R": 24.0}
LAYERS = ["thighR", "shinR", "bootR", "thighL", "shinL", "bootL", "torso",
          "armR_upper", "shoulderR", "armR_fore", "cleaverR", "handR",
          "armL_upper", "pauldron", "armL_fore", "cleaverL", "handL"]
REF = 2  # f02 is the clean reference key for the canonical sprites
RIG_W, RIG_H, RIG_OX, RIG_OY = 249, 242, 124, 237

# Animation constants.
BOB_SCALE = 0.8  # compress the 21 px reference torso bob to 17 px so fixed-length legs do not squat too deep
GROUND_Y = 237.0  # sole line in traced-frame coordinates (f04 boot bottom row)
LEG_ANKLE_PROJ = {"L": 32.0, "R": 36.5}  # f07 knee -> ankle cut along knee->foot, in pixels
BOOT_SRC = {"frame": 4, "ankle": (112.0, 217.0), "near_scale": 1.25}  # flat planted boot cut from f04 far leg
# One canonical 10-phase stride (0.1 s per phase), assembled from the reference's back half (near leg
# f00-f04) and front half (far leg f05-f09). Both legs play it; the far leg is 5 phases (0.5 s) behind.
# Stance = phases 7, 8, 9, 0 (foot pinned flat to the ground); swing = phases 1..6.
LEG_DX = [-0.50, -0.58, -0.78, -0.62, -0.36, 0.02, 0.28, 0.12, -0.08, -0.30]  # ankle dx from hip / S
LEG_DY = [0.0, 0.78, 0.58, 0.42, 0.36, 0.54, 0.62, 0.0, 0.0, 0.0]           # ankle dy from hip / S (swing only)
LEG_BOOT = [0.0, 45.0, 80.0, 115.0, 150.0, 140.0, 50.0, 0.0, 0.0, 0.0]       # boot world angle (deg, 0 = toe right/flat)
LEG_STANCE = {7, 8, 9, 0}
LEG_OFFSET = {"L": 0.0, "R": 5.0}  # far leg half a cycle behind


# ---------------------------------------------------------------- load + classify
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
    v = (R + G + B) / 3
    gem = (R > 120) & (B > 80) & (G < 90) & (R > G * 1.8) & (B > G * 1.3) & m
    orange = (R - G >= 24) & (R - B >= 22) & (R >= 55) & (B < 160) & m & ~gem
    blade = ((B - R) >= 20) & (v >= 70) & m & ~orange & ~gem
    return m, gem, orange, blade


def comps(mask, min_area=1, conn=8):
    n, lab, stats, cent = cv2.connectedComponentsWithStats(mask.astype(np.uint8), conn)
    out = []
    for k in range(1, n):
        if stats[k, 4] >= min_area:
            out.append({"area": int(stats[k, 4]), "cent": (float(cent[k][0]), float(cent[k][1])),
                        "bbox": tuple(int(v) for v in stats[k, :4]), "lab": k})
    return out, lab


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


def seg_dist(yy, xx, a, b):
    ax, ay = a
    bx, by = b
    vx, vy = bx - ax, by - ay
    L2 = vx * vx + vy * vy
    if L2 < 1e-6:
        return np.hypot(xx - ax, yy - ay)
    t = np.clip(((xx - ax) * vx + (yy - ay) * vy) / L2, 0, 1)
    return np.hypot(xx - (ax + t * vx), yy - (ay + t * vy))


def disc(yy, xx, c, r):
    return ((xx - c[0]) ** 2 + (yy - c[1]) ** 2) <= r * r


# ---------------------------------------------------------------- landmarks per key
def cleavers_of(a, fi):
    m, gem, orange, blade = classify(a)
    H, W = m.shape
    bcomps, blab = comps(blade, 200)
    bmask = np.isin(blab, [c["lab"] for c in bcomps])
    ocomps, olab = comps(orange, 15)
    if len(bcomps) == 2:
        blade_masks = [blab == bc["lab"] for bc in sorted(bcomps, key=lambda c: c["cent"][0])]
    elif len(bcomps) == 1:
        adj = [oc for oc in ocomps if ((olab == oc["lab"]) & (cv2.dilate(bmask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0)).any()]
        adj = sorted(adj, key=lambda c: c["cent"][0])[:2]
        seeds = [bmask & (cv2.dilate((olab == oc["lab"]).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) for oc in adj]
        lab = geodesic_split(bmask, seeds)
        blade_masks = [lab == 1, lab == 2]
    else:
        raise RuntimeError(f"frame {fi}: {len(bcomps)} blade comps")
    bmask_all = blade_masks[0] | blade_masks[1]
    byall, bxall = np.where(bmask_all)
    adj, nonadj = [], []
    for oc in ocomps:
        oy, ox = np.where(olab == oc["lab"])
        dmin = np.sqrt(((ox[:, None] - bxall[None, :]) ** 2 + (oy[:, None] - byall[None, :]) ** 2).min())
        (adj if dmin <= 6 else nonadj).append((oc, olab == oc["lab"], float(dmin)))
    if len(adj) == 2:
        hand_oranges = [adj[0][1], adj[1][1]]
    elif len(adj) == 1:
        om = adj[0][1]
        seeds = [om & (cv2.dilate(bm.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) for bm in blade_masks]
        lab = geodesic_split(om, seeds)
        hand_oranges = [lab == 1, lab == 2]
    else:
        raise RuntimeError(f"frame {fi}: {len(adj)} adjacent orange comps")
    hand_oranges.sort(key=lambda h: np.mean(np.where(h)[1]))
    hands = [np.array([np.where(h)[1].mean(), np.where(h)[0].mean()]) for h in hand_oranges]
    if len(blade_masks) == 2:
        def hb(h, bm):
            hy, hx = np.where(h)
            by, bx = np.where(bm)
            return np.sqrt(((hx[:, None] - bx[None, :]) ** 2 + (hy[:, None] - by[None, :]) ** 2).min())
        if hb(hand_oranges[0], blade_masks[0]) + hb(hand_oranges[1], blade_masks[1]) > hb(hand_oranges[0], blade_masks[1]) + hb(hand_oranges[1], blade_masks[0]):
            blade_masks = [blade_masks[1], blade_masks[0]]
    else:
        bm = blade_masks[0]
        seeds = [bm & (cv2.dilate(h.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) for h in hand_oranges]
        lab = geodesic_split(bm, seeds)
        blade_masks = [lab == 1, lab == 2]
    # cleaver pixels: blade-like cool pixels + warm hilt/gauntlet, connected to the blade core
    R, G, B = [a[..., i].astype(int) for i in range(3)]
    v = (R + G + B) / 3
    vmax = a[..., :3].max(2)
    br = B - R
    blade_like = (br >= 16) & (v >= 50) & m & ~gem & ~orange
    armor_grey = (v >= 55) & (v <= 150) & (br < 16) & ~orange & ~gem
    not_armor = m & ~gem & ~armor_grey
    cm_all = orange | blade_like
    n, lab, stats, cent = cv2.connectedComponentsWithStats(cm_all.astype(np.uint8), 8)
    cleavers = []
    for k in range(2):
        bm = blade_masks[k]
        overlap = [(int(((lab == kk) & bm).sum()), kk) for kk in range(1, n)]
        kk = max(overlap)[1]
        main = lab == kk
        extra = np.zeros_like(main)
        oy, ox = np.where(orange & ~main)
        if len(oy):
            d0 = np.hypot(ox - hands[k][0], oy - hands[k][1])
            d1 = np.hypot(ox - hands[1 - k][0], oy - hands[1 - k][1])
            sel = (d0 < d1) & (d0 < 70)
            extra[oy[sel], ox[sel]] = True
        cm = main | extra
        for _ in range(5):
            d = cv2.dilate(cm.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            cm |= d & (blade_like | orange)
        for _ in range(2):
            d = cv2.dilate(cm.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            cm |= d & not_armor
        for _ in range(1):
            d = cv2.dilate(cm.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            cm |= d & (vmax < 95) & m & ~gem
        cm = binary_fill_holes(cm)
        n2, lab2, st2, ce2 = cv2.connectedComponentsWithStats(cm.astype(np.uint8), 8)
        keep = np.zeros_like(cm)
        for j in range(1, n2):
            if st2[j, 4] >= 15:
                keep |= lab2 == j
        cm = keep
        cleavers.append({"mask": cm, "bmask": bm, "hand": hands[k].copy(), "gauntlet": hand_oranges[k].copy()})
    cleavers.sort(key=lambda c: c["hand"][0])
    return cleavers, orange


def analyze(a, fi):
    m, gem, orange, blade = classify(a)
    H, W = m.shape
    yy, xx = np.mgrid[0:H, 0:W]
    ys, xs = np.where(gem)
    gemc = np.array([xs.mean(), ys.mean()])
    cls, orange = cleavers_of(a, fi)
    cleaver_mask = cls[0]["mask"] | cls[1]["mask"]
    body = m & ~cleaver_mask
    shoulderL = gemc + np.array(SHOULDER_OFF["L"])
    shoulderR = gemc + np.array(SHOULDER_OFF["R"])
    hipL = gemc + np.array(HIP_OFF["L"])
    hipR = gemc + np.array(HIP_OFF["R"])
    knL, ftL, knR, ftR = [np.array(p, float) for p in LEGS[fi]]
    handL, handR = cls[0]["hand"], cls[1]["hand"]
    neck = gemc + np.array([0, -28])
    pelvis = gemc + np.array([0, 52])
    d_torso = seg_dist(yy, xx, neck, pelvis) * 0.75
    d_torso[disc(yy, xx, gemc + np.array([-68, 2]), 36) | disc(yy, xx, gemc + np.array([28, 8]), 22)] = 0
    d_armL = seg_dist(yy, xx, shoulderL, handL)
    d_armR = seg_dist(yy, xx, shoulderR, handR)
    d_thighL = seg_dist(yy, xx, hipL, knL)
    d_shinL = seg_dist(yy, xx, knL, ftL)
    d_thighR = seg_dist(yy, xx, hipR, knR)
    d_shinR = seg_dist(yy, xx, knR, ftR)
    dists = np.stack([d_torso, d_armL, d_armR, d_thighL, d_shinL, d_thighR, d_shinR], 0)
    best = np.argmin(dists, 0)
    names = ["torso", "armL", "armR", "thighL", "shinL", "thighR", "shinR"]
    masks = {p: body & (best == k) for k, p in enumerate(names)}
    masks["torso"] |= body & (disc(yy, xx, shoulderL, 9) | disc(yy, xx, shoulderR, 9) | disc(yy, xx, hipL, 10) | disc(yy, xx, hipR, 10))
    masks["armL"] |= body & disc(yy, xx, shoulderL, 8)
    masks["armR"] |= body & disc(yy, xx, shoulderR, 8)
    masks["thighL"] |= body & (disc(yy, xx, hipL, 9) | disc(yy, xx, knL, 9))
    masks["shinL"] |= body & disc(yy, xx, knL, 9)
    masks["thighR"] |= body & (disc(yy, xx, hipR, 9) | disc(yy, xx, knR, 9))
    masks["shinR"] |= body & disc(yy, xx, knR, 9)
    geo = dict(masks=masks, gem=gemc, shoulderL=shoulderL, shoulderR=shoulderR, hipL=hipL, hipR=hipR,
               kneeL=knL, footL=ftL, kneeR=knR, footR=ftR, handL=handL, handR=handR, cleavers=cls, orange=orange)
    return masks, geo


# ---------------------------------------------------------------- geometry helpers
def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi


def ang_of(v):
    return float(np.arctan2(v[1], v[0]))


def ik2(S, Hd, L1, L2, pole_sign=1.0):
    S = np.asarray(S, float)
    Hd = np.asarray(Hd, float)
    v = Hd - S
    d = float(np.hypot(*v))
    if d < 1e-6:
        return S + np.array([0.0, L1]), S.copy()
    u = v / d
    d2 = min(d, L1 + L2 - 0.05)
    along = (L1 * L1 - L2 * L2 + d2 * d2) / (2 * d2)
    h = np.sqrt(max(0.0, L1 * L1 - along * along))
    vp = np.array([-u[1], u[0]]) * pole_sign
    return S + u * along + vp * h, S + u * d2


def round_half_up(v):
    return np.floor(np.asarray(v, float) + 0.5).astype(int)


# ---------------------------------------------------------------- canonical sprites
def build_all(frames, W, H, geos):
    yy, xx = np.mgrid[0:H, 0:W]
    gems = [g[1]["gem"] for g in geos]
    GX, GY = gems[REF]

    def shift_mask(mask, dx, dy):
        M = np.float32([[1, 0, dx], [0, 1, dy]])
        return cv2.warpAffine(mask.astype(np.uint8), M, (W, H), flags=cv2.INTER_NEAREST, borderValue=0) > 0

    def clean(mask, min_area=25, fill=True):
        if fill:
            mask = binary_fill_holes(mask)
        n, lab, st, ce = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
        out = np.zeros_like(mask)
        for k in range(1, n):
            if st[k, 4] >= min_area:
                out |= lab == k
        return out

    def largest(mask):
        n, lab, st, ce = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
        if n <= 1:
            return np.zeros_like(mask)
        k = 1 + int(np.argmax(st[1:, 4]))
        return lab == k

    def transform_mask(mask, anchor, ang, out_anchor):
        c, s = np.cos(ang), np.sin(ang)
        R = np.array([[c, -s], [s, c]])
        ys, xs = np.where(mask)
        pts = np.stack([xs, ys], 1).astype(float) - anchor
        dst = pts @ R.T + out_anchor
        ix = round_half_up(dst[:, 0])
        iy = round_half_up(dst[:, 1])
        out = np.zeros((H, W), bool)
        ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H)
        out[iy[ok], ix[ok]] = True
        return out

    def bridge(mask, p, q, r):
        return mask | (seg_dist(yy, xx, np.asarray(p, float), np.asarray(q, float)) <= r)

    def color_fill(mask, src_img, src_mask):
        out = np.zeros((H, W, 4), np.uint8)
        out[src_mask] = src_img[src_mask]
        miss = mask & ~src_mask
        if miss.any():
            ind = distance_transform_edt(~src_mask, return_distances=False, return_indices=True)
            out[miss] = src_img[ind[0][miss], ind[1][miss]]
        return out

    sprites = {}

    # ---- cleavers + hands from f02: the orange gauntlet becomes its own hand sprite; bridge the hilt behind it
    a2 = frames[REF]
    for k, name in enumerate(("cleaverL", "cleaverR")):
        c = geos[REF][1]["cleavers"][k]
        m = c["mask"].copy()
        hand = c["hand"].copy()
        gm = c["gauntlet"].copy()
        gm = cv2.morphologyEx(gm.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
        gm = binary_fill_holes(gm) & m
        gm = (gm | (cv2.dilate(gm.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)) & m
        gm = largest(clean(gm, 30))
        cl = m & ~gm
        n, lab, st, ce = cv2.connectedComponentsWithStats(cl.astype(np.uint8), 8)
        comps_l = sorted([(int(st[j, 4]), j) for j in range(1, n)], reverse=True)
        main_lab = comps_l[0][1]
        for area, j in comps_l[1:]:
            if area < 20:
                continue
            cj = ce[j]
            my, mx = np.where(lab == main_lab)
            q = int(np.argmin((mx - cj[0]) ** 2 + (my - cj[1]) ** 2))
            cl = bridge(cl, (mx[q], my[q]), cj, 2.6)
        cl = clean(cl, 20)
        for nm, mm in ((name, cl), ("hand" + name[-1], gm)):
            img = np.zeros((H, W, 4), np.uint8)
            img[mm] = a2[mm]
            sprites[nm] = {"img": img, "mask": mm, "anchor": hand.copy(), "srcAng": 0.0}

    # ---- left pauldron from f02 (its own part; it shifts/rotates with the left arm)
    m2, geo2 = geos[REF]
    pm = largest(clean(m2["torso"] & (xx >= 30) & (xx <= 80) & (yy >= 34) & (yy <= 86), 80))
    pys, pxs = np.where(pm)
    panchor = np.array([pxs.mean(), pys.mean()])
    pimg = np.zeros((H, W, 4), np.uint8)
    pimg[pm] = frames[REF][pm]
    sprites["pauldron"] = {"img": pimg, "mask": pm, "anchor": panchor, "srcAng": 0.0}
    pauldron_placed = []
    for i in range(10):
        ang, dx, dy = PAULDRON_POSE[i]
        anchor = gems[i] + np.array([dx, dy])
        pauldron_placed.append(transform_mask(pm, panchor, np.deg2rad(ang), anchor))

    # ---- torso from static consensus across the 10 keys (excluding cleavers + pauldron)
    stack = []
    for i in range(10):
        a = frames[i]
        m = a[..., 3] > 0
        cm = geos[i][1]["cleavers"][0]["mask"] | geos[i][1]["cleavers"][1]["mask"]
        body = m & ~cm & ~pauldron_placed[i]
        stack.append(shift_mask(body, GX - gems[i][0], GY - gems[i][1]))
    votes = np.stack(stack, 0).sum(0)
    xr = xx - GX
    yr = yy - GY
    # upper torso: head + chest + right shoulder plate; lower torso: narrow waist (right side is a gap to the arm)
    poly = ((yr >= -62) & (yr <= 18) & (xr >= -52) & (xr <= 42)) | ((yr > 18) & (yr <= 52) & (xr >= -52) & (xr <= -2))
    tmask = largest(clean((votes >= 3) & poly, 60))
    tmask &= poly
    tmask = largest(clean(tmask, 60))
    k8 = np.ones((3, 3), np.uint8)
    nb = cv2.filter2D(tmask.astype(np.uint8), -1, k8) - tmask.astype(np.uint8)
    tmask &= nb >= 2
    tmask = largest(clean(tmask, 60))
    timg = np.zeros((H, W, 4), np.uint8)
    filled = np.zeros((H, W), bool)
    for i in [2, 3, 1, 4, 0, 5, 6, 7, 8, 9]:
        a = frames[i]
        cm = geos[i][1]["cleavers"][0]["mask"] | geos[i][1]["cleavers"][1]["mask"]
        ok_i = (a[..., 3] > 0) & ~cm & ~pauldron_placed[i]
        m = shift_mask(ok_i, GX - gems[i][0], GY - gems[i][1]) & tmask & ~filled
        ys, xs = np.where(m)
        sx = round_half_up(xs + gems[i][0] - GX)
        sy = round_half_up(ys + gems[i][1] - GY)
        ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
        timg[ys[ok], xs[ok]] = a[sy[ok], sx[ok]]
        filled[ys[ok], xs[ok]] = True
    miss = tmask & ~filled
    if miss.any():
        src = timg[..., 3] > 0
        ind = distance_transform_edt(~src, return_distances=False, return_indices=True)
        timg[miss] = timg[ind[0][miss], ind[1][miss]]

    # split the right shoulder cap off the torso so the far arm can draw in front of the chest under it
    cR = np.array([GX + SHOULDER_OFF["R"][0], GY + SHOULDER_OFF["R"][1] - 12.0])
    srm = largest(clean(tmask & disc(yy, xx, cR, 22.0), 40))
    simg = np.zeros((H, W, 4), np.uint8)
    simg[srm] = timg[srm]
    sprites["shoulderR"] = {"img": simg, "mask": srm, "anchor": np.array([GX, GY]), "srcAng": 0.0}
    tm = tmask & ~srm
    timg[tm == False] = 0
    sprites["torso"] = {"img": timg, "mask": tm, "anchor": np.array([GX, GY]), "srcAng": 0.0}

    # ---- arms: visible arm pixels (body minus cleaver, torso, pauldron) + capsule completion, split at the elbow
    def build_arm(side, fi):
        a = frames[fi]
        masks, geo = geos[fi]
        m = a[..., 3] > 0
        cm = geo["cleavers"][0]["mask"] | geo["cleavers"][1]["mask"]
        tplaced = shift_mask(tmask, geo["gem"][0] - GX, geo["gem"][1] - GY)
        S = geo["gem"] + np.array(SHOULDER_OFF[side])
        Hd = geo["cleavers"][0 if side == "L" else 1]["hand"]
        body = m & ~cm & ~tplaced & ~pauldron_placed[fi]
        d = seg_dist(yy, xx, S, Hd)
        mm = body & (d <= 17)
        n, lab, st, ce = cv2.connectedComponentsWithStats(mm.astype(np.uint8), 8)
        k = 1 + int(np.argmax(st[1:, 4]))
        vis = lab == k
        L1, L2 = UPPER[side], FORE[side]
        E, end = ik2(S, Hd, L1, L2, +1.0)
        r = 6.5
        d1 = seg_dist(yy, xx, S, E)
        d2 = seg_dist(yy, xx, E, end)
        full = clean(largest(vis | (d1 <= r) | (d2 <= r)), 40)
        img = color_fill(full, frames[fi], vis)
        ov = ((xx - E[0]) ** 2 + (yy - E[1]) ** 2) <= 6.5 ** 2
        near_upper = d1 <= d2
        upper_m = clean(largest(full & (near_upper | ov)), 40)
        fore_m = clean(largest(full & (~near_upper | ov)), 40)
        out = {}
        for part, mm2, anc, a1, a2 in (("upper", upper_m, S, S, E), ("fore", fore_m, E, E, end)):
            im = np.zeros((H, W, 4), np.uint8)
            im[mm2] = img[mm2]
            vec = np.asarray(a2, float) - np.asarray(a1, float)
            out[f"arm{side}_{part}"] = {"img": im, "mask": mm2, "anchor": np.asarray(anc, float),
                                        "srcAng": ang_of(vec)}
        return out

    sprites.update(build_arm("L", 2))
    sprites.update(build_arm("R", 3))

    # ---- legs: thighs + shins (to the ankle) from f07; flat planted boots from f04
    fi = 7
    a7 = frames[fi]
    masks, geo = geos[fi]
    tl = masks["thighL"].copy()
    n, lab, st, ce = cv2.connectedComponentsWithStats(tl.astype(np.uint8), 8)
    big = [j for j in range(1, n) if st[j, 4] >= 100]
    for j in big[1:]:
        py, px = np.where(lab == big[0])
        qy, qx = np.where(lab == j)
        p = np.stack([px, py], 1).astype(float)
        q = np.stack([qx, qy], 1).astype(float)
        d2 = ((p[:, None, :] - q[None, :, :]) ** 2).sum(2)
        ii = np.unravel_index(np.argmin(d2), d2.shape)
        tl = bridge(tl, p[ii[0]], q[ii[1]], 3.0)
    tl = clean(largest(tl), 40)
    tr_src = clean(largest(masks["thighR"]), 40)
    hipR = geo["gem"] + np.array(HIP_OFF["R"])
    knR = np.asarray(geo["kneeR"], float)
    tr = clean(largest(tr_src | (seg_dist(yy, xx, hipR, hipR + (knR - hipR) * 0.35) <= 11.0)), 40)
    for side, tmask_leg, src_leg in (("L", tl, tl), ("R", tr, tr_src)):
        hip = geo["gem"] + np.array(HIP_OFF[side])
        kn = np.asarray(geo["knee" + side], float)
        img = color_fill(tmask_leg, a7, src_leg)
        sprites["thigh" + side] = {"img": img, "mask": tmask_leg, "anchor": hip.copy(),
                                   "srcAng": ang_of(kn - hip)}
    for side in ("L", "R"):
        kn = np.asarray(geo["knee" + side], float)
        ft = np.asarray(geo["foot" + side], float)
        v = ft - kn
        u = v / np.hypot(*v)
        perp = np.array([-u[1], u[0]])
        proj = (xx - kn[0]) * u[0] + (yy - kn[1]) * u[1]
        off = (xx - kn[0]) * perp[0] + (yy - kn[1]) * perp[1]
        ap = LEG_ANKLE_PROJ[side]
        sm = masks["shin" + side] & (proj <= ap)
        near = (a7[..., 3] > 0) & (proj >= 0) & (proj <= ap) & (np.abs(off) <= 20)
        sm = clean(largest(sm | (near & (cv2.dilate(sm.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0))), 25)
        ankle = kn + u * ap
        img = np.zeros((H, W, 4), np.uint8)
        img[sm] = a7[sm]
        sprites["shin" + side] = {"img": img, "mask": sm, "anchor": kn.copy(),
                                  "srcAng": ang_of(ankle - kn)}

    # boots: clean flat planted boot cut from the f04 far leg; near boot is a nearest-neighbour 1.25x copy
    a4 = frames[BOOT_SRC["frame"]]
    bax, bay = BOOT_SRC["ankle"]
    boot_far = clean((a4[..., 3] > 0) & (xx >= 88) & (xx <= 148) & (yy >= 217) & (yy <= 238), 15)
    img = np.zeros((H, W, 4), np.uint8)
    img[boot_far] = a4[boot_far]
    sprites["bootR"] = {"img": img, "mask": boot_far, "anchor": np.array([bax, bay]), "srcAng": 0.0}
    sc = BOOT_SRC["near_scale"]
    boot_near = np.zeros((H, W), bool)
    imgL = np.zeros((H, W, 4), np.uint8)
    for ty in range(int(bay - 4), min(H, int(bay + 24 * sc) + 2)):
        for tx in range(int(bax - 26 * sc), min(W, int(bax + 20 * sc) + 2)):
            sx = int(round_half_up(bax + (tx - bax) / sc))
            sy = int(round_half_up(bay + (ty - bay) / sc))
            if 0 <= sx < W and 0 <= sy < H and boot_far[sy, sx]:
                boot_near[ty, tx] = True
                imgL[ty, tx] = a4[sy, sx]
    sprites["bootL"] = {"img": imgL, "mask": boot_near, "anchor": np.array([bax, bay]), "srcAng": 0.0}

    leg_src = {}
    for side in ("L", "R"):
        hip = geo["gem"] + np.array(HIP_OFF[side])
        kn = np.asarray(geo["knee" + side], float)
        leg_src[side] = {"thigh": float(np.hypot(*(kn - hip))), "shin": float(LEG_ANKLE_PROJ[side])}
    return sprites, {"GX": GX, "GY": GY, "gems": gems, "leg_src": leg_src}


# ---------------------------------------------------------------- key poses + 60-frame bake
def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi


def unwrap_loop(vals):
    out = [vals[0]]
    for v in vals[1:]:
        out.append(out[-1] + wrap(v - out[-1]))
    return out


def catmull(p0, p1, p2, p3, s):
    return 0.5 * ((2 * p1) + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (-p0 + 3 * p1 - 3 * p2 + p3) * s * s * s)


def spline_loop(vals, x):
    """Periodic Catmull-Rom through vals[0..n-1] at fractional index x."""
    n = len(vals)
    x = x % n
    i = int(np.floor(x))
    s = x - i
    return catmull(vals[(i - 1) % n], vals[i % n], vals[(i + 1) % n], vals[(i + 2) % n], s)


def ik_flex(S, Hd, L1, L2):
    """2-bone IK that always bends the knee anatomically (positive flexion: shin rotates back/up)."""
    S = np.asarray(S, float)
    Hd = np.asarray(Hd, float)
    v = Hd - S
    d = float(np.hypot(*v))
    reach = L1 + L2
    if d < 1e-6:
        return S + np.array([0.0, L1]), S.copy(), ang_of((0.0, L1)), ang_of((0.0, L2)), 0.0, 0.0
    u = v / d
    d2 = min(d, reach - 1e-4)
    along = (L1 * L1 - L2 * L2 + d2 * d2) / (2 * d2)
    h = np.sqrt(max(0.0, L1 * L1 - along * along))
    p = np.array([-u[1], u[0]])
    cands = []
    for sign in (1.0, -1.0):
        E = S + u * along + p * h * sign
        A = S + u * d2
        th = ang_of(E - S)
        sh = ang_of(A - E)
        flex = wrap(sh - th)
        cands.append((flex, E, A, th, sh))
    pos = [c for c in cands if c[0] >= 0.0]
    best = min(pos, key=lambda c: c[0]) if pos else max(cands, key=lambda c: c[0])
    flex, E, A, th, sh = best
    return E, A, th, sh, float(flex), max(0.0, d - reach)


def build_arm_keys(frames, W, H, geos, sprites):
    """Reference key poses for the arms (IK to the gauntlet targets) and cleavers (2-angle silhouette fit)."""
    cleavers = [sprites["cleaverL"], sprites["cleaverR"]]
    angles = np.arange(-120, 120.1, 2.0)
    # fit the blade silhouettes only: robust against gauntlet removal and hilt occlusion
    pts = [np.where(cleavers[k]["mask"] & geos[REF][1]["cleavers"][k]["bmask"])[::-1] for k in (0, 1)]
    cleaver_pose = []
    for i in range(10):
        c0, c1 = geos[i][1]["cleavers"]
        keym = c0["bmask"] | c1["bmask"]
        ys, xs = np.where(keym)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        keyc = keym[y0:y1, x0:x1]
        rot_masks = []
        for k in (0, 1):
            hand = geos[i][1]["cleavers"][k]["hand"]
            sx, sy = pts[k][0].astype(float), pts[k][1].astype(float)
            arr = []
            for deg in angles:
                a = np.deg2rad(deg)
                ca, sa = np.cos(a), np.sin(a)
                dx = sx - cleavers[k]["anchor"][0]
                dy = sy - cleavers[k]["anchor"][1]
                ix = round_half_up(dx * ca - dy * sa + hand[0]) - x0
                iy = round_half_up(dx * sa + dy * ca + hand[1]) - y0
                out = np.zeros((y1 - y0, x1 - x0), bool)
                ok = (ix >= 0) & (ix < x1 - x0) & (iy >= 0) & (iy < y1 - y0)
                out[iy[ok], ix[ok]] = True
                arr.append(out)
            rot_masks.append(arr)
        best = (-1.0, (0.0, 0.0))
        for a in range(len(angles)):
            ma = rot_masks[0][a]
            for b in range(len(angles)):
                u = ma | rot_masks[1][b]
                uni = int((u | keyc).sum())
                iou = int((u & keyc).sum()) / uni if uni else 0.0
                if iou > best[0]:
                    best = (iou, (angles[a], angles[b]))
        cleaver_pose.append({"L": np.deg2rad(best[1][0]), "R": np.deg2rad(best[1][1]), "iou": best[0]})
    keys = []
    for i in range(10):
        masks, geo = geos[i]
        gem = geo["gem"].copy()
        S_L = gem + np.array(SHOULDER_OFF["L"])
        S_R = gem + np.array(SHOULDER_OFF["R"])
        H_L = geo["cleavers"][0]["hand"]
        H_R = geo["cleavers"][1]["hand"]
        E_L, hand_L = ik2(S_L, H_L, UPPER["L"], FORE["L"], +1.0)
        E_R, hand_R = ik2(S_R, H_R, UPPER["R"], FORE["R"], +1.0)
        keys.append({
            "gem": gem,
            "armL_u": ang_of(E_L - S_L), "armL_f": ang_of(hand_L - E_L),
            "armR_u": ang_of(E_R - S_R), "armR_f": ang_of(hand_R - E_R),
            "cleavL": cleaver_pose[i]["L"], "cleavR": cleaver_pose[i]["R"],
        })
    return keys, cleaver_pose


def build_frames(arm_keys, geos, sprites, info, n=60):
    gems = [k["gem"] for k in arm_keys]
    gy_mean = float(np.mean([g[1] for g in gems]))
    gx = [float(g[0]) for g in gems]
    gy = [gy_mean + (float(g[1]) - gy_mean) * BOB_SCALE for g in gems]

    pdx = [float(PAULDRON_POSE[i][1]) for i in range(10)]
    pdy = [float(PAULDRON_POSE[i][2]) for i in range(10)]
    pang = [float(np.deg2rad(PAULDRON_POSE[i][0])) for i in range(10)]

    armL_u = unwrap_loop([k["armL_u"] for k in arm_keys])
    armL_f = unwrap_loop([k["armL_f"] for k in arm_keys])
    armR_u = unwrap_loop([k["armR_u"] for k in arm_keys])
    armR_f = unwrap_loop([k["armR_f"] for k in arm_keys])
    cleavL = unwrap_loop([k["cleavL"] for k in arm_keys])
    cleavR = unwrap_loop([k["cleavR"] for k in arm_keys])
    hand_src_fore = {"L": arm_keys[REF]["armL_f"], "R": arm_keys[REF]["armR_f"]}

    def boot_low(side, ang):
        sp = sprites["boot" + side]
        ys, xs = np.where(sp["mask"])
        dx = xs - sp["anchor"][0]
        dy = ys - sp["anchor"][1]
        return float((np.sin(ang) * dx + np.cos(ang) * dy).max())

    # leg cycle anchor targets in world coordinates: phase i happens at global key (i - offset) mod 10
    leg_src = info["leg_src"]
    leg_cycle = {}
    for side in ("L", "R"):
        S = leg_src[side]["thigh"] + leg_src[side]["shin"]
        off = LEG_OFFSET[side]
        xs, ys = [], []
        for ph in range(10):
            t = (ph - off) % 10.0
            hip = np.array([spline_loop(gx, t), spline_loop(gy, t)]) + np.array(HIP_ANIM[side])
            bang = float(np.deg2rad(LEG_BOOT[ph]))
            ax = hip[0] + LEG_DX[ph] * S
            if ph in LEG_STANCE:
                ay = GROUND_Y - boot_low(side, bang)
            else:
                ay = hip[1] + LEG_DY[ph] * S
            xs.append(ax)
            ys.append(ay)
        leg_cycle[side] = {"x": xs, "y": ys, "S": S, "L1": leg_src[side]["thigh"], "L2": leg_src[side]["shin"]}

    out = []
    dbg = []
    for f in range(n):
        t = f * 10.0 / n
        gem = np.array([spline_loop(gx, t), spline_loop(gy, t)])
        p_anchor = gem + np.array([spline_loop(pdx, t), spline_loop(pdy, t)])
        p_ang = spline_loop(pang, t)

        aLu = wrap(spline_loop(armL_u, t))
        aLf = wrap(spline_loop(armL_f, t))
        aRu = wrap(spline_loop(armR_u, t))
        aRf = wrap(spline_loop(armR_f, t))
        cL = wrap(spline_loop(cleavL, t))
        cR = wrap(spline_loop(cleavR, t))
        S_L = gem + np.array(SHOULDER_OFF["L"])
        S_R = gem + np.array(SHOULDER_OFF["R"])
        E_L = S_L + UPPER["L"] * np.array([np.cos(aLu), np.sin(aLu)])
        H_L = E_L + FORE["L"] * np.array([np.cos(aLf), np.sin(aLf)])
        E_R = S_R + UPPER["R"] * np.array([np.cos(aRu), np.sin(aRu)])
        H_R = E_R + FORE["R"] * np.array([np.cos(aRf), np.sin(aRf)])

        parts = {
            "torso": [gem[0], gem[1], 0.0],
            "shoulderR": [gem[0], gem[1], 0.0],
            "pauldron": [p_anchor[0], p_anchor[1], p_ang],
            "armL_upper": [S_L[0], S_L[1], aLu],
            "armL_fore": [E_L[0], E_L[1], aLf],
            "handL": [H_L[0], H_L[1], aLf - hand_src_fore["L"]],
            "cleaverL": [H_L[0], H_L[1], cL],
            "armR_upper": [S_R[0], S_R[1], aRu],
            "armR_fore": [E_R[0], E_R[1], aRf],
            "handR": [H_R[0], H_R[1], aRf - hand_src_fore["R"]],
            "cleaverR": [H_R[0], H_R[1], cR],
        }
        joints = {
            "gem": gem, "pauldron": p_anchor,
            "shoulderN": S_L, "elbowN": E_L, "handN": H_L,
            "shoulderF": S_R, "elbowF": E_R, "handF": H_R,
        }
        for side, tag in (("L", "N"), ("R", "F")):
            L = leg_cycle[side]
            p = (t + LEG_OFFSET[side]) % 10.0
            ax = float(spline_loop(L["x"], p))
            ay = float(spline_loop(L["y"], p))
            bang = float(np.deg2rad(spline_loop(LEG_BOOT, p)))
            stance = p >= 7.0 or p < 1.0
            if stance:
                ay = GROUND_Y - boot_low(side, bang)
            hip = gem + np.array(HIP_ANIM[side])
            knee, ankle, th, sh, flex, over = ik_flex(hip, (ax, ay), L["L1"], L["L2"])
            parts["thigh" + side] = [hip[0], hip[1], th]
            parts["shin" + side] = [knee[0], knee[1], sh]
            parts["boot" + side] = [ankle[0], ankle[1], bang]
            joints["hip" + tag] = hip
            joints["knee" + tag] = knee
            joints["foot" + tag] = ankle
            dbg.append({"f": f, "side": side, "p": p, "stance": stance, "flex": flex, "over": over,
                        "ankle_y": float(ankle[1]), "bang": bang})

        p_out = {k: [round(float(v[0]), 3), round(float(v[1]), 3), round(float(v[2]), 3)] for k, v in parts.items()}
        j_out = {k: [round(float(v[0]), 3), round(float(v[1]), 3)] for k, v in joints.items()}
        out.append({"p": p_out, "j": j_out})
    return out, dbg, hand_src_fore


# ---------------------------------------------------------------- data module + renderer
def encode_sprite(sp):
    img = sp["img"]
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
    anchor = [round(float(sp["anchor"][0]), 4), round(float(sp["anchor"][1]), 4)]
    src_ang = round(float(sp["srcAng"]), 4)
    return {"anchor": anchor, "srcAng": src_ang, "palette": pal, "runs": runs}


def write_data_js(sprites, frames):
    lines = [
        "// Tall Knight canonical part rig: 17 rigid part sprites + 60 frames of part transforms (1 s run cycle).",
        "// Generated by tools/tall-knight-rig.py from the traced keys in _tall-knight-traced.js; do not edit by hand.",
        "// Sprites live in the native 249x242 traced-frame space; src/core/rig-tall-knight.js draws them rigidly.",
        "export const RIG = {",
        f"  w: {RIG_W}, h: {RIG_H}, ox: {RIG_OX}, oy: {RIG_OY}, groundY: {GROUND_Y},",
        f"  layers: {json.dumps(LAYERS)},",
        "};",
        "",
        "export const PARTS = {",
    ]
    for name in sorted(sprites):
        d = encode_sprite(sprites[name])
        lines.append(f"  {name}: " + json.dumps(d, separators=(",", ":")) + ",")
    lines.append("};")
    lines.append("")
    lines.append("export const FRAMES = [")
    for fr in frames:
        lines.append("  " + json.dumps(fr, separators=(",", ":")) + ",")
    lines.append("];")
    lines.append("")
    return "\n".join(lines)


class DataRenderer:
    """Python mirror of src/core/rig-tall-knight.js, drawing from the exact generated data (for checks/sheets)."""

    def __init__(self, sprites, frames, W, H):
        self.W, self.H = W, H
        self.frames = frames
        self.parts = {}
        for name, sp in sprites.items():
            d = encode_sprite(sp)
            self.parts[name] = {
                "anchor": np.array(d["anchor"], float), "srcAng": d["srcAng"],
                "img": sp["img"].copy(), "mask": sp["mask"].copy(),
            }

    def render(self, fr):
        W, H = self.W, self.H
        out = np.zeros((H, W, 4), np.uint8)
        for name in LAYERS:
            sp = self.parts[name]
            ax, ay, ang = fr["p"][name]
            self._draw_rigid(out, sp, np.array([ax, ay]), ang)
        # drop tiny detached specks (<= 10 px): thin blade-tip slivers that break off under rotation
        op = (out[..., 3] > 0).astype(np.uint8)
        n, lab, st, ce = cv2.connectedComponentsWithStats(op, 8)
        for j in range(1, n):
            if st[j, 4] <= 10:
                out[lab == j] = 0
        return out

    def _draw_rigid(self, out, sp, tgt_anchor, tgt_ang):
        W, H = self.W, self.H
        img, mask = sp["img"], sp["mask"]
        src_anchor = sp["anchor"]
        dth = tgt_ang - sp["srcAng"]
        c, s = np.cos(dth), np.sin(dth)
        ys, xs = np.where(mask)
        if abs(dth) < 1e-9:
            dx, dy = tgt_anchor - src_anchor
            nx = round_half_up(xs + dx)
            ny = round_half_up(ys + dy)
            ok = (nx >= 0) & (nx < W) & (ny >= 0) & (ny < H)
            out[ny[ok], nx[ok]] = img[ys[ok], xs[ok]]
            return
        dx = xs - src_anchor[0]
        dy = ys - src_anchor[1]
        fx = c * dx - s * dy + tgt_anchor[0]
        fy = s * dx + c * dy + tgt_anchor[1]
        x0 = max(0, int(np.floor(fx.min())) - 1)
        x1 = min(W - 1, int(np.ceil(fx.max())) + 1)
        y0 = max(0, int(np.floor(fy.min())) - 1)
        y1 = min(H - 1, int(np.ceil(fy.max())) + 1)
        if x1 < x0 or y1 < y0:
            return
        gy, gx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        qx = gx.ravel() - tgt_anchor[0]
        qy = gy.ravel() - tgt_anchor[1]
        sx = round_half_up(c * qx + s * qy + src_anchor[0])
        sy = round_half_up(-s * qx + c * qy + src_anchor[1])
        ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
        sel = np.zeros(len(sx), bool)
        sel[ok] = mask[sy[ok], sx[ok]]
        out[gy.ravel()[sel], gx.ravel()[sel]] = img[sy[sel], sx[sel]]


# ---------------------------------------------------------------- review sheets + stats
def save_keys_sheet(frames, rendered, W, H, path):
    PAD, GAP = 8, 6
    cell_w = W * 2 + GAP
    sheet = Image.new("RGB", (5 * (cell_w + PAD) + PAD, 2 * (H + 18) + PAD), (12, 11, 18))
    d = ImageDraw.Draw(sheet)
    for i in range(10):
        r, c = divmod(i, 5)
        ref = frames[i][..., :3].copy()
        ref[frames[i][..., 3] == 0] = (18, 17, 24)
        rg = rendered[i * 6][..., :3].copy()
        rg[rendered[i * 6][..., 3] == 0] = (18, 17, 24)
        cell = np.concatenate([ref, np.full((H, GAP, 3), (40, 40, 50), np.uint8), rg], 1)
        x = PAD + c * (cell_w + PAD)
        y = PAD + r * (H + 18) + 14
        sheet.paste(Image.fromarray(cell), (x, y))
        d.text((x, y - 12), f"f{i:02d} traced key | rig key", fill=(255, 255, 255))
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path)


def save_cycle_sheet(rendered, W, H, path):
    PAD, GAP = 8, 4
    sel = list(range(0, 60, 5))  # 12 frames across the cycle
    cols, rows = 4, 3
    sheet = Image.new("RGB", (cols * (W + GAP) + GAP, rows * (H + 18) + GAP), (12, 11, 18))
    d = ImageDraw.Draw(sheet)
    for idx, k in enumerate(sel):
        r, c = divmod(idx, cols)
        rgb = rendered[k][..., :3].copy()
        rgb[rendered[k][..., 3] == 0] = (18, 17, 24)
        x = GAP + c * (W + GAP)
        y = GAP + r * (H + 18) + 14
        sheet.paste(Image.fromarray(rgb), (x, y))
        d.text((x, y - 12), f"frame {k:02d}  ({k / 60:.2f}s)", fill=(255, 255, 255))
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path)


def save_legs_sheet(rendered, W, H, path):
    """20 frames every 3 frames, lower body at 2x, with the ground line."""
    PAD, GAP = 6, 4
    x0, x1, y0, y1 = 5, 205, 125, 242
    s = 2
    cw, ch = (x1 - x0) * s, (y1 - y0) * s
    sel = list(range(0, 60, 3))
    cols, rows = 5, 4
    sheet = Image.new("RGB", (cols * (cw + GAP) + GAP, rows * (ch + 18) + GAP), (12, 11, 18))
    d = ImageDraw.Draw(sheet)
    for idx, k in enumerate(sel):
        r, c = divmod(idx, cols)
        a = rendered[k][y0:y1, x0:x1]
        rgb = np.full((y1 - y0, x1 - x0, 3), (18, 17, 24), np.uint8)
        mk = a[..., 3] > 0
        rgb[mk] = a[mk][:,:3]
        im = Image.fromarray(rgb).resize((cw, ch), Image.NEAREST)
        x = GAP + c * (cw + GAP)
        y = GAP + r * (ch + 18) + 14
        sheet.paste(im, (x, y))
        gy = y + int((GROUND_Y - y0) * s)
        d.line([x, gy, x + cw, gy], fill=(70, 52, 52))
        d.text((x, y - 12), f"frame {k:02d}  ({k / 60:.2f}s)", fill=(255, 255, 255))
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path)


def stats(ref_frames, rendered, cleaver_pose, sprites, dbg, anim_frames):
    print("key   iou   refpx  rigpx")
    for i in range(10):
        img = rendered[i * 6]
        ref = ref_frames[i]
        mref = ref[..., 3] > 0
        mr = img[..., 3] > 0
        print(f"f{i:02d}  {(mref & mr).sum() / (mref | mr).sum():.3f}  {int(mref.sum()):5d}  {int(mr.sum()):5d}")
    print("cleaver blade fit:", " ".join(f"f{i:02d} {cleaver_pose[i]['iou']:.2f}" for i in range(10)))
    specks = 0
    multi = 0
    diffs = []
    for k, img in enumerate(rendered):
        op = img[..., 3] > 0
        n, lab, st, ce = cv2.connectedComponentsWithStats(op.astype(np.uint8), 8)
        for j in range(1, n):
            if st[j, 4] <= 10:
                specks += 1
            elif st[j, 4] < 50:
                multi += 1
        nxt = rendered[(k + 1) % 60]
        ma = op
        mb = nxt[..., 3] > 0
        diffs.append(int((ma ^ mb).sum()) + int((ma & mb & ((img[..., :3] != nxt[..., :3]).any(2))).sum()))
    print(f"frames: {len(rendered)}  specks<=10px: {specks}  small<50px: {multi}")
    print(f"frame diff min/avg/max: {min(diffs)}/{sum(diffs) // len(diffs)}/{max(diffs)}  loop seam: {diffs[-1]}")
    print("opaque px min/max:", min(int((r[..., 3] > 0).sum()) for r in rendered), max(int((r[..., 3] > 0).sum()) for r in rendered))
    for side in ("L", "R"):
        rows = [r for r in dbg if r["side"] == side]
        flex = [np.degrees(r["flex"]) for r in rows]
        over = [r["over"] for r in rows]
        st_rows = [r for r in rows if r["stance"]]
        # boot sole error in stance: actual ankle y + boot_low(angle) - ground
        errs = []
        sp = sprites["boot" + side]
        ys, xs = np.where(sp["mask"])
        dxs, dys = xs - sp["anchor"][0], ys - sp["anchor"][1]
        for r in st_rows:
            c, s = np.cos(r["bang"]), np.sin(r["bang"])
            low = float((s * dxs + c * dys).max())
            errs.append(abs(r["ankle_y"] + low - GROUND_Y))
        print(f"leg {side}: knee flex {min(flex):5.1f}..{max(flex):5.1f} deg  reach shortfall max {max(over):.2f}px  "
              f"stance sole error max {max(errs) if errs else 0.0:.2f}px")
    # max per-frame angular jumps for limbs/cleavers
    names = ["armL_upper", "armL_fore", "armR_upper", "armR_fore", "cleaverL", "cleaverR",
             "thighL", "shinL", "bootL", "thighR", "shinR", "bootR"]
    jumps = {nm: 0.0 for nm in names}
    for f in range(60):
        a, b = anim_frames[f]["p"], anim_frames[(f + 1) % 60]["p"]
        for nm in names:
            jumps[nm] = max(jumps[nm], abs(np.degrees(wrap(b[nm][2] - a[nm][2]))))
    print("max per-frame angular jump (deg):", " ".join(f"{nm} {jumps[nm]:.1f}" for nm in names))


def main():
    ap = argparse.ArgumentParser(description="Build the Tall Knight canonical part rig and 60-frame cycle")
    ap.add_argument("--check", action="store_true", help="print stats only, do not write files")
    ap.add_argument("--sheet", action="store_true", help="also write the key/cycle/legs review sheets")
    args = ap.parse_args()

    frames, W, H, names = load_frames()
    geos = [analyze(a, i) for i, a in enumerate(frames)]
    sprites, info = build_all(frames, W, H, geos)
    arm_keys, cleaver_pose = build_arm_keys(frames, W, H, geos, sprites)
    fr, dbg, hand_src_fore = build_frames(arm_keys, geos, sprites, info, 60)
    renderer = DataRenderer(sprites, fr, W, H)
    rendered = [renderer.render(f) for f in fr]
    stats(frames, rendered, cleaver_pose, sprites, dbg, fr)
    print("parts:", ", ".join(f"{n} {int(sprites[n]['mask'].sum())}px" for n in sorted(sprites)))
    if args.check:
        return
    OUT_JS.write_text(write_data_js(sprites, fr))
    print(f"wrote {OUT_JS.relative_to(ROOT)} ({OUT_JS.stat().st_size} bytes)")
    if args.sheet:
        save_keys_sheet(frames, rendered, W, H, KEYS_PNG)
        save_cycle_sheet(rendered, W, H, CYCLE_PNG)
        save_legs_sheet(rendered, W, H, LEGS_PNG)
        print(f"wrote {KEYS_PNG.relative_to(ROOT)}")
        print(f"wrote {CYCLE_PNG.relative_to(ROOT)}")
        print(f"wrote {LEGS_PNG.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
