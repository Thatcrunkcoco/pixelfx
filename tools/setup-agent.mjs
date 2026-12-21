#!/usr/bin/env node
// setup-agent: install this repo's OpenCode agent layer on this machine.
//
// The layer lives in ../agent/ and is the source of truth: opencode.jsonc (including the CachyOS
// Desktop Commander MCP entry), AGENTS.md, config.template.json, package.json and plugins/. This script
// copies it into the OpenCode config directory, links the pixelfx skill, installs the plugin packages
// and the Sprite Fusion skills, then proves the result works (plugins, dc MCP, tools and one effect).
//
// What it will NOT do: write config.json, or put a provider key anywhere. The key is the developer's; the
// script prints the auth steps instead. It never touches git (see docs/GIT-POLICY.md).
//
//   node tools/setup-agent.mjs             install (any file it has to replace is backed up as .bak)
//   node tools/setup-agent.mjs --dry-run   print every step and every write it would make, change nothing
//   node tools/setup-agent.mjs --force     replace differing files without keeping the .bak
//   node tools/setup-agent.mjs --no-verify install only, skip the end-to-end checks
//   --json / --out <path>                  as every other tool: the same results as data
//
// OpenCode 2 is required: the permission names and the plugin API are V2, and a V1 install loads neither.
// The version is checked first; a failure exits 1 before anything in the config directory is touched.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ROOT } from "./lib/fxlib.mjs";
import { INSTALL, has, opencodeConfigDir, opencodeVersion, run, sharedSkillsDir } from "./lib/os.mjs";
import { finish, note, parseFlags } from "./lib/verdict.mjs";

const AGENT_DIR = join(ROOT, "agent");
const SKILL_SRC = join(ROOT, "skills", "pixelfx");
const WIN = process.platform === "win32";

// The files the layer owns, relative to agent/. Plugin directories are discovered, so a new one needs no edit.
function layerFiles() {
  const files = ["opencode.jsonc", "AGENTS.md", "package.json"];
  const plugins = join(AGENT_DIR, "plugins");
  if (existsSync(plugins)) {
    for (const name of readdirSync(plugins).sort()) {
      if (statSync(join(plugins, name)).isDirectory()) files.push(`plugins/${name}/index.ts`);
    }
  }
  return files;
}

const SPRITEFUSION = [
  "spritefusion-8-directions", "spritefusion-animation", "spritefusion-godot", "spritefusion-normal-maps",
  "spritefusion-palettes", "spritefusion-pixel-art", "spritefusion-pixel-vfx", "spritefusion-style-consistency",
  "spritefusion-unity",
];

// --------------------------------------------------------------------------------------------------------
// Output: one line per outcome, and the same outcomes as the verdict at the end.

const results = [];
// --json owns stdout: the step lines go to stderr, so a pipe gets the envelope and nothing else.
let jsonMode = false;
const say = (text = "") => (jsonMode ? process.stderr : process.stdout).write(`${text}\n`);
const step = (text) => say(`\n${text}`);
const PAD = { ok: "ok      ", kept: "kept    ", replaced: "replaced", would: "would   ", skipped: "skipped ", fail: "FAIL    " };

function outcome(state, message, detail) {
  results.push({ state, message, detail });
  say(`  ${PAD[state]} ${message}${detail ? `\n            ${detail.split("\n").join("\n            ")}` : ""}`);
}

// --------------------------------------------------------------------------------------------------------
// Preconditions.

// A run without OPENCODE_CONFIG_DIR targets the environment this machine is actually using: say so before
// writing, because the difference between "installing" and "changing a working setup" is the whole risk here.
const isDefaultTarget = () => !process.env.OPENCODE_CONFIG_DIR;

function checkVersion() {
  const version = opencodeVersion();
  if (!version) {
    outcome("fail", "opencode is not on PATH", "install it first; docs/REQUIREMENTS.md has the line for your OS");
    return null;
  }
  // The layer's permissions and plugins are V2 only. A V1 install would load neither and say nothing.
  if (version.major < 2) {
    outcome("fail", `OpenCode ${version.text} is V1; this layer needs 2.x`, "the permission names and the plugin API here are V2; a V1 OpenCode loads neither");
    return null;
  }
  outcome("ok", `OpenCode ${version.text}`);
  return version;
}

