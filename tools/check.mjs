#!/usr/bin/env node
// Check effects for the mistakes eyes miss: missing meta, drawing outside the canvas, one-shots that don't
// end clean, loops with a seam, randomness that isn't seeded, slow frames.
//
//   node tools/check.mjs                       every effect
//   node tools/check.mjs fire ui/level-up      some of them
//   node tools/check.mjs --json                the verdict envelope on stdout (tools/lib/verdict.mjs)
//   node tools/check.mjs --out /tmp/verdict    also write it as a file; --strict makes warnings fail
//
// Exit code: 1 if any effect fails, 0 otherwise.

import { readFileSync } from "node:fs";
import { rigFor } from "../src/core/rigs.js";
import { resolveIds, allIds, loadEffect } from "./lib/fxlib.mjs";
import { note, parseFlags, statusOf, finish, progress } from "./lib/verdict.mjs";
import { createFrame, clearFrame, painterFor, createFx, createAct, poseAt, stockActor, resolveOptions, Painter, BACKDROPS } from "../src/core/index.js";

const { flags, ids: args } = parseFlags(process.argv.slice(2));
const ids = args.length ? resolveIds(args) : allIds();
const M = 24; // margin around the canvas, to catch pixels drawn outside it
const SEEDS = [2, 3, 7]; // other seeds can throw particles further: look for spills with them too
// --strict makes warnings fail. --strict-to-fail does the same, so "snapshot --accept --strict" can mean
// "accept, and fail while anything still warns" (snapshot.mjs needs the same flag to parse the same way).
const strict = flags.strict === true || flags["strict-to-fail"] === true

