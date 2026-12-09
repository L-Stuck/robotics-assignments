// Building blocks for chapters. Every function returns a DOM element (see API.md "ui").
import katex from "katex";
import { COLORS, themed, themeColors, currentTheme, onThemeChange } from "./colors.js";

// COLORS are the light values. In the dark theme inline colours set from them (style, colColors, TeX
// \color{…}) are mapped automatically by js/core/theme.js; for canvas or own drawings use themeColors().
export { COLORS, themed, themeColors, currentTheme, onThemeChange };

// ---------------------------------------------------------------------------
// basics
// ---------------------------------------------------------------------------

// h("div", { class: "x", onclick: fn, style: {...} }, child, "text", ...)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === undefined || c === null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

// Number with fixed digits and a real minus sign; NaN -> "–"
export function fmt(v, digits = 2) {
  if (v === undefined || v === null || Number.isNaN(v)) return "–";
  if (typeof v !== "number") return String(v);
  let s = v.toFixed(digits);
  if (/^-0\.?0*$/.test(s)) s = s.slice(1);
  return s.replace("-", "−");
}

// Number for TeX strings (normal minus, fixed digits, no "-0.00")
export function num(v, digits = 2) {
  let s = Number(v).toFixed(digits);
  if (/^-0\.?0*$/.test(s)) s = s.slice(1);
  return s;
}

// ---------------------------------------------------------------------------
// formulas and text
// ---------------------------------------------------------------------------

function renderTex(target, latex, display) {
  try {
    katex.render(latex, target, { displayMode: display, throwOnError: false, strict: "ignore", trust: false });
  } catch (err) {
    target.textContent = latex;
    target.classList.add("tex-error");
  }
}

// tex("F = J \\dot q") inline, tex("...", { display: true }) as a block.
// The element has .set(latex) to update it.
export function tex(latex, { display = false } = {}) {
  const el = h(display ? "div" : "span", { class: display ? "tex tex-display" : "tex" });
  el.set = (l) => {
    if (l === el._latex) return el;
    el._latex = l;
    renderTex(el, l, display);
    return el;
  };
  el.set(latex);
  return el;
}

// TeX to an HTML string (for innerHTML)
export function texHtml(latex, display = false) {
  return katex.renderToString(latex, { displayMode: display, throwOnError: false, strict: "ignore" });
}

// Text with simple markup: $...$ inline TeX, $$...$$ display TeX, the rest is HTML (trusted text of the chapter).
export function rich(text) {
  const parts = String(text).split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);
  return parts
    .map((p) => {
      if (p.startsWith("$$") && p.endsWith("$$") && p.length > 4) return texHtml(p.slice(2, -2), true);
      if (p.startsWith("$") && p.endsWith("$") && p.length > 2) return texHtml(p.slice(1, -1), false);
      return p;
    })
    .join("");
}

// Paragraph with rich(): p("Der Winkel $q_1$ dreht ...")
export function p(text, attrs = {}) {
  return h("p", Object.assign({ html: rich(text) }, attrs));
}

// Heading for the board: heading("Jacobi-Matrix", 3)
export function heading(text, level = 3) {
  return h("h" + level, { class: "ui-heading", html: rich(text) });
}

// A white card on the board with an optional title
export function card({ title = "", className = "" } = {}, ...children) {
  return h("section", { class: "ui-card " + className }, title ? h("h3", { class: "ui-card-title", html: rich(title) }) : null, children);
}

// Children next to each other (wraps on small screens)
export function row(...children) {
  return h("div", { class: "ui-row" }, children);
}

// ---------------------------------------------------------------------------
// inputs
// ---------------------------------------------------------------------------

// slider({ label: "q_1", min, max, step, value, unit: "rad", color, digits, onInput(v) })
// .value (get/set without event), .set(v, { silent }), .input (the <input>)
export function slider({ label = "", min = -Math.PI, max = Math.PI, step = 0.01, value = 0, unit = "", color = COLORS.actual, digits = 2, onInput = null, labelTex = true } = {}) {
  const input = h("input", { type: "range", min, max, step, value });
  input.style.setProperty("--accent", color);
  const out = h("output", { class: "ui-slider-value" });
  const lab = h("label", { class: "ui-slider-label" });
  if (labelTex && label) lab.appendChild(tex(label));
  else lab.textContent = label;
  lab.style.color = color;
  const el = h("div", { class: "ui-slider" }, lab, input, out);
  const show = () => (out.textContent = fmt(Number(input.value), digits) + (unit ? " " + unit : ""));
  input.addEventListener("input", () => {
    show();
    onInput && onInput(Number(input.value));
  });
  el.input = input;
  el.set = (v, { silent = true } = {}) => {
    input.value = v;
    show();
    if (!silent && onInput) onInput(Number(input.value));
    return el;
  };
  Object.defineProperty(el, "value", { get: () => Number(input.value), set: (v) => el.set(v) });
  show();
  return el;
}

