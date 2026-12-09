// Resizable areas and the collapsible sidebar. The sizes live in CSS variables on <html>
// (--sb-w-user, --ex-fr, --st-fr, --rv-basis) and the collapsed state in <html data-sidebar="collapsed">.
// index.html applies the stored values before the first paint; this module handles the dividers.
export const LAYOUT_KEY = "robotics-a2-layout-v1";

const DEFAULTS = { sidebarW: 260, exFrac: 1 / 2.35, robotFrac: 0.52, collapsed: false };
const LIMITS = {
  sidebarMin: 180, sidebarMax: 420,
  explainMin: 320, stageMin: 380,
  robotMin: 180, boardMin: 120,
};

const root = document.documentElement;
let state = load();

function valid(s) {
  const out = Object.assign({}, DEFAULTS);
  if (!s || typeof s !== "object") return out;
  if (typeof s.sidebarW === "number" && s.sidebarW >= LIMITS.sidebarMin && s.sidebarW <= LIMITS.sidebarMax) out.sidebarW = s.sidebarW;
  if (typeof s.exFrac === "number" && s.exFrac > 0.1 && s.exFrac < 0.9) out.exFrac = s.exFrac;
  if (typeof s.robotFrac === "number" && s.robotFrac > 0.1 && s.robotFrac < 0.95) out.robotFrac = s.robotFrac;
  out.collapsed = s.collapsed === true;
  return out;
}

function load() {
  try {
    return valid(JSON.parse(localStorage.getItem(LAYOUT_KEY) || "null"));
  } catch (_) {
    return valid(null);
  }
}

function save() {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(state));
  } catch (_) {
    /* private mode: only for this visit */
  }
}

const round = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

function apply() {
  root.style.setProperty("--sb-w-user", Math.round(state.sidebarW) + "px");
  root.style.setProperty("--ex-fr", round(state.exFrac) + "fr");
  root.style.setProperty("--st-fr", round(1 - state.exFrac) + "fr");
  root.style.setProperty("--rv-basis", round(state.robotFrac * 100, 2) + "%");
  if (state.collapsed) root.setAttribute("data-sidebar", "collapsed");
  else root.removeAttribute("data-sidebar");
  const btn = document.getElementById("collapse-btn");
  if (btn) {
    const label = state.collapsed ? "Seitenleiste ausklappen" : "Seitenleiste einklappen";
    btn.textContent = state.collapsed ? "»" : "«";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.setAttribute("aria-expanded", String(!state.collapsed));
  }
}

export function getLayout() {
  return Object.assign({}, state);
}

export function setCollapsed(on) {
  state.collapsed = !!on;
  apply();
  save();
}

export function resetLayout() {
  state = valid(null);
  apply();
  save();
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// --- the three dividers --------------------------------------------------------
// each: measure(event) -> new value in state, nudge(dir) for the arrow keys, reset() on double-click

function sidebarWidthFor(x) {
  const sb = document.getElementById("sidebar").getBoundingClientRect();
  const max = Math.min(LIMITS.sidebarMax, window.innerWidth - LIMITS.explainMin - LIMITS.stageMin);
  return clamp(x - sb.left, LIMITS.sidebarMin, Math.max(LIMITS.sidebarMin, max));
}

function explainFracFor(x) {
  const ex = document.getElementById("explain").getBoundingClientRect();
  const st = document.getElementById("stage").getBoundingClientRect();
  const total = st.right - ex.left;
  if (total <= LIMITS.explainMin + LIMITS.stageMin) return state.exFrac;
  return clamp(x - ex.left, LIMITS.explainMin, total - LIMITS.stageMin) / total;
}

function robotFracFor(y) {
  const st = document.getElementById("stage").getBoundingClientRect();
  if (st.height <= LIMITS.robotMin + LIMITS.boardMin) return state.robotFrac;
  return clamp(y - st.top, LIMITS.robotMin, st.height - LIMITS.boardMin) / st.height;
}

const SPLITS = {
  "split-sb": {
    axis: "col",
    move: (e) => (state.sidebarW = sidebarWidthFor(e.clientX)),
    nudge: (d) => {
      const sb = document.getElementById("sidebar").getBoundingClientRect();
      state.sidebarW = sidebarWidthFor(sb.right + d * 16);
    },
    reset: () => (state.sidebarW = DEFAULTS.sidebarW),
  },
  "split-ex": {
    axis: "col",
    move: (e) => (state.exFrac = explainFracFor(e.clientX)),
    nudge: (d) => {
      const ex = document.getElementById("explain").getBoundingClientRect();
      state.exFrac = explainFracFor(ex.right + d * 16);
    },
    reset: () => (state.exFrac = DEFAULTS.exFrac),
  },
  "split-rv": {
    axis: "row",
    move: (e) => (state.robotFrac = robotFracFor(e.clientY)),
    nudge: (d) => {
      const rv = document.getElementById("robot-host").getBoundingClientRect();
      state.robotFrac = robotFracFor(rv.bottom + d * 16);
    },
    reset: () => (state.robotFrac = DEFAULTS.robotFrac),
  },
};

function wireSplit(el, spec) {
  let dragging = false;
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove("dragging");
    document.body.classList.remove("resizing", "resizing-" + spec.axis);
    try {
      el.releasePointerCapture(e.pointerId);
    } catch (_) {
      /* already released */
    }
    save();
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    dragging = true;
    el.setPointerCapture(e.pointerId);
    el.classList.add("dragging");
    document.body.classList.add("resizing", "resizing-" + spec.axis);
    e.preventDefault();
  });
  el.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    spec.move(e);
    apply();
  });
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("lostpointercapture", end);
  el.addEventListener("dblclick", () => {
    spec.reset();
    apply();
    save();
  });
  el.addEventListener("keydown", (e) => {
    const back = spec.axis === "col" ? "ArrowLeft" : "ArrowUp";
    const fwd = spec.axis === "col" ? "ArrowRight" : "ArrowDown";
    if (e.key !== back && e.key !== fwd && e.key !== "Home") return;
    e.preventDefault(); // keeps the arrow keys from changing the step
    if (e.key === "Home") spec.reset();
    else spec.nudge(e.key === fwd ? 1 : -1);
    apply();
    save();
  });
}

// call once at start
export function initLayout() {
  apply();
  for (const [id, spec] of Object.entries(SPLITS)) {
    const el = document.getElementById(id);
    if (el) wireSplit(el, spec);
  }
  const btn = document.getElementById("collapse-btn");
  if (btn) btn.addEventListener("click", () => setCollapsed(!state.collapsed));
}
