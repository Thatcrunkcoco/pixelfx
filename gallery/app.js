// The gallery: every effect playing live from its own code. Tiles start when they scroll into view; a click
// opens one effect with its options, a sprite sheet and the code to use it.

import { effects, categories } from "../src/fx/index.js";
import { createFrame, clearFrame, createFx, createAct, actBounds, keyframesOf, composite, backdrop, drawActor, painterFor, stockActor, actorAlphaOf, PAL, BACKDROPS } from "../src/core/index.js";

const REPO = "https://github.com/patch-gg/pixelfx";
const FX = Object.entries(effects).map(([id, mod]) => {
  const meta = { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {}, ...mod.meta };
  return { id, cat: id.split("/")[0], name: meta.name, mod: { ...mod, meta }, meta };
});
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// full-screen effects (transitions, weather, impact frames) fill a 16:9 stage edge to edge instead of floating in it
const isScreen = (fx) => fx.meta.size[0] >= 320 && Math.abs(fx.meta.size[0] / fx.meta.size[1] - 16 / 9) < 0.05;
// an optional opts-in camera rect in local pixels gives a wide acted effect a tighter, larger view
const cameraOf = (fx) => (fx.mod.act && fx.meta.camera) || null;
const isWide = (fx) => { const c = cameraOf(fx); return !!c && (c.x1 - c.x0) / (c.y1 - c.y0) > 3; };
const $ = (s) => document.querySelector(s);
function el(tag, props = {}, kids = []) {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of [].concat(kids)) e.append(k);
  return e;
}

