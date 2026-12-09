// Frame of the learning environment: sidebar, routing (#/k3/2), step navigation, progress.
import * as kin from "./core/kinematics.js";
import * as ui from "./core/ui.js";
import * as plot from "./core/plot.js";
import * as data from "./core/data.js";
import * as code from "./core/codeview.js";
import * as vision from "./core/vision.js";
import { RobotView } from "./core/robot3d.js";
import { initTheme, themeSwitch, designMenu, motionOn } from "./core/theme.js";
import { initLayout } from "./core/layout.js";
import * as backup from "./core/backup.js";
import { chapters as CHAPTER_LIST, demo as DEMO } from "./chapters/index.js";

const STORE_KEY = "robotics-a2-lernumgebung-v1";

const $ = (id) => document.getElementById(id);
let robot = null;
let chapters = [];          // [{ meta, id, nr, title, kurz, aufgabe, steps, error }]
let demoChapter = null;
let current = null;         // { chapter, index, cleanup, leave: [], token }
let mountToken = 0;

// ---------------------------------------------------------------------------
// progress in localStorage: { done: { k3: { stepId: true } }, last: "#/k3/2" }
// ---------------------------------------------------------------------------
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return { done: s.done || {}, last: s.last || "" };
  } catch (_) {
    return { done: {}, last: "" };
  }
}
let store = loadStore();
function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch (_) {
    /* private mode: progress is not kept */
  }
}
const stepKey = (step, i) => (step && step.id) || String(i);
function isDone(ch, i) {
  return !!(store.done[ch.id] && store.done[ch.id][stepKey(ch.steps[i], i)]);
}
function doneCount(ch) {
  return ch.steps.reduce((n, _, i) => n + (isDone(ch, i) ? 1 : 0), 0);
}
function markDone(ch, i) {
  if (isDone(ch, i)) return;
  store.done[ch.id] = store.done[ch.id] || {};
  store.done[ch.id][stepKey(ch.steps[i], i)] = true;
  saveStore();
  renderSidebar(true);
  renderStepTabs(i);
  $("next-btn").classList.add("pulse");
}

// ---------------------------------------------------------------------------
// small feedback: message at the bottom, the arm in the logo waves
// ---------------------------------------------------------------------------
function toast(text) {
  let host = $("toast-host");
  if (!host) {
    host = ui.h("div", { id: "toast-host", class: "toast-host", role: "status", "aria-live": "polite" });
    document.body.appendChild(host);
  }
  const t = ui.h("div", { class: "toast" }, ui.h("span", { class: "toast-mark" }, "✓"), ui.h("span", {}, text));
  host.appendChild(t);
  setTimeout(() => t.classList.add("out"), 2800);
  setTimeout(() => t.remove(), 3300);
}

function flash(el, cls, ms) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth; // start the animation again
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

// public helpers for chapters (ctx.app)
const appApi = {
  get chapters() {
    return chapters.map((c) => ({ id: c.id, nr: c.nr, label: (c.meta && c.meta.label) || String(c.nr), gruppe: (c.meta && c.meta.gruppe) || "", title: c.title, kurz: c.kurz, aufgabe: c.aufgabe, steps: c.steps.length, done: doneCount(c), error: !!c.error }));
  },
  progress() {
    const list = appApi.chapters;
    const total = list.reduce((n, c) => n + c.steps, 0);
    const done = list.reduce((n, c) => n + c.done, 0);
    return { total, done, chapters: list };
  },
  go(chapterId, step = 0) {
    location.hash = `#/${chapterId}/${step}`;
  },
  resetProgress() {
    store = { done: {}, last: "" };
    saveStore();
    renderSidebar();
    renderStepTabs();
  },
  // true if the browser keeps the progress (localStorage writable)
  storageWorks: () => backup.storageWorks(),
  // downloads one JSON file with ticks, trainer state, layout and theme -> { ok, message }
  exportProgress: () => backup.downloadBackup(),
  // file picker, check, confirmation, then the page reloads -> Promise<{ ok, message }>
  importProgress: () => backup.importBackup(),
};