// --------------------------------------------------------------------------------------------------------
// Files.

const readText = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
};

function installFiles(configDir, { dry, force }) {
  for (const rel of layerFiles()) {
    const target = join(configDir, rel);
    const wanted = readText(join(AGENT_DIR, rel));
    if (wanted === null) {
      outcome("fail", `agent/${rel} is missing from the repo`);
      continue;
    }
    const current = readText(target);
    if (current === wanted) {
      outcome("kept", rel);
      continue;
    }
    // A differing file is a person's edit, possibly a key or a local choice: keep the old copy, never discard it.
    if (current !== null && !force) {
      const backup = `${rel}.bak`;
      outcome(dry ? "would" : "replaced", rel, dry ? `differs; the old copy would be kept as ${backup}` : `differs; the old copy is ${backup}`);
      if (!dry) {
        copyFileSync(target, `${target}.bak`);
        writeFileSync(target, wanted);
      }
      continue;
    }
    outcome(dry ? "would" : "ok", current === null ? rel : `${rel} (replaced, no backup)`, dry ? `${wanted.length} bytes` : null);
    if (!dry) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, wanted);
    }
  }
}

const realpath = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};

function installSkill(configDir, { dry }) {
  const target = join(configDir, "skills", "pixelfx");
  if (realpath(target) === realpath(SKILL_SRC)) {
    outcome("kept", "skills/pixelfx, linked to this repo");
    return;
  }
  if (dry) {
    outcome("would", `link skills/pixelfx -> ${SKILL_SRC}`, WIN ? "a directory junction (no admin needed)" : "a symlink");
    return;
  }
  mkdirSync(dirname(target), { recursive: true });
  if (existsSync(target) || realpath(target)) rmSync(target, { recursive: true, force: true });
  try {
    symlinkSync(SKILL_SRC, target, WIN ? "junction" : "dir");
    outcome("ok", "linked skills/pixelfx to this repo", "edits to skills/pixelfx/SKILL.md need no copying");
  } catch (err) {
    // No link privilege: copy the skill instead, and say it will not follow repo edits.
    mkdirSync(target, { recursive: true });
    copyFileSync(join(SKILL_SRC, "SKILL.md"), join(target, "SKILL.md"));
    outcome("ok", "copied SKILL.md instead of linking it", `${err.code}: re-run setup-agent after editing the skill`);
  }
}

// --------------------------------------------------------------------------------------------------------
// Packages.

function installPackages(configDir, { dry }) {
  if (dry) {
    outcome("would", "npm install in the OpenCode config dir", "the plugin packages: @opencode/plugin (V2 API), @opencode-ai/plugin");
    return;
  }
  if (!existsSync(join(configDir, "package.json"))) {
    outcome("fail", "package.json is not in the config dir", "the file step above must succeed first");
    return;
  }
  const r = run("npm", ["install", "--no-audit", "--no-fund", "--loglevel", "error"], { cwd: configDir, encoding: "utf8", timeout: 300_000, shell: WIN });
  if (r.status === 0) outcome("ok", "npm install", "the plugin packages are in the config dir");
  else outcome("fail", "npm install failed", `${(r.stderr ?? "").trim()}\n${(r.stdout ?? "").trim()}`.trim().split("\n").slice(-3).join("\n"));
  // media-guard imports @opencode/plugin by name: if it does not resolve, OpenCode reports the plugin as failed.
  for (const name of ["@opencode/plugin", "@opencode-ai/plugin"]) {
    if (existsSync(join(configDir, "node_modules", name))) outcome("ok", `${name} installed`);
    else outcome("fail", `${name} is not installed`);
  }
}

// --------------------------------------------------------------------------------------------------------
// The shared Sprite Fusion skills (see docs/OPENCODE-SETUP.md for why these nine and these flags).