// ---- a live effect on a canvas, at an integer scale that fits the stage
class Player {
  constructor(canvas, fx, aspect, pad) {
    Object.assign(this, { canvas, fx, ctx: canvas.getContext("2d"), opts: {}, flip: false, actor: true, speed: 1, playing: true, screen: isScreen(fx) });
    this.bg = fx.meta.bg;
    // full-stage backdrop layer behind the integer-scaled effect canvas, so sky/ground fill the tile or detail stage
    this.bgCanvas = el("canvas", { className: "backdrop" });
    this.bgCanvas.setAttribute("aria-hidden", "true");
    canvas.parentElement.insertBefore(this.bgCanvas, canvas);
    this.bgCtx = this.bgCanvas.getContext("2d");
    this.bgTemp = el("canvas");
    this.bgTempCtx = this.bgTemp.getContext("2d");
    this.ro = new ResizeObserver(() => this.fit());
    this.layout(aspect, pad);
  }
  dispose() {
    this.ro.disconnect();
    this.bgCanvas.remove();
  }
  // the art-pixel stage: the effect's canvas plus some room, stretched to the tile's aspect; CSS scales it up
  layout(aspect, pad) {
    Object.assign(this, { aspect, pad });
    // an act needs room for the whole performance, not just the effect's canvas
    const acted = this.acted, cam = acted ? cameraOf(this.fx) : null, b = acted && !cam ? { ...actBounds(this.fx.mod) } : null;
    // an act happens above the floor: don't spend the tile on bricks
    if (b) b.y1 = Math.min(b.y1, 22);
    const [w, h] = cam ? [cam.x1 - cam.x0, cam.y1 - cam.y0] : acted ? [b.x1 - b.x0, b.y1 - b.y0] : this.fx.meta.size;
    const [ox, oy] = cam ? [-cam.x0, -cam.y0] : acted ? [-b.x0, -b.y0] : this.fx.meta.origin;
    const stretch = cam ? 1 : acted ? Math.min(pad, 1.1) : pad;
    this.W = Math.ceil(Math.max(w * stretch, h * stretch * aspect));
    this.H = Math.ceil(this.W / aspect);
    this.x = Math.floor((this.W - w) / 2) + ox;
    // an act stands near the bottom of its tile, with the room above it
    this.y = acted ? Math.max(oy + 2, this.H - (cam ? cam.y1 : b.y1) - 2) : Math.floor((this.H - h) / 2) + oy;
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ro.disconnect();
    if (this.canvas.parentElement) this.ro.observe(this.canvas.parentElement);
    this.fit();
    this.frame = createFrame(this.W, this.H);
    this.img = this.ctx.createImageData(this.W, this.H);
    this.setBg(this.bg);
    this.restart();
  }
  // Fit the canvas to its stage at a whole number of device pixels per art pixel. A fractional nearest-neighbour
  // scale gives some pixels an extra row/column (mixels), which reads as aliasing once the motion is smooth.
  fit() {
    const stage = this.canvas.parentElement;
    if (!stage) return;
    const dpr = window.devicePixelRatio || 1, sw = stage.clientWidth * dpr, sh = stage.clientHeight * dpr;
    if (!sw || !sh) return;
    const fill = (rendering) => Object.assign(this.canvas.style, { position: "absolute", left: "0", top: "0", width: "100%", height: "100%", imageRendering: rendering });
    if (this.screen) {
      // full-screen effects fill the stage; they cannot letterbox without showing its edges
      fill(sw < this.W ? "auto" : "");
      Object.assign(this, { k: 0, sw, sh });
      this.updateBackdrop();
      return;
    }
    const k = Math.floor(Math.min(sw / this.W, sh / this.H));
    if (k >= 1) {
      const w = this.W * k, h = this.H * k, dx = Math.floor((sw - w) / 2), dy = this.acted && cameraOf(this.fx) ? sh - h : Math.floor((sh - h) / 2);
      Object.assign(this.canvas.style, { position: "absolute", left: `${dx / dpr}px`, top: `${dy / dpr}px`, width: `${w / dpr}px`, height: `${h / dpr}px`, imageRendering: "pixelated" });
      Object.assign(this, { k, dx, dy, sw, sh });
    } else {
      // too small to fit even one device pixel per art pixel: shrink smoothly rather than drop whole lines
      fill("auto");
      Object.assign(this, { k: 0, sw, sh });
    }
    this.updateBackdrop();
  }
  setBg(kind) {
    this.bg = kind;
    this.updateBackdrop();
    this.dirty = true;
  }
  // Paint the backdrop across the whole stage, aligned to the effect canvas's art-pixel grid. The effect canvas
  // composites over the same backdrop pixels (bgBuf), so its edges line up with the layer and glows blend exactly
  // as before. Full-screen effects and the shrink-to-fit branch paint the backdrop in the canvas instead.
  updateBackdrop() {
    const kind = this.bg, W = this.W, H = this.H, y = this.y, k = this.k;
    if (kind === "none") {
      this.bgBuf = null;
      this.bgCanvas.style.display = "none";
      return;
    }
    if (this.screen || !(k >= 1)) {
      this.bgBuf = backdrop(kind, W, H, y);
      this.bgCanvas.style.display = "none";
      return;
    }
    const { sw, sh, dx, dy } = this;
    // art-pixel region covering the stage, with art (0, 0) at the effect canvas's top-left
    const u0 = Math.floor(-dx / k), v0 = Math.floor(-dy / k);
    const rw = Math.ceil((sw - dx) / k) - u0, rh = Math.ceil((sh - dy) / k) - v0;
    const reg = backdrop(kind, rw, rh, y - v0);
    // the effect canvas's slice of the same backdrop
    const buf = new Uint32Array(W * H);
    for (let row = 0; row < H; row++) {
      const src = (row - v0) * rw - u0;
      buf.set(reg.subarray(src, src + W), row * W);
    }
    this.bgBuf = buf;
    // the full-stage layer, k device pixels per art pixel
    const bw = Math.max(1, Math.round(sw)), bh = Math.max(1, Math.round(sh));
    if (this.bgCanvas.width !== bw) this.bgCanvas.width = bw;
    if (this.bgCanvas.height !== bh) this.bgCanvas.height = bh;
    this.bgCanvas.style.display = "";
    const tmp = this.bgTemp;
    if (tmp.width !== rw) tmp.width = rw;
    if (tmp.height !== rh) tmp.height = rh;
    const img = this.bgTempCtx.createImageData(rw, rh), data = img.data;
    for (let i = 0, j = 0; i < rw * rh; i++, j += 4) {
      const c = reg[i];
      data[j] = c & 255; data[j + 1] = (c >>> 8) & 255; data[j + 2] = (c >>> 16) & 255; data[j + 3] = 255;
    }
    this.bgTempCtx.putImageData(img, 0, 0);
    const ctx = this.bgCtx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, bw, bh);
    ctx.drawImage(tmp, dx + u0 * k, dy + v0 * k, rw * k, rh * k);
  }
  // an effect with an act plays it, unless the character is switched off
  get acted() {
    return !!this.fx.mod.act && this.actor;
  }
  restart() {
    this.inst = (this.acted ? createAct : createFx)(this.fx.mod, { x: this.x, y: this.y, flip: this.flip, ...this.opts });
    this.acc = 0;
    this.wait = 0;
    this.dirty = true;
  }
  tick(dt) {
    const m = this.fx.meta, step = 1 / m.fps;
    if (m.static) {
      if (this.dirty) this.render();
      return;
    }
    if (this.playing && !this.scrubbing) this.acc = Math.min(this.acc + dt * this.speed, 0.25);
    let moved = false;
    while (this.acc >= step) {
      this.acc -= step;
      if (!m.loop && (this.acted ? this.inst.done() : this.inst.t >= m.duration)) {
        this.wait += step;
        if (this.wait > 0.45) this.restart();
      } else this.inst.update(step);
      moved = true;
    }
    if (moved || this.dirty) this.render();
  }
  /** How many frames the effect is drawn in: the same count its sprite sheet has. */
  get frameCount() {
    const m = this.fx.meta;
    return m.static ? 1 : Math.max(1, Math.round(m.duration * m.fps) + (m.loop ? 0 : 1));
  }
  /**
   * Show the frame at index i and hold it there. Scrubbing replaces stepping one 1/fps at a time, because a
   * simulated effect can't be seeked: it is replayed from the start, which is exact and costs a moment.
   */
  scrubTo(i) {
    const m = this.fx.meta, n = this.frameCount, k = Math.max(0, Math.min(n - 1, i));
    this.scrubbing = true;
    this.frameIndex = k;
    this.restart();
    if (k) this.inst.update(k / m.fps);
    this.acc = 0;
    this.render();
    return k;
  }
  /** Back to playing from where the scrubber left off. */
  release() {
    if (!this.scrubbing) return;
    this.scrubbing = false;
    this.acc = 0;
  }
  seek(t) {
    this.restart();
    this.inst.update(t);
    this.render();
  }
  render() {
    const f = clearFrame(this.frame);
    if (this.acted) {
      this.inst.draw(f);
      composite(f, this.img.data, this.bgBuf);
      const [sx, sy] = this.inst.shake;
      if (sx || sy) this.ctx.clearRect(0, 0, this.W, this.H);
      this.ctx.putImageData(this.img, sx, sy);
      this.dirty = false;
      return;
    }
    this.inst.draw(f, "back");
    const m = this.fx.meta, tt = m.loop ? this.inst.t % m.duration : Math.min(this.inst.t, m.duration);
    if (m.actor && this.actor) drawActor(painterFor(f).place(this.x, this.y, this.flip), this.inst.options.actor ?? stockActor(), actorAlphaOf(this.fx.mod, tt, this.inst.options));
    this.inst.draw(f, "front");
    composite(f, this.img.data, this.bgBuf);
    this.ctx.putImageData(this.img, 0, 0);
    this.dirty = false;
  }
}