// Three joint sliders bound to the robot in both directions (dragging the arm moves the sliders).
// jointSliders(robot, { min, max, step, presets: [{ label, q }], onChange(q), animatePresets = true })
// .setQ(q) / .getQ()
export function jointSliders(robot, { min = -Math.PI, max = Math.PI, step = 0.01, presets = [], onChange = null, animatePresets = true } = {}) {
  const q0 = robot.getJoints();
  const sliders = [0, 1, 2].map((i) =>
    slider({
      label: `q_${i + 1}`,
      min,
      max,
      step,
      value: q0[i],
      unit: "rad",
      color: COLORS.joint[i],
      onInput: () => robot.setJoints(sliders.map((s) => s.value)),
    })
  );
  const unsubscribe = robot.onChange((q) => {
    q.forEach((v, i) => sliders[i].set(v));
    onChange && onChange(q);
  });
  const presetRow = presets.length
    ? h(
        "div",
        { class: "ui-presets" },
        h("span", { class: "ui-presets-label" }, "Stellungen:"),
        presets.map((pr) => h("button", { type: "button", class: "ui-btn ui-btn-small", onclick: () => robot.setJoints(pr.q, { animate: animatePresets }) }, pr.label))
      )
    : null;
  const el = h("div", { class: "ui-joint-sliders" }, sliders, presetRow);
  el.sliders = sliders;
  el.getQ = () => sliders.map((s) => s.value);
  el.setQ = (q, opts) => robot.setJoints(q, opts);
  el.dispose = unsubscribe;
  // report the start value once
  if (onChange) setTimeout(() => onChange(robot.getJoints()), 0);
  return el;
}

// toggle({ label, value, onChange(on) }) -> .value
export function toggle({ label = "", value = false, onChange = null } = {}) {
  const input = h("input", { type: "checkbox" });
  input.checked = !!value;
  const el = h("label", { class: "ui-toggle" }, input, h("span", { class: "ui-toggle-track" }), h("span", { class: "ui-toggle-label", html: rich(label) }));
  input.addEventListener("change", () => onChange && onChange(input.checked));
  Object.defineProperty(el, "value", {
    get: () => input.checked,
    set: (v) => (input.checked = !!v),
  });
  el.input = input;
  return el;
}

// select({ label, options: ["a", "b"] | [{ value, label }], value, onChange(value) }) -> .value
export function select({ label = "", options = [], value, onChange = null } = {}) {
  const sel = h(
    "select",
    {},
    options.map((o) => {
      const opt = typeof o === "object" ? o : { value: o, label: o };
      return h("option", { value: opt.value }, opt.label);
    })
  );
  if (value !== undefined) sel.value = value;
  sel.addEventListener("change", () => onChange && onChange(sel.value));
  const el = h("label", { class: "ui-select" }, label ? h("span", { html: rich(label) }) : null, sel);
  Object.defineProperty(el, "value", { get: () => sel.value, set: (v) => (sel.value = v) });
  el.input = sel;
  return el;
}

// button("Weiter", fn, { variant: "primary" | "secondary" | "small" })
export function button(label, onClick, { variant = "secondary", title = "" } = {}) {
  return h("button", { type: "button", class: "ui-btn ui-btn-" + variant, title, onclick: onClick }, label);
}

// Buttons in a row
export function buttons(...btns) {
  return h("div", { class: "ui-buttons" }, btns);
}

// Segmented switch: segmented({ options: [{ value, label }], value, onChange })
export function segmented({ options = [], value, onChange = null } = {}) {
  const el = h("div", { class: "ui-segmented", role: "group" });
  let current = value;
  const btns = options.map((o) => {
    const opt = typeof o === "object" ? o : { value: o, label: o };
    const b = h("button", { type: "button", html: rich(opt.label) });
    b.addEventListener("click", () => {
      el.value = opt.value;
      onChange && onChange(opt.value);
    });
    b._value = opt.value;
    el.appendChild(b);
    return b;
  });
  Object.defineProperty(el, "value", {
    get: () => current,
    set: (v) => {
      current = v;
      btns.forEach((b) => b.classList.toggle("active", b._value === v));
    },
  });
  el.value = value;
  return el;
}