function installSpriteFusion({ dry }) {
  const dir = sharedSkillsDir();
  const missing = SPRITEFUSION.filter((name) => !existsSync(join(dir, name, "SKILL.md")));
  if (!missing.length) {
    outcome("kept", `the ${SPRITEFUSION.length} spritefusion-* skills`);
    return;
  }
  // -a codex is the agent whose global skills path is exactly ~/.agents/skills, which OpenCode also reads;
  // --copy writes real files rather than symlinks into the CLI's cache.
  const args = ["-y", "skills@latest", "add", "Sprite-Fusion/spritefusion-skills", ...missing.flatMap((name) => ["--skill", name]), "-g", "-a", "codex", "--copy", "-y"];
  if (dry) {
    outcome("would", `install ${missing.length} spritefusion skill(s) into ${dir}`, `npx ${args.join(" ")}`);
    return;
  }
  const r = run("npx", args, { encoding: "utf8", timeout: 300_000, shell: WIN });
  const still = missing.filter((name) => !existsSync(join(dir, name, "SKILL.md")));
  if (!still.length) outcome("ok", `installed ${missing.length} spritefusion skill(s)`);
  else outcome("fail", `not installed: ${still.join(", ")}`, `${(r.stderr ?? "").trim()}`.split("\n").slice(-3).join("\n"));
}

// --------------------------------------------------------------------------------------------------------
// Verification: the layer works only if the host loaded it.

function verify({ dry }) {
  if (dry) {
    outcome("would", "verify the install", "plugins active, a run succeeds, the tools run");
    return;
  }
  // The plugin API is the one piece of the harness that could move between 2.x releases: if it does, say so
  // and fall back to "the files are there", which still catches a broken import.
  const api = run("opencode", ["api", "get", "/api/plugin"], { encoding: "utf8", timeout: 90_000, shell: WIN });
  const text = `${api.stdout ?? ""}${api.stderr ?? ""}`;
  if (api.status !== 0 || (!text.trim().startsWith("[") && !text.trim().startsWith("{"))) {
    outcome("skipped", "plugin state: `opencode api get /api/plugin` did not answer", "the plugin files are installed; check by hand with `opencode --standalone --print-logs run -m <model> \"ok\"`");
  } else {
    for (const name of ["image-limit", "media-guard"]) {
      if (!text.includes(name)) outcome("fail", `plugin ${name} is not listed`);
      else if (new RegExp(`"${name}"[^}]*"status"\\s*:\\s*"failed"`).test(text)) outcome("fail", `plugin ${name} failed to load`, "read the reason in the server log: opencode --standalone --print-logs run -m <model> \"ok\"");
      else outcome("ok", `plugin ${name} is active`);
    }
  }
  // The CachyOS layer includes Desktop Commander; `opencode mcp list` is the only honest proof it loaded.
  const mcp = run("opencode", ["mcp", "list"], { encoding: "utf8", timeout: 90_000, shell: WIN });
  const mcpText = `${mcp.stdout ?? ""}${mcp.stderr ?? ""}`;
  if (mcp.status !== 0) {
    outcome("fail", "`opencode mcp list` did not answer", mcpText.trim().split("\n").slice(-3).join("\n"));
  } else if (!/^\s*[✓x]?\s*dc\b/im.test(mcpText)) {
    outcome("fail", "MCP server dc is not listed", "agent/opencode.jsonc should define mcp.servers.dc; re-run setup-agent");
  } else if (!/dc\b[^\n]*connected/i.test(mcpText)) {
    outcome("fail", "MCP server dc is listed but not connected", "first use downloads it through npx; check the network and the server log");
  } else {
    outcome("ok", "MCP server dc is connected");
  }
  // System tools the repo shells out to. git is required; ffmpeg and ImageMagick are optional media helpers.
  for (const [name, candidates, required] of [["git", ["git"], true], ["ffmpeg", ["ffmpeg"], false], ["magick", ["magick", "convert"], false]]) {
    const hint = (INSTALL[name]?.[process.platform] ?? INSTALL[name]?.linux ?? "").trim();
    if (has(candidates)) outcome("ok", `${name} is on PATH`);
    else if (required) outcome("fail", `${name} is not on PATH`, hint);
    else outcome("skipped", `${name} is not on PATH (optional)`, hint);
  }
  // The repo's tools, on one effect: a full `check` is four minutes of work and is not what this asks.
  const one = "fire/torch";
  const check = run("node", [join(ROOT, "tools", "check.mjs"), one, "--quiet"], { encoding: "utf8", timeout: 120_000 });
  if (check.status === 0) outcome("ok", `the repo's tools run: check.mjs ${one} passes`);
  else if (check.status === null) outcome("fail", "the repo's tools did not finish", "check.mjs timed out on one effect: an incomplete install, or a slow machine");
  else outcome("fail", "the repo's tools do not run", `${(check.stdout ?? "").trim()}\n${(check.stderr ?? "").trim()}`.trim().split("\n").slice(-3).join("\n"));
  outcome("skipped", "the whole library: one effect only", "node tools/check.mjs is the full pass (about 4 minutes)");
}