// ---- tiles
const tiles = [];
const sections = [];
function build() {
  $("#count").textContent = FX.length;
  // say up front that every effect opens beside an older one, so the comparison isn't a surprise
  if (AGAINST) {
    const note = $("#cmp-note");
    note.hidden = false;
    note.textContent = `  Comparing every effect with ${AGAINST.slice(0, 8)}.`;
    note.title = `Open an effect to see it beside ${AGAINST}`;
  }
  const main = $("#grid");
  const makeTile = (fx, grid) => {
    const cv = el("canvas", { ariaLabel: fx.name });
    const b = fx.mod.act ? actBounds(fx.mod) : null, [fw, fh] = b ? [b.x1 - b.x0, b.y1 - b.y0] : fx.meta.size;
    const fig = el("figure", { className: isScreen(fx) ? "tile big screen" : isWide(fx) ? "tile wide" : fw > 200 || fh > 170 || (b && (fw > 130 || fx.mod.act.target || fx.mod.act.targets)) ? "tile big" : "tile", tabIndex: 0 }, [
      el("div", { className: "stage" }, cv),
      el("figcaption", {}, [el("b", { textContent: fx.name }), el("small", { textContent: fx.meta.static ? "sprite" : fx.meta.loop ? "loop" : `${+fx.meta.duration.toFixed(2)}s` })]),
    ]);
    const t = { fx, fig, cv, player: null, visible: false, hover: false };
    fig.addEventListener("click", () => openDetail(fx));
    fig.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), openDetail(fx)));
    fig.addEventListener("pointerenter", () => (t.hover = true));
    fig.addEventListener("pointerleave", () => (t.hover = false));
    grid.append(fig);
    tiles.push(t);
  };
  for (const c of categories) {
    const list = FX.filter((f) => f.cat === c.id);
    if (!list.length) continue;
    const sec = el("section", { id: c.id }, [el("div", { className: "section-head" }, [el("h2", { textContent: c.name + "." }), el("p", { textContent: c.blurb })])]);
    const blocks = [], grouped = new Set();
    if (c.groups?.length) {
      const byName = new Map(list.map((fx) => [fx.id.slice(c.id.length + 1), fx]));
      for (const g of c.groups) {
        const glist = g.ids.map((n) => byName.get(n)).filter(Boolean);
        if (!glist.length) continue;
        glist.forEach((fx) => grouped.add(fx));
        const grid = el("div", { className: "grid" });
        const wrap = el("div", { className: "group" }, [
          el("div", { className: "group-head" }, [el("h3", { textContent: g.name + "." }), ...(g.blurb ? [el("p", { textContent: g.blurb })] : [])]),
          grid,
        ]);
        sec.append(wrap);
        blocks.push({ el: wrap, grid, list: glist });
      }
    }
    // a group list that misses an effect leaves it in a plain grid under the category rather than losing it
    const rest = list.filter((fx) => !grouped.has(fx));
    if (rest.length) {
      const grid = el("div", { className: "grid" });
      sec.append(grid);
      blocks.push({ el: grid, grid, list: rest });
    }
    sections.push({ c, sec, blocks, list });
    for (const b of blocks) for (const fx of b.list) makeTile(fx, b.grid);
    main.append(sec);
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const t = tiles.find((x) => x.fig === e.target);
      t.visible = e.isIntersecting;
      if (t.visible && !t.player) {
        t.player = isScreen(t.fx) ? new Player(t.cv, t.fx, 16 / 9, 1) : new Player(t.cv, t.fx, 6 / 5, 1.25);
        if (reduced) t.player.seek(t.fx.meta.duration * 0.4);
      }
    }
  }, { rootMargin: "200px" });
  tiles.forEach((t) => io.observe(t.fig));
}

