import { fetchRetry } from "../core/net.js";
// Helpers of the presentation trainer (chapter 10): question bank, Leitner boxes,
// number parsing, code analysis and small views. Only used by 10-trainer.js.
import * as ui from "../core/ui.js";
import { TASKS3, TASK_TITLES3, TASK_LABELS3, CHAPTER_OF3, DEFAULT_VIEW, asgOf, isTask3, normAsg, inAssignment, showA3Scene, hideA3Scene } from "./10-trainer-a3.js";

const h = ui.h;

// ---------------------------------------------------------------------------
// question banks: content/questions.json (Assignment 2), content/questions_a3.json (Assignment 3)
// ---------------------------------------------------------------------------
const BANK_FILES = ["questions.json", "questions_a3.json"];
let bankPromise = null;

function loadFile(name) {
  return fetchRetry(new URL("../../content/" + name, import.meta.url))
    .then((r) => {
      if (!r.ok) throw new Error("content/" + name + ": HTTP " + r.status);
      return r.json();
    })
    .then((data) => (data && data.questions) || []);
}

export function loadBank() {
  if (!bankPromise) {
    bankPromise = Promise.all(BANK_FILES.map(loadFile)).then((parts) => {
      const list = [].concat(...parts).map((e) => (e.assignment ? e : Object.assign({ assignment: 2 }, e)));
      return { list, byId: new Map(list.map((e) => [e.id, e])) };
    });
    bankPromise.catch(() => (bankPromise = null));
  }
  return bankPromise;
}

// questions of the selected assignment(s): prefs.assignment = "2" | "3" | "beide"
export function forAssignment(list, sel) {
  return list.filter(inAssignment(normAsg(sel)));
}
export { asgOf, isTask3, normAsg };

export const TASKS = ["A1", "A2", "A3", "A4", "A5", "B1", "B2", "C1", "C2", "C3", "C4", "C5", "Allgemein"];
export const TASK_TITLES = {
  A1: "DH-Parameter",
  A2: "Transformationen",
  A3: "Endeffektor $F(q)$",
  A4: "Jacobi-Matrix",
  A5: "Singularitäten",
  B1: "Splines mit Via-Punkt",
  B2: "Spline im Gelenkraum",
  C1: "Kreis (proj2)",
  C2: "Regler im Arbeitsraum",
  C3: "Gain-Tuning",
  C4: "Parabolic Blends (proj3)",
  C5: "Bonus",
  Allgemein: "Allgemeine Fragen",
};
Object.assign(TASK_TITLES, TASK_TITLES3);
export const CHAPTER_OF = { A1: "k2", A2: "k3", A3: "k3", A4: "k4", A5: "k4", B1: "k5", B2: "k6", C1: "k7", C2: "k7", C3: "k7", C4: "k8", C5: "k9", Allgemein: "k6", ...CHAPTER_OF3 };
export { TASKS3 };

// tasks of the selected assignment(s), in the order of the sheets
export function tasksFor(sel) {
  const a = normAsg(sel);
  return a === "2" ? TASKS : a === "3" ? TASKS3 : TASKS.concat(TASKS3);
}
// "C1", "Allg." (A2) and "B2", "A (c)" (A3)
export function taskLabel(t) {
  if (isTask3(t)) return TASK_LABELS3[t];
  return t === "Allgemein" ? "Allg." : t;
}
// with the assignment in front for A3 tasks ("#3 B2"), for lists that mix both assignments
export function taskShort(t) {
  return isTask3(t) ? "#3 " + TASK_LABELS3[t] : taskLabel(t);
}
export const KIND_LABELS ={ erklaeren: "Erklären", warum: "Warum", zahl: "Zahl", code: "Code" };
export const RATING_LABELS = { ok: "Gewusst", mid: "Unsicher", bad: "Nicht gewusst" };
export const RATING_COLORS = { ok: "#1f9d55", mid: "#b7791f", bad: "#c0392b" };
export const BOX_COLORS = ["#cfd5dc", "#e57373", "#f0a35e", "#e6c84f", "#8fcf9f", "#1f9d55"];

export const isMine = (e) => e.part === "C" && asgOf(e) === 2;

// ---------------------------------------------------------------------------
// storage (own prefix, never touches the app's progress key)
// ---------------------------------------------------------------------------
const STATE_KEY = "a2trainer.state.v1";
const PREFS_KEY = "a2trainer.prefs.v1";

