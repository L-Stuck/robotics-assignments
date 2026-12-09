// Trainer step 3: number drill (type the value, immediate feedback).
import { rate, saveState, savePrefs, pickNext, parseValues, checkField, formatAnswer, metaLine, setScene, boxOf, chapterLink, RATING_COLORS, forAssignment, asgOf, taskShort } from "./10-trainer-core.js";
import { boot, langSwitch, answerBox, questionText, assignmentSwitch } from "./10-trainer-common.js";

const GOAL = 10;

export default {
  id: "zahlen",
  title: "Zahlen-Drill",
  async mount(ctx) {
    const { ui } = ctx;
    const h = ui.h;
    const b = await boot(ctx);
    if (!b) return;
    const { bank, state, prefs } = b;
    let current = null, checked = false, inputs = [], lastId = "", actions = null;
    const round = []; // { e, result }

    // "only part C" only concerns Assignment 2
    const pool = () => forAssignment(bank.list, prefs.assignment).filter((e) => e.kind === "zahl" && (!prefs.drillOnlyC || asgOf(e) === 3 || e.part === "C"));
    const onlyC = ui.toggle({
      label: "Nur Zahlen aus Teil C (Assignment 2)",
      value: prefs.drillOnlyC,
      onChange: (on) => {
        prefs.drillOnlyC = on;
        savePrefs(prefs);
        next();
      },
    });
    const lang = langSwitch(prefs, "lang", () => show(current));
    const asgSel = assignmentSwitch(prefs, () => {
      onlyC.style.display = prefs.assignment === "3" ? "none" : "";
      next();
    });
    onlyC.style.display = prefs.assignment === "3" ? "none" : "";
    const box = h("div", { style: { border: "1px solid var(--line)", borderRadius: "10px", padding: "12px 14px", background: "var(--panel-2)" } });
    const score = h("div", { style: { fontSize: "13px", color: "var(--muted)" } });
    ctx.text.append(
      ui.p("Die Zahlen, die du auswendig wissen solltest: Gains, Zeiten, Grenzen, Fehler, Kameraparameter. Tipp den Wert ein und drück <span class='kbd'>Enter</span>."),
      ui.p("Mehrere Werte trennst du mit Leerzeichen oder <code>/</code> (z. B. <code>3000/1350/300</code>). $\\pi$ darfst du als <code>pi</code> schreiben (z. B. <code>pi/4</code>). Ohne Einheit.", { style: { fontSize: "14px", color: "var(--muted)" } }),
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" } }, asgSel, onlyC, lang),
      box,
      score
    );

    function drawScore() {
      const ok = round.filter((r) => r.result === "ok").length;
      const left = Math.max(0, GOAL - state.counts.zahlen);
      score.textContent = `Diese Runde: ${ok} von ${round.length} richtig. Insgesamt geübt: ${state.counts.zahlen}.` + (left ? ` Noch ${left} bis zum Haken.` : "");
    }

    function drawBoard() {
      ctx.board.textContent = "";
      const rows = round.slice().reverse().slice(0, 12).map((r) => [
        `<span style="color:${RATING_COLORS[r.result]};font-weight:700">${r.result === "ok" ? "✓" : r.result === "mid" ? "½" : "✗"}</span> ${taskShort(r.e.task)}`,
        ui.h("span", { style: { textAlign: "left", display: "block" }, html: ui.rich(prefs.lang === "en" ? r.e.q_en : r.e.q_de) }),
      ]);
      ctx.board.append(ui.card({ title: "Deine Runde" }, rows.length ? ui.valueTable({ head: ["", "Frage"], rows }) : ui.p("Noch nichts beantwortet.")));
      const shaky = pool().filter((e) => state.cards[e.id] && boxOf(state, e.id) <= 1);
      ctx.board.append(
        ui.card(
          { title: "Zahlen, die noch wackeln (Box 1)" },
          shaky.length ? ui.h("ul", { style: { margin: 0, paddingLeft: "18px" } }, shaky.map((e) => ui.h("li", { html: taskShort(e.task) + ": " + ui.rich(e.q_de) }))) : ui.p("Keine – oder noch nicht geübt.")
        )
      );
    }

    function show(e) {
      box.textContent = "";
      current = e;
      checked = false;
      inputs = [];
      if (!e) {
        box.append(ui.p("Keine Zahlen in dieser Auswahl."));
        return;
      }
      box.append(metaLine(state, e), questionText(e, prefs.lang));
      const grid = h("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto", gap: "6px 10px", alignItems: "center", margin: "6px 0 10px" } });
      for (const f of e.drill.fields) {
        const inp = h("input", { type: "text", autocomplete: "off", spellcheck: "false", placeholder: f.answer.length > 1 ? f.answer.length + " Werte" : "Wert", style: { border: "1px solid var(--line-strong)", borderRadius: "7px", padding: "4px 8px", fontFamily: "var(--mono)", minWidth: "0" } });
        inp.addEventListener("keydown", (ev) => {
          if (ev.key !== "Enter") return;
          ev.preventDefault();
          if (checked) next();
          else check();
        });
        const fb = h("div", { style: { gridColumn: "1 / 4", fontSize: "13.5px", marginTop: "-2px" }, hidden: true });
        inputs.push({ f, inp, fb });
        grid.append(h("span", {}, ui.tex(f.label)), inp, h("span", { style: { color: "var(--muted)", fontSize: "13px" } }, f.unit || ""), fb);
      }
      actions = ui.buttons(ui.button("Prüfen", () => check(), { variant: "primary" }), ui.button("Weiß ich nicht", () => check(true)));
      box.append(grid, actions);
      setTimeout(() => inputs[0] && inputs[0].inp.isConnected && inputs[0].inp.focus(), 0);
      drawScore();
      drawBoard();
    }

    function check(giveUp = false) {
      if (!current || checked) return;
      checked = true;
      if (actions) actions.remove();
      let good = 0;
      for (const { f, inp, fb } of inputs) {
        const ok = !giveUp && checkField(f, parseValues(inp.value, f.answer.length));
        if (ok) good++;
        inp.disabled = true;
        inp.style.borderColor = ok ? "var(--ok)" : "var(--no)";
        inp.style.background = ok ? "var(--ok-soft)" : "var(--no-soft)";
        fb.hidden = false;
        fb.innerHTML = (ok ? "<b style='color:var(--ok)'>Richtig.</b> " : "<b style='color:var(--no)'>Richtig wäre:</b> ") + ui.rich("$" + f.label + "$") + " = " + formatAnswer(f);
      }
      const result = good === inputs.length ? "ok" : good > 0 ? "mid" : "bad";
      rate(state, current.id, result);
      state.counts.zahlen++;
      saveState(state);
      round.push({ e: current, result });
      if (state.counts.zahlen >= GOAL) ctx.done();
      box.append(h("div", { style: { marginTop: "10px" } }, answerBox(current, prefs.lang)), h("div", { style: { margin: "8px 0" } }, "Nachlesen: ", chapterLink(ctx, current.chapter)), ui.buttons(ui.button("Nächste Zahl (Enter)", next, { variant: "primary" })));
      const btns = box.querySelectorAll("button.ui-btn-primary");
      if (btns.length) btns[btns.length - 1].focus();
      drawScore();
      drawBoard();
    }

    function next() {
      lastId = current ? current.id : lastId;
      const e = pickNext(state, pool(), lastId);
      setScene(ctx, e, { asg: prefs.assignment });
      show(e);
    }

    if (state.counts.zahlen >= GOAL) ctx.done();
    next();
  },
};
