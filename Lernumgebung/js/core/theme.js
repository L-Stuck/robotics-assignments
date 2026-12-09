// Light / dark theme: preference in localStorage, <html data-theme>, "themechange" event, and an adapter
// that maps inline colours of chapters (style="color:#…", KaTeX \color{…}) to the dark theme and back.
// The first paint already has the right theme: a small inline script in index.html sets data-theme.
import { themed, currentTheme } from "./colors.js";

export const THEME_KEY = "robotics-a2-theme-v1"; // "light" | "dark" | "system"
const PREFS = ["light", "dark", "system"];

// Design (look) and animations: one JSON entry { style, motion }. The same key and defaults are used by
// the small script in index.html that runs before the first paint.
export const DESIGN_KEY = "robotics-a2-design-v1";
export const DEFAULT_STYLE = "skript";
export const STYLES = [
  { id: "skript", name: "Skript", text: "Vorlesungsskript auf Papier, Buchschrift, rote Randlinie" },
  { id: "blaupause", name: "Blaupause", text: "Technische Zeichnung mit Raster und Normschrift" },
  { id: "tafel", name: "Tafel", text: "Kreide auf der Tafel, hell als Whiteboard" },
  { id: "labor", name: "Labor", text: "Oszilloskop bei Nacht, Millimeterpapier am Tag" },
  { id: "klassisch", name: "Klassisch", text: "Das bisherige, schlichte Aussehen" },
];
const MOTIONS = ["auto", "on", "off"]; // auto: follows the system setting "reduce motion"

const media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

export function getPreference() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return PREFS.includes(v) ? v : "system";
  } catch (_) {
    return "system";
  }
}

function resolve(pref) {
  if (pref === "dark" || pref === "light") return pref;
  return media && media.matches ? "dark" : "light";
}

const prefListeners = new Set();

// Switches the theme without reloading. pref: "light" | "dark" | "system".
// origin: the click event, the new look then spreads from that point (only with animations on).
export function setPreference(pref, origin) {
  if (!PREFS.includes(pref)) pref = "system";
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch (_) {
    /* private mode: only for this visit */
  }
  reveal(origin, () => {
    document.documentElement.dataset.themePref = pref;
    apply(resolve(pref));
    prefListeners.forEach((fn) => fn(pref));
  });
}

function apply(theme, force) {
  const root = document.documentElement;
  if (!force && root.dataset.theme === theme && adapterTheme === theme) return;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  adaptAll(theme);
  window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
}

// ---------------------------------------------------------------------------
// design and animations
// ---------------------------------------------------------------------------
const reduceMedia = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const designListeners = new Set();

export function getDesign() {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(DESIGN_KEY) || "null");
  } catch (_) {
    d = null;
  }
  const style = d && STYLES.some((s) => s.id === d.style) ? d.style : DEFAULT_STYLE;
  const motion = d && MOTIONS.includes(d.motion) ? d.motion : "auto";
  return { style, motion };
}

function saveDesign(d) {
  try {
    localStorage.setItem(DESIGN_KEY, JSON.stringify(d));
  } catch (_) {
    /* private mode: only for this visit */
  }
}

// true if animations are shown right now
export function motionOn() {
  return document.documentElement.dataset.motion !== "off";
}

function applyMotion(motion) {
  const off = motion === "off" || (motion === "auto" && reduceMedia && reduceMedia.matches);
  document.documentElement.dataset.motion = off ? "off" : "on";
}

// Chooses the design ("skript", "blaupause", "tafel", "labor", "klassisch") without reloading.
// Plots, canvases and the 3D view repaint through the same "themechange" event as for light / dark.
export function setStyle(id, origin) {
  if (!STYLES.some((s) => s.id === id)) id = DEFAULT_STYLE;
  const d = getDesign();
  if (d.style === id && document.documentElement.dataset.style === id) return;
  d.style = id;
  saveDesign(d);
  reveal(origin, () => {
    document.documentElement.dataset.style = id;
    apply(currentTheme(), true);
    designListeners.forEach((fn) => fn(getDesign()));
  });
}

// motion: "auto" | "on" | "off"
export function setMotion(motion) {
  if (!MOTIONS.includes(motion)) motion = "auto";
  const d = getDesign();
  d.motion = motion;
  saveDesign(d);
  applyMotion(motion);
  designListeners.forEach((fn) => fn(getDesign()));
}

