// Trainer step 5: timed mock presentation, answers only at the end.
import { TASK_TITLES, CHAPTER_OF, RATING_COLORS, rate, saveState, savePrefs, boxOf, badge, countdown, mmss, setScene, chapterLink, asgOf, taskLabel, taskShort } from "./10-trainer-core.js";
import { boot, questionText, assignmentSwitch } from "./10-trainer-common.js";

// weaker cards preferred, tasks spread
function choose(state, pool, k) {
  const ranked = pool.map((e) => ({ e, s: boxOf(state, e.id) + Math.random() * 2.5 })).sort((a, b) => a.s - b.s).map((x) => x.e);
  const out = [], tasks = new Set();
  for (const e of ranked) if (out.length < k && !tasks.has(e.task)) out.push(e), tasks.add(e.task);
  for (const e of ranked) if (out.length < k && !out.includes(e)) out.push(e);
  return out;
}
function interleave(a, b) {
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}
// Assignment 2: half general (A, B, Allgemein), half part C in detail
function pickExam2(list, state, n) {
  const general = list.filter((e) => (e.part === "A" || e.part === "B" || e.part === "Allgemein") && (e.kind === "erklaeren" || e.kind === "warum"));
  const detail = list.filter((e) => e.part === "C" && e.kind !== "zahl");
  const g = choose(state, general, Math.floor(n / 2));
  return interleave(g, choose(state, detail, n - g.length));
}
// Assignment 3: all tasks alike (contribution table still open), explanations and code
function pickExam3(list, state, n) {
  return choose(state, list.filter((e) => e.kind !== "zahl"), n);
}
// asg "2" | "3" | "beide" (both: half and half)
export function pickExam(bank, state, n, asg = "2") {
  const l2 = bank.list.filter((e) => asgOf(e) === 2);
  const l3 = bank.list.filter((e) => asgOf(e) === 3);
  if (asg === "2") return pickExam2(l2, state, n);
  if (asg === "3") return pickExam3(l3, state, n);
  const a3 = pickExam3(l3, state, Math.ceil(n / 2));
  return interleave(a3, pickExam2(l2, state, n - a3.length));
}

const MAP = { sicher: "ok", unsicher: "mid", nicht: "bad" };
const SELF_LABELS = { sicher: "Sicher", unsicher: "Unsicher", nicht: "Wusste ich nicht" };