// ---- search and filters
const state = { cat: "all", q: "" };
// What a query is matched against: the name, the tags, the id and the category's own name. The description is
// deliberately left out — it is prose, not vocabulary. 791 of its words appear in only one or two effects, so one
// incidental word ("a dropped sword in a pillar of rarities") made an unrelated effect answer a search. The name and
// tags are written by hand in each effect's meta, which is the vocabulary the gallery is meant to search.
// A word the user typed, as a pattern that matches at the start of a word: `fir` finds Fireball, `ire` does not.
const pattern = (w) => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
// Where a query hit, best first: a name outranks a tag, which outranks the id. 0 when the effect doesn't match — every
// typed word has to land somewhere, so "smoke bomb" needs both, while a tag can supply either one.
const RANK = { name: 3, tag: 2, id: 1, cat: 0 };
function score(fx, catName, pats) {
  if (!pats.length) return 1;
  let best = 1;
  for (const p of pats) {
    const r = p.test(fx.name) ? RANK.name : fx.meta.tags.some((t) => p.test(t)) ? RANK.tag : p.test(fx.id) ? RANK.id : p.test(catName) ? RANK.cat : 0;
    if (!r) return 0;
    best = Math.max(best, r);
  }
  return best;
}
// a tile by the effect it shows, so a reorder never has to scan the whole list for one. Built on first use, not at
// load: `filter()` runs from `setCat()` before `build()` has filled `tiles`.
const tileOf = new Map();
const tileFor = (fx) => {
  if (!tileOf.size) for (const t of tiles) tileOf.set(t.fx, t);
  return tileOf.get(fx);
};
function chips() {
  const box = $("#chips");
  const mk = (id, label, n) => {
    const b = el("button", { className: "chip", type: "button" }, [label, el("span", { textContent: n })]);
    b.dataset.cat = id;
    b.addEventListener("click", () => setCat(id));
    box.append(b);
  };
  mk("all", "all", FX.length);
  for (const s of sections) mk(s.c.id, s.c.name, s.list.length);
}
function setCat(id, fromHash = false) {
  state.cat = sections.some((s) => s.c.id === id) ? id : "all";
  document.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === state.cat)));
  if (!fromHash) history.replaceState(null, "", state.cat === "all" ? location.pathname : "#" + state.cat);
  // a chip click is one deliberate act, so it re-filters now rather than waiting on the typing pause
  clearTimeout(typed);
  filter();
  if (!fromHash) window.scrollTo({ top: 0 });
}
function filter() {
  const pats = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean).map(pattern);
  let shown = 0;
  for (const s of sections) {
    let any = false;
    for (const b of s.blocks) {
      // the same group held in one order, so a search can put the effects named for it first: grid-auto-flow is dense,
      // so moving a tile up leaves no hole behind
      const order = b.list.map((fx) => ({ fx, hit: score(fx, s.c.name.toLowerCase(), pats) })).sort((a, b) => b.hit - a.hit);
      if (pats.length) {
        // JS sort is stable, so equals keep their source order; reinserting a node that is already in place does nothing
        for (const { fx } of order) b.grid.append(tileFor(fx).fig);
      } else if (b.list.some((fx, i) => b.grid.children[i] !== tileFor(fx).fig)) {
        // no query: put the group back the way it was built, however a past search left it
        for (const fx of b.list) b.grid.append(tileFor(fx).fig);
      }
      let blockAny = false;
      for (const { fx, hit } of order) {
        const live = hit > 0 && (state.cat === "all" || state.cat === s.c.id);
        tileFor(fx).fig.hidden = !live;
        blockAny ||= live;
        any ||= live;
        shown += live;
      }
      b.el.hidden = !blockAny;
    }
    s.sec.hidden = !any;
  }
  $("#none").hidden = shown > 0;
}

