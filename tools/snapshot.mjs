#!/usr/bin/env node
// Regression snapshots: hash every effect's frames so a change to src/core shows up as a list of effects,
// not as a silent difference nobody sees.
//
//   node tools/snapshot.mjs                 compare every effect to tests/baseline/ and report which changed
//   node tools/snapshot.mjs ice fire         some of them
//   node tools/snapshot.mjs --accept         (re)write the baseline for the selected effects
//   node tools/snapshot.mjs --json           the verdict envelope (tools/lib/verdict.mjs)
//   node tools/snapshot.mjs --out DIR        where the baseline lives (default tests/baseline)
//
// Why hashes and not PNGs: simulated effects advance by t += dt, so their pixels depend on fps and step count.
// Snapshots therefore always render at meta.fps with the effect's own seed and backdrop, exactly as check.mjs
// steps them, so a snapshot difference is a real rendering change and never a tooling artifact. PNGs would
// bloat the repo and fight the image budget; an agent only needs the list of ids, then runs inspect.mjs on those.
//
// The baseline holds { engine, entries: { id: { frames: ["<raw>.<light>", ...] } } }: one short hash pair per
// frame of the raw colour and light buffers. `engine` is the hash of src/core when --accept last ran, so a
// report can say whether the core changed or an effect did. Changing an effect's fps, size or duration moves
// its frame count, which is reported as such.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, allIds, resolveIds, loadEffect, renderFrames } from "./lib/fxlib.mjs";
import { note, parseFlags, statusOf, finish, engine, progress } from "./lib/verdict.mjs";

const { flags, ids: args } = parseFlags(process.argv.slice(2));
const ids = args.length ? resolveIds(args) : allIds();
const strict = flags.strict === true || flags["strict-to-fail"] === true;
const comparing = flags.accept !== true;
// --out names the baseline: a directory (existing, or any name without an extension) or a .json file
const out = typeof flags.out === "string" ? resolve(flags.out) : undefined;
const asDir = out && (existsSync(out) ? statSync(out).isDirectory() : !/\.[a-z0-9]+$/i.test(out));
const file = out ? (asDir ? join(out, "snapshot.json") : out) : join(ROOT, "tests", "baseline", "snapshot.json");
const previous = comparing && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;

const sha = (buf) => createHash("sha256").update(Buffer.from(buf.buffer ?? buf, buf.byteOffset ?? 0, buf.byteLength ?? buf.length)).digest("hex");

/** The conditions a frame hash depends on. They are not stored: an effect that changes its fps or size shows up
 *  as frames that differ, and a change of meta is a change of rendering. Size changes move the frame count too. */
function entry(fx) {
  const { meta } = fx, seed = meta.options?.seed ?? 1;
  const r = renderFrames(fx, { fps: meta.fps, seed, bg: meta.bg });
  const frames = r.frames.map((f) => sha(f.raw).slice(0, 12) + "." + sha(f.light).slice(0, 12));
  return { frames };
}

/** Frames whose colour or light changed, as [index] plus how many, and whether the frame count moved. */
function diff(a, b) {
  if (!b) return { missing: true };
  const changed = [];
  const compared = Math.min(a.frames.length, b.frames.length);
  for (let i = 0; i < compared; i++) if (a.frames[i] !== b.frames[i]) changed.push(i);
  return { changed, compared, count: a.frames.length, was: b.frames.length };
}

const effects = [], accepted = {};
const bar = progress("snapshot", ids.length);
for (let i = 0; i < ids.length; i++) {
  const id = ids[i];
  bar.step(i + 1, id);
  try {
    const fx = await loadEffect(id), current = entry(fx);
    if (!comparing) {
      accepted[id] = current;
      effects.push({ id, status: "ok", errors: [], notes: [], metrics: { frames: current.frames.length } });
      continue;
    }
    const d = diff(current, previous?.entries?.[id]);
    if (d.missing) {
      effects.push({ id, status: "missing", errors: [], notes: [note("snapshot-missing", "no baseline entry yet: run npm run snapshot -- --accept", { frames: current.frames.length })], metrics: { frames: current.frames.length } });
      continue;
    }
    const notes = [], errors = [];
    if (d.count !== d.was) notes.push(note("snapshot-changed", `frame count changed ${d.was} -> ${d.count} (fps or duration moved): every frame after the first difference counts as changed`), { framesWas: d.was, framesNow: d.count });
    if (d.changed.length) {
      const head = d.changed.slice(0, 6).map((i) => `f${String(i).padStart(2, "0")}`).join(" ");
      notes.push(note("snapshot-changed", `${d.changed.length} of ${d.compared} frames differ: ${head}${d.changed.length > 6 ? " ..." : ""}: look with inspect.mjs, then npm run snapshot -- --accept if intended`, { frames: d.changed, compared: d.compared }));
    }
    effects.push({ id, status: statusOf(errors, notes, { strict }), errors, notes, metrics: { frames: d.count, compared: d.compared, changed: d.changed.length } });
  } catch (e) {
    effects.push({ id, status: "fail", errors: [note("throws", String(e.message ?? e).split("\n")[0])], notes: [] });
  }
}
bar.done();

if (!comparing) {
  // --accept merges into the existing file: other effects' entries are kept as they are
  const kept = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).entries ?? {} : {};
  const merged = { version: 1, engine: engine(), acceptedAt: new Date().toISOString(), entries: { ...kept, ...accepted } };
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...merged, entries: Object.fromEntries(Object.entries(merged.entries).sort(([a], [b]) => a.localeCompare(b))) }, null, 0) + "\n");
  console.log(`accepted ${ids.length} effect(s) -> ${file}`);
}

finish({
  tool: "snapshot",
  effects,
  flags: { ...flags, out: undefined }, // --out is the baseline location here, not the verdict file
  extra: { baseline: file, accepting: !comparing, previousEngine: previous?.engine?.hash ?? null, changedEngine: comparing && previous && previous.engine?.hash !== engine().hash },
  print: ({ effects, summary, engine: e, previousEngine, changedEngine }) => {
    const changed = effects.filter((x) => x.status === "fail" || x.notes.length);
    if (comparing && previousEngine) {
      console.log(`engine ${previousEngine} -> ${e.hash}${changedEngine ? " (src/core changed)" : " (unchanged)"}`);
    }
    for (const x of changed) for (const f of [...x.errors, ...x.notes]) console.log(`${x.id.padEnd(34)} ${f.message}`);
    const missing = effects.filter((x) => x.status === "missing").length;
    console.log(`\n${summary.total} effects: ${summary.pass} same, ${summary.warn} changed, ${summary.fail} fail${missing ? `, ${missing} not in the baseline yet` : ""}`);
  },
});
