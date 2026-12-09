// Small shared views of the presentation trainer (chapter 10).
import * as ui from "../core/ui.js";
import { loadBank, loadState, loadPrefs, savePrefs, RATING_LABELS, RATING_COLORS } from "./10-trainer-core.js";
import { ASSIGNMENT_OPTIONS } from "./10-trainer-a3.js";

const h = ui.h;

// Loads bank, state and prefs; shows an error box instead of throwing.
export async function boot(ctx) {
  const wait = ui.p("Lade die Fragenbank …");
  ctx.text.append(wait);
  try {
    const bank = await loadBank();
    if (!ctx.active) return null;
    wait.remove();
    return { bank, state: loadState(), prefs: loadPrefs() };
  } catch (err) {
    if (!ctx.active) return null;
    wait.remove();
    ctx.text.append(ui.callout("achtung", "Die Fragenbank (<code>content/questions.json</code>, <code>content/questions_a3.json</code>) konnte nicht geladen werden: " + String(err.message || err)));
    console.error(err);
    return null;
  }
}

// Assignment 2 / 3 / both, stored in prefs.assignment; onChange(value) re-draws the mode
export function assignmentSwitch(prefs, onChange) {
  const seg = ui.segmented({
    options: ASSIGNMENT_OPTIONS,
    value: prefs.assignment,
    onChange: (v) => {
      seg.value = v;
      prefs.assignment = v;
      savePrefs(prefs);
      onChange && onChange(v);
    },
  });
  seg.title = "Welche Fragen: Assignment 2, Assignment 3 oder beide";
  return seg;
}

// DE/EN switch for question and answer, stored in prefs[key]
export function langSwitch(prefs, key, onChange) {
  const seg = ui.segmented({
    options: [
      { value: "de", label: "Deutsch" },
      { value: "en", label: "English" },
    ],
    value: prefs[key],
    onChange: (v) => {
      seg.value = v;
      prefs[key] = v;
      savePrefs(prefs);
      onChange && onChange(v);
    },
  });
  return seg;
}

// Three self-rating buttons; onRate("ok" | "mid" | "bad")
export function ratingButtons(onRate, { keys = true } = {}) {
  const make = (r, n) => {
    const b = ui.button((keys ? `${n} · ` : "") + RATING_LABELS[r], () => onRate(r));
    b.style.borderColor = RATING_COLORS[r];
    b.style.color = RATING_COLORS[r];
    b.style.fontWeight = "600";
    return b;
  };
  return h("div", {}, h("div", { style: { fontSize: "13px", color: "var(--muted)", marginBottom: "4px" } }, "Wie gut war deine Antwort? Sei ehrlich, davon hängt ab, wann die Karte wiederkommt."), ui.buttons(make("ok", 1), make("mid", 2), make("bad", 3)));
}

// The model answer box with a small switch to the other language
export function answerBox(e, lang) {
  let cur = lang;
  const body = h("div");
  const flip = ui.button("", () => {
    cur = cur === "de" ? "en" : "de";
    draw();
  }, { variant: "small" });
  const draw = () => {
    body.innerHTML = ui.rich(cur === "en" ? e.a_en : e.a_de);
    flip.textContent = cur === "de" ? "auf Englisch" : "auf Deutsch";
  };
  draw();
  return h(
    "div",
    { style: { border: "1px solid var(--mine-border)", background: "var(--mine-bg)", borderRadius: "10px", padding: "10px 14px" } },
    h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "4px" } }, h("strong", {}, "Musterantwort"), flip),
    body,
    e.source ? h("div", { style: { marginTop: "6px", fontSize: "12.5px", color: "var(--muted)" } }, "Quelle: " + e.source) : null
  );
}

// Big question text
export function questionText(e, lang) {
  return h("div", { style: { fontSize: "18px", fontWeight: "500", lineHeight: "1.45", margin: "6px 0 10px" }, html: ui.rich(lang === "en" ? e.q_en : e.q_de) });
}

// keydown listener on document, ignored in inputs; removed on leave
export function onKeys(ctx, handler) {
  const fn = (ev) => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const t = ev.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    handler(ev);
  };
  document.addEventListener("keydown", fn);
  ctx.onLeave(() => document.removeEventListener("keydown", fn));
}
