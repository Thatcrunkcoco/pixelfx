# Global agent rules

Installed by `node tools/setup-agent.mjs` from pixelfx's `agent/` directory; edit it there, not in
`~/.config/opencode`, or the next install will replace it (keeping the old copy as `.bak`).

## Images are a budget (provider image cap)

Every image part in a session is re-sent on every request, and providers cap images per request: DeepInfra 20 as used
here, and generally opencode-go 20, Mistral 20, Azure/Anthropic 50, some vLLM 4. Past the cap the request fails until
something leaves the context.

Two global plugins in `~/.config/opencode/plugins/` (OpenCode 2, auto-discovered) handle the mechanical part:

- `image-limit` trims the **oldest** image parts out of the outgoing request once it would exceed the provider's cap
  (`IMAGE_LIMITS` map in `index.ts`; DeepInfra 20, default 20). It changes only what is sent; history and the UI keep
  every image.
- `media-guard` rewrites image parts in the **stored messages** that a provider rejects (default: accepts only
  `image/png` and `image/jpeg`, so `image/gif`, `image/webp` and others become a text note naming the file) instead of
  soft-locking the session with HTTP 415. It works on parts, not on the wire, because the request body always says
  `image/png`; every rewrite logs one line.

Both are guard rails, not permission to spend images: a trimmed or replaced image is still a look you have lost.

- Treat **20 images in history** as the ceiling. Look once per image, never re-read a render you have already judged,
  and prefer one montage or contact sheet over N separate reads.
- Make verification scripts **print text** (pass/fail, measurements, pixel diffs) and read the image only when the
  numbers are ambiguous or the task is visual by nature.
- When iterating, overwrite the same render file instead of adding one per round.
- If a request fails with `Too many images in request: N > cap`, say so plainly. `/compact` does not fix it on its own
  (compaction still sends the transcript it summarizes); ask before purging image parts.

## General

- Prefer small, verifiable steps and check the output before claiming success.
- Keep unrelated files untouched; match the surrounding code's style.
