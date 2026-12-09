// Shows excerpts of code/*.cpp with the real line numbers (see API.md "code").
import { fetchRetry } from "./net.js";

const cache = new Map();
const BASE = new URL("../../code/", import.meta.url);

// loadFile("control.cpp") -> Promise<string[]> (lines, index 0 = line 1)
export function loadFile(file) {
  if (!cache.has(file)) {
    const p = fetchRetry(new URL(file, BASE))
      .then((r) => {
        if (!r.ok) throw new Error("code/" + file + ": HTTP " + r.status);
        return r.text();
      })
      .then((text) => text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n"));
    p.catch(() => cache.delete(file));
    cache.set(file, p);
  }
  return cache.get(file);
}

// Line number (1-based) of the first line containing `text`, searching from line `after` on. 0 if not found.
export async function findLine(file, text, after = 1) {
  const lines = await loadFile(file);
  for (let i = Math.max(0, after - 1); i < lines.length; i++) if (lines[i].includes(text)) return i + 1;
  return 0;
}

// Resolves { from, to, lines } -> [first, last] (1-based)
// from: line number or anchor text; to: line number or anchor text (searched after `from`);
// lines: number of lines starting at `from` (alternative to `to`).
// Without to/lines: from the anchor to the closing brace of the block that starts there.
export async function resolveRange(file, { from = 1, to = null, lines = null } = {}) {
  const all = await loadFile(file);
  const first = typeof from === "number" ? from : await findLine(file, from);
  if (!first) throw new Error(`Anker "${from}" nicht in ${file} gefunden`);
  let last;
  if (lines) last = first + lines - 1;
  else if (typeof to === "number") last = to;
  else if (typeof to === "string") {
    last = await findLine(file, to, first);
    if (!last) throw new Error(`Anker "${to}" nicht in ${file} gefunden`);
  } else last = blockEnd(all, first);
  return [first, Math.min(last, all.length)];
}

// end of the { } block that starts at line `first` (or the line itself)
function blockEnd(lines, first) {
  let depth = 0, opened = false;
  for (let i = first - 1; i < lines.length; i++) {
    const code = lines[i].replace(/\/\/.*$/, "").replace(/"([^"\\]|\\.)*"/g, '""');
    for (const ch of code) {
      if (ch === "{") {
        depth++;
        opened = true;
      } else if (ch === "}") depth--;
    }
    if (opened && depth <= 0) return i + 1;
    if (!opened && i - first > 40) return first;
  }
  return first;
}

// ---------------------------------------------------------------------------
// syntax colouring (light, line based; block comments are tracked from line 1)
// ---------------------------------------------------------------------------

const KEYWORDS = new Set(
  "if else for while do return break continue switch case default struct class const static void double float int unsigned long short char bool true false using namespace new delete sizeof typedef public private protected virtual".split(" ")
);
const TYPES = new Set("PrVector PrMatrix GlobalVariables HTransform CubicSpline ForwardKinematicsPuma2D std".split(" "));

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// returns html per line
function highlightLines(lines) {
  let inBlock = false;
  return lines.map((line) => {
    let out = "", i = 0;
    const n = line.length;
    if (!inBlock && /^\s*#/.test(line)) return `<span class="tok-pre">${esc(line)}</span>`;
    while (i < n) {
      if (inBlock) {
        const end = line.indexOf("*/", i);
        const stop = end === -1 ? n : end + 2;
        out += `<span class="tok-com">${esc(line.slice(i, stop))}</span>`;
        i = stop;
        if (end !== -1) inBlock = false;
        continue;
      }
      const rest = line.slice(i);
      if (rest.startsWith("//")) {
        out += `<span class="tok-com">${esc(rest)}</span>`;
        break;
      }
      if (rest.startsWith("/*")) {
        inBlock = true;
        out += `<span class="tok-com">/*</span>`;
        i += 2;
        continue;
      }
      let m;
      if ((m = rest.match(/^"([^"\\]|\\.)*"?/))) {
        out += `<span class="tok-str">${esc(m[0])}</span>`;
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(/^\d+(\.\d*)?([eE][+-]?\d+)?[fFuU]?/))) {
        out += `<span class="tok-num">${m[0]}</span>`;
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(/^[A-Za-z_]\w*/))) {
        const w = m[0];
        const after = line.slice(i + w.length);
        let cls = "";
        if (KEYWORDS.has(w)) cls = "tok-kw";
        else if (TYPES.has(w)) cls = "tok-type";
        else if (/^[A-Z][A-Z0-9_]+$/.test(w)) cls = "tok-const";
        else if (/^\s*\(/.test(after)) cls = "tok-fn";
        else if (line[i - 1] === ".") cls = "tok-mem";
        out += cls ? `<span class="${cls}">${w}</span>` : w;
        i += w.length;
        continue;
      }
      out += esc(line[i]);
      i++;
    }
    return out;
  });
}

