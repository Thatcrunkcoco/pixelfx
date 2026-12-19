#!/usr/bin/env node
// The verdict contract: one shape, one code table, one set of flags, for check, inspect and snapshot.
//
// Why: these tools already decide what is wrong, but they only print it. This module makes that decision a
// value a script can read, so a loop can run a batch and look only at what failed, and a diff can say which
// effects moved.
//
//   verdict.json  = {
//     tool: "check" | "inspect" | "snapshot" | "report",
//     version: 1,
//     ranAt: <ISO time>,
//     engine: { hash, files, changed? },     // hash of src/core: the verdict is only comparable across code
//     effects: [ { id, status, errors: [], notes: [], metrics? } ],
//     summary: { total, pass, warn, fail, skipped? }
//   }
//
//   status: "ok" | "warn" | "fail" | "missing" (no data yet, e.g. no snapshot)
//
//   a finding = { code, message, ...numbers }   code is from CODES below; message is what a person reads.
//
// Flags every tool shares (parseFlags in this file):
//   --json            stdout is the envelope instead of the text view
//   --out <path|dir>  also write the envelope (<dir>/-verdict.json names it by engine hash); prints the text view
//   --quiet           text view only when something fails or warns
//   --strict          notes fail too (ratchet a library to clean)
//
// Exit code: 1 when a running effect fails (anything but "ok"), 0 otherwise, with or without --json.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scratch } from "./os.mjs";
import { FX_DIR, ROOT } from "./fxlib.mjs";

export const VERSION = 1;

/**
 * Every finding a tool can report. `hint` is what to do about it; `fail` is whether it blocks (notes are
 * warnings by default, until --strict). Adding a code here is the only way to report something new.
 */
export const CODES = {
  // --- meta and source (check)
  "meta-name": { fail: true, hint: "add meta.name" },
  "meta-desc": { fail: true, hint: "add a one-line meta.desc of at least 12 chars" },
  "meta-desc-long": { fail: false, hint: "keep meta.desc under 180 chars" },
  "meta-tags": { fail: true, hint: "add meta.tags (what it is, where it plays)" },
  "meta-size": { fail: true, hint: "meta.size must be [w, h], whole pixels 8..480" },
  "meta-origin": { fail: true, hint: "meta.origin must be [x, y]" },
  "meta-duration": { fail: true, hint: "meta.duration must be 0..12 s" },
  "meta-bg": { fail: true, hint: "meta.bg must be one of the BACKDROPS" },
  "option-reserved": { fail: true, hint: "x, y, flip, angle and light are reserved options: rename it" },
  "unseeded-random": { fail: true, hint: "use rng/rand/burst/cycle so frames repeat" },
  // --- act (check)
  "act-empty": { fail: true, hint: "act.poses needs at least one key" },
  "act-key-time": { fail: true, hint: "every act key needs a time" },
  "act-key-order": { fail: true, hint: "act keys must be in time order" },
  "act-pose-field": { fail: true, hint: "see src/core/poses.js for the pose fields" },
  "act-hand-short": { fail: false, hint: "step the body in (x) so the hand can reach: arms don't stretch" },
  "act-hit-outside": { fail: true, hint: "put the hit between the act's first and last key" },
  "act-hit-long": { fail: false, hint: "keep a hit's freeze under 0.3 s: past that it reads as a stall" },
  "act-loop-end": { fail: true, hint: "a loop's poses end at its duration" },
  "act-loop-key0": { fail: true, hint: "a loop's poses need a key at t = 0" },
  "act-loop-seam": { fail: false, hint: "make the body's last pose match its first" },
  "act-ends-early": { fail: true, hint: "an act's poses cannot all be before the effect starts" },
  "act-hand-jump": { fail: false, hint: "add a key or mark the key \"snap\"" },
  "act-elbow-starved": { fail: false, hint: "the elbow solver should swing the upper arm too: check the pole vector in src/core/rig.js" },
  "act-never-ends": { fail: true, hint: "the act must reach done(): check its last key" },
  // --- keyframes
  "keyframe-shape": { fail: true, hint: "export keyframes as [{ name, t, pose }, ...]" },
  "keyframe-name": { fail: true, hint: "give each keyframe a short name" },
  "keyframe-time": { fail: true, hint: "keyframe t must be a number from 0 to duration" },
  "keyframe-order": { fail: true, hint: "keyframes must be in time order" },
  "keyframe-pose": { fail: true, hint: "a keyframe pose may only use known pose fields (see src/core/poses.js)" },
  "keyframe-grid": { fail: false, hint: "put keyframe t on a frame boundary (n / fps) so the scrubber can land on it" },
  // --- drawing (check)
  "throws": { fail: true, hint: "the effect threw while drawing: read the message" },
  "draws-nothing": { fail: true, hint: "no frame draws a pixel: check draw/drawBack and the origin" },
  "outside-canvas": { fail: true, hint: "grow meta.size or move meta.origin; span says where it draws" },
  "glow-spill": { fail: false, hint: "keep glow inside the canvas, or grow it" },
  "ends-dirty": { fail: false, hint: "a one-shot draws nothing at t = duration: raise duration" },
  "loop-seam": { fail: false, hint: "make the last frame match the first (in a pure effect, a function of t)" },
  "palette-holes": { fail: true, hint: "use fit(o.palette, n) so any palette length works" },
  "nondeterministic": { fail: true, hint: "the same seed must draw the same frames: no Math.random, no Date" },
  slow: { fail: false, hint: "over 4 ms a frame: fewer particles or cheaper draws" },
  // --- motion (inspect)
  "motion-held": { fail: false, hint: "a run of frames that barely move: a hold, fine for 3-6 frames" },
  "motion-jump": { fail: false, hint: "over twice a normal step: a pop unless it is a deliberate snap" },
  "motion-ends-early": { fail: false, hint: "frames after the last ink are empty: trim duration" },
  // --- snapshot
  "snapshot-missing": { fail: false, hint: "no baseline yet: run npm run snapshot -- --accept" },
  "snapshot-changed": { fail: true, hint: "frames differ from the baseline: look with inspect.mjs, then accept if intended" },
  // --- setup-agent
  "setup-step": { fail: true, hint: "fix the cause of this step, then run node tools/setup-agent.mjs again" },
  "setup-pending": { fail: false, hint: "a dry run changes nothing: run setup-agent without --dry-run to apply" },
};