function read(key) {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : null;
  } catch (_) {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    /* private mode: nothing is kept */
  }
}

export function loadState() {
  const s = read(STATE_KEY) || {};
  return {
    tick: s.tick || 0,
    cards: s.cards || {},
    counts: Object.assign({ karten: 0, zahlen: 0, code: 0 }, s.counts || {}),
    exams: Array.isArray(s.exams) ? s.exams : [],
  };
}
export function saveState(state) {
  write(STATE_KEY, state);
}
export function resetState() {
  try {
    localStorage.removeItem(STATE_KEY);
  } catch (_) {
    /* ignore */
  }
}

// assignment: "2" | "3" | "beide" (new field; older saved prefs without it start with Assignment 3)
const PREF_DEFAULTS = { lang: "de", area: "alle", kind: "alle", timer: false, drillOnlyC: false, examLang: "en", examN: 8, examT: 90, focusId: "", assignment: "3" };
export function loadPrefs() {
  const p = Object.assign({}, PREF_DEFAULTS, read(PREFS_KEY) || {});
  p.assignment = normAsg(p.assignment);
  return p;
}
export function savePrefs(prefs) {
  write(PREFS_KEY, prefs);
}

// ---------------------------------------------------------------------------
// Leitner boxes. Box 0 = new, 1 = not known … 5 = known well.
// "tick" counts every rating; a card is due again INTERVAL[box] ratings later.
// ---------------------------------------------------------------------------
export const INTERVAL = [0, 2, 5, 10, 20, 40];

export function cardStat(state, id) {
  return state.cards[id] || null;
}
export function boxOf(state, id) {
  const s = state.cards[id];
  return s ? s.box : 0;
}

export function rate(state, id, rating) {
  state.tick++;
  const c = state.cards[id] || { box: 0, due: 0, n: 0, ok: 0, mid: 0, bad: 0 };
  if (rating === "ok") {
    c.box = Math.min(5, Math.max(1, c.box) + 1);
    c.due = state.tick + INTERVAL[c.box];
  } else if (rating === "mid") {
    c.box = Math.max(1, c.box);
    c.due = state.tick + Math.max(2, Math.floor(INTERVAL[c.box] / 2));
  } else {
    c.box = 1;
    c.due = state.tick + INTERVAL[1];
  }
  c.n++;
  c[rating] = (c[rating] || 0) + 1;
  c.last = Date.now();
  c.lastRating = rating;
  state.cards[id] = c;
  return c;
}

export function isDue(state, id) {
  const s = state.cards[id];
  return !s || s.due <= state.tick;
}
export function dueCount(state, pool) {
  return pool.filter((e) => isDue(state, e.id)).length;
}

// Next card: due cards first (not-known before new before known), then the one due soonest.
export function pickNext(state, pool, lastId = "", { preferPart = null } = {}) {
  if (!pool.length) return null;
  const cand = pool.length > 1 ? pool.filter((e) => e.id !== lastId) : pool;
  const due = cand.filter((e) => isDue(state, e.id));
  if (due.length) {
    const score = (e) => {
      const b = boxOf(state, e.id);
      let s = b === 0 ? 1.5 : b;
      if (preferPart && e.part !== preferPart) s += 10;
      return s;
    };
    const best = Math.min(...due.map(score));
    const top = due.filter((e) => score(e) === best);
    return top[Math.floor(Math.random() * top.length)];
  }
  const sorted = cand.slice().sort((a, b) => state.cards[a.id].due - state.cards[b.id].due);
  return sorted[0];
}

// 0 … 1, mean box / 5 (new cards count 0)
export function mastery(state, entries) {
  if (!entries.length) return 0;
  return entries.reduce((n, e) => n + boxOf(state, e.id), 0) / (5 * entries.length);
}

// Cards that were rated and are known worst
export function weakest(state, entries, n = 5) {
  return entries
    .filter((e) => state.cards[e.id])
    .map((e) => ({ e, s: state.cards[e.id] }))
    .filter(({ s }) => s.box <= 3)
    .sort((a, b) => a.s.box - b.s.box || (b.s.bad || 0) - (a.s.bad || 0) || (b.s.mid || 0) - (a.s.mid || 0) || (b.s.last || 0) - (a.s.last || 0))
    .slice(0, n)
    .map(({ e }) => e);
}