const highlighted = new Map();
async function htmlLines(file) {
  if (!highlighted.has(file)) highlighted.set(file, loadFile(file).then(highlightLines));
  return highlighted.get(file);
}

// ---------------------------------------------------------------------------
// view
// ---------------------------------------------------------------------------

// show({ file: "control.cpp", from: "void followSpline", to | lines, mark: [[85, 88], "floatControl(gv);"], title, maxHeight })
// mark: line numbers, [first, last] ranges or anchor texts (first match inside the excerpt).
// Returns the element at once and fills it when the file is loaded; el.ready is a Promise<[first, last]>.
export function show({ file, from = 1, to = null, lines = null, mark = [], title = null, maxHeight = null } = {}) {
  const el = document.createElement("figure");
  el.className = "codeview";
  const head = document.createElement("figcaption");
  head.className = "codeview-head";
  const body = document.createElement("div");
  body.className = "codeview-body";
  if (maxHeight) body.style.maxHeight = maxHeight + "px";
  body.textContent = "Lade " + file + " …";
  el.append(head, body);

  const render = async () => {
    try {
      const [first, last] = await resolveRange(file, { from, to, lines });
      const all = await loadFile(file);
      const html = await htmlLines(file);
      const marked = new Set();
      for (const m of [].concat(mark)) {
        if (typeof m === "number") marked.add(m);
        else if (Array.isArray(m)) for (let k = m[0]; k <= m[1]; k++) marked.add(k);
        else if (typeof m === "string") {
          const ln = await findLine(file, m, first);
          if (!ln || ln > last) throw new Error(`Markierung "${m}" nicht im Ausschnitt ${first}–${last} von ${file}`);
          marked.add(ln);
        }
      }
      head.innerHTML = `<span class="codeview-file">${esc(file)}</span><span class="codeview-lines">Zeilen ${first}–${last}</span>` + (title ? `<span class="codeview-title">${esc(title)}</span>` : "");
      const pre = document.createElement("pre");
      const rows = [];
      for (let ln = first; ln <= last; ln++) {
        const cls = marked.has(ln) ? "cv-line cv-mark" : "cv-line";
        rows.push(`<span class="${cls}"><span class="cv-num">${ln}</span><span class="cv-code">${html[ln - 1] || " "}</span></span>`);
      }
      pre.innerHTML = rows.join("");
      body.textContent = "";
      body.appendChild(pre);
      el.dataset.first = first;
      el.dataset.last = last;
      el.lines = all.slice(first - 1, last);
      return [first, last];
    } catch (err) {
      body.textContent = "";
      const box = document.createElement("div");
      box.className = "codeview-error";
      box.textContent = "Quelltext-Ausschnitt konnte nicht geladen werden: " + err.message + " ";
      const again = document.createElement("button");
      again.type = "button";
      again.className = "ui-btn ui-btn-secondary";
      again.textContent = "Nochmal versuchen";
      again.addEventListener("click", () => {
        body.textContent = "Lade " + file + " …";
        el.ready = render();
      });
      box.appendChild(again);
      body.appendChild(box);
      console.error(err);
      return null;
    }
  };
  el.ready = render();
  return el;
}
