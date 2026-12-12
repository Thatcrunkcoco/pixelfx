// image-limit: keep model requests under each provider/model's per-request image cap.
//
// Why: OpenCode has no built-in per-model image *count* limit. Providers enforce
// their own (e.g. DeepInfra rejects a request with "Too many images in request: N > M").
// Because every turn resends the whole conversation, a session that accumulates too
// many images can never recover on its own. This plugin trims the OLDEST images from
// the outgoing request, keeping the newest ones visible, just before dispatch.
//
// The trim is applied to the outgoing model request only; it never modifies stored
// session history.
//
// It runs as a global plugin and uses a hardcoded limit map with a default.
//
// Verified runtime shapes (OpenCode 2.0.26):
//   context hook event: { sessionID, model, system, messages, options, agent, tools }
//   model:              { id, providerID, variant }
//   message:            { id, role, content, metadata }  (content is an array)
//   tool result item:   { type:"tool-result", name, result: { type:"content", value:[...] } }
//   image content item: { type:"media", filename, metadata,
//                         media: { source, mediaType:"image/png", kind, info, ... } }
//   (older/simpler form also seen: { type:"file", uri:"data:image/...", mime:"image/png", name })

const DEFAULT_IMAGE_LIMIT = 20

// Per-provider and per-model limits. Most specific match wins:
//   "<providerID>/<modelID>"  -> per model
//   "<providerID>"            -> per provider
//   "*"                       -> global default (DEFAULT_IMAGE_LIMIT)
const IMAGE_LIMITS = {
  deepinfra: 20,
  // Example per-model override:
  // "deepinfra/deepseek-ai/DeepSeek-V4.1-Flash": 10,
}

/** Resolve the image limit for a provider/model pair. */
function limitFor(providerID, modelID) {
  if (providerID && modelID) {
    const key = `${providerID}/${modelID}`
    if (typeof IMAGE_LIMITS[key] === "number") return IMAGE_LIMITS[key]
  }
  if (providerID && typeof IMAGE_LIMITS[providerID] === "number") return IMAGE_LIMITS[providerID]
  return DEFAULT_IMAGE_LIMIT
}

/** Resolve the MIME type of a content item, whatever shape it uses. */
function mimeOf(item) {
  if (!item || typeof item !== "object") return undefined
  const top = item.mime || item.mediaType || item.mimeType
  if (typeof top === "string") return top
  const media = item.media
  if (media && typeof media === "object") {
    const nested = media.mediaType || media.mimeType || media.mime
    if (typeof nested === "string") return nested
  }
  return undefined
}

/** True when a content item is an image file part. */
function isImageItem(item) {
  if (!item || typeof item !== "object") return false
  const mime = mimeOf(item)
  if (typeof mime === "string" && mime.startsWith("image/")) return true
  if (typeof item.uri === "string" && item.uri.startsWith("data:image/")) return true
  if (typeof item.url === "string" && item.url.startsWith("data:image/")) return true
  return false
}

/**
 * Collect every image content item from an event.messages array, in order.
 * Walks message.content[] and, for tool results, result.value[].
 */
function collectImages(messages) {
  const found = []
  if (!Array.isArray(messages)) return found

  const visitArray = (arr) => {
    if (!Array.isArray(arr)) return
    for (const item of arr) {
      if (!item || typeof item !== "object") continue
      if (isImageItem(item)) {
        found.push(item)
        continue
      }
      // tool-result.result.value[] and similar nested containers.
      if (Array.isArray(item.value)) visitArray(item.value)
      else if (Array.isArray(item.content)) visitArray(item.content)
      else if (Array.isArray(item.output)) visitArray(item.output)
      else if (item.result && Array.isArray(item.result.value)) visitArray(item.result.value)
      else if (item.result && Array.isArray(item.result.content)) visitArray(item.result.content)
    }
  }

  for (const msg of messages) {
    if (!msg || typeof msg !== "object") continue
    visitArray(msg.content)
  }
  return found
}

/** Replace an image part in place with a text placeholder, keeping its array slot. */
function stripImage(item) {
  const name = item.name || item.filename || "image"
  delete item.uri
  delete item.url
  delete item.data
  delete item.mime
  delete item.mediaType
  delete item.mimeType
  // 2.0.26 shape: the payload lives under `media` (source, mediaType, info, ...).
  delete item.media
  delete item.filename
  item.type = "text"
  item.text = `[image omitted to stay under the model's image limit: ${name}]`
}

const plugin = {
  id: "image-limit",
  async setup(ctx) {
    if (!ctx || !ctx.session || typeof ctx.session.hook !== "function") {
      console.error("[image-limit] ctx.session.hook unavailable; plugin disabled")
      return
    }

    ctx.session.hook("context", (event) => {
      try {
        const model = (event && event.model) || {}
        const limit = limitFor(model.providerID, model.id)
        const images = collectImages(event && event.messages)
        if (images.length <= limit) return

        const excess = images.length - limit
        // images are in chronological order; drop the oldest `excess`.
        for (let i = 0; i < excess; i++) stripImage(images[i])

        console.error(
          `[image-limit] trimmed ${excess} oldest image(s): ${images.length} -> ${limit} (model ${model.providerID}/${model.id})`,
        )
      } catch (err) {
        // A throwing hook must never break the request.
        console.error("[image-limit] hook error:", err)
      }
    })
  },
}

export default plugin