// ---------------------------------------------------------------------------
// number input for the drill: "3000/1350/300", "0.79 1.05", "pi/4", "0,41"
// ---------------------------------------------------------------------------
function parseOne(tok) {
  let s = String(tok).trim().toLowerCase().replace(/π/g, "pi").replace(/−/g, "-").replace(/\s+/g, "");
  s = s.replace(/%$/, "");
  if (!s) return NaN;
  const m = /^([+-]?)(\d*\.?\d*)\*?(pi)?(?:\/(\d*\.?\d+))?$/.exec(s);
  if (!m) return NaN;
  const sign = m[1] === "-" ? -1 : 1;
  let a;
  if (m[2] === "" || m[2] === ".") {
    if (!m[3]) return NaN;
    a = 1;
  } else a = Number(m[2]);
  let v = a * (m[3] ? Math.PI : 1);
  if (m[4]) v /= Number(m[4]);
  return sign * v;
}

export function parseValues(text, expected) {
  let s = String(text || "").trim().replace(/−/g, "-").replace(/^[([{]|[)\]}]$/g, "");
  if (!s) return [];
  let parts;
  if (expected <= 1) {
    s = s.replace(/(\d),(\d)/g, "$1.$2");
    parts = [s.split(/\s+/).filter((p) => !/^(?!pi$|π$)[a-zA-Z%°²/]+$/.test(p)).join("")];
  } else if (s.includes(";")) {
    s = s.replace(/(\d),(\d)/g, "$1.$2");
    parts = s.split(/[;\s]+/);
  } else {
    parts = s.split(/[,\s]+/);
    if (parts.filter(Boolean).length === 1 && parts[0].includes("/")) parts = parts[0].split("/");
  }
  // drop unit words like "Nm", "mm", "s"; keep "pi"
  parts = parts.filter((p) => p && !/^(?!pi$|π$)[a-zA-Z%°²/]+$/.test(p));
  return parts.map(parseOne);
}

export function checkField(field, values) {
  if (values.length !== field.answer.length) return false;
  return values.every((v, i) => Number.isFinite(v) && Math.abs(v - field.answer[i]) <= field.tol + 1e-9);
}

export function answerDigits(field) {
  if (field.tol >= 0.5 || field.answer.every((a) => Number.isInteger(a)) && field.tol < 0.001) return field.answer.every((a) => Number.isInteger(a)) ? 0 : 2;
  if (field.tol >= 0.05) return 1;
  if (field.tol >= 0.005) return 2;
  return 3;
}
export function formatAnswer(field) {
  const d = answerDigits(field);
  return field.answer.map((a) => ui.fmt(a, d)).join(" / ") + (field.unit ? " " + field.unit : "");
}

// ---------------------------------------------------------------------------
// code analysis: which gv variables are read / written, which functions are called
// ---------------------------------------------------------------------------
const NOT_CALLS = new Set("if for while switch return sizeof sin cos sqrt fabs fmod min max toRad PrVector PrMatrix".split(" "));

