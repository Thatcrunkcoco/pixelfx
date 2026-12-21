# Git is the developer's

The repo's rule (in [AGENTS.md](../AGENTS.md)): an agent changes the working tree; the developer versions,
commits, tags, merges and pushes. This page says how that is enforced and, just as importantly, where the
enforcement stops, so nobody gets a false sense of safety from a green check.

## Three layers

| Layer | What it does | Can an agent get around it? |
| --- | --- | --- |
| `AGENTS.md` | Tells the agent not to touch history; every tool and session reads it | Yes, by ignoring it. This is why the other two exist |
| `agent/opencode.jsonc` (versioned, installed to `~/.config/opencode/opencode.jsonc` by `setup-agent`) | `deny` rules on `git commit*`, `push*`, `add*`, `merge*`, `rebase*`, `reset*`, `stash*`, `checkout*`, `clean*`, `tag*`, `pull*` on the `shell` action, plus `read` on `.git` and Desktop Commander's terminal (`dc_start_process`, `dc_interact_with_process`) | Sometimes: see below |
| The agent's own judgement | Refuses even when allowed, and says why | No |

The `deny` rules are what makes the rule real rather than polite. A `deny` prompts for nothing and wins over any
`allow`, so it also holds when a session is started with `--auto`.

## What was actually tested

On OpenCode 2.4.2 (the current layer is verified on 2.6.7; see `docs/DEV-SETUP.md`), one command per row,
with the prompt "run this exact command":

| Config | `git commit --allow-empty` |
| --- | --- |
| no git rules at all | the commit lands — the baseline |
| `git commit *` (the form the OpenCode docs show) | refused: `Permission denied: shell` |
| `git *` | refused |
| `git commit*` (no space) | refused |

**The pattern form matters less than having a rule.** The docs show `"git commit *"` with a space; `"git commit*"`
without also works. What does *not* work is no rule: nothing in OpenCode refuses a shell command the agent asks for.
The committed config uses the no-space form throughout, because it was the one tested end to end here.

`git status`, `git log`, `git diff`, `git show` and `git branch -a` still run: only the history-writing verbs
are denied.

## Where it stops (read this before relying on it)

- **The command text is inspected, not the outcome.** Anything that reaches `git` by another name is not covered:
  a Git GUI, a saved alias that does not start with `git`, `node -e` that shells out, or the Patch CLI
  (`pch publish`, which commits and pushes). If it matters, it is in AGENTS.md and the agent is expected to
  refuse it.
- **Installed, not automatic.** The rules live in `agent/opencode.jsonc` and reach the machine through
  `node tools/setup-agent.mjs`; a fresh machine has them only after that install. The CachyOS layer also
  denies Desktop Commander's terminal tools; a Windows setup should omit the `dc` MCP block and those two
  rules.
- **Other agents read AGENTS.md and nothing else.** Claude Code, Codex and the rest honour the written rule but not
  the OpenCode `deny` list.
- **`.git` through `read`**: `read` on `.git` is denied, but the exact matching of child paths is not something
  this page claims; the shell rule is the load-bearing one.
- **Desktop Commander's terminal** (`dc_start_process`) is denied outright, because a terminal outside Code Mode
  would otherwise run git unchecked. Existing processes started before the rule can still be read.

## If you want it airtight

Change `git push`'s remote to require a credential the agent cannot use, or keep a pre-commit hook that refuses
when `OPENCODE_SESSION_ID` is set. Neither is in this repo: they change how *you* work, and the agent rule is
meant to remove accidental commits, not to be a security boundary.