// ---------------------------------------------------------------------------
// sidebar footer: progress is saved, backup to / from a file
// ---------------------------------------------------------------------------
function renderSaveBox() {
  const foot = $("sidebar-foot");
  if (!foot) return;
  const works = backup.storageWorks();
  const msg = ui.h("div", { class: "save-msg", role: "status", "aria-live": "polite" });
  const show = (res) => {
    if (!res || !res.message) return;
    msg.textContent = res.message;
    msg.classList.toggle("err", !res.ok);
  };
  foot.textContent = "";
  foot.appendChild(
    ui.h("div", { class: "save-box" },
      ui.h("div", { class: "save-state" + (works ? "" : " off") },
        works ? "Dein Fortschritt wird automatisch in diesem Browser gespeichert." : "Dieser Browser speichert gerade nichts (z. B. privates Fenster). Sichere deinen Fortschritt als Datei."),
      ui.h("div", { class: "save-actions" },
        ui.button("Fortschritt sichern", () => show(appApi.exportProgress()), { variant: "small", title: "Lädt eine Datei mit allen Haken, dem Trainer und deinen Einstellungen herunter" }),
        ui.button("Fortschritt laden", async () => show(await appApi.importProgress()), { variant: "small", title: "Liest eine gesicherte Datei ein (fragt vorher nach)" })),
      msg)
  );
  show({ ok: true, message: backup.takeFlashMessage() });
}

// ---------------------------------------------------------------------------
// start
// ---------------------------------------------------------------------------
export async function start() {
  window.__appStarted = true;
  initTheme();
  initLayout();
  $("topbar-tools").append(designMenu(), themeSwitch());
  renderSaveBox();
  robot = new RobotView($("robot-host"));
  window.robotView = robot; // handy in the browser console

  const results = await Promise.allSettled(CHAPTER_LIST.map((m) => import("./chapters/" + m.file)));
  chapters = CHAPTER_LIST.map((meta, i) => makeChapter(meta, results[i]));

  $("boot-message").classList.add("hidden");
  renderSidebar();

  $("prev-btn").addEventListener("click", () => move(-1));
  $("next-btn").addEventListener("click", () => move(+1));
  $("menu-btn").addEventListener("click", () => $("app").classList.toggle("menu-open"));
  $("chapter-list").addEventListener("click", () => $("app").classList.remove("menu-open"));
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", route);

  // board empty -> the 3D view takes the whole stage
  const board = $("board");
  const updateBoard = () => $("stage").classList.toggle("board-empty", board.childElementCount === 0);
  new MutationObserver(updateBoard).observe(board, { childList: true });
  updateBoard();

  if (!location.hash || location.hash === "#" || location.hash === "#/") {
    location.replace(store.last && parseHash(store.last) ? store.last : "#/k0/0");
  }
  route();
}

function makeChapter(meta, result) {
  const base = { meta, id: meta.id, nr: meta.nr, title: meta.title, kurz: meta.kurz, aufgabe: meta.aufgabe, file: meta.file, steps: [], error: null };
  if (result.status === "rejected") {
    console.error("Kapitel " + meta.file + " konnte nicht geladen werden:", result.reason);
    return Object.assign(base, { error: result.reason, steps: [errorStep(meta, result.reason)] });
  }
  const mod = result.value.default;
  if (!mod || !Array.isArray(mod.steps) || !mod.steps.length) {
    const err = new Error("Die Datei exportiert kein Kapitel mit steps (export default { id, title, steps: [...] }).");
    return Object.assign(base, { error: err, steps: [errorStep(meta, err)] });
  }
  if (mod.id && mod.id !== meta.id) console.warn(`Kapitel ${meta.file}: id "${mod.id}" passt nicht zu "${meta.id}" in chapters/index.js`);
  return Object.assign(base, {
    title: mod.title || meta.title,
    kurz: mod.kurz || meta.kurz,
    aufgabe: mod.aufgabe || meta.aufgabe,
    steps: mod.steps,
  });
}

function errorStep(meta, err) {
  return {
    id: "fehler",
    title: "Kapitel konnte nicht geladen werden",
    mount(ctx) {
      ctx.text.appendChild(
        ui.h("div", { class: "chapter-error" },
          ui.h("strong", {}, "Fehler in js/chapters/" + meta.file),
          ui.h("pre", {}, String((err && (err.stack || err.message)) || err)))
      );
    },
  };
}