export function analyseCode(lines) {
  const body = lines.map((l) => l.replace(/\/\/.*$/, ""));
  const header = body[0] || "";
  const nameMatch = /(\w+)\s*\(/.exec(header);
  const name = nameMatch ? nameMatch[1] : "";
  const reads = new Set(), writes = new Set(), calls = new Set();
  body.forEach((line, i) => {
    const re = /\bgv\.(\w+)(\[[^\]]*\])?/g;
    let m;
    while ((m = re.exec(line))) {
      const after = line.slice(m.index + m[0].length);
      const op = /^\s*([+\-*/]?=)(?!=)/.exec(after);
      if (op) {
        writes.add(m[1]);
        if (op[1] !== "=") reads.add(m[1]);
      } else reads.add(m[1]);
    }
    if (i === 0) return;
    const cre = /\b([A-Za-z_]\w*)\s*\(/g;
    while ((m = cre.exec(line))) if (!NOT_CALLS.has(m[1]) && m[1] !== name) calls.add(m[1]);
  });
  return { name, reads: [...reads], writes: [...writes], calls: [...calls] };
}

// callers of `name` in the whole file: [{ fn, line }]
export function findCallers(allLines, name, defLine) {
  const out = [];
  const seen = new Set();
  allLines.forEach((raw, i) => {
    const ln = i + 1;
    if (ln === defLine) return;
    const line = raw.replace(/\/\/.*$/, "");
    if (!new RegExp("\\b" + name + "\\s*\\(").test(line)) return;
    if (/^\s*\*/.test(raw) || /^\s*(void|double|int|float)\s/.test(line)) return;
    for (let k = i; k >= 0; k--) {
      const m = /^[A-Za-z][\w\s:&*]*?\b(\w+)\s*\([^;]*\)\s*$/.exec(allLines[k]);
      if (m) {
        if (!seen.has(m[1])) {
          seen.add(m[1]);
          out.push({ fn: m[1], line: ln });
        }
        break;
      }
    }
  });
  return out;
}

// ---------------------------------------------------------------------------
// small views
// ---------------------------------------------------------------------------
export function badge(text, { color = "var(--muted)", bg = "var(--chip-bg)", title = "" } = {}) {
  return h("span", { title, style: { display: "inline-block", fontSize: "12px", fontWeight: "600", color, background: bg, borderRadius: "999px", padding: "1px 9px", marginRight: "6px", whiteSpace: "nowrap" }, html: ui.rich(text) });
}

export function boxBadge(state, id) {
  const b = boxOf(state, id);
  return b === 0
    ? badge("neu", { title: "Noch nie bewertet" })
    : badge("Box " + b, { color: b >= 4 ? "#17703d" : b <= 1 ? "#a3322a" : "#7a5310", bg: BOX_COLORS[b] + "55", title: "Leitner-Box (1 = nicht gewusst … 5 = sitzt)" });
}

export function metaLine(state, e) {
  return h(
    "div",
    { style: { marginBottom: "6px" } },
    badge("Assignment " + asgOf(e), { title: "Zu welchem Aufgabenblatt die Frage gehört" }),
    badge(e.task === "Allgemein" || e.task === "3Allg" ? "Allgemein" : taskLabel(e.task) + " · " + TASK_TITLES[e.task], { color: isMine(e) ? "var(--merke-title)" : "var(--code-border)", bg: isMine(e) ? "var(--accent-soft)" : "var(--chip-bg)" }),
    badge(KIND_LABELS[e.kind]),
    boxBadge(state, e.id),
    isMine(e) ? badge("dein Teil", { color: "var(--on-accent)", bg: "var(--accent-fill)" }) : null
  );
}

// Stacked bar of the box distribution
export function boxBar(counts, width = "100%") {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const bar = h("div", { style: { display: "flex", height: "10px", borderRadius: "5px", overflow: "hidden", background: "var(--chip-bg)", width, minWidth: "80px" } });
  counts.forEach((n, b) => {
    if (n) bar.appendChild(h("span", { title: (b === 0 ? "neu" : "Box " + b) + ": " + n, style: { width: (100 * n) / total + "%", background: BOX_COLORS[b] } }));
  });
  return bar;
}

export function boxCounts(state, entries) {
  const c = [0, 0, 0, 0, 0, 0];
  entries.forEach((e) => c[boxOf(state, e.id)]++);
  return c;
}

export function progressBar(frac, color = "var(--ok)", width = "100%") {
  return h("div", { class: "progress-bar", style: { width, minWidth: "60px" } }, h("span", { style: { width: Math.round(100 * Math.max(0, Math.min(1, frac))) + "%", background: color } }));
}

// Keyword checklist (board). Returns the card.
export function keywordCard(e, lang, { title = "Checkliste: Das gehört in eine gute Antwort" } = {}) {
  const words = lang === "en" ? e.keywords_en : e.keywords_de;
  const counter = h("span", { style: { color: "var(--muted)", fontSize: "13px" } });
  const boxes = [];
  const update = () => (counter.textContent = `${boxes.filter((b) => b.checked).length} von ${boxes.length} genannt`);
  const list = h(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: "6px" } },
    words.map((w) => {
      const cb = h("input", { type: "checkbox", style: { marginTop: "4px", flex: "none" } });
      cb.addEventListener("change", update);
      boxes.push(cb);
      return h("label", { style: { display: "flex", gap: "8px", alignItems: "flex-start", cursor: "pointer" } }, cb, h("span", { html: ui.rich(w) }));
    })
  );
  update();
  const card = ui.card({ title }, list, h("div", { style: { marginTop: "8px" } }, counter));
  card.checkedCount = () => boxes.filter((b) => b.checked).length;
  return card;
}

