// Trainer step 4: explain a real code excerpt line by line.
import { rate, saveState, pickNext, metaLine, keywordCard, setScene, chapterLink, analyseCode, findCallers, forAssignment, asgOf, taskShort, taskLabel } from "./10-trainer-core.js";
import { boot, langSwitch, ratingButtons, answerBox, questionText, onKeys, assignmentSwitch } from "./10-trainer-common.js";
import { analyseCvCode, findCvCallers, CV_ENTRY } from "./10-trainer-a3.js";

const GOAL = 5;
const ORDER = { C: 0, B: 1, A: 2 };
const rank = (e) => (asgOf(e) === 3 ? 10 : 0) + (ORDER[e.part] || 0);

export default {
  id: "code",
  title: "Code erklären",
  async mount(ctx) {
    const { ui } = ctx;
    const h = ui.h;
    const b = await boot(ctx);
    if (!b) return;
    const { bank, state, prefs } = b;
    const pool = () => forAssignment(bank.list, prefs.assignment).filter((e) => e.kind === "code").sort((x, y) => rank(x) - rank(y));
    let current = null, revealed = false, lastId = "", view = null;

    const selHost = h("span");
    let sel = null;
    const makeSel = () => {
      selHost.textContent = "";
      sel = ui.select({
        label: "Ausschnitt",
        options: pool().map((e) => ({ value: e.id, label: `${prefs.assignment === "beide" ? taskShort(e.task) : taskLabel(e.task)} · ${e.id.replace(/^(A3-)?K-/, "")}` })),
        value: current ? current.id : "",
        onChange: (id) => {
          const e = pool().find((x) => x.id === id);
          setScene(ctx, e, { asg: prefs.assignment });
          show(e);
        },
      });
      selHost.append(sel);
    };
    makeSel();
    const asgSel = assignmentSwitch(prefs, () => {
      current = null;
      makeSel();
      next();
    });
    const lang = langSwitch(prefs, "lang", () => show(current, true));
    const box = h("div", { style: { border: "1px solid var(--line)", borderRadius: "10px", padding: "12px 14px", background: "var(--panel-2)" } });
    const status = h("div", { style: { fontSize: "13px", color: "var(--muted)" } });
    ctx.text.append(
      ui.p("Rechts steht ein Ausschnitt aus eurem abgegebenen Code, mit den echten Zeilennummern. Erklär ihn laut, so wie in der Präsentation:"),
      h(
        "ol",
        { style: { margin: "0 0 8px", paddingLeft: "22px" } },
        h("li", {}, "Wozu gibt es die Funktion?"),
        h("li", {}, "Was passiert in jeder Zeile?"),
        h("li", { html: "Was liest sie, was schreibt sie (Assignment 2: <code>gv</code>-Variablen; Assignment 3: Parameter und globale Werte)?" }),
        h("li", {}, "Wer ruft sie auf, was ruft sie auf?")
      ),
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" } }, asgSel, selHost, lang),
      box,
      status
    );

    function updateStatus() {
      const left = Math.max(0, GOAL - state.counts.code);
      status.textContent = `Erklärte Ausschnitte insgesamt: ${state.counts.code}.` + (left ? ` Noch ${left} bis zum Haken.` : "") + (prefs.assignment === "2" ? " Teil C kommt zuerst dran." : "");
    }

    async function analysisCard(e, el) {
      const card = ui.card({ title: "Aus dem Code gelesen (automatisch)" }, ui.p("Lese den Ausschnitt …"));
      ctx.board.append(card);
      const range = await el.ready;
      if (!ctx.active || current !== e || !range) return;
      const all = await ctx.code.loadFile(e.code.file);
      if (!ctx.active || current !== e) return;
      const list = (xs) => (xs.length ? xs.map((x) => `<code>${x}</code>`).join(", ") : "–");
      card.lastChild.remove();
      if (e.code.file === "cv_control.cpp") return cvRows(card, el, all, range, list);
      const a = analyseCode(el.lines || []);
      const callers = a.name ? findCallers(all, a.name, range[0]) : [];
      card.append(
        ui.valueTable({
          rows: [
            ["liest", list(a.reads.map((v) => "gv." + v))],
            ["schreibt", list(a.writes.map((v) => "gv." + v))],
            ["ruft auf", list(a.calls)],
            ["wird aufgerufen von", callers.length ? callers.map((c) => `<code>${c.fn}</code> (Z. ${c.line})`).join(", ") : "–"],
          ],
        })
      );
      if (e.code.file === "forwardkinematics.cpp") card.append(ui.p("Teil A benutzt keine <code>gv</code>-Variablen, sondern die Member der Klasse (<code>angles</code>, <code>l1</code> …).", { style: { fontSize: "13px", color: "var(--muted)", marginTop: "6px" } }));
    }

    // cv_control.cpp has no gv variables: parameters, global values set by initVisualServoing, constants
    function cvRows(card, el, all, range, list) {
      const a = analyseCvCode(el.lines || []);
      const callers = a.name ? findCvCallers(all, a.name, range[0]) : [];
      const callerText = callers.map((c) => `<code>${c.fn}</code> (Z. ${c.line})`);
      if (CV_ENTRY[a.name]) callerText.push("<code>cv_main.cpp</code> (Bildschleife der Vorlage, 10 Hz)");
      const rows = [];
      if (a.name) rows.push(["Parameter", list(a.params)]);
      rows.push(["globale Werte", list(a.globals)], ["Konstanten", list(a.consts)], ["ruft auf", list(a.calls)]);
      if (a.name) rows.push(["wird aufgerufen von", callerText.length ? callerText.join(", ") : "–"]);
      card.append(ui.valueTable({ rows }));
      const notes = ["In <code>cv_control.cpp</code> gibt es keine <code>gv</code>-Variablen. Die Kameraparameter setzt <code>initVisualServoing</code> aus <code>cv_main.cpp</code> in globale Werte (<code>f</code>, <code>dt</code>, <code>t0</code> …)."];
      if (a.shadowed.length) notes.push(`Achtung: ${list(a.shadowed)} ist hier ein Parameter und verdeckt die globale Variable mit demselben Namen.`);
      card.append(...notes.map((t) => ui.p(t, { style: { fontSize: "13px", color: "var(--muted)", marginTop: "6px" } })));
    }

    function show(e, keep = false) {
      if (!e) {
        box.textContent = "";
        box.append(ui.p("In dieser Auswahl gibt es keine Code-Ausschnitte."));
        ctx.board.textContent = "";
        return;
      }
      current = e;
      if (!keep) revealed = false;
      sel.value = e.id;
      box.textContent = "";
      box.append(metaLine(state, e), questionText(e, prefs.lang));
      if (!revealed) box.append(ui.buttons(ui.button("Erklärung zeigen", reveal, { variant: "primary" }), ui.button("Anderer Ausschnitt", next)));
      else box.append(answerBox(e, prefs.lang), h("div", { style: { margin: "8px 0" } }, "Nachlesen: ", chapterLink(ctx, e.chapter)), ratingButtons(onRate));
      ctx.board.textContent = "";
      view = ctx.code.show({ file: e.code.file, from: e.code.anchor, lines: e.code.lines || null, mark: revealed ? e.code.mark || [] : [], maxHeight: 420 });
      ctx.board.append(view);
      if (revealed) {
        analysisCard(e, view);
        ctx.board.append(keywordCard(e, prefs.lang));
      }
      updateStatus();
    }

    function reveal() {
      if (!current || revealed) return;
      revealed = true;
      show(current, true);
    }

    function onRate(r) {
      if (!current || !revealed) return;
      rate(state, current.id, r);
      state.counts.code++;
      saveState(state);
      if (state.counts.code >= GOAL) ctx.done();
      next();
    }

    function next() {
      lastId = current ? current.id : lastId;
      const e = pickNext(state, pool(), lastId, { preferPart: prefs.assignment === "2" ? "C" : null });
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

    if (state.counts.code >= GOAL) ctx.done();
    next();
  },
};