// ---------------------------------------------------------------------------
// routing
// ---------------------------------------------------------------------------
function parseHash(hash) {
  const m = /^#\/(k\d+|demo)(?:\/(\d+))?\/?$/.exec(hash || "");
  if (!m) return null;
  return { id: m[1], step: m[2] ? Number(m[2]) : 0 };
}

async function route() {
  const r = parseHash(location.hash);
  if (!r) {
    location.replace("#/k0/0");
    return;
  }
  let ch;
  if (r.id === "demo") {
    if (!demoChapter) {
      const res = await Promise.allSettled([import("./chapters/" + DEMO.file)]);
      demoChapter = makeChapter(DEMO, res[0]);
    }
    ch = demoChapter;
  } else ch = chapters.find((c) => c.id === r.id);
  if (!ch) {
    location.replace("#/k0/0");
    return;
  }
  const index = Math.min(Math.max(0, r.step), ch.steps.length - 1);
  if (index !== r.step) {
    location.replace(`#/${ch.id}/${index}`);
    return;
  }
  if (ch !== demoChapter) {
    store.last = `#/${ch.id}/${index}`;
    saveStore();
  }
  showStep(ch, index);
}

function move(dir) {
  if (!current) return;
  const { chapter: ch, index } = current;
  const target = index + dir;
  if (target >= 0 && target < ch.steps.length) {
    location.hash = `#/${ch.id}/${target}`;
    return;
  }
  if (ch === demoChapter) return;
  const ci = chapters.indexOf(ch) + dir;
  if (ci < 0 || ci >= chapters.length) return;
  const next = chapters[ci];
  location.hash = `#/${next.id}/${dir > 0 ? 0 : next.steps.length - 1}`;
}

function onKey(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (e.key === "ArrowRight") {
    e.preventDefault();
    move(+1);
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    move(-1);
  }
}

// ---------------------------------------------------------------------------
// stage: a step may cover the 3D arm with its own content (ctx.stage.custom())
// ---------------------------------------------------------------------------
function resetStage() {
  const box = $("stage-custom");
  box.textContent = "";
  box.hidden = true;
  box.removeAttribute("style");
}
const stageApi = {
  // Hides the 3D arm for this step and returns an empty element that fills its place.
  // opts: { padding: "10px 12px", scroll: false, background: "var(--panel)" }
  custom(opts = {}) {
    const box = $("stage-custom");
    box.textContent = "";
    box.hidden = false;
    box.style.padding = opts.padding === undefined ? "10px 12px" : opts.padding;
    box.style.overflow = opts.scroll ? "auto" : "hidden";
    if (opts.background) box.style.background = opts.background;
    return box;
  },
  // Shows the 3D arm again (only needed when one step switches between both).
  restore() {
    resetStage();
  },
  get isCustom() {
    return !$("stage-custom").hidden;
  },
};

// ---------------------------------------------------------------------------
// mounting a step
// ---------------------------------------------------------------------------
function leaveCurrent() {
  if (!current) return;
  const fns = [current.cleanup, ...current.leave].filter((f) => typeof f === "function");
  for (const f of fns) {
    try {
      f();
    } catch (err) {
      console.error("Fehler beim Aufräumen:", err);
    }
  }
  current = null;
}