function drawAt(fx, t, frame, opts) {
  const { mod, meta } = fx, p = painterFor(clearFrame(frame));
  p.place(meta.origin[0], meta.origin[1]);
  if (mod.drawBack) mod.drawBack(p, t, opts);
  mod.draw(p, t, opts);
}
// an act: its data makes sense, and the body doesn't teleport when no key asked it to
const POSE_KEYS = new Set("x y crouch hipX hipTurn sway roll neck clean cleanKeep lean twist turn yaw hx hy look fx fy fz bx by bz ffx ffy fbx fby fzz bzz ffyaw fbyaw ffroll fbroll ffknee fbknee ffkneeUp fbkneeUp ffstretch fbstretch ffboot fbboot ffthick fbthick weapon sa two offWeapon sb armsFront toeF toeB face ghost wl wz pull nocked".split(" "));
const TALL_KEYS = new Set("pelX pelY chestX chestY headX headY handNX handNY handFX handFY cleaverN cleaverF footNX footNY footFX footFY".split(" "));
const TRACED_KEYS = new Set(["frame"]);
function checkAct(fx, errs, notes) {
  const { mod, meta } = fx, a = mod.act, k = a.poses;
  const rig = rigFor(meta), tall = meta.rig === "tall-knight", traced = meta.rig === "tall-knight-traced";
  const poseKeys = traced ? TRACED_KEYS : tall ? TALL_KEYS : POSE_KEYS;
  const hands = (q) => traced ? [0, 0, 0, 0] : tall ? [q.handNX ?? 0, q.handNY ?? 0, q.handFX ?? 0, q.handFY ?? 0] : [q.fx ?? 7, q.fy ?? -14, q.bx ?? -8, q.by ?? -14];
  if (!Array.isArray(k) || !k.length) return errs.push(note("act-empty", "act.poses is empty"));
  k.forEach(([t, pose], i) => {
    if (typeof t !== "number") errs.push(note("act-key-time", `act key ${i}: no time`, { key: i }));
    if (i && t < k[i - 1][0]) errs.push(note("act-key-order", `act keys out of order at ${t}`, { t }));
    for (const n of Object.keys(pose)) if (!poseKeys.has(n)) errs.push(note("act-pose-field", `act key at ${t}: unknown pose field "${n}"`, { t, field: n }));
  });
  // arms don't stretch: a hand asked to go further than it can falls short of where the effect needs it
  for (const [t, pose] of k) {
    const short = rig.shortfall(pose);
    if (short > 3.5) { notes.push(note("act-hand-short", `act: at t = ${t} a hand falls ${short.toFixed(0)} px short of where the pose wants it: step the body in`, { t, px: +short.toFixed(1) })); break; }
  }
  // the upper arm should swing too. If the elbow stays put relative to its shoulder while the hand travels, the
  // forearm is doing all the work — it reads as the arm flaring out behind the body rather than swinging. Only arms
  // that actually swing are judged: a hand held still is not evidence either way, and a key marked "snap" moves the
  // body on purpose (the elbow has no time to follow, which is the point), so a snap in the act skips the test.
  const snaps = k.some(([, , how]) => how === "snap");
  if (!snaps)
    for (const side of ["N", "F"]) {
      const elbows = [], hands = [];
      for (const [, pose] of k) {
        const J = rig.skeleton(pose).joints;
        elbows.push(J["elbow" + side][0] - J["shoulder" + side][0]);
        hands.push(J["hand" + side][0]);
      }
      const travel = (a) => Math.max(...a) - Math.min(...a);
      const swing = travel(hands), elbow = travel(elbows);
      if (swing > 3 && elbow < swing * 0.25)
        notes.push(note("act-elbow-starved", `act: the ${side === "N" ? "near" : "far"} hand travels ${swing.toFixed(1)} px but its elbow only ${elbow.toFixed(1)} px: the forearm is flaring, not swinging`, { side, hand: +swing.toFixed(1), elbow: +elbow.toFixed(1) }));
    }
  const first = k[0][0], last = k[k.length - 1][0], D = meta.duration;
  for (const h of a.hits ?? []) {
    if (!(h.t >= first && h.t <= Math.max(last, D))) errs.push(note("act-hit-outside", `act hit at ${h.t} is outside the act`, { t: h.t }));
    if (h.stop > 0.3) notes.push(note("act-hit-long", `act hit at ${h.t} freezes for ${h.stop} s: past 0.3 s it reads as a stall`, { t: h.t, stop: h.stop }));
  }
  if (meta.loop) {
    if (last !== D) errs.push(note("act-loop-end", `a loop's poses end at its duration (${D}), not ${last}`, { last, duration: D }));
    const from = k.findIndex(([t]) => t >= 0);
    if (k[from]?.[0] !== 0) errs.push(note("act-loop-key0", "a loop's poses need a key at t = 0"));
    else {
      const A = poseAt(k, 0), B = poseAt(k, D);
      const seam = Math.max(...hands(A).map((v, i) => Math.abs(v - hands(B)[i])), Math.abs((A.crouch ?? 0) - (B.crouch ?? 0)), Math.abs((A.x ?? 0) - (B.x ?? 0)));
      if (seam > 2) notes.push(note("act-loop-seam", `act's loop has a seam: the body jumps ${seam.toFixed(0)} px from its last pose to its first`, { px: +seam.toFixed(1) }));
    }
  } else if (last < D - 1e-3 && last < 0) errs.push(note("act-ends-early", "an act's poses end before the effect starts"));
  // the smooth stretches: a hand moving more than this in one 12 fps step is a pop nobody asked for
  for (let i = 1; i < k.length; i++) {
    const [t0, , ] = k[i - 1], [t1, , how] = k[i];
    if (how === "snap" || t1 - t0 < 1 / 12) continue;
    for (let t = t0; t < t1 - 1 / 12; t += 1 / 12) {
      const d = Math.max(...hands(poseAt(k, t)).map((v, j) => Math.abs(v - hands(poseAt(k, t + 1 / 12))[j])));
      if (d > 30) { notes.push(note("act-hand-jump", `act: a hand jumps ${d.toFixed(0)} px in one step at t = ${t.toFixed(2)}: add a key or mark it "snap"`, { t: +t.toFixed(2), px: +d.toFixed(1) })); break; }
    }
  }
  // it runs, ends and doesn't throw
  const inst = createAct(mod, { x: 100, y: 100 }), f = createFrame(400, 300);
  for (let i = 0; i < 900 && !inst.done(); i++) {
    inst.update(1 / 30);
    if (i % 3 === 0) inst.draw(clearFrame(f));
  }
  if (!meta.loop && !inst.done()) errs.push(note("act-never-ends", "the act never ends"));
}
// explicit keyframes: named poses on the asset's timeline that the gallery and sprite sheets mark
function checkKeyframes(fx, errs, notes) {
  const { mod, meta } = fx;
  if (mod.keyframes === undefined) return;
  const ks = mod.keyframes;
  if (!Array.isArray(ks)) return errs.push(note("keyframe-shape", "keyframes must be an array of { name, t, pose }"));
  let lastT = -Infinity;
  ks.forEach((k, i) => {
    if (!k || typeof k !== "object") return errs.push(note("keyframe-shape", `keyframes[${i}] is not an object`, { key: i }));
    if (typeof k.name !== "string" || !k.name.trim()) errs.push(note("keyframe-name", `keyframes[${i}] needs a non-empty name`, { key: i }));
    if (typeof k.t !== "number" || !Number.isFinite(k.t) || k.t < -1e-9 || k.t > meta.duration + 1e-9) errs.push(note("keyframe-time", `keyframes[${i}] t must be in 0..${meta.duration}`, { key: i, t: k.t }));
    else {
      if (k.t < lastT - 1e-9) errs.push(note("keyframe-order", `keyframes[${i}] goes back in time`, { key: i, t: k.t }));
      lastT = k.t;
      const f = k.t * meta.fps;
      if (Math.abs(f - Math.round(f)) > 1e-3) notes.push(note("keyframe-grid", `keyframes[${i}] (${k.name || "unnamed"}) is at frame ${f.toFixed(2)}: put it on a whole frame`, { key: i, frame: +f.toFixed(2) }));
    }
    if (k.pose !== undefined) {
      if (!k.pose || typeof k.pose !== "object") errs.push(note("keyframe-pose", `keyframes[${i}] pose must be an object`, { key: i }));
      else for (const n of Object.keys(k.pose)) if (!((meta.rig === "tall-knight-traced" ? TRACED_KEYS : meta.rig === "tall-knight" ? TALL_KEYS : POSE_KEYS)).has(n)) errs.push(note("keyframe-pose", `keyframes[${i}] pose has unknown field "${n}"`, { key: i, field: n }));
    }
  });
}
const count = (buf, test) => {
  let n = 0;
  for (let i = 0; i < buf.length; i++) if (test(buf[i], i)) n++;
  return n;
};

