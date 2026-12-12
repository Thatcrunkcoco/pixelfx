// media-guard: keep media types a provider rejects out of the outgoing model request.
//
// Why: DeepInfra (and other OpenAI-compatible endpoints) answer a request that carries e.g. an
// image/gif part with HTTP 415 "Unsupported media type". Because every turn resends the whole
// conversation, one such part soft-locks the session: every later turn fails the same way.
//
// What was measured on OpenCode 2.4.2 / DeepInfra (2026-11-30):
//   - The outgoing body is OpenAI chat-completions JSON; an image arrives as
//     { type: "image_url", image_url: { url: "data:<mime>;base64,..." } } and always says
//     image/png here (the model rejects gif/webp, and OpenCode rewrites the rest).
//   - Store-backed sessions (the default) build images in the "file" shape:
//     { type: "file", uri: "data:<mime>;base64,...", mime, name }. Plain JSON sessions (e.g.
//     opencode run) get text only. So the stored content part is where a rejected type is seen.
//   - The data URL also carries a payload whose real type could come from anything; a lossy
//     rename would send invalid content. There is no way to sniff it here.
//
// So this plugin rewrites rejected image MIME types on stored message parts, for the agent loop
// ("context"), compaction and transient generation, replacing the part with a text note naming
// the file so the model converts it and reads again.
//
// Only what is sent to the model changes. Stored session history and the UI are untouched.
//
// Options (plugins entry in opencode.json, object form):
//   mimes:  ["image/png", "image/jpeg"]   image MIME types this provider accepts
//   debug:  false                         log every hook call, not only each rewrite

import { Plugin } from "@opencode/plugin"

const DEFAULTS = { mimes: ["image/png", "image/jpeg"], debug: false }

export default Plugin.define({
  id: "media-guard",
  async setup(ctx) {
    const options = (ctx && ctx.options) || {}
    const allowed = new Set(
      (Array.isArray(options.mimes) ? options.mimes : DEFAULTS.mimes)
        .filter((m) => typeof m === "string" && m.startsWith("image/"))
        .map((m) => m.toLowerCase()),
    )
    const debug = options.debug === true

    const isRejected = (mime) => {
      if (typeof mime !== "string") return false
      const normalized = mime.toLowerCase().split(";")[0].trim()
      return normalized.startsWith("image/") && !allowed.has(normalized)
    }
    const log = (message) => {
      if (debug) console.error("[media-guard] " + message)
    }

    /** Things can be objects without being plain ones (the "media" part is an SDK class). */
    function field(object, key) {
      if (!object) return undefined
      try {
        const method = object[key]
        return typeof method === "function" ? method.call(object) : method
      } catch {
        return undefined
      }
    }

    function mimeOf(item) {
      if (!item || typeof item !== "object") return undefined
      const top = field(item, "mime") || field(item, "mediaType") || field(item, "mimeType")
      if (typeof top === "string") return top
      const media = field(item, "media")
      if (media && typeof media === "object") {
        const nested =
          field(media, "mediaType") ||
          field(media, "mimeType") ||
          field(media, "mime") ||
          field(field(media, "source"), "mediaType")
        if (typeof nested === "string") return nested
      }
      return undefined
    }

    /**
     * Replace an image part in place with a text note the model can act on. Only own properties
     * go, and the tool-call id stays: it is the part's identity in the history.
     */
    function describeInPlace(item, mime) {
      const own = (key) => Object.prototype.hasOwnProperty.call(item, key)
      const name = field(item, "name") || field(item, "filename") || "image"
      for (const key of ["uri", "url", "data", "mime", "mediaType", "mimeType", "media", "filename", "name"]) {
        if (own(key)) delete item[key]
      }
      item.type = "text"
      item.text =
        "[image omitted: " + name + " is " + mime + ", which this model does not accept. " +
        "Convert it to PNG or JPEG and read the result.]"
    }

    /**
     * Walk stored message content; rewrite every rejected image part in place.
     * Covers the "media" and "file" shapes and tool results nested under value/output/results.
     */
    function cleanMessages(messages) {
      const stats = { parts: 0 }
      const visit = (items) => {
        if (!Array.isArray(items)) return
        for (const item of items) {
          if (!item || typeof item !== "object") continue
          const mime = mimeOf(item)
          const type = field(item, "type")
          if (isRejected(mime) && (type === "media" || type === "file" || field(item, "uri") || field(item, "url"))) {
            describeInPlace(item, mime)
            stats.parts++
            continue
          }
          // Nested containers: tool-result.result = { type, value: [...] } and its peers.
          for (const key of ["value", "results", "content", "output", "parts"]) {
            const nested = field(item, key)
            if (Array.isArray(nested)) visit(nested)
          }
          const result = field(item, "result")
          if (result && typeof result === "object") visit([result])
        }
      }
      for (const message of Array.isArray(messages) ? messages : []) {
        if (!message || typeof message !== "object") continue
        if (Array.isArray(message.content)) visit(message.content)
        if (Array.isArray(message.parts)) visit(message.parts)
      }
      return stats
    }

    // Every rewrite leaves one line in the server log, not only with debug on: that line is the
    // only evidence that a locked session was rescued (the request itself looks normal).
    const notify = (message) => console.error("[media-guard] " + message)

    // The agent loop, compaction and transient generation are the requests that resend history.
    // The agent loop currently shows the plain "file" shape; the "media" shape is what the host's
    // content model uses, so both are handled and this keeps working either way.
    const messageHook = (name) => (event) => {
      try {
        const stats = cleanMessages(event && event.messages)
        if (stats.parts) notify(name + ": marked " + stats.parts + " unsupported image part(s) as text")
      } catch (err) {
        // A throwing hook must never break the request.
        console.error("[media-guard] " + name + " hook error:", err)
      }
    }
    for (const name of ["context", "compaction", "generate"]) {
      await ctx.session.hook(name, messageHook(name))
    }
    if (debug) notify("loaded; accepting " + [...allowed].join(", "))
  },
})