function showStep(ch, index) {
  leaveCurrent();
  const token = ++mountToken;
  const step = ch.steps[index];
  const text = $("step-text");
  const board = $("board");
  text.textContent = "";
  board.textContent = "";
  robot.reset();
  resetStage();
  playEnter(ch, index);

  const chapterChanged = lastChapter !== ch;
  lastChapter = ch;
  current = { chapter: ch, index, cleanup: null, leave: [], token };
  const entry = current;

  const gruppe = ch.meta && ch.meta.gruppe ? `${ch.meta.gruppe} · ` : "";
  $("crumb").textContent = ch.nr === null ? ch.title : gruppe + `Kapitel ${ch.meta.label || ch.nr} · ${ch.title}` + (ch.aufgabe && ch.aufgabe !== "–" ? ` · Aufgabe ${ch.aufgabe}` : "");
  $("step-title").textContent = step.title || "";
  document.title = (step.title ? step.title + " – " : "") + "Robotics";
  $("step-count").textContent = `Schritt ${index + 1} von ${ch.steps.length}`;
  $("next-btn").classList.toggle("pulse", isDone(ch, index));
  updateNavButtons();
  renderStepTabs();
  renderSidebar();
  if (chapterChanged) showActiveChapter(ch);
  $("explain").scrollTop = 0;
  board.scrollTop = 0;

  const ctx = {
    text,
    board,
    robot,
    ui,
    kin,
    plot,
    data,
    code,
    vision,
    stage: stageApi,
    chapter: { id: ch.id, title: ch.title, nr: ch.nr, steps: ch.steps.length, gruppe: (ch.meta && ch.meta.gruppe) || "" },
    step: { id: stepKey(step, index), index, title: step.title },
    done: () => {
      if (current === entry) markDone(ch, index);
    },
    isDone: () => isDone(ch, index),
    onLeave: (fn) => entry.leave.push(fn),
    // true as long as this step is shown (useful after awaiting data)
    get active() {
      return current === entry;
    },
    next: () => move(+1),
    goStep: (i) => (location.hash = `#/${ch.id}/${i}`),
    app: appApi,
  };

  let result;
  try {
    result = step.mount(ctx);
  } catch (err) {
    showMountError(text, ch, err);
    return;
  }
  if (result && typeof result.then === "function") {
    result.then(
      (cleanup) => {
        if (current === entry) entry.cleanup = cleanup;
        else if (typeof cleanup === "function") cleanup();
      },
      (err) => {
        if (current === entry) showMountError(text, ch, err);
        else console.error(err);
      }
    );
  } else entry.cleanup = result;
}

// Short entrance of the new step (css/motion.css). Going back it comes from the other side.
let lastOrder = null;
let lastChapter = null;
let enterTimer = 0;
function playEnter(ch, index) {
  const app = $("app");
  const order = (ch === demoChapter ? chapters.length : chapters.indexOf(ch)) * 1000 + index;
  const back = lastOrder !== null && order < lastOrder;
  const first = lastOrder === null;
  lastOrder = order;
  clearTimeout(enterTimer);
  app.classList.remove("enter-step", "back");
  if (first || !motionOn()) return;
  void app.offsetWidth;
  app.classList.add("enter-step");
  if (back) app.classList.add("back");
  enterTimer = setTimeout(() => app.classList.remove("enter-step", "back"), 800);
}

// keeps the active chapter visible in the sidebar
function showActiveChapter(ch) {
  const node = sidebarNodes.get(ch.id);
  if (!node || document.documentElement.dataset.sidebar === "collapsed") return;
  const list = $("sidebar");
  const a = node.a.getBoundingClientRect(), box = list.getBoundingClientRect();
  if (a.top >= box.top + 8 && a.bottom <= box.bottom - 8) return;
  list.scrollTo({ top: list.scrollTop + (a.top - box.top) - box.height / 3, behavior: motionOn() ? "smooth" : "auto" });
}

function showMountError(text, ch, err) {
  console.error(err);
  text.appendChild(
    ui.h("div", { class: "chapter-error" },
      ui.h("strong", {}, "Fehler in diesem Schritt (js/chapters/" + (ch.file || "") + ")"),
      ui.h("pre", {}, String((err && (err.stack || err.message)) || err)))
  );
}

function updateNavButtons() {
  if (!current) return;
  const { chapter: ch, index } = current;
  const isDemo = ch === demoChapter;
  const ci = chapters.indexOf(ch);
  $("prev-btn").disabled = index === 0 && (isDemo || ci <= 0);
  const lastStep = index === ch.steps.length - 1;
  $("next-btn").disabled = lastStep && (isDemo || ci >= chapters.length - 1);
  $("next-btn").textContent = lastStep && !isDemo && ci < chapters.length - 1 ? "Nächstes Kapitel →" : "Weiter →";
}

// ---------------------------------------------------------------------------
// sidebar and step tabs
// ---------------------------------------------------------------------------
function firstOpenStep(ch) {
  for (let i = 0; i < ch.steps.length; i++) if (!isDone(ch, i)) return i;
  return 0;
}

