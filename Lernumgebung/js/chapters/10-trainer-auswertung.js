// Trainer step 6: statistics per task, weakest cards, reset.
import { TASKS, TASKS3, TASK_TITLES, CHAPTER_OF, INTERVAL, boxCounts, boxBar, weakest, resetState, savePrefs, setScene, badge, BOX_COLORS, forAssignment, taskLabel, taskShort } from "./10-trainer-core.js";
import { boot, assignmentSwitch } from "./10-trainer-common.js";

export default {
  id: "auswertung",
  title: "Auswertung",
  async mount(ctx) {
    const { ui } = ctx;
    const h = ui.h;
    const b = await boot(ctx);
    if (!b) return;
    const { bank, state, prefs } = b;
    const summary = h("div");
    ctx.text.append(
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center", marginBottom: "4px" } }, h("span", { style: { fontWeight: "600" } }, "Auswertung für"), assignmentSwitch(prefs, render)),
      summary,
      ui.p("So funktionieren die Boxen: „Gewusst“ schiebt eine Karte eine Box weiter, „Nicht gewusst“ zurück in Box 1, „Unsicher“ lässt sie liegen. Je höher die Box, desto später kommt die Karte wieder:"),
      h(
        "div",
        { style: { display: "flex", flexWrap: "wrap", gap: "6px" } },
        [1, 2, 3, 4, 5].map((k) => h("span", { style: { fontSize: "13px", borderRadius: "6px", padding: "2px 8px", background: BOX_COLORS[k] + "66" } }, `Box ${k}: nach ${INTERVAL[k]} Karten`))
      ),
      ui.buttons(
        ui.button("Weiter üben", () => ctx.goStep(1), { variant: "primary" }),
        ui.button("Fortschritt des Trainers zurücksetzen", () => {
          if (!window.confirm("Alle Bewertungen, Leitner-Boxen und Prüfungen des Trainers löschen (beide Assignments)? Das lässt sich nicht rückgängig machen. Die Haken der anderen Kapitel bleiben.")) return;
          resetState();
          location.reload();
        })
      )
    );

    function taskTable(title, tasks) {
      const rows = tasks.map((t) => {
        const list = bank.list.filter((e) => e.task === t);
        const c = boxCounts(state, list);
        return [
          `<a href="#/${CHAPTER_OF[t]}/0">${taskLabel(t)}</a>`,
          h("span", { style: { textAlign: "left", display: "block" }, html: ui.rich(TASK_TITLES[t]) }),
          String(list.length),
          ...c.map(String),
          boxBar(c, "110px"),
        ];
      });
      return ui.card({ title: `${title}: Stand pro Aufgabe (Anzahl Karten pro Box)` }, h("div", { style: { overflowX: "auto" } }, ui.valueTable({ head: ["", "Thema", "Karten", "neu", "1", "2", "3", "4", "5", ""], rows })));
    }

    function render() {
      const asg = prefs.assignment;
      const list = forAssignment(bank.list, asg);
      setScene(ctx, null, { neutral: true, asg });
      const seen = list.filter((e) => state.cards[e.id]);
      const solid = list.filter((e) => state.cards[e.id] && state.cards[e.id].box >= 3);
      const ratings = list.reduce((n, e) => n + ((state.cards[e.id] && state.cards[e.id].n) || 0), 0);
      const which = asg === "beide" ? "in beiden Assignments" : "in Assignment " + asg;
      summary.textContent = "";
      summary.append(ui.p(`${which[0].toUpperCase() + which.slice(1)} hast du <b>${ratings}</b> Bewertungen abgegeben und <b>${seen.length} von ${list.length}</b> Karten schon einmal gesehen. ${solid.length} Karten liegen in Box 3 oder höher.`));

      ctx.board.textContent = "";
      if (asg !== "3") ctx.board.append(taskTable("Assignment 2", TASKS));
      if (asg !== "2") ctx.board.append(taskTable("Assignment 3", TASKS3));

      const weak = weakest(state, list, 5);
      ctx.board.append(
        ui.card(
          { title: "Die fünf schwächsten Karten" },
          weak.length
            ? h(
                "div",
                { style: { display: "flex", flexDirection: "column", gap: "8px" } },
                weak.map((e) => {
                  const s = state.cards[e.id];
                  return h(
                    "div",
                    { style: { display: "flex", gap: "10px", alignItems: "flex-start", justifyContent: "space-between", borderBottom: "1px solid var(--line)", paddingBottom: "6px" } },
                    h("div", {}, badge(taskShort(e.task)), badge("Box " + s.box), h("span", { style: { fontSize: "12.5px", color: "var(--muted)" } }, `${s.bad || 0}× nicht gewusst, ${s.mid || 0}× unsicher`), h("div", { html: ui.rich(e.q_de) })),
                    ui.button("Üben", () => {
                      prefs.focusId = e.id;
                      savePrefs(prefs);
                      ctx.goStep(1);
                    }, { variant: "small" })
                  );
                })
              )
            : ui.p("Noch keine schwachen Karten – oder du hast noch nichts bewertet.")
        )
      );

      const ex = state.exams.filter((x) => asg === "beide" || (x.asg || "2") === asg || x.asg === "beide").slice(-5).reverse();
      ctx.board.append(
        ui.card(
          { title: "Letzte Prüfungssimulationen" },
          ex.length
            ? ui.valueTable({
                head: ["Datum", "Assignment", "Sprache", "Fragen", "sicher / unsicher / nicht", "schwach"],
                rows: ex.map((x) => [new Date(x.date).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }), x.asg === "beide" ? "2 und 3" : x.asg || "2", (x.lang || "").toUpperCase(), String(x.n), `${x.ok} / ${x.mid} / ${x.bad}`, (x.weak || []).map(taskShort).join(", ") || "–"]),
              })
            : ui.p("Noch keine.")
        )
      );
    }

    render();
    ctx.done();
  },
};