// Runs change() so that the new look grows as a circle from the click (View Transitions API).
// Without the API or with animations off the change is immediate.
let revealing = false;
function reveal(origin, change) {
  const root = document.documentElement;
  if (revealing || !origin || !motionOn() || typeof document.startViewTransition !== "function") {
    change();
    return;
  }
  const x = typeof origin.clientX === "number" && (origin.clientX || origin.clientY) ? origin.clientX : window.innerWidth / 2;
  const y = typeof origin.clientY === "number" && (origin.clientX || origin.clientY) ? origin.clientY : 0;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty("--vt-x", x + "px");
  root.style.setProperty("--vt-y", y + "px");
  root.style.setProperty("--vt-r", Math.ceil(r) + "px");
  root.classList.add("look-change");
  revealing = true;
  const done = () => {
    revealing = false;
    root.classList.remove("look-change");
  };
  try {
    const t = document.startViewTransition(change);
    t.finished.then(done, done);
  } catch (_) {
    done();
    change();
  }
}

// call once at start: applies the stored preference and follows the system setting
export function initTheme() {
  const pref = getPreference();
  const design = getDesign();
  document.documentElement.dataset.style = design.style;
  applyMotion(design.motion);
  if (reduceMedia) {
    const onReduce = () => applyMotion(getDesign().motion);
    if (reduceMedia.addEventListener) reduceMedia.addEventListener("change", onReduce);
    else if (reduceMedia.addListener) reduceMedia.addListener(onReduce);
  }
  document.documentElement.dataset.themePref = pref;
  apply(resolve(pref));
  if (media) {
    const onSystem = () => {
      if (getPreference() === "system") apply(resolve("system"));
    };
    if (media.addEventListener) media.addEventListener("change", onSystem);
    else if (media.addListener) media.addListener(onSystem);
  }
}

// ---------------------------------------------------------------------------
// inline colour adapter
// ---------------------------------------------------------------------------
// Chapters set colours inline (style: { background: "#fff3c4" }, colColors, KaTeX \color{#c0392b}).
// In the dark theme every such value is mapped with themed(); the original is kept and restored in the
// light theme. A value the chapter changes later is picked up as the new original.

const PROPS = [
  ["color", "fg"],
  ["background-color", "bg"],
  ["border-top-color", "border"],
  ["border-right-color", "border"],
  ["border-bottom-color", "border"],
  ["border-left-color", "border"],
  ["outline-color", "border"],
  ["box-shadow", "fg"],
  ["--c", "fg"],
  ["--col", "fg"],
  ["--accent", "fg"],
];
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/g;
const records = new WeakMap(); // element -> { prop: { orig, applied } }
let adapterTheme = null;
let observer = null;

function mapValue(value, kind) {
  return value.replace(COLOR_RE, (c) => themed(c, kind, "dark"));
}

function skip(el) {
  return el.classList && (el.classList.contains("rv-label") || el.tagName === "CANVAS");
}

function adaptElement(el, theme) {
  if (skip(el)) return;
  const st = el.style;
  if (!st || !st.length) {
    if (!records.has(el)) return;
  }
  let rec = records.get(el);
  for (const [prop, kind] of PROPS) {
    const cur = st.getPropertyValue(prop);
    const r = rec && rec[prop];
    // values are compared as the browser reads them back (normalised), so writing them never loops
    if (r && (cur === r.orig || cur === r.dark)) {
      const target = theme === "dark" ? r.dark : r.orig;
      if (cur !== target) st.setProperty(prop, target, st.getPropertyPriority(prop));
      continue;
    }
    if (r) delete rec[prop];
    if (!cur || theme === "light") continue; // light theme: nothing to remember
    // new or changed by the chapter: this is the original
    const mapped = mapValue(cur, kind);
    if (mapped === cur) continue;
    st.setProperty(prop, mapped, st.getPropertyPriority(prop));
    const dark = st.getPropertyValue(prop);
    if (dark === cur) continue;
    if (!rec) {
      rec = {};
      records.set(el, rec);
    }
    rec[prop] = { orig: cur, dark };
  }
}

function adaptTree(root, theme) {
  if (root.nodeType !== 1) return;
  adaptElement(root, theme);
  const list = root.querySelectorAll("[style]");
  for (let i = 0; i < list.length; i++) adaptElement(list[i], theme);
}

function adaptAll(theme) {
  adapterTheme = theme;
  adaptTree(document.body, theme);
  if (theme === "dark") startObserver();
  else stopObserver();
}