// --------------------------------------------------------------------------------------------------------

function manualSteps() {
  step("Manual, deliberately not automated:");
  say("  opencode auth login     store the provider key on this machine (never in this repo)");
  say("  opencode models         see the model names this install knows");
  say(`  config.json             ${existsSync(join(opencodeConfigDir(), "config.json")) ? "present here, untouched" : "not created by this script: the shape is in agent/config.template.json"}`);
  say("  provider check          media-guard accepts image/png and image/jpeg, measured on DeepInfra:");
  say("                          re-check its options on a different provider");
  say("  mcp                     dc is configured in opencode.jsonc; `opencode mcp list` checks it");
}

const main = () => {
  const { flags } = parseFlags(process.argv.slice(2));
  const dry = flags["dry-run"] === true;
  const configDir = opencodeConfigDir();
  jsonMode = flags.json === true;

  const version = checkVersion();
  if (version) {
    if (!existsSync(AGENT_DIR)) {
      outcome("fail", "agent/ is missing from the repo", "the layer is versioned in this repo; a clone has it");
    } else {
      const where = isDefaultTarget() ? "this machine's config dir" : "OPENCODE_CONFIG_DIR (a test target)";
      step(`Installing into ${configDir} (${where})${dry ? ", dry run" : ""}`);
      if (isDefaultTarget() && !dry) {
        say("  (the directory OpenCode is using right now; any file that differs is kept as .bak)");
      }
      installFiles(configDir, { dry, force: flags.force === true });
      installSkill(configDir, { dry });
      installPackages(configDir, { dry });
      installSpriteFusion({ dry });
      if (!flags["no-verify"]) {
        step("Verifying");
        verify({ dry });
      }
      manualSteps();
    }
  }

  const effects = results.map((r) => ({
    id: r.message,
    status: r.state === "fail" ? "fail" : r.state === "would" || r.state === "skipped" ? "warn" : "ok",
    errors: r.state === "fail" ? [note("setup-step", r.message, { detail: r.detail ?? "" })] : [],
    notes: r.state === "would" || r.state === "skipped" ? [note("setup-pending", r.detail ?? r.message, { state: r.state })] : [],
    metrics: { state: r.state },
  }));

  finish({
    tool: "setup-agent",
    effects,
    flags,
    extra: { configDir, dry,
      harness: version ? { opencode: version.text, node: process.version, platform: process.platform } : { node: process.version, platform: process.platform } },
    print: (data) => {
      const s = data.summary;
      say("");
      const did = results.some((r) => r.state === "ok" || r.state === "replaced" || r.state === "kept");
      say(`setup-agent: ${did ? (dry ? "dry run, nothing written" : `installed into ${configDir}`) : "stopped before installing anything"}`);
      say(`  ${s.total} steps: ${s.pass} ok, ${s.warn} to check, ${s.fail} failed`);
      if (s.fail) say("  fix the FAIL lines above, then run this again");
    },
  });
};

main();
