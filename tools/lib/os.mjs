// Where this OS differs from the machine the repo grew up on (Linux), in one place so a tools failure is a
// clear "install this" instead of an ENOENT.
//
// - command(["magick", "convert"]): the first candidate on PATH, or throw an error naming all of them and
//   how to install the first. On Windows the usual failure is a tool that is installed but not on PATH.
// - run(candidates, args, opts): spawnSync through command(), so a missing tool is the same clear error.
// - has(candidates): true/false, for optional tools (ffmpeg for GIF/MP4).
// - openFile(path): hand a file to the desktop (explorer, open, xdg-open).
// - scratch(...parts): a path under the OS temp root, for --out defaults.

import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";

const WIN = process.platform === "win32";

/** What to install when a tool is missing, per OS. The README's requirements table says the same. */
export const INSTALL = {
  ffmpeg: {
    win32: "winget install --id Gyan.FFmpeg  (then reopen the terminal so PATH updates)",
    darwin: "brew install ffmpeg",
    linux: "sudo apt install ffmpeg  (or your distro's package)",
  },
  magick: {
    win32: "winget install --id ImageMagick.ImageMagick  (installs magick.exe)",
    darwin: "brew install imagemagick",
    linux: "sudo apt install imagemagick",
  },
  git: {
    win32: "winget install --id Git.Git",
    darwin: "xcode-select --install  (or brew install git)",
    linux: "sudo apt install git",
  },
  opencode: {
    win32: "npm install -g opencode-ai  (or see opencode.ai/docs/install)",
    darwin: "brew install sst/tap/opencode  (or curl -fsSL https://opencode.ai/install | bash)",
    linux: "curl -fsSL https://opencode.ai/install | bash",
  },
};

const installHint = (name) => {
  const row = INSTALL[name];
  const line = row?.[process.platform] ?? row?.linux;
  return line ? `\n  install: ${line}` : "";
};

/** The first candidate that can run, or null. */
export function which(candidates) {
  for (const name of [].concat(candidates)) {
    if (spawnSync(WIN ? "where" : "which", [name], { stdio: "ignore", windowsHide: true }).status === 0) return name;
  }
  return null;
}

/** The first candidate on PATH; throws an error that says how to install it. */
export function command(candidates) {
  const found = which(candidates);
  if (found) return found;
  const list = [].concat(candidates);
  const err = new Error(`missing tool: ${list.join(" or ")}${installHint(list[0])}`);
  err.code = "MISSING_TOOL";
  throw err;
}

/** spawnSync a tool that must exist. Args and options as spawnSync's. */
export function run(candidates, args = [], opts = {}) {
  return spawnSync(command(candidates), args, { windowsHide: true, ...opts });
}

export const has = (candidates) => which(candidates) !== null;

/** Open a file in the desktop's default app; false when that could not be started. */
export function openFile(file) {
  // `start` is a cmd builtin, hence cmd /c; the empty string is the window title, which start would
  // otherwise take the path for. Explorer takes a plain path fine, spaces included.
  const [cmd, args] = WIN
    ? ["cmd", ["/c", "start", "", file]]
    : process.platform === "darwin"
      ? ["open", [file]]
      : ["xdg-open", [file]];
  const r = spawnSync(cmd, args, { stdio: "ignore", windowsHide: true });
  return !r.error && r.status === 0;
}

/** A path under the OS temp root. */
export const scratch = (...parts) => join(tmpdir(), ...parts);

/**
 * The OpenCode config directory, where the agent layer is installed.
 * OPENCODE_CONFIG_DIR wins, so a test can install into a throwaway directory instead of the real one.
 */
export function opencodeConfigDir() {
  if (process.env.OPENCODE_CONFIG_DIR) return process.env.OPENCODE_CONFIG_DIR;
  if (WIN) return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "opencode");
  return join(homedir(), ".config", "opencode");
}

/** The shared, cross-agent skills directory (`~/.agents/skills`), which OpenCode reads as well. */
export const sharedSkillsDir = () => join(homedir(), ".agents", "skills");

/** OpenCode's version as { text, major }, or null when it is not installed. */
export function opencodeVersion() {
  if (!has("opencode")) return null;
  const r = spawnSync("opencode", ["--version"], { encoding: "utf8", windowsHide: true, shell: WIN });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
  if (!out) return null;
  // The line may be "2.5.0", "v2.5.0" or "opencode v2.5.0": take the first version-looking token.
  const match = out.match(/v?(\d+)\.(\d+)\.(\d+)/i);
  if (!match) return { text: out.split("\n")[0], major: 0 };
  return { text: match[0].replace(/^v/i, ""), major: Number.parseInt(match[1], 10) };
}