export default {
  id: "pruefung",
  title: "Prüfungssimulation",
  async mount(ctx) {
    const { ui } = ctx;
    const h = ui.h;
    const b = await boot(ctx);
    if (!b) return;
    const { bank, state, prefs } = b;
    let timer = null, clock = 0;
    const cleanup = () => {
      if (timer) timer.dispose();
      clearInterval(clock);
    };
    const INTRO = {
      2: "Assignment 2: Die Hälfte sind allgemeine Fragen zu Teil A, Teil B und den Coding-Regeln, die andere Hälfte Detailfragen zu deinem Teil C, auch zum Code.",
      3: "Assignment 3: Fragen zu allen Aufgaben (Teil A Regelungstheorie, B1 bis B5 Visual Servoing, allgemeine Begriffe), auch zum Code. Die Contribution-Tabelle ist noch offen, deshalb zählen alle Aufgaben gleich.",
      beide: "Beide Assignments: Die Hälfte der Fragen kommt aus Assignment 3, die andere Hälfte aus Assignment 2 (dort halb allgemein, halb dein Teil C).",
    };

    function setup() {
      cleanup();
      ctx.text.textContent = "";
      ctx.board.textContent = "";
      setScene(ctx, null, { neutral: true, asg: prefs.assignment });
      const asgSel = assignmentSwitch(prefs, setup);
      const langSel = ui.select({ label: "Sprache", options: [{ value: "en", label: "English" }, { value: "de", label: "Deutsch" }], value: prefs.examLang, onChange: (v) => ((prefs.examLang = v), savePrefs(prefs)) });
      const nSel = ui.select({ label: "Fragen", options: ["6", "8", "10"], value: String(prefs.examN), onChange: (v) => ((prefs.examN = Number(v)), savePrefs(prefs)) });
      const tSel = ui.select({ label: "Zeit pro Frage", options: [{ value: "60", label: "60 s" }, { value: "90", label: "90 s" }, { value: "120", label: "120 s" }], value: String(prefs.examT), onChange: (v) => ((prefs.examT = Number(v)), savePrefs(prefs)) });
      ctx.text.append(
        h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center", marginBottom: "4px" } }, h("span", { style: { fontWeight: "600" } }, "Prüfung zu"), asgSel),
        ui.p("Eine Probe für die Präsentation: Die Fragen kommen nacheinander, ohne Antworten dazwischen. " + INTRO[prefs.assignment]),
        ui.p("Antworte laut und in ganzen Sätzen. Nach jeder Frage schätzt du kurz ein, wie sicher du warst. Erst am Ende siehst du die Musterantworten."),
        h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 16px" } }, langSel, nSel, tSel),
        ui.buttons(ui.button("Prüfung starten", () => run(pickExam(bank, state, prefs.examN, prefs.assignment)), { variant: "primary" }))
      );
      ctx.board.append(history());
    }

    function history() {
      const ex = state.exams.slice(-5).reverse();
      if (!ex.length) return ui.card({ title: "Bisherige Prüfungen" }, ui.p("Noch keine."));
      return ui.card(
        { title: "Bisherige Prüfungen" },
        ui.valueTable({
          head: ["Datum", "Assignment", "Fragen", "sicher / unsicher / nicht", "Schwache Aufgaben"],
          rows: ex.map((x) => [new Date(x.date).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }), x.asg === "beide" ? "2 und 3" : x.asg || "2", String(x.n), `${x.ok} / ${x.mid} / ${x.bad}`, (x.weak || []).map(taskShort).join(", ") || "–"]),
        })
      );
    }

    function run(questions) {
      const answers = [];
      const t0 = performance.now();
      let i = 0;
      const head = h("div", { style: { display: "flex", justifyContent: "space-between", fontSize: "13px", color: "var(--muted)" } });
      const qBox = h("div");
      ctx.text.textContent = "";
      ctx.text.append(head, qBox);
      const tick = () => (head.lastChild.textContent = "Gesamtzeit " + mmss((performance.now() - t0) / 1000));
      clock = setInterval(() => (ctx.active ? tick() : clearInterval(clock)), 500);
      function slots() {
        ctx.board.textContent = "";
        ctx.board.append(
          ui.card(
            { title: "Prüfung läuft – die Antworten gibt es am Ende" },
            h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, questions.map((e, k) => h("span", { title: e.task, style: { width: "30px", height: "30px", borderRadius: "50%", display: "grid", placeItems: "center", fontSize: "12px", fontWeight: "600", background: k < i ? RATING_COLORS[MAP[answers[k].self]] : k === i ? "var(--accent-fill)" : "var(--chip-bg)", color: k < i ? "#fff" : k === i ? "var(--on-accent)" : "var(--muted)" } }, String(k + 1))))
          )
        );
      }
      function showQ() {
        if (timer) timer.dispose();
        const e = questions[i];
        head.textContent = "";
        head.append(h("span", {}, `Frage ${i + 1} von ${questions.length}`), h("span"));
        tick();
        qBox.textContent = "";
        timer = countdown(prefs.examT, { label: "Zeit" });
        const done = (self) => {
          answers.push({ e, self, sec: timer.elapsed() });
          i++;
          if (i < questions.length) showQ();
          else review(questions, answers, (performance.now() - t0) / 1000);
        };
        qBox.append(
          h("div", { style: { margin: "6px 0" } }, asgOf(e) === 3 ? badge("Assignment 3 · " + taskLabel(e.task)) : badge((prefs.assignment === "beide" ? "Assignment 2 · " : "") + (e.part === "C" ? "Teil C im Detail" : "allgemein"), { color: e.part === "C" ? "var(--merke-title)" : "var(--code-border)", bg: e.part === "C" ? "var(--accent-soft)" : "var(--chip-bg)" })),
          questionText(e, prefs.examLang),
          timer,
          h("div", { style: { fontSize: "13px", color: "var(--muted)", margin: "12px 0 4px" } }, "Fertig geantwortet? Wie sicher warst du?"),
          ui.buttons(ui.button("Sicher", () => done("sicher"), { variant: "primary" }), ui.button("Unsicher", () => done("unsicher")), ui.button("Wusste ich nicht", () => done("nicht"))),
          h("div", { style: { marginTop: "18px" } }, ui.button("Prüfung abbrechen", () => window.confirm("Prüfung abbrechen? Nichts wird gespeichert.") && setup(), { variant: "small" }))
        );
        timer.start();
        slots();
      }
      showQ();
    }

    function review(questions, answers, total) {
      cleanup();
      ctx.text.textContent = "";
      let saved = false;
      const weakCard = h("div");
      const drawWeak = () => {
        const weak = [...new Set(answers.filter((a) => a.self !== "sicher").map((a) => a.e.task))];
        weakCard.textContent = "";
        weakCard.append(
          ui.card(
            { title: "Schwache Aufgaben in dieser Prüfung" },
            weak.length ? h("ul", { style: { margin: 0, paddingLeft: "18px" } }, weak.map((t) => h("li", {}, h("span", { html: ui.rich(`${taskShort(t)} · ${TASK_TITLES[t]}: `) }), chapterLink(ctx, CHAPTER_OF[t])))) : ui.p("Keine – alles sicher beantwortet.")
          )
        );
        return weak;
      };
      const saveBtn = ui.button("Ergebnis speichern", () => {
        if (saved) return;
        saved = true;
        const weak = drawWeak();
        const cnt = { sicher: 0, unsicher: 0, nicht: 0 };
        for (const a of answers) {
          rate(state, a.e.id, MAP[a.self]);
          cnt[a.self]++;
        }
        state.exams.push({ date: Date.now(), n: answers.length, ok: cnt.sicher, mid: cnt.unsicher, bad: cnt.nicht, weak, lang: prefs.examLang, sec: Math.round(total), asg: prefs.assignment });
        saveState(state);
        ctx.done();
        saveBtn.disabled = true;
        saveBtn.textContent = "Gespeichert";
      }, { variant: "primary" });
      ctx.text.append(ui.p(`Fertig. Gesamtzeit <b>${mmss(total)}</b> für ${answers.length} Fragen. Vergleich jetzt jede Antwort mit der Musterantwort und korrigier deine Einschätzung, wenn nötig. Dann speichern: Die Einschätzungen gehen in die Leitner-Boxen.`));
      answers.forEach((a, k) => {
        const seg = ui.segmented({
          options: Object.keys(MAP).map((v) => ({ value: v, label: SELF_LABELS[v] })),
          value: a.self,
          onChange: (v) => {
            if (saved) return (seg.value = a.self);
            a.self = v;
            seg.value = v;
            drawWeak();
          },
        });
        const words = prefs.examLang === "en" ? a.e.keywords_en : a.e.keywords_de;
        ctx.text.append(
          h(
            "div",
            { style: { borderTop: "1px solid var(--line)", paddingTop: "10px" } },
            h("div", {}, badge(`${k + 1}`, { color: "var(--panel)", bg: "var(--muted)" }), badge(taskShort(a.e.task)), h("span", { style: { fontSize: "12.5px", color: "var(--muted)" } }, mmss(a.sec))),
            h("div", { style: { fontWeight: "500", margin: "4px 0" }, html: ui.rich(prefs.examLang === "en" ? a.e.q_en : a.e.q_de) }),
            h("div", { style: { background: "var(--mine-bg)", border: "1px solid var(--mine-border)", borderRadius: "8px", padding: "6px 10px" }, html: ui.rich(prefs.examLang === "en" ? a.e.a_en : a.e.a_de) }),
            h("ul", { style: { margin: "6px 0", paddingLeft: "18px", fontSize: "14px" } }, words.map((w) => h("li", { html: ui.rich(w) }))),
            h("div", { style: { display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" } }, h("span", { style: { fontSize: "13px", color: "var(--muted)" } }, "Deine Einschätzung:"), seg)
          )
        );
      });
      ctx.text.append(ui.buttons(saveBtn, ui.button("Neue Prüfung", setup)));
      ctx.board.textContent = "";
      ctx.board.append(weakCard);
      drawWeak();
    }

    setup();
    return cleanup;
  },
};
