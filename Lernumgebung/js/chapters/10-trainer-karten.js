// Trainer step 2: flash cards with Leitner boxes.
import { TASKS, TASKS3, TASK_TITLES, KIND_LABELS, rate, saveState, savePrefs, pickNext, dueCount, boxCounts, boxBar, metaLine, keywordCard, countdown, setScene, chapterLink, forAssignment, asgOf, taskLabel } from "./10-trainer-core.js";
import { boot, langSwitch, ratingButtons, answerBox, questionText, onKeys, assignmentSwitch } from "./10-trainer-common.js";

const GOAL = 10;

// "A"/"B"/"mein" are the parts of Assignment 2 (values saved before Assignment 3 came), "3:A"/"3:B" those of Assignment 3
export function areaFilter(area) {
  if (area === "alle") return () => true;
  if (area === "mein") return (e) => asgOf(e) === 2 && e.part === "C";
  if (area === "A" || area === "B") return (e) => asgOf(e) === 2 && e.part === area;
  if (area === "3:A" || area === "3:B") return (e) => asgOf(e) === 3 && e.part === area[2];
  return (e) => e.task === area;
}

// options of the area menu for the selected assignment(s)
export function areaOptions(asg) {
  const plain = (t) => TASK_TITLES[t].replace(/\$/g, "");
  const both = asg === "beide";
  const pre = (n) => (both ? `#${n} ` : "");
  const out = [{ value: "alle", label: both ? "Alle Aufgaben (beide)" : "Alle Aufgaben" }];
  if (asg !== "3") {
    out.push({ value: "mein", label: pre(2) + "Nur mein Teil (C1–C5)" }, { value: "A", label: pre(2) + "Teil A" }, { value: "B", label: pre(2) + "Teil B" });
    out.push(...TASKS.map((t) => ({ value: t, label: pre(2) + (t === "Allgemein" ? "Allgemeine Fragen" : `${t} · ${plain(t)}`) })));
  }
  if (asg !== "2") {
    out.push({ value: "3:A", label: pre(3) + "Teil A (Regelungstheorie)" }, { value: "3:B", label: pre(3) + "Teil B (Visual Servoing)" });
    out.push(...TASKS3.map((t) => ({ value: t, label: pre(3) + (t === "3Allg" ? "Allgemeine Fragen" : `${taskLabel(t)} · ${plain(t)}`) })));
  }
  return out;
}