// ---- detail
let detail = null;
let againstPlayer = null;
// Both live panes of the detail view, current first: the view controls drive every one of them so a comparison
// really compares the same moment, speed, backdrop, palette and orientation.
const panes = () => [detail, againstPlayer].filter((p) => p);
// the effect as it is at a commit, for side-by-side: ?against=<hash> (or a branch or tag). A preview built with
// --against has no query string when opened from disk, so it falls back to the ref the build recorded.
const AGAINST = new URLSearchParams(location.search).get("against") ?? globalThis.PIXELFX_BUILD?.ref ?? null;

/**
 * A frame scrubber and single-frame steps over the effect currently in the detail view. Scrubbing freezes both
 * panes and replays to the same frame, so two versions can be compared frame for frame.
 */
function wireScrub() {
  const range = $("#d-scrub"), out = $("#d-frame"), prev = $("#d-prev"), next = $("#d-next"), ticks = $("#d-keys");
  const players = panes;
  const n = detail.frameCount;
  range.max = String(n - 1);
  range.value = "0";
  frameNote = "";
  // keyframes of this asset: yellow ticks on the track, and the knob turns yellow on those frames
  const keyFrames = new Set(), keyNames = new Map();
  let maxName = 0;
  ticks.replaceChildren();
  for (const kf of keyframesOf(detail.fx.mod)) {
    const f = Math.max(0, Math.min(n - 1, kf.frame));
    if (keyFrames.has(f)) continue;
    keyFrames.add(f);
    const name = kf.name || "keyframe";
    keyNames.set(f, name);
    maxName = Math.max(maxName, name.length);
    const tick = el("span", { className: "scrub-key" });
    tick.style.left = `${n > 1 ? (f / (n - 1)) * 100 : 0}%`;
    tick.title = kf.name ? `${kf.name} · frame ${f}` : `keyframe · frame ${f}`;
    ticks.append(tick);
  }
  // Reserve the readout's full width up front so showing a keyframe name never squeezes the slider.
  const fps = detail.fx.meta.fps;
  const baseLen = `${n - 1} / ${n - 1} · ${((n - 1) / fps).toFixed(2)}s`.length;
  const reserve = () => {
    const len = baseLen + (maxName ? 3 + maxName : 0) + frameNote.length + 1;
    out.style.width = `${len}ch`;
  };
  reserve();
  const paint = (k) => {
    range.value = String(k);
    range.style.setProperty("--p", `${n > 1 ? (k / (n - 1)) * 100 : 0}%`);
    const onKey = keyFrames.has(k), name = onKey ? keyNames.get(k) : "";
    range.classList.toggle("on-key", onKey);
    out.classList.toggle("on-key", onKey);
    out.textContent = `${k} / ${n - 1} · ${(k / fps).toFixed(2)}s${name ? ` · ${name}` : ""}${frameNote}`;
    range.setAttribute("aria-valuetext", `${k} of ${n - 1}${name ? `, keyframe ${name}` : ""}`);
  };
  const show = (i) => {
    const k = Math.max(0, Math.min(n - 1, i));
    paint(k);
    for (const p of players()) p.scrubTo(Math.min(k, p.frameCount - 1));
    $("#d-play").textContent = "play";
    $("#d-play").setAttribute("aria-pressed", "false");
    for (const p of players()) p.playing = false;
    return k;
  };
  range.oninput = () => show(+range.value);
  prev.onclick = () => show(+range.value - 1);
  next.onclick = () => show(+range.value + 1);
  paint(0);
  // exposed so the play button and a new effect both start cleanly from a scrubbed frame
  scrub = { show, players, reserve };
}
let scrub = null;
// "(that version: N frames)" when the two halves differ; kept out of show()'s own text so scrubbing doesn't erase it
let frameNote = "";

/**
 * The other half of a comparison: the same effect loaded from src/ as it was at AGAINST.
 *
 * There are two ways to get it, so the gallery works both served and as a single file:
 *   - `tools/serve.mjs` serves /baseline/<hash>/ live from git, read at runtime.
 *   - `tools/preview.mjs` builds one HTML file with no server, so the baseline is baked in ahead of time as
 *     window.PIXELFX_BASELINE[hash][id].
 * Either way the old modules carry their own instance of src/core, so the two graphs never share a module and the
 * panes really are two different versions rather than one version drawn twice.
 */