function startObserver() {
  if (observer) return;
  observer = new MutationObserver((recs) => {
    const theme = adapterTheme;
    for (const r of recs) {
      if (r.type === "attributes") adaptElement(r.target, theme);
      else r.addedNodes.forEach((n) => adaptTree(n, theme));
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
}

function stopObserver() {
  if (!observer) return;
  observer.disconnect();
  observer = null;
}

// ---------------------------------------------------------------------------
// switch widget (three small buttons: hell / dunkel / wie System)
// ---------------------------------------------------------------------------

const ICONS = {
  light: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6"/><path d="M10 1.8v2.4M10 15.8v2.4M1.8 10h2.4M15.8 10h2.4M4.2 4.2l1.7 1.7M14.1 14.1l1.7 1.7M4.2 15.8l1.7-1.7M14.1 5.9l1.7-1.7"/></svg>',
  dark: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.8 12.6A6.6 6.6 0 0 1 7.4 4.2a6.6 6.6 0 1 0 8.4 8.4z"/></svg>',
  system: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="10" rx="1.5"/><path d="M7 17h6M10 13.5V17"/></svg>',
};
const LABELS = { light: "Hell", dark: "Dunkel", system: "Wie System" };

export function themeSwitch() {
  const el = document.createElement("div");
  el.className = "theme-switch";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Farbschema");
  const btns = PREFS.map((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "theme-btn";
    b.dataset.pref = p;
    b.title = "Farbschema: " + LABELS[p];
    b.setAttribute("aria-label", "Farbschema " + LABELS[p]);
    b.innerHTML = ICONS[p];
    b.addEventListener("click", (e) => setPreference(p, e));
    el.appendChild(b);
    return b;
  });
  const mark = (pref) => btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pref === pref)));
  mark(getPreference());
  prefListeners.add(mark);
  return el;
}

// ---------------------------------------------------------------------------
// design menu (button "Design" with a small panel: five designs, animations on / off)
// ---------------------------------------------------------------------------

const PALETTE_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5a7.5 7.5 0 1 0 0 15c1.1 0 1.7-.8 1.7-1.6 0-.9-.7-1.3-.7-2.1 0-.8.7-1.4 1.6-1.4h1.6a3.3 3.3 0 0 0 3.3-3.3C17.5 5.5 14.1 2.5 10 2.5z"/><circle cx="6.4" cy="9.6" r="1"/><circle cx="8.6" cy="6.2" r="1"/><circle cx="12.4" cy="6.2" r="1"/></svg>';

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined) node.append(c);
  return node;
}

// small picture of a design; its colours come from css/themes.css through data-preview
function designPreview(id) {
  return el("span", { class: "design-prev", "data-preview": id, "aria-hidden": "true" },
    el("span", { class: "dp-side" }, el("i"), el("i"), el("i")),
    el("span", { class: "dp-page" }, el("b", {}, "Aa"), el("i"), el("i"), el("u")),
    el("span", { class: "dp-stage" }, el("i")));
}

export function designMenu() {
  const wrap = el("div", { class: "design-menu" });
  const btn = el("button", { type: "button", class: "design-btn", "aria-haspopup": "dialog", "aria-expanded": "false", title: "Design und Animationen wählen", html: PALETTE_ICON + "<span>Design</span>" });
  const pop = el("div", { class: "design-pop", role: "dialog", "aria-label": "Design wählen", hidden: "" });

  const cards = STYLES.map((s) => {
    const card = el("button", { type: "button", class: "design-card", role: "radio", "data-style-id": s.id, title: s.text },
      designPreview(s.id),
      el("span", { class: "design-name" }, s.name),
      el("span", { class: "design-text" }, s.text));
    card.addEventListener("click", (e) => setStyle(s.id, e));
    return card;
  });
  const motionInput = el("input", { type: "checkbox" });
  motionInput.addEventListener("change", () => setMotion(motionInput.checked ? "on" : "off"));
  const motionRow = el("label", { class: "ui-toggle design-motion" }, motionInput, el("span", { class: "ui-toggle-track" }), el("span", {}, "Animationen"));

  pop.append(
    el("div", { class: "design-head" }, "Design"),
    el("div", { class: "design-grid", role: "radiogroup", "aria-label": "Design" }, ...cards),
    el("div", { class: "design-foot" }, motionRow, el("span", { class: "design-hint" }, "Hell und Dunkel: Schalter daneben")));

  const mark = () => {
    const d = getDesign();
    cards.forEach((c) => c.setAttribute("aria-checked", String(c.dataset.styleId === d.style)));
    motionInput.checked = motionOn();
  };
  designListeners.add(mark);
  mark();

  const place = () => {
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
    pop.style.left = left + "px";
    pop.style.top = Math.round(r.bottom + 8) + "px";
    pop.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 20) + "px";
  };
  const close = (focus) => {
    if (pop.hidden) return;
    pop.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onOutside, true);
    document.removeEventListener("keydown", onKeys, true);
    window.removeEventListener("resize", place);
    if (focus) btn.focus();
  };
  const open = () => {
    pop.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    mark();
    place();
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("keydown", onKeys, true);
    window.addEventListener("resize", place);
  };
  function onOutside(e) {
    if (!wrap.contains(e.target)) close(false);
  }
  function onKeys(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close(true);
    } else if (/^Arrow/.test(e.key) && pop.contains(document.activeElement)) {
      // arrow keys move between the designs instead of changing the step
      e.stopPropagation();
      const i = cards.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      cards[(i + step + cards.length) % cards.length].focus();
    }
  }
  btn.addEventListener("click", () => (pop.hidden ? open() : close(false)));
  wrap.append(btn, pop);
  return wrap;
}

export { currentTheme };