// ---------------------------------------------------------------------------
// numbers: matrix, value table
// ---------------------------------------------------------------------------

// matrix({ values, name: "J", digits, rowLabels, colLabels, colColors })
// values: 2D array of numbers or strings. .set(values), .highlight(cells, color), .clearHighlight(), .label(r, c, text)
// cells: [[r, c], ...] or { row: r } or { col: c } (0-based)
export function matrix({ values, name = "", digits = 2, rowLabels = null, colLabels = null, colColors = null, width = 4.2 } = {}) {
  const rows = values.length, cols = values[0].length;
  const table = h("table", { class: "ui-matrix-table" });
  const cells = [];
  if (colLabels) {
    const tr = h("tr", {}, rowLabels ? h("th") : null);
    colLabels.forEach((l, c) => {
      const th = h("th", { html: rich(l) });
      if (colColors) th.style.color = colColors[c];
      tr.appendChild(th);
    });
    table.appendChild(h("thead", {}, tr));
  }
  const body = h("tbody");
  for (let r = 0; r < rows; r++) {
    const tr = h("tr", {}, rowLabels ? h("th", { class: "ui-matrix-rowlabel", html: rich(rowLabels[r]) }) : null);
    cells.push([]);
    for (let c = 0; c < cols; c++) {
      const td = h("td", {}, h("span", { class: "ui-matrix-num" }), h("span", { class: "ui-matrix-note" }));
      td.style.minWidth = width + "em";
      if (colColors) td.style.setProperty("--col", colColors[c]);
      tr.appendChild(td);
      cells[r].push(td);
    }
    body.appendChild(tr);
  }
  table.appendChild(body);
  const bracket = h("div", { class: "ui-matrix-bracket" }, table);
  if (colLabels) {
    // the brackets start below the column labels
    const thead = table.tHead;
    new ResizeObserver(() => bracket.style.setProperty("--head", thead.offsetHeight + "px")).observe(thead);
  }
  const el = h("div", { class: "ui-matrix" }, name ? h("div", { class: "ui-matrix-name" }, tex(name), h("span", { class: "ui-matrix-eq" }, "=")) : null, bracket);
  el.set = (vals) => {
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const v = vals[r][c];
        const span = cells[r][c].firstChild;
        const text = typeof v === "number" ? fmt(v, digits) : String(v);
        if (span._text === text) continue;
        span._text = text;
        if (typeof v === "string" && v.includes("$")) span.innerHTML = rich(v);
        else span.textContent = text;
      }
    return el;
  };
  el.highlight = (which, color = "var(--hl)") => {
    let list = [];
    if (Array.isArray(which)) list = which;
    else if (which && which.row !== undefined) list = Array.from({ length: cols }, (_, c) => [which.row, c]);
    else if (which && which.col !== undefined) list = Array.from({ length: rows }, (_, r) => [r, which.col]);
    for (const [r, c] of list) {
      cells[r][c].style.background = color;
      cells[r][c].classList.add("hl");
    }
    return el;
  };
  el.clearHighlight = () => {
    cells.flat().forEach((td) => {
      td.style.background = "";
      td.classList.remove("hl");
    });
    return el;
  };
  el.label = (r, c, text) => {
    cells[r][c].lastChild.innerHTML = text ? rich(text) : "";
    return el;
  };
  el.cells = cells;
  el.set(values);
  return el;
}