async function loadAgainst(fx) {
  // the baked registry is keyed by the full commit it was built from, but the URL may name it short
  const baked = Object.entries(globalThis.PIXELFX_BASELINE ?? {}).find(([ref]) => ref.startsWith(AGAINST))?.[1]?.[fx.id];
  if (baked) return wrapAgainst(fx, baked);
  if (globalThis.PIXELFX_BASELINE) throw new Error(`this preview was built without ${fx.id} from ${AGAINST}`);
  return wrapAgainst(fx, await import(`/baseline/${encodeURIComponent(AGAINST)}/src/fx/${fx.id}.js`));
}

// the same wrapper the gallery builds for its own effects, with the old commit's meta and defaults filled in
function wrapAgainst(fx, mod) {
  const meta = { fps: 30, bg: "dark", loop: false, duration: 1, tags: [], options: {}, ...mod.meta };
  return { id: fx.id, cat: fx.cat, name: meta.name, mod: { ...mod, meta }, meta };
}

function openAgainst(fx, screen) {
  const wrap = $("#d-against-wrap"), err = $("#d-against-err");
  $("#detail").classList.add("comparing");
  $("#d-compare-head").hidden = false;
  $("#d-against-head").hidden = false;
  $("#d-against-col").hidden = false;
  $("#d-against-label").textContent = AGAINST;
  wrap.classList.toggle("screen", screen);
  const canvas = $("#against");
  // a slow load must not attach the old effect to a different detail view the user has since opened
  const opening = detail;
  loadAgainst(fx).then((oldFx) => {
    if (detail !== opening) return;
    try {
      const ax = isScreen(oldFx);
      canvas.parentElement.classList.toggle("screen", ax);
      const p = ax ? new Player(canvas, oldFx, 16 / 9, 1) : new Player(canvas, oldFx, 16 / 10, 1.6);
      againstPlayer = p;
      // carry over everything the controls can have changed before this half finished loading
      p.playing = opening.playing;
      p.speed = opening.speed;
      p.flip = opening.flip;
      p.actor = opening.actor;
      p.opts = { ...opening.opts };
      p.bg = opening.bg;
      if (!opening.actor && oldFx.mod.act) p.layout(p.aspect, p.pad);
      else {
        p.setBg(opening.bg);
        p.restart();
      }
      if (opening.scrubbing) p.scrubTo(Math.min(+$("#d-scrub").value, p.frameCount - 1));
      else p.render();
      // the two halves may not be the same length: say so rather than silently comparing frame 18 to frame 18
      if (p.frameCount !== opening.frameCount) {
        frameNote = ` (that version: ${p.frameCount} frames)`;
        $("#d-frame").textContent += frameNote;
        scrub?.reserve();
      }
    } catch (e) {
      if (detail !== opening) return;
      err.hidden = false;
      err.textContent = `this effect at ${AGAINST} can't be drawn here: ${e.message}`;
    }
  }).catch((e) => {
    if (detail !== opening) return;
    err.hidden = false;
    err.textContent = `${AGAINST} doesn't have this effect at that path: ${e.message}`;
  });
}