// Countdown with a bar. timer.start(), .stop(), .dispose(); onEnd once at 0.
export function countdown(seconds, { onEnd = null, label = "Zeit" } = {}) {
  const fill = h("span", { style: { width: "100%", background: "var(--accent)", transition: "width 0.25s linear" } });
  const bar = h("div", { class: "progress-bar", style: { flex: "1 1 auto" } }, fill);
  const out = h("span", { style: { fontVariantNumeric: "tabular-nums", minWidth: "4.5em", textAlign: "right", fontSize: "14px" } });
  const el = h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, h("span", { style: { color: "var(--muted)", fontSize: "13px" } }, label), bar, out);
  let t0 = 0, id = 0, ended = false;
  const draw = (left) => {
    const frac = Math.max(0, left / seconds);
    fill.style.width = 100 * frac + "%";
    fill.style.background = left <= 0 ? "var(--warn)" : left < seconds * 0.2 ? "#e0b100" : "var(--accent)";
    out.textContent = left > 0 ? Math.ceil(left) + " s" : "Zeit um";
  };
  const tick = () => {
    if (!el.isConnected && t0) return stop();
    const left = seconds - (performance.now() - t0) / 1000;
    draw(left);
    if (left <= 0 && !ended) {
      ended = true;
      stop();
      onEnd && onEnd();
    }
  };
  function start() {
    stop();
    ended = false;
    t0 = performance.now();
    draw(seconds);
    id = setInterval(tick, 200);
  }
  function stop() {
    if (id) clearInterval(id);
    id = 0;
  }
  el.start = start;
  el.stop = stop;
  el.dispose = stop;
  el.elapsed = () => (t0 ? (performance.now() - t0) / 1000 : 0);
  draw(seconds);
  return el;
}

export function mmss(sec) {
  const s = Math.max(0, Math.round(sec));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

// ---------------------------------------------------------------------------
// 3D scene that fits a question (simple: pose, frames, Jacobian arrows, circle)
// ---------------------------------------------------------------------------
// A3 questions get their own picture on the stage (camera image, spring, frames) instead of the arm.
// neutral with asg "3": camera image; otherwise the arm as before.
export function setScene(ctx, e, { neutral = false, asg = "2" } = {}) {
  const plain = neutral || !e;
  if (plain ? normAsg(asg) === "3" : asgOf(e) === 3) {
    showA3Scene(ctx, plain ? "camera" : (e.scene && e.scene.view) || DEFAULT_VIEW[e.task] || "camera");
    return;
  }
  hideA3Scene(ctx);
  const { robot, kin } = ctx;
  const C = ui.COLORS;
  robot.clearOverlays();
  robot.setGhost(null);
  robot.hideFrames();
  let sc = !neutral && e ? e.scene : null;
  if (!sc) {
    if (!neutral && e && e.part === "C") sc = { model: "sim", q: "PROJ1_GOAL", circle: true };
    else if (!neutral && e && e.part === "B") sc = { model: "sheet", q: "PROJ1_GOAL" };
    else sc = { model: "sheet", q: [0.2, 0.5, -0.4] };
  }
  const q = sc.q === "PROJ1_GOAL" ? kin.PROJ1_GOAL : sc.q;
  if (robot.model !== sc.model) robot.setModel(sc.model);
  if (sc.circle) {
    const pts = [];
    for (let k = 0; k < 96; k++) pts.push(kin.circleTarget((2 * Math.PI * k) / 96).xd);
    robot.addPath({ points: pts, color: C.desired, dashed: true, closed: true, width: 2, frame: "sim" });
    robot.addMarker({ at: kin.CIRCLE.center, label: "x_{center}", color: C.desired, frame: "sim" });
    robot.fitView([-0.1, -0.15], [1.0, 0.85]);
  } else robot.fitView();
  robot.setJoints(q, { animate: true, duration: 500 });
  if (sc.ghost) robot.setGhost(sc.ghost);
  for (const f of sc.frames || []) robot.showFrame(f);
  if (sc.jacobian) {
    [0, 1, 2].forEach((j) =>
      robot.addArrow({ from: "ee", vec: (qq) => kin.column(kin.J(qq), j).slice(0, 2), color: C.joint[j], label: `J_${j + 1}`, scale: 0.5 })
    );
  }
}

// Link to a content chapter, e.g. "Kapitel 7 · Regelung im Arbeitsraum (Kreis)"
export function chapterLink(ctx, chapterId, text = null) {
  const ch = ctx.app.chapters.find((c) => c.id === chapterId);
  const label = text || (ch ? `Kapitel ${ch.nr} · ${ch.title}` : chapterId);
  return h("a", { href: `#/${chapterId}/0` }, label + " →");
}