export default {
  id: "karten",
  title: "Karteikarten",
  async mount(ctx) {
    const { ui } = ctx;
    const h = ui.h;
    const b = await boot(ctx);
    if (!b) return;
    const { bank, state, prefs } = b;
    let current = null, revealed = false, lastId = "", timer = null, session = 0;

    // a saved area that does not fit the selected assignment counts as "alle" (kept in prefs)
    const area = () => (areaOptions(prefs.assignment).some((o) => o.value === prefs.area) ? prefs.area : "alle");
    const pool = () => forAssignment(bank.list, prefs.assignment).filter(areaFilter(area())).filter((e) => prefs.kind === "alle" || e.kind === prefs.kind);
    const areaHost = h("span");
    const makeAreaSel = () => {
      areaHost.textContent = "";
      areaHost.append(
        ui.select({
          label: "Bereich",
          options: areaOptions(prefs.assignment),
          value: area(),
          onChange: (v) => {
            prefs.area = v;
            savePrefs(prefs);
            next();
          },
        })
      );
    };
    makeAreaSel();
    const asgSel = assignmentSwitch(prefs, () => {
      makeAreaSel();
      next();
    });
    const kindSel = ui.select({
      label: "Art",
      options: [{ value: "alle", label: "alle" }, ...Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))],
      value: prefs.kind,
      onChange: (v) => {
        prefs.kind = v;
        savePrefs(prefs);
        next();
      },
    });
    const lang = langSwitch(prefs, "lang", () => show(current, { keepReveal: true }));
    const timerToggle = ui.toggle({
      label: "30-Sekunden-Timer",
      value: prefs.timer,
      onChange: (on) => {
        prefs.timer = on;
        savePrefs(prefs);
        show(current, { keepReveal: revealed });
      },
    });
    const cardBox = h("div", { style: { border: "1px solid var(--line)", borderRadius: "10px", padding: "12px 14px", background: "var(--panel-2)" } });
    const status = h("div", { style: { fontSize: "13px", color: "var(--muted)" } });

    ctx.text.append(
      ui.p("Eine Frage nach der anderen. Antworte <b>laut</b>, bevor du aufdeckst. Tasten: <span class='kbd'>Leertaste</span> deckt auf, <span class='kbd'>1</span> <span class='kbd'>2</span> <span class='kbd'>3</span> bewerten."),
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" } }, asgSel, areaHost, kindSel, lang, timerToggle),
      cardBox,
      status
    );

    function updateStatus() {
      const p = pool();
      const left = Math.max(0, GOAL - state.counts.karten);
      status.innerHTML = `In dieser Auswahl: ${p.length} Karten, davon ${dueCount(state, p)} fällig. Bewertet seit dem Öffnen: ${session}, insgesamt: ${state.counts.karten}.` + (left ? ` Noch ${left} Bewertungen bis zum Haken für diesen Schritt.` : "");
    }

    function drawBoard() {
      ctx.board.textContent = "";
      const e = current;
      if (!e) return;
      const lng = prefs.lang;
      if (revealed) {
        ctx.board.append(keywordCard(e, lng));
        if (e.code) ctx.board.append(ctx.code.show({ file: e.code.file, from: e.code.anchor, lines: e.code.lines || null, mark: e.code.mark || [], title: "Im Code", maxHeight: 340 }));
      } else {
        ctx.board.append(ui.card({ title: "Checkliste" }, ui.p("Die Stichworte erscheinen, wenn du aufdeckst. Überleg vorher: Welche 3 bis 5 Punkte gehören in deine Antwort?")));
      }
      const p = pool();
      ctx.board.append(ui.card({ title: "Leitner-Boxen in dieser Auswahl (grau = neu, rot = Box 1 … grün = Box 5)" }, boxBar(boxCounts(state, p))));
    }

    function show(e, { keepReveal = false } = {}) {
      if (timer) timer.dispose();
      timer = null;
      cardBox.textContent = "";
      current = e;
      if (!keepReveal) revealed = false;
      if (!e) {
        cardBox.append(ui.p("In dieser Auswahl gibt es keine Karten. Wähle einen anderen Bereich oder eine andere Art."));
        ctx.board.textContent = "";
        updateStatus();
        return;
      }
      const lng = prefs.lang;
      cardBox.append(metaLine(state, e), questionText(e, lng));
      if (!revealed) {
        if (prefs.timer) {
          timer = countdown(30, { label: "Antwortzeit" });
          cardBox.append(timer);
          timer.start();
        }
        cardBox.append(ui.p("Antworte jetzt laut, als säßest du schon in der Präsentation. Dann deck auf.", { style: { color: "var(--muted)", fontSize: "14px" } }), ui.buttons(ui.button("Antwort zeigen", reveal, { variant: "primary" }), ui.button("Überspringen", () => next(), { variant: "secondary" })));
      } else {
        cardBox.append(answerBox(e, lng), h("div", { style: { margin: "10px 0 0" } }, ratingButtons(onRate)), h("div", { style: { marginTop: "8px", fontSize: "14px" } }, "Nachlesen: ", chapterLink(ctx, e.chapter)));
      }
      drawBoard();
      updateStatus();
    }

    function reveal() {
      if (!current || revealed) return;
      revealed = true;
      show(current, { keepReveal: true });
    }

    function onRate(r) {
      if (!current || !revealed) return;
      rate(state, current.id, r);
      state.counts.karten++;
      session++;
      saveState(state);
      if (state.counts.karten >= GOAL) ctx.done();
      next();
    }

    function next() {
      lastId = current ? current.id : lastId;
      const p = pool();
      let e = null;
      if (prefs.focusId) {
        e = p.find((x) => x.id === prefs.focusId) || bank.byId.get(prefs.focusId) || null;
        prefs.focusId = "";
        savePrefs(prefs);
      }
      e = e || pickNext(state, p, lastId);
      setScene(ctx, e, { asg: prefs.assignment });
      show(e);
    }

    onKeys(ctx, (ev) => {
      if (ev.key === " " && !revealed) {
        ev.preventDefault();
        reveal();
      } else if (revealed && ["1", "2", "3"].includes(ev.key)) {
        ev.preventDefault();
        onRate({ 1: "ok", 2: "mid", 3: "bad" }[ev.key]);
      }
    });

    if (state.counts.karten >= GOAL) ctx.done();
    next();
    return () => timer && timer.dispose();
  },
};