// valueTable({ head: ["", "x", "y"], rows: [["Ist", 0.41, -0.49], ...], digits, colColors })
// .setRows(rows), .setCell(r, c, value)
export function valueTable({ head = null, rows = [], digits = 2, colColors = null, rowColors = null } = {}) {
  const table = h("table", { class: "ui-values" });
  if (head) {
    const tr = h("tr");
    head.forEach((t, c) => {
      const th = h("th", { html: rich(t) });
      if (colColors && colColors[c]) th.style.color = colColors[c];
      tr.appendChild(th);
    });
    table.appendChild(h("thead", {}, tr));
  }
  const body = h("tbody");
  table.appendChild(body);
  const draw = (v) => (v instanceof Node ? v : typeof v === "number" ? fmt(v, digits) : null);
  const setCellContent = (td, v) => {
    const d = draw(v);
    if (d instanceof Node) {
      td.textContent = "";
      td.appendChild(d);
    } else if (d !== null) {
      if (td.textContent !== d) td.textContent = d;
    } else td.innerHTML = rich(v);
  };
  table.setRows = (rows) => {
    body.textContent = "";
    rows.forEach((r, i) => {
      const tr = h("tr");
      r.forEach((v, c) => {
        const td = h(c === 0 ? "th" : "td");
        setCellContent(td, v);
        if (c === 0 && rowColors && rowColors[i]) td.style.color = rowColors[i];
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    return table;
  };
  table.setCell = (r, c, v) => {
    const td = body.rows[r] && body.rows[r].cells[c];
    if (td) setCellContent(td, v);
    return table;
  };
  table.setRows(rows);
  return table;
}

// ---------------------------------------------------------------------------
// boxes
// ---------------------------------------------------------------------------

const CALLOUT_TITLES = {
  merke: "Merke",
  beobachtung: "Beobachtung",
  achtung: "Achtung",
  code: "Im Code",
  bericht: "Im Bericht",
};

// callout("merke" | "beobachtung" | "achtung" | "code" | "bericht", content, { title })
// content: text with $TeX$ or a DOM node (or an array of them)
export function callout(kind, content, { title } = {}) {
  const t = title !== undefined ? title : CALLOUT_TITLES[kind] || "";
  const body = h("div", { class: "ui-callout-body" });
  for (const c of [].concat(content)) {
    if (c instanceof Node) body.appendChild(c);
    else body.insertAdjacentHTML("beforeend", rich(c));
  }
  return h("aside", { class: "ui-callout ui-callout-" + kind }, t ? h("div", { class: "ui-callout-title" }, t) : null, body);
}

// ---------------------------------------------------------------------------
// questions
// ---------------------------------------------------------------------------

// Multiple choice with immediate feedback.
// quiz({ question, options: ["..", ".."], correct: 1 | [0, 2], explain: "..", hints: ["..", ..], onSolved })
// hints[i] is shown when option i is chosen wrongly. onSolved runs once (e.g. ctx.done).
export function quiz({ question, options, correct, explain = "", hints = [], onSolved = null, title = "Kontrollfrage" }) {
  const right = new Set([].concat(correct));
  const multi = right.size > 1;
  const feedback = h("div", { class: "ui-quiz-feedback", "aria-live": "polite" });
  const chosen = new Set();
  let solved = false;
  const optEls = options.map((o, i) => {
    const b = h("button", { type: "button", class: "ui-quiz-option", html: rich(o) });
    b.addEventListener("click", () => choose(i, b));
    return b;
  });
  const checkBtn = multi ? button("Prüfen", () => evaluateMulti(), { variant: "primary" }) : null;
  const el = h(
    "div",
    { class: "ui-quiz" },
    h("div", { class: "ui-quiz-title" }, title),
    h("div", { class: "ui-quiz-question", html: rich(question) }),
    multi ? h("div", { class: "ui-quiz-hint" }, "Mehrere Antworten sind richtig.") : null,
    h("div", { class: "ui-quiz-options" }, optEls),
    checkBtn,
    feedback
  );
  function success() {
    feedback.className = "ui-quiz-feedback ok";
    feedback.innerHTML = "<strong>Richtig.</strong> " + rich(explain);
    if (!solved) {
      solved = true;
      el.classList.add("solved");
      onSolved && onSolved();
    }
  }
  function choose(i, b) {
    if (multi) {
      if (chosen.has(i)) chosen.delete(i);
      else chosen.add(i);
      b.classList.toggle("picked", chosen.has(i));
      return;
    }
    optEls.forEach((x) => x.classList.remove("right", "wrong"));
    if (right.has(i)) {
      b.classList.add("right");
      success();
    } else {
      b.classList.add("wrong");
      feedback.className = "ui-quiz-feedback no";
      feedback.innerHTML = "<strong>Noch nicht.</strong> " + rich(hints[i] || "Schau dir den Arm noch einmal an und versuch es erneut.");
    }
  }
  function evaluateMulti() {
    const ok = chosen.size === right.size && [...chosen].every((i) => right.has(i));
    optEls.forEach((x, i) => {
      x.classList.toggle("right", ok && right.has(i));
      x.classList.toggle("wrong", !ok && chosen.has(i) && !right.has(i));
    });
    if (ok) success();
    else {
      feedback.className = "ui-quiz-feedback no";
      feedback.innerHTML = "<strong>Noch nicht ganz.</strong> " + rich(hints.find((_, i) => chosen.has(i) && !right.has(i)) || "Prüf jede Antwort einzeln.");
    }
  }
  el.isSolved = () => solved;
  return el;
}

// "Erst raten": the answer stays hidden until a guess is chosen.
// predict({ question, options: [".."], correct: i (optional), answer: text | Node, onReveal(choice) })
// Without options a button "Ich habe eine Vermutung" is shown.
export function predict({ question, options = [], correct = null, answer = "", onReveal = null, title = "Erst raten" }) {
  const answerBox = h("div", { class: "ui-predict-answer", hidden: true });
  const verdict = h("div", { class: "ui-predict-verdict" });
  let revealed = false;
  const reveal = (choice) => {
    if (revealed) return;
    revealed = true;
    if (correct !== null && choice !== null) {
      verdict.className = "ui-predict-verdict " + (choice === correct ? "ok" : "no");
      verdict.textContent = choice === correct ? "Gut vermutet." : "Anders als vermutet – genau das lohnt sich anzuschauen.";
    }
    for (const c of [].concat(answer)) {
      if (c instanceof Node) answerBox.appendChild(c);
      else answerBox.insertAdjacentHTML("beforeend", rich(c));
    }
    answerBox.hidden = false;
    el.classList.add("revealed");
    onReveal && onReveal(choice);
  };
  const opts = options.length
    ? options.map((o, i) => {
        const b = h("button", { type: "button", class: "ui-quiz-option", html: rich(o) });
        b.addEventListener("click", () => {
          if (revealed) return;
          b.classList.add("picked");
          if (correct !== null) b.classList.add(i === correct ? "right" : "wrong");
          if (correct !== null && i !== correct) optEls[correct].classList.add("right");
          reveal(i);
        });
        return b;
      })
    : [button("Ich habe eine Vermutung – zeigen", () => reveal(null), { variant: "primary" })];
  const optEls = opts;
  const el = h(
    "div",
    { class: "ui-predict" },
    h("div", { class: "ui-quiz-title" }, title),
    h("div", { class: "ui-quiz-question", html: rich(question) }),
    h("div", { class: "ui-quiz-options" }, opts),
    verdict,
    answerBox
  );
  el.reveal = () => reveal(null);
  return el;
}

// "Für die Präsentation": questions with answers on click, DE/EN switch per answer.
// presentation({ items: [{ q: { de, en } | "text", a: { de, en } }], title })
export function presentation({ items = [], title = "Für die Präsentation" } = {}) {
  const list = items.map((it, i) => {
    const q = typeof it.q === "string" ? { de: it.q, en: it.q } : it.q;
    const a = typeof it.a === "string" ? { de: it.a, en: it.a } : it.a;
    let lang = "de";
    const qEl = h("div", { class: "ui-pres-q" });
    const aEl = h("div", { class: "ui-pres-a", hidden: true });
    const langBtn = h("button", { type: "button", class: "ui-pres-lang", title: "Sprache der Antwort wechseln" }, "EN");
    const showBtn = button("Antwort zeigen", () => {
      aEl.hidden = !aEl.hidden;
      showBtn.textContent = aEl.hidden ? "Antwort zeigen" : "Antwort verbergen";
    });
    const draw = () => {
      qEl.innerHTML = `<span class="ui-pres-nr">${i + 1}.</span> ` + rich(q[lang] || q.de);
      aEl.innerHTML = rich(a[lang] || a.de);
      langBtn.textContent = lang === "de" ? "EN" : "DE";
    };
    langBtn.addEventListener("click", () => {
      lang = lang === "de" ? "en" : "de";
      draw();
    });
    draw();
    return h("div", { class: "ui-pres-item" }, h("div", { class: "ui-pres-head" }, qEl, langBtn), aEl, h("div", { class: "ui-pres-actions" }, showBtn));
  });
  return h("section", { class: "ui-pres" }, h("div", { class: "ui-pres-title" }, title), list);
}

// ---------------------------------------------------------------------------
// time player
// ---------------------------------------------------------------------------

// player({ t0 = 0, t1, onTime(t), speeds: [0.25, 0.5, 1, 2], speed: 1, loop = false, autoplay = false })
// .play(), .pause(), .seek(t), .time, .playing, .dispose()
// Stops by itself when its element is removed from the page.
export function player({ t0 = 0, t1 = 1, onTime = null, speeds = [0.25, 0.5, 1, 2], speed = 1, loop = false, autoplay = false, label = "Zeit" } = {}) {
  let t = t0, playing = false, last = 0, raf = 0, rate = speed;
  const playBtn = h("button", { type: "button", class: "ui-player-play", title: "Abspielen / Pause (Leertaste)" }, "▶");
  const range = h("input", { type: "range", min: t0, max: t1, step: 0.01, value: t0 });
  const out = h("output", { class: "ui-player-time" });
  const speedSel = h(
    "select",
    { class: "ui-player-speed", title: "Geschwindigkeit" },
    speeds.map((s) => h("option", { value: s }, s + "×"))
  );
  speedSel.value = String(speed);
  const el = h("div", { class: "ui-player" }, playBtn, h("span", { class: "ui-player-label" }, label), range, out, speedSel);
  const show = () => {
    out.textContent = fmt(t, 2) + " s";
    range.value = t;
  };
  const emit = () => {
    show();
    onTime && onTime(t);
  };
  const frame = (now) => {
    if (!playing) return;
    if (!el.isConnected) {
      pause();
      return;
    }
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));   // the first rAF stamp can be older than play()
    last = now;
    t += dt * rate;
    if (t >= t1) {
      if (loop) t = t0 + (t - t1);
      else {
        t = t1;
        emit();
        pause();
        return;
      }
    }
    emit();
    raf = requestAnimationFrame(frame);
  };
  function play() {
    if (playing) return;
    if (t >= t1) t = t0;
    playing = true;
    playBtn.textContent = "❚❚";
    el.classList.add("playing");
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function pause() {
    playing = false;
    playBtn.textContent = "▶";
    el.classList.remove("playing");
    cancelAnimationFrame(raf);
  }
  playBtn.addEventListener("click", () => (playing ? pause() : play()));
  range.addEventListener("input", () => {
    t = Number(range.value);
    emit();
  });
  speedSel.addEventListener("change", () => (rate = Number(speedSel.value)));
  el.play = play;
  el.pause = pause;
  el.seek = (v, { silent = false } = {}) => {
    t = Math.min(t1, Math.max(t0, v));
    if (silent) show();
    else emit();
  };
  el.dispose = pause;
  Object.defineProperty(el, "time", { get: () => t });
  Object.defineProperty(el, "playing", { get: () => playing });
  show();
  if (autoplay) setTimeout(play, 0);
  else setTimeout(emit, 0);
  return el;
}

// ---------------------------------------------------------------------------
// own drawings
// ---------------------------------------------------------------------------

// A 2D canvas that follows the size of its box, the pixel ratio of the screen and the colour theme.
// opts: { height: 240 (fixed height in px) | aspect: 4 / 3 (height from the width) | fill: true (height of the parent),
//         draw(g, w, h): draws everything; g is scaled so that 1 unit = 1 CSS pixel, w and h are the size in CSS pixels }
// Returns the element with .redraw(), .canvas, .size() -> [w, h], .toLocal(event) -> [x, y] and .destroy().
export function canvas(opts = {}) {
  const el = h("div", { class: "ui-canvas" });
  if (opts.fill) Object.assign(el.style, { flex: "1 1 auto", minHeight: "0", height: "100%" });
  const cv = document.createElement("canvas");
  el.appendChild(cv);
  const g = cv.getContext("2d");
  let w = 0, hgt = 0, pending = 0;
  const measure = () => {
    const bw = Math.floor(el.clientWidth);
    if (!bw) return false;
    const bh = Math.max(1, Math.floor(opts.fill ? el.clientHeight : opts.aspect ? bw / opts.aspect : opts.height || 240));
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (bw !== w || bh !== hgt || cv.width !== Math.round(bw * dpr)) {
      w = bw; hgt = bh;
      cv.width = Math.round(bw * dpr);
      cv.height = Math.round(bh * dpr);
      cv.style.height = bh + "px";
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  };
  const drawNow = () => {
    pending = 0;
    if (!el.isConnected || !measure()) return;
    g.clearRect(0, 0, w, hgt);
    if (typeof opts.draw === "function") opts.draw(g, w, hgt);
  };
  el.redraw = () => {
    if (!pending) pending = requestAnimationFrame(drawNow);
  };
  const ro = new ResizeObserver(el.redraw);
  ro.observe(el);
  const offTheme = onThemeChange(el.redraw);
  el.canvas = cv;
  el.size = () => [w, hgt];
  el.toLocal = (ev) => {
    const r = cv.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  el.destroy = () => {
    ro.disconnect();
    offTheme();
    if (pending) cancelAnimationFrame(pending);
  };
  return el;
}