const sidebarNodes = new Map(); // chapter id -> { a, nr, bar, progress, complete }

function buildSidebar() {
  const list = $("chapter-list");
  list.textContent = "";
  sidebarNodes.clear();
  let lastGroup = "";
  for (const ch of chapters) {
    const group = (ch.meta && ch.meta.gruppe) || "";
    if (group && group !== lastGroup) list.appendChild(ui.h("div", { class: "chapter-group", title: group }, ui.h("span", {}, group)));
    lastGroup = group;
    const nr = ui.h("span", { class: "chapter-nr" });
    const bar = ui.h("span", {});
    const progress = ui.h("span", { class: "chapter-progress" }, bar);
    const a = ui.h("a", { class: "chapter-link" },
      nr,
      ui.h("span", { class: "chapter-name" }, ch.title),
      ui.h("span", { class: "chapter-task" }, ch.aufgabe && ch.aufgabe !== "–" ? ch.aufgabe : ""),
      ch.kurz ? ui.h("span", { class: "chapter-kurz" }, ch.kurz) : null,
      progress);
    list.appendChild(a);
    sidebarNodes.set(ch.id, { a, nr, bar, progress, complete: null });
  }
}

// announce: true after a step was ticked (a chapter that just became complete is celebrated)
function renderSidebar(announce = false) {
  if (sidebarNodes.size !== chapters.length) buildSidebar();
  let total = 0, doneAll = 0;
  for (const ch of chapters) {
    const node = sidebarNodes.get(ch.id);
    const label = (ch.meta && ch.meta.label) || String(ch.nr);
    const n = ch.steps.length, d = doneCount(ch);
    total += n;
    doneAll += d;
    const active = !!(current && current.chapter === ch);
    const complete = d === n && n > 0 && !ch.error;
    node.a.className = "chapter-link" + (active ? " active" : "") + (complete ? " complete" : "") + (ch.error ? " broken" : "");
    node.a.setAttribute("href", `#/${ch.id}/${firstOpenStep(ch)}`);
    node.a.title = `${label} · ${ch.title} (${d} von ${n} Schritten erledigt)`;
    node.a.setAttribute("aria-label", `Kapitel ${label}: ${ch.title}, ${d} von ${n} Schritten erledigt`);
    if (active) node.a.setAttribute("aria-current", "true");
    else node.a.removeAttribute("aria-current");
    const nrText = complete && !active ? "✓" : label;
    if (node.nr.textContent !== nrText) node.nr.textContent = nrText;
    node.progress.title = `${d} von ${n} Schritten erledigt`;
    node.bar.style.width = (n ? (100 * d) / n : 0) + "%";
    if (announce && complete && node.complete === false) {
      flash(node.nr, "just-done", 900);
      flash($("brand-mark"), "wave", 1300);
      toast(`Kapitel ${label} abgeschlossen: ${ch.title}`);
    }
    node.complete = complete;
  }
  document.documentElement.style.setProperty("--overall", total ? (doneAll / total).toFixed(4) : "0");
  const mark = $("brand-mark");
  if (mark) mark.title = `${doneAll} von ${total} Schritten erledigt · zur Startseite`;
}

let tabsFor = null;
let tabNodes = [];
// popIndex: the step that was just ticked
function renderStepTabs(popIndex = -1) {
  const box = $("step-tabs");
  if (!current) {
    box.textContent = "";
    tabsFor = null;
    tabNodes = [];
    return;
  }
  const { chapter: ch, index } = current;
  if (tabsFor !== ch || tabNodes.length !== ch.steps.length) {
    box.textContent = "";
    tabsFor = ch;
    tabNodes = ch.steps.map((s, i) => {
      const b = ui.h("button", { type: "button", class: "step-tab", title: s.title || "" }, String(i + 1));
      b.addEventListener("click", () => (location.hash = `#/${ch.id}/${i}`));
      box.appendChild(b);
      return b;
    });
  }
  tabNodes.forEach((b, i) => {
    b.classList.toggle("active", i === index);
    b.classList.toggle("done", isDone(ch, i));
    if (i === index) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
  if (popIndex >= 0) flash(tabNodes[popIndex], "just-done", 700);
}
