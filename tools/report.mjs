#!/usr/bin/env node
// One run of the checks a change needs, as a verdict a person or an agent reads instead of a log:
// check (structure, geometry, seams, seeding, speed), inspect (motion) and, when a baseline exists, snapshot
// (which effects' pixels moved).
//
//   npm run verify                      every effect
//   npm run verify -- ice fire           some of them
//   npm run verify -- ice/frost-nova --out /tmp/pixelfx/verdict
//   npm run verify -- --strict           warnings fail too (ratchet to clean)
//   npm run verify -- --json             the verdict envelope on stdout
//
// Each part runs as its own process, as the tools are meant to be run, so a failure in one still reports the
// others. The findings block (what to fix) is check, then snapshot: their warnings and errors become this
// report's warnings and errors. Motion is a judgement call, not a defect ("held" is right for most loops), so
// inspect only contributes numbers, summarised per effect in metrics.motion and in one line at the end; an
// effect with only motion notes is still ok here. `npm run verify -- --strict` fails on any note of any part.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/fxlib.mjs";
import { finish, note, parseFlags, statusOf, VERSION, engine, CODES } from "./lib/verdict.mjs";

const { flags, ids } = parseFlags(process.argv.slice(2));
const strict = flags.strict === true;
const baseline = join(ROOT, "tests", "baseline", "snapshot.json");

// No ids means every effect for every part: each tool already defaults to all of them. stderr is inherited so the
// tools' live per-effect progress reaches the terminal, while stdout stays captured for parsing.
const tty = process.stderr.isTTY === true;
const run = (tool, extra = []) => {
  if (tty) process.stderr.write(`[verify] ${tool}...\n`);
  const t0 = Date.now();
  const result = spawnSync(process.execPath, [join(ROOT, "tools", `${tool}.mjs`), ...ids, "--json", ...extra, ...(strict ? ["--strict"] : [])], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] });
  if (tty) process.stderr.write(`[verify] ${tool} done in ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);
  return result;
};

const parse = (result) => {
  try {
    return JSON.parse(result.stdout.toString());
  } catch {
    const err = result.stderr?.toString().trim().split("\n").pop();
    return { effects: [], summary: {}, error: err || "no output" };
  }
};

const failing = [run("check"), run("inspect", ["--no-actor"])];
if (existsSync(baseline)) failing.push(run("snapshot"));
else console.error("(no tests/baseline/snapshot.json yet: snapshot step skipped; create it with npm run snapshot -- --accept)");

const parts = failing.map((r, i) => ({ tool: ["check", "inspect", "snapshot"][i], data: parse(r) }));
const byId = new Map();
for (const part of parts)
  for (const e of part.data.effects ?? []) {
    const entry = byId.get(e.id) ?? { id: e.id, found: [] };
    entry.found.push({ tool: part.tool, ...e });
    byId.set(e.id, entry);
  }

// an effect's status is the worst any part gives it; its findings are tagged with where they came from
const tag = (f, tool) => ({ ...f, tool, message: `[${tool}] ${f.message}`, hint: f.hint ?? CODES[f.code]?.hint });
const MOTION = new Set(["motion-held", "motion-jump", "motion-ends-early"]);
const motionOf = (metrics) => {
  const m = metrics?.inspect;
  if (!m) return undefined;
  const held = m.changed.filter((v, i) => i && v < Math.max(2, m.typical * 0.05)).length;
  const jumps = m.changed.filter((v) => v > Math.max(m.typical * 2.2, m.typical + 14)).length;
  return { held, jumps, typical: m.typical, peak: m.peak, notes: held + jumps > 0 };
};
const effects = [...byId.values()].map(({ id, found }) => {
  const findings = (tools) => found.filter((f) => tools.includes(f.tool)).flatMap((f) => f.errors.concat(f.notes).map((x) => tag(x, f.tool)));
  const errors = findings(["check", "snapshot"]).filter((f) => f.code === "throws");
  const notes = findings(["check", "snapshot"]).filter((f) => f.code !== "throws");
  const motion = motionOf(Object.assign({}, ...found.filter((f) => f.tool === "inspect").map((f) => f.metrics)));
  const status = strict && (errors.length || notes.length || motion?.notes) ? "fail" : errors.length ? "fail" : notes.length ? "warn" : "ok";
  const metrics = Object.assign({}, ...found.filter((f) => f.metrics).map((f) => ({ [f.tool]: f.metrics })));
  return { id, status, errors, notes, metrics: { ...metrics, ...(motion ? { motion } : {}) } };
});

finish({
  tool: "report",
  effects,
  flags,
  extra: { parts: parts.map((p) => ({ tool: p.tool, summary: p.data.summary, ...(p.data.error ? { error: p.data.error } : {}) })), engine: engine() },
  print: ({ effects, summary, parts }) => {
    const bad = effects.filter((e) => e.status === "fail");
    const warn = effects.filter((e) => e.status === "warn");
    for (const e of bad) {
      console.log(`FAIL ${e.id}`);
      for (const f of e.errors) console.log(`  ${f.message}${f.hint ? `\n    -> ${f.hint}` : ""}`);
    }
    for (const e of warn) {
      console.log(`warn ${e.id}`);
      for (const f of e.notes.slice(0, 4)) console.log(`  ${f.message}${f.hint ? `\n    -> ${f.hint}` : ""}`);
      if (e.notes.length > 4) console.log(`  ... ${e.notes.length - 4} more in the verdict file`);
    }
    for (const p of parts) if (p.error) console.log(`(${p.tool}: ${p.error})`);
    // counts only: the per-frame detail lives in the strip, in metrics.motion, and behind --verbose
    const moving = effects
      .filter((e) => e.metrics.motion && (e.metrics.motion.held > 6 || e.metrics.motion.jumps > 0))
      .map((e) => `${e.id} (${e.metrics.motion.held} held, ${e.metrics.motion.jumps} jumps)`);
    const look = [...bad, ...warn].map((e) => e.id);
    console.log(`\n${summary.total} effects: ${summary.pass} ok, ${summary.warn} warnings, ${summary.fail} failing`);
    if (moving.length) console.log(`motion (inspect, ${moving.length} with held or jumped frames): ${moving.length > 4 ? moving.slice(0, 4).join("; ") + `; ... ${moving.length - 4} more` : moving.join("; ")}`);
    if (look.length) console.log(`look at: node tools/inspect.mjs ${look.length > 6 ? look.slice(0, 6).join(" ") + " ..." : look.join(" ")}`);
  },
});