function openDetail(fx) {
  const d = $("#detail");
  const big = $("#big"), screen = isScreen(fx);
  d.classList.toggle("wide", isWide(fx));
  big.parentElement.classList.toggle("screen", screen);
  detail = screen ? new Player(big, fx, 16 / 9, 1) : new Player(big, fx, 16 / 10, 1.6);
  const m = fx.meta;
  $("#d-name").textContent = m.name;
  $("#d-id").textContent = fx.id;
  $("#d-desc").textContent = m.desc;
  const frames = m.static ? 1 : Math.round(m.duration * m.fps) + (m.loop ? 0 : 1);
  $("#d-facts").replaceChildren(
    ...[["kind", m.static ? "sprite" : m.loop ? "loop" : "one-shot"], ...(m.static ? [] : [["length", `${+m.duration.toFixed(2)} s, ${frames} frames at ${m.fps} fps`]]), ...(fx.mod.act ? [["acted", actFacts(fx.mod)]] : []), ["canvas", `${m.size[0]} × ${m.size[1]} px`], ...(m.anchors ? [["anchors", Object.entries(m.anchors).map(([k, v]) => `${k} ${v[0]},${v[1]}`).join(" · ")]] : []), ["tags", m.tags.join(", ")]].flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })]),
  );
  $("#d-play").closest(".row").hidden = !!m.static;
  $("#d-scrub").closest(".row").hidden = !!m.static;
  // controls
  $("#d-bg").replaceChildren(...BACKDROPS.concat("none").map((b) => btn(b, () => panes().forEach((p) => p.setBg(b)), b === m.bg, "bg")));
  $("#d-speed").replaceChildren(...[0.25, 0.5, 1].map((s) => btn(`${s}×`, () => panes().forEach((p) => (p.speed = s)), s === 1, "speed")));
  wireScrub();
  const pal = $("#d-pal");
  pal.replaceChildren(el("option", { value: "", textContent: "its own" }), ...Object.keys(PAL).map((k) => el("option", { value: k, textContent: k })));
  pal.value = "";
  $("#d-actor").hidden = !m.actor;
  $("#d-actor").setAttribute("aria-pressed", "true");
  $("#d-flip").setAttribute("aria-pressed", "false");
  $("#d-play").setAttribute("aria-pressed", "true");
  $("#d-play").textContent = "pause";
  $("#d-sheet").replaceChildren();
  code(fx);
  againstPlayer?.dispose();
  againstPlayer = null;
  $("#detail").classList.remove("comparing");
  $("#d-compare-head").hidden = true;
  $("#d-against-head").hidden = true;
  $("#d-against-col").hidden = true;
  $("#d-big-wrap").classList.remove("screen");
  if (AGAINST) openAgainst(fx, screen);
  d.showModal();
  d.scrollTop = 0;
}
// what the body does around the effect, in a line: the wind-up, the freeze, the recovery
function actFacts(mod) {
  const k = mod.act.poses, lead = Math.max(0, -k[0][0]), end = k[k.length - 1][0] - mod.meta.duration, hits = (mod.act.hits ?? []).filter((h) => h.stop);
  const parts = [];
  if (lead > 0) parts.push(`${lead.toFixed(2)} s wind-up`);
  if (hits.length) parts.push(`${hits.length === 1 ? `${Math.round(hits[0].stop * 1000)} ms freeze` : `${hits.length} freezes`} at ${hits[0].t.toFixed(2)} s`);
  if (!mod.meta.loop && end > 0.02) parts.push(`${end.toFixed(2)} s recovery`);
  return parts.join(", ") || "the body moves with it";
}
function btn(label, fn, on, group) {
  const b = el("button", { className: "btn", type: "button", textContent: label });
  b.setAttribute("aria-pressed", String(!!on));
  b.addEventListener("click", () => {
    if (group) b.parentElement.querySelectorAll(".btn").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    fn();
  });
  return b;
}
function code(fx) {
  const v = fx.id.split("/")[1].replace(/-(\w)/g, (_, c) => c.toUpperCase());
  const opts = { x: 160, y: 120, ...(detail.opts.palette ? { palette: "[…]" } : {}), ...(detail.flip ? { flip: true } : {}) };
  const acted = !!fx.mod.act, make = acted ? "createAct" : "createFx";
  $("#d-code").textContent = [
    `import { createFrame, ${make}, composite } from "pixelfx";`,
    `import * as ${v} from "pixelfx/fx/${fx.id}";`,
    ``,
    `const frame = createFrame(320, 180);`,
    `const fx = ${make}(${v}, ${JSON.stringify(opts).replace(/"\[…\]"/, "[…]").replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ")});`,
    ``,
    `// every tick`,
    `fx.update(dt);`,
    `fx.draw(frame);          // color + light buffers`,
    `composite(frame, imageData.data, null);`,
    ...(acted ? [``, `// your own character? read the timing: ${v}.act (poses, hits, freezes)`] : []),
  ].join("\n");
  $("#d-src").href = `${REPO}/blob/main/src/fx/${fx.id}.js`;
}
function sheet() {
  const fx = detail.fx, m = fx.meta, fps = m.fps, acted = !!fx.mod.act && detail.actor;
  let w, h, n, inst, drawFrame;
  if (acted) {
    // an act is the whole performance: character, target, wind-up and recovery on a canvas big enough for all of it
    const b = actBounds(fx.mod), pad = 6;
    w = b.x1 - b.x0 + pad * 2;
    h = b.y1 - b.y0 + pad * 2;
    const make = () => createAct(fx.mod, { x: pad - b.x0, y: pad - b.y0, ...detail.opts, flip: detail.flip });
    if (m.loop) n = Math.max(1, Math.round(m.duration * fps));
    else {
      const probe = make();
      n = 1;
      while (!probe.done() && n < 1200) {
        probe.update(1 / fps);
        n++;
      }
    }
    inst = make();
    drawFrame = (frame) => inst.draw(frame, { body: detail.actor, target: true });
  } else {
    [w, h] = m.size;
    n = m.static ? 1 : Math.max(1, Math.round(m.duration * fps) + (m.loop ? 0 : 1));
    inst = createFx(fx.mod, { x: m.origin[0], y: m.origin[1], ...detail.opts, flip: detail.flip });
    drawFrame = (frame) => inst.draw(frame);
  }
  const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt((n * h) / w)))), rows = Math.ceil(n / cols);
  const cv = el("canvas", { width: cols * w, height: rows * h }), ctx = cv.getContext("2d");
  const frame = createFrame(w, h), img = ctx.createImageData(w, h);
  for (let i = 0; i < n; i++) {
    if (i) inst.update(1 / fps);
    drawFrame(clearFrame(frame));
    composite(frame, img.data, null);
    ctx.putImageData(img, (i % cols) * w, Math.floor(i / cols) * h);
  }
  const k = Math.max(1, Math.min(4, Math.floor(1100 / (cols * w))));
  const pic = el("img", { src: cv.toDataURL("image/png"), alt: `${m.name} sprite sheet`, width: cols * w * k, height: rows * h * k });
  const cmd = acted ? `node tools/act.mjs ${fx.id} --sheet` : `node tools/render.mjs ${fx.id} --sheet`;
  const note = m.static ? `${w} × ${h} px static sprite.` : `${n} frames of ${w} × ${h} px, ${cols} across, ${fps} fps, ${m.loop ? "loops" : "plays once"}.`;
  $("#d-sheet").replaceChildren(pic, el("p", { textContent: `${note} Save the image, or run: ${cmd}` }));
}
function wireDetail() {
  const d = $("#detail");
  $("#d-close").addEventListener("click", () => d.close());
  d.addEventListener("close", () => {
    againstPlayer?.dispose();
    againstPlayer = null;
    detail?.dispose();
    detail = null;
  });
  d.addEventListener("click", (e) => e.target === d && d.close());
  $("#d-play").addEventListener("click", (e) => {
    const on = !detail.playing;
    // both halves of a comparison run or pause together, leaving any scrubbed frame behind
    for (const p of panes()) {
      p.release();
      p.playing = on;
      p.restart();
    }
    e.target.setAttribute("aria-pressed", String(on));
    e.target.textContent = on ? "pause" : "play";
  });
  $("#d-again").addEventListener("click", () => panes().forEach((p) => p.restart()));
  $("#d-flip").addEventListener("click", (e) => {
    detail.flip = !detail.flip;
    e.target.setAttribute("aria-pressed", String(detail.flip));
    for (const p of panes()) {
      p.flip = detail.flip;
      p.restart();
    }
    code(detail.fx);
  });
  $("#d-actor").addEventListener("click", (e) => {
    detail.actor = !detail.actor;
    e.target.setAttribute("aria-pressed", String(detail.actor));
    for (const p of panes()) {
      p.actor = detail.actor;
      // with an act, the character is the performance: off shows the effect alone, as a sprite sheet has it
      if (p.fx.mod.act) p.layout(p.aspect, p.pad);
      p.dirty = true;
    }
  });
  $("#d-seed").addEventListener("click", () => {
    const seed = 1 + Math.floor(Math.random() * 9999);
    for (const p of panes()) {
      p.opts.seed = seed;
      p.restart();
    }
  });
  $("#d-pal").addEventListener("change", (e) => {
    const v = e.target.value;
    for (const p of panes()) {
      if (v) p.opts.palette = PAL[v];
      else delete p.opts.palette;
      p.restart();
    }
    code(detail.fx);
  });
  $("#d-make").addEventListener("click", sheet);
  $("#d-copy").addEventListener("click", async (e) => {
    const text = $("#d-code").textContent;
    try {
      await navigator.clipboard.writeText(text);
      e.target.textContent = "copied";
    } catch {
      getSelection().selectAllChildren($("#d-code"));
      e.target.textContent = "selected";
    }
    setTimeout(() => (e.target.textContent = "copy"), 1400);
  });
}

// ---- the clock
let last = performance.now();
function frameLoop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // both halves of a comparison are stepped from this one clock, so they can never drift apart by a frame
  if (detail) for (const p of panes()) p.tick(dt);
  else for (const t of tiles) if (t.visible && t.player && !t.fig.hidden && (!reduced || t.hover)) t.player.tick(dt);
  requestAnimationFrame(frameLoop);
}

build();
chips();
wireDetail();
// the query is taken on every keystroke, but the tiles are only re-filtered once typing pauses: a filter pass touches
// all 275, and doing that on each key of a fast burst stutters the animations behind it
let typed = 0;
const toggle = () => filter();
$("#q").addEventListener("input", (e) => {
  state.q = e.target.value;
  clearTimeout(typed);
  typed = setTimeout(toggle, 90);
});
setCat(location.hash.slice(1) || "all", true);
addEventListener("hashchange", () => setCat(location.hash.slice(1) || "all", true));
requestAnimationFrame(frameLoop);