const effects = [];
/** Check one effect and return its verdict; never throws. */
async function checkOne(id) {
  const errors = [], notes = [];
  const done = (metrics = {}) => ({ id, status: statusOf(errors, notes, { strict: strict }), errors, notes, ...(Object.keys(metrics).length ? { metrics } : {}) });
  try {
    const fx = await loadEffect(id), { meta, mod } = fx;
    const src = readFileSync(fx.file, "utf8");
    // meta
    if (typeof meta.name !== "string" || !meta.name) errors.push(note("meta-name", "meta.name missing"));
    if (typeof meta.desc !== "string" || meta.desc.length < 12) errors.push(note("meta-desc", "meta.desc missing or too short"));
    if (meta.desc?.length > 180) notes.push(note("meta-desc-long", `desc is ${meta.desc.length} chars (keep it under 180)`, { chars: meta.desc.length }));
    if (!Array.isArray(meta.tags) || !meta.tags.length) errors.push(note("meta-tags", "meta.tags missing"));
    if (!Array.isArray(meta.size) || meta.size.some((v) => !Number.isInteger(v) || v < 8 || v > 480)) errors.push(note("meta-size", "meta.size must be [w, h], whole pixels 8..480"));
    if (!Array.isArray(meta.origin) || meta.origin.length !== 2) errors.push(note("meta-origin", "meta.origin must be [x, y]"));
    if (!meta.static && !(meta.duration > 0 && meta.duration <= 12)) errors.push(note("meta-duration", "meta.duration must be 0..12 s"));
    if (!BACKDROPS.includes(meta.bg)) errors.push(note("meta-bg", `meta.bg must be one of ${BACKDROPS.join(", ")}`));
    const taken = Object.keys(meta.options ?? {}).filter((k) => ["x", "y", "flip", "angle", "light"].includes(k));
    if (taken.length) errors.push(note("option-reserved", `option ${taken.join(", ")} is reserved for placement and glow: rename it`, { options: taken }));
    if (/Math\.random/.test(src)) errors.push(note("unseeded-random", "uses Math.random: use rng/rand/burst/cycle so frames repeat"));
    checkKeyframes(fx, errors, notes);
    if (mod.act) checkAct(fx, errors, notes);
    if (errors.length) return done();

    const [W, H] = meta.size, frame = createFrame(W + M * 2, H + M * 2, -M, -M);
    const fw = frame.w, inside = (i) => {
      const x = (i % fw) - M, y = Math.floor(i / fw) - M;
      return x >= 0 && y >= 0 && x < W && y < H;
    };
    const opts = { ...(meta.options ?? {}), seed: meta.options?.seed ?? 1 };
    if (meta.actor) opts.actor = stockActor(meta.actor === 2 ? 2 : 1);
    const still = !!meta.static;
    const n = still ? 1 : Math.max(2, Math.round(meta.duration * meta.fps));
    // `maxPx` is the default seed's busiest frame: it is what "draws nothing" is about. Spill is looked for
    // over every seed, because they throw particles further; the two are kept apart so neither hides the other.
    let maxPx = 0, spill = 0, spillSeed = opts.seed, spillLight = 0, ms = [], bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    const bounds = () => frame.color.forEach((c, j) => {
      if (!(c >>> 24)) return;
      const x = (j % fw) - M, y = Math.floor(j / fw) - M;
      bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
    });
    const pixels = () => ({
      maxPx,
      ...(spill ? { spillColorPx: spill, spillSeed, span: [bx0, by0, bx1, by1] } : {}),
      ...(spillLight ? { spillLightPx: spillLight } : {}),
    });
    const perf = (list) => {
      list.sort((x, y) => x - y);
      return +list[list.length >> 1].toFixed(2);
    };
    if (!mod.create) {
      for (let i = 0; i <= (still ? 0 : n); i++) {
        const t = still ? 0 : meta.loop ? ((i % n) / n) * meta.duration : (i / n) * meta.duration;
        const t0 = performance.now();
        drawAt(fx, t, frame, opts);
        ms.push(performance.now() - t0);
        maxPx = Math.max(maxPx, count(frame.color, (c, j) => c >>> 24 && inside(j)), count(frame.light, (c, j) => (c & 0xffffff) && inside(j)));
        spill = Math.max(spill, count(frame.color, (c, j) => c >>> 24 && !inside(j)));
        bounds();
        spillLight = Math.max(spillLight, count(frame.light, (c, j) => (c & 255) + ((c >>> 8) & 255) + ((c >>> 16) & 255) > 90 && !inside(j)));
      }
      // other seeds can throw particles further: look for spills with a few more
      if (!still) for (const seed of SEEDS) {
        const o2 = { ...opts, seed };
        for (let i = 0; i <= n; i += 2) {
          drawAt(fx, meta.loop ? ((i % n) / n) * meta.duration : (i / n) * meta.duration, frame, o2);
          const sp = count(frame.color, (c, j) => c >>> 24 && !inside(j));
          if (sp > spill) (spill = sp), (spillSeed = seed), bounds();
        }
      }
      // An act can be the whole performance: movement/idle draws no effect art of its own, the body is the effect.
      // `draws-nothing` is about a broken draw, so only raise it when there is no act drawing the character instead.
      if (maxPx === 0 && !mod.act) errors.push(note("draws-nothing", "no frame draws a pixel with the default seed: check draw/drawBack and the origin", { seed: opts.seed }));
      if (spill > 0) notes.push(note("outside-canvas", `${spill} px drawn outside the ${W}x${H} canvas (drawing spans x ${bx0}..${bx1}, y ${by0}..${by1}): grow size or move origin`, { px: spill, span: [bx0, by0, bx1, by1], seed: spillSeed }));
      if (spillLight > 60) notes.push(note("glow-spill", `glow spills ${spillLight} px past the canvas`, { px: spillLight }));
      // one-shots end clean
      const endsDirty = still || meta.loop ? 0 : (drawAt(fx, meta.duration, frame, opts), count(frame.color, (c, j) => c >>> 24 && inside(j)));
      if (endsDirty > 0) notes.push(note("ends-dirty", `${endsDirty} px still drawn at t = duration: one-shots should end empty`, { px: endsDirty }));
      // loops have no seam: stepping from the last frame back to the first changes no more than a normal step
      let seam = null;
      if (meta.loop && !still) {
        const shots = [];
        for (let i = 0; i < n; i++) {
          drawAt(fx, (i / n) * meta.duration, frame, opts);
          shots.push(frame.color.slice());
        }
        const step = (a, b) => count(a, (c, j) => c !== b[j]);
        const diffs = shots.slice(0, -1).map((a, i) => step(a, shots[i + 1])).sort((x, y) => x - y);
        const typical = diffs[Math.floor(diffs.length * 0.9)] ?? 0;
        seam = step(shots[n - 1], shots[0]);
        if (seam > Math.max(typical * 2, 12)) notes.push(note("loop-seam", `loop seam: ${seam} px change from the last frame to the first (a normal step is ${typical})`, { px: seam, typical }));
      }
      // any palette works: a short one (resampled by resolveOptions, as createFx does) leaves no holes
      let holes = 0;
      const put = Painter.prototype.put;
      Painter.prototype.put = function (sx, sy, c, a) {
        if (typeof c !== "number" || c !== c) holes++;
        return put.call(this, sx, sy, c, a);
      };
      try {
        const short = resolveOptions(meta, { palette: ["#141024", "#5a3c8c", "#c8a0f0", "#ffffff"] });
        for (let i = 0; i <= (still ? 0 : 8); i++) drawAt(fx, still ? 0 : (i / 8) * meta.duration * (meta.loop ? 0.999 : 1), frame, short);
      } finally {
        Painter.prototype.put = put;
      }
      if (holes) errors.push(note("palette-holes", `${holes} pixels drawn with an undefined color when given a 4-step palette: use fit(o.palette, n)`, { px: holes }));
      // deterministic: the same t twice gives the same frame
      const tt = still ? 0 : meta.duration * 0.37;
      drawAt(fx, tt, frame, opts);
      const once = frame.color.slice();
      drawAt(fx, tt, frame, opts);
      if (count(once, (c, j) => c !== frame.color[j]) > 0) errors.push(note("nondeterministic", "not deterministic: the same t drew different frames"));
      const med = perf(ms);
      if (med > 4) notes.push(note("slow", `slow: ${med.toFixed(1)} ms a frame`, { ms: med }));
      if (errors.length) return done(pixels());
      const left = still || meta.loop ? 0 : endsDirty;
      return done({ ...pixels(), perfMs: med, ...(still ? { static: true } : meta.loop ? { loopSeam: seam } : {}), ...(left ? { endsDirtyPx: left } : {}), frames: still ? 1 : n, fps: meta.fps, duration: meta.duration });
    } else {
      // a simulation: step it in order, as a game would, and check every frame
      const run = (seed) => {
        const inst = createFx(mod, { x: meta.origin[0], y: meta.origin[1], ...opts, seed });
        const shots = [];
        for (let i = 0; i <= n; i++) {
          if (i) inst.update(1 / meta.fps);
          clearFrame(frame);
          const t0 = performance.now();
          inst.draw(frame);
          ms.push(performance.now() - t0);
          shots.push(frame.color.slice());
          maxPx = Math.max(maxPx, count(frame.color, (c, j) => c >>> 24 && inside(j)), count(frame.light, (c, j) => (c & 0xffffff) && inside(j)));
          const sp = count(frame.color, (c, j) => c >>> 24 && !inside(j));
          if (sp > spill) (spill = sp), (spillSeed = seed), bounds();
          spillLight = Math.max(spillLight, count(frame.light, (c, j) => (c & 255) + ((c >>> 8) & 255) + ((c >>> 16) & 255) > 90 && !inside(j)));
        }
        return shots;
      };
      const a = run(opts.seed), b = run(opts.seed);
      for (const seed of SEEDS) run(seed);
      if (maxPx === 0) errors.push(note("draws-nothing", "no frame draws a pixel: check draw/drawBack and the origin", { seed: opts.seed }));
      if (spill > 0) notes.push(note("outside-canvas", `${spill} px drawn outside the ${W}x${H} canvas (drawing spans x ${bx0}..${bx1}, y ${by0}..${by1}): grow size or move origin`, { px: spill, span: [bx0, by0, bx1, by1], seed: spillSeed }));
      if (spillLight > 60) notes.push(note("glow-spill", `glow spills ${spillLight} px past the canvas`, { px: spillLight }));
      if (a.some((s, i) => count(s, (c, j) => c !== b[i][j]) > 0)) errors.push(note("nondeterministic", "not deterministic: two runs with the same seed differ"));
      const endsDirty = meta.loop ? 0 : count(a[a.length - 1], (c, j) => c >>> 24 && inside(j));
      if (endsDirty > 0) notes.push(note("ends-dirty", `${endsDirty} px still drawn at t = duration: one-shots should end empty`, { px: endsDirty }));
      const med = perf(ms);
      if (med > 4) notes.push(note("slow", `slow: ${med.toFixed(1)} ms a frame`, { ms: med }));
      if (errors.length) return done(pixels());
      return done({ ...pixels(), perfMs: med, ...(endsDirty ? { endsDirtyPx: endsDirty } : {}), frames: n, fps: meta.fps, duration: meta.duration, simulated: true });
    }
  } catch (e) {
    errors.push(note("throws", String(e.message ?? e).split("\n")[0]));
    return done();
  }
}

const bar = progress("check", ids.length);
for (let i = 0; i < ids.length; i++) {
  bar.step(i + 1, ids[i]);
  effects.push(await checkOne(ids[i]));
}
bar.done();

finish({
  tool: "check",
  effects,
  flags,
  print: ({ effects, summary }) => {
    for (const e of effects) {
      const all = [...e.errors, ...e.notes];
      if (!all.length && effects.length >= 40) continue;
      const tag = e.status === "fail" ? "FAIL" : e.status === "warn" ? "warn" : "ok  ";
      console.log(`${tag}  ${e.id}${all.map((f) => "\n      " + f.message).join("")}`);
    }
    console.log(`\n${summary.total} effects: ${summary.pass} pass, ${summary.fail} fail, ${summary.warn} with warnings`);
  },
});