export function note(code, message, extra = {}) {
  const row = CODES[code];
  if (!row) throw new Error(`verdict: unknown code "${code}" (add it to CODES)`);
  return { code, message, fail: row.fail, hint: row.hint, ...extra };
}

/** A hash of src/core, so two verdict files are only compared when they ran on the same engine. */
let cachedEngine;
export function engine() {
  if (cachedEngine) return cachedEngine;
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".js")) files.push(path);
    }
  };
  walk(join(ROOT, "src", "core"));
  const hash = createHash("sha256");
  for (const path of files) {
    hash.update(path.slice(ROOT.length + 1));
    hash.update("\0");
    hash.update(readFileSync(path));
    hash.update("\0");
  }
  return (cachedEngine = {
    hash: hash.digest("hex").slice(0, 12),
    files: Object.fromEntries(files.map((p) => [p.slice(ROOT.length + 1), createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 8)])),
  });
}

/** Shared flag parsing: --key value, --flag, everything without -- is an id. */
export function parseFlags(argv, { shorthands = {}, booleans = [] } = {}) {
  const ids = [], flags = {};
  const isBoolean = new Set(["json", "quiet", "strict", "gif", "sheet", "accept", "force", "dry-run", "no-verify", "help", "mp4", "json-summary", ...booleans]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { ids.push(a); continue; }
    const at = a.indexOf("="), key = a.slice(2, at > 0 ? at : undefined), inline = at > 0 ? a.slice(at + 1) : undefined;
    const name = shorthands[key] ?? key;
    const next = argv[i + 1];
    // A flag that never takes a value must not swallow the id after it: `--quiet fire/torch` is a flag and
    // an id, not "--quiet=fire/torch". Taking the value is right for --out, --zoom, --opts and their kind.
    if (inline !== undefined) flags[name] = inline;
    else if (isBoolean.has(name)) flags[name] = true;
    else if (next !== undefined && !next.startsWith("--")) (flags[name] = next), i++;
    else flags[name] = true;
  }
  return { flags, ids };
}

/** "fail" | "warn" | "ok" from a tool's errors and notes; --strict (or --strict-to-fail) promotes notes. */
export function statusOf(errors, notes, { strict = false } = {}) {
  if (errors.length) return "fail";
  if (strict && notes.length) return "fail";
  return notes.length ? "warn" : "ok";
}

export function summaryOf(effects) {
  const count = (s) => effects.filter((e) => e.status === s).length;
  return {
    total: effects.length,
    pass: count("ok"),
    warn: count("warn"),
    fail: count("fail"),
    ...(effects.some((e) => e.status === "missing") ? { missing: count("missing") } : {}),
  };
}

export function envelope(tool, effects, extra = {}) {
  return { tool, version: VERSION, ranAt: new Date().toISOString(), engine: engine(), effects, summary: summaryOf(effects), ...extra };
}

/** A one-line stderr progress readout (`[tool] 12/290 id`), only when stderr is a terminal, so piped output,
 *  --json and logs stay clean. `step(i, id)` overwrites the line; `done()` clears it. */
export function progress(tool, total) {
  const tty = process.stderr.isTTY === true;
  const width = String(total).length;
  let last = 0;
  return {
    step(i, id) {
      if (!tty) return;
      const line = `[${tool}] ${String(i).padStart(width)}/${total} ${id}`;
      process.stderr.write(`\r${line}${" ".repeat(Math.max(0, last - line.length))}`);
      last = line.length;
    },
    done() {
      if (!tty || !last) return;
      process.stderr.write("\r" + " ".repeat(last) + "\r");
      last = 0;
    },
  };
}

/** Where `--out` writes when it names a directory: a stable name an agent never has to invent. */
export function outPath(out, tool) {
  // a directory exists, or looks like one: no extension and not yet a file
  // a bare --out means "somewhere sensible": the OS temp directory, never inside the repo
  const named = out === true ? scratch("pixelfx", "verdict") : out;
  const dir = existsSync(named) ? statSync(named).isDirectory() : !/\.[a-z0-9]+$/i.test(named);
  const path = dir ? named : out;
  mkdirSync(dir ? path : join(path, ".."), { recursive: true });
  return dir ? join(path, `${tool}-${engine().hash}.json`) : path;
}

/** The one function a tool calls at the end: JSON or text on stdout, the envelope on disk for --out. */
export function finish({ tool, effects, flags, print, extra = {} }) {
  const data = envelope(tool, effects, extra);
  const quiet = flags.quiet && data.summary.fail + data.summary.warn === 0;
  let written = null;
  if (flags.out) {
    written = outPath(flags.out, tool);
    writeFileSync(written, JSON.stringify(data, null, 1) + "\n");
  }
  // A large envelope must all be written: stdout to a pipe is asynchronous, and the exit below would truncate it.
  if (flags.json) {
    writeFileSync(1, JSON.stringify(data) + "\n");
  } else {
    if (print && !quiet) print(data);
    if (written) console.log(`verdict -> ${written}`);
  }
  process.exit(data.summary.fail > 0 || (flags["missing-fails"] && (data.summary.missing ?? 0) > 0) ? 1 : 0);
}
