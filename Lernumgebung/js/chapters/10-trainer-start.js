// Trainer step 1: what to expect, overview of the question bank per task.
import { TASKS, TASKS3, TASK_TITLES, CHAPTER_OF, mastery, progressBar, setScene, forAssignment, taskLabel, isTask3 } from "./10-trainer-core.js";
import { boot, assignmentSwitch } from "./10-trainer-common.js";

export default {
  id: "start",
  title: "Was dich in der Präsentation erwartet",
  async mount(ctx) {
    const { ui } = ctx;
    const h = ui.h;
    const b = await boot(ctx);
    if (!b) return;
    const { bank, state, prefs } = b;
    const intro = h("div");
    ctx.text.append(
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center", marginBottom: "4px" } }, h("span", { style: { fontWeight: "600" } }, "Üben für"), assignmentSwitch(prefs, render)),
      intro
    );

    function introA2() {
      const mine = bank.list.filter((e) => e.assignment === 2 && e.part === "C");
      return [
        ui.p("<b>Assignment 2:</b> Laut Aufgabenblatt muss <b>jedes</b> Gruppenmitglied „high level“-Fragen zu <b>allen</b> Aufgaben beantworten können. Dazu kommen Fragen zur Implementierung der Aufgaben, bei denen dein Name in der Contribution-Tabelle steht. Bei dir sind das <b>C1 bis C5</b>: Kreis, Regler im Arbeitsraum, Gains, Parabolic Blends und Bonus."),
        ui.p(`Zu Assignment 2 gibt es <b>${forAssignment(bank.list, "2").length} Fragen</b>, davon ${mine.length} zu deinem Teil C. Sie kommen aus euren Spickzetteln, die Zahlen aus dem Bericht, die Ausschnitte aus dem abgegebenen Code.`),
      ];
    }
    function introA3() {
      return [
        ui.p("<b>Assignment 3:</b> Auch hier muss <b>jedes</b> Gruppenmitglied „high level“-Fragen zu <b>allen</b> Aufgaben beantworten können (Teil A Regelungstheorie, Teil B Visual Servoing). Die Fragen zur Implementierung richten sich nach der Contribution-Tabelle mit den Spalten B2, B3, B4 und B5. Sie ist noch nicht ausgefüllt, deshalb übst du alle Aufgaben gleich."),
        ui.p(`Zu Assignment 3 gibt es <b>${forAssignment(bank.list, "3").length} Fragen</b>. Inhalt und Zahlen kommen aus dem Bericht, die Ausschnitte aus <code>cv_control.cpp</code>. Was nur eine eigene Messung ist, steht in der Antwort als „in unserem Test“.`),
      ];
    }

    function render() {
      const asg = prefs.assignment;
      setScene(ctx, null, { neutral: true, asg });
      intro.textContent = "";
      intro.append(
        ...(asg === "3" ? introA3() : asg === "2" ? introA2() : [...introA2(), ...introA3()]),
        ui.p("Die Präsentation kann auf Englisch sein. Deshalb gibt es jede Frage und jede Antwort auf Deutsch und auf Englisch."),
        ui.callout("merke", "So übst du: Frage lesen → <b>laut</b> antworten → Musterantwort und Stichworte vergleichen → ehrlich bewerten. Was du nicht wusstest, kommt bald wieder, was sitzt, nur noch selten (Leitner-Boxen). Die Auswahl oben gilt für alle Übungsarten."),
        h("div", { style: { fontWeight: "600", marginTop: "14px" } }, "Die Übungsarten"),
        ui.buttons(
          ui.button("Karteikarten", () => ctx.goStep(1), { variant: "primary" }),
          ui.button("Zahlen-Drill", () => ctx.goStep(2)),
          ui.button("Code erklären", () => ctx.goStep(3)),
          ui.button("Prüfungssimulation", () => ctx.goStep(4)),
          ui.button("Auswertung", () => ctx.goStep(5))
        )
      );
      ctx.board.textContent = "";
      if (asg !== "3") ctx.board.append(taskTable("Assignment 2", TASKS));
      if (asg !== "2") ctx.board.append(taskTable("Assignment 3", TASKS3));
      ctx.board.append(ui.callout("bericht", "„Stand“ ist der Mittelwert der Leitner-Boxen (0 = neu, 5 = sitzt). Der Link beim Thema führt ins passende Kapitel. Wo Spickzettel und Bericht voneinander abweichen, gilt der Bericht."));
    }

    function taskTable(title, tasks) {
      const rows = tasks.map((t) => {
        const list = bank.list.filter((e) => e.task === t);
        const m = mastery(state, list);
        const nZ = list.filter((e) => e.kind === "zahl").length;
        const nC = list.filter((e) => e.kind === "code").length;
        const mineTask = !isTask3(t) && t[0] === "C";
        const link = `<a href="#/${CHAPTER_OF[t]}/0">${TASK_TITLES[t]}</a>`;
        return [
          mineTask ? `<b>${taskLabel(t)}</b>` : taskLabel(t),
          h("span", { style: { display: "block", textAlign: "left" }, html: ui.rich(link + (mineTask ? " <span style='color:var(--accent);font-size:12px'>· dein Teil</span>" : "")) }),
          String(list.length),
          `${nZ} / ${nC}`,
          h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } }, progressBar(m, "var(--ok)", "90px"), h("span", { style: { fontSize: "12.5px", color: "var(--muted)" } }, Math.round(100 * m) + " %")),
        ];
      });
      const table = ui.valueTable({ head: ["Aufgabe", "Thema", "Fragen", "Zahl / Code", "Stand"], rows });
      return ui.card({ title: `${title}: Fragen pro Aufgabe und wie gut sie sitzen` }, h("div", { style: { overflowX: "auto" } }, table));
    }

    render();
    ctx.done();
  },
};
