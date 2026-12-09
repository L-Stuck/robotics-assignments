// Chapter 11, steps 4 to 6: one round of the vision loop, the two clocks, deliverables and tasks.
import { BLOCKS, drawFlow } from "./11-a3-ablauf.js";
import { chLabel, chTitle, jumpButton, label, caption } from "./11-a3-szene.js";
import { themeColors, themed } from "../core/colors.js";

// three moments of the recording as examples for the live numbers
const EXAMPLES = [
  { value: "start", label: "kurz nach der Farbwahl", t: 0 },
  { value: "seite", label: "Ebene zur Seite", t: 18.5 },
  { value: "grenze", label: "an der Grenze", t: 40 },
];

const STEP_RUNDE = {
  id: "runde",
  title: "Eine Runde der Bildschleife",
  async mount(ctx) {
    const { ui } = ctx;
    const V = ctx.vision;
    const stage = ctx.stage.custom();
    let selected = 2;
    let rects = [];
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        rects = drawFlow(g, w, h, selected, chLabel);
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    const detail = ui.h("div", {});
    const codeBox = ui.h("div", {});
    const loading = ui.p("Lade die Aufnahme <code>data/a3_servo.json</code> …");
    ctx.text.append(
      ui.p("Alle 0.1 s läuft eine Runde. Die Vorlage holt das Bild, unsere Funktionen in <code>cv_control.cpp</code> machen daraus einen Befehl. <b>Klick auf einen Block</b> im Ablaufbild."),
      loading
    );
    const run = await V.loadServoRun();
    if (!ctx.active) return;
    loading.remove();

    const pick = (t) => {
      let i = run.indexAt(t);
      while (i < run.n - 1 && !run.found[i]) i++;
      return run.at(i);
    };
    let sample = pick(0);
    let r = null;
    const compute = () => {
      r = V.controlStep({ circle: { u: sample.u, v: sample.v, d: sample.d }, x: sample.x, quat: sample.quat });
    };
    function show() {
      const b = BLOCKS[selected];
      detail.textContent = "";
      detail.append(
        ui.card(
          { title: `${selected + 1}. ${b.title}` },
          ui.p(b.text(r, V.CAM)),
          b.ch ? ui.buttons(jumpButton(ctx, b.ch)) : ui.p("<i>Kein eigenes Kapitel: Das macht die Vorlage.</i>")
        )
      );
      codeBox.textContent = "";
      if (b.code) codeBox.append(ctx.code.show(Object.assign({ file: "cv_control.cpp", maxHeight: 300 }, b.code)));
      else codeBox.append(ui.callout("code", "Dieser Teil steht in <code>cv_main.cpp</code> bzw. <code>control.cpp</code> der Vorlage und gehört nicht zur Abgabe."));
      view.redraw();
    }
    const exSwitch = ui.segmented({
      options: EXAMPLES.map((e) => ({ value: e.value, label: e.label })),
      value: "start",
      onChange: (v) => {
        sample = pick(EXAMPLES.find((e) => e.value === v).t);
        compute();
        show();
      },
    });
    const blockSelect = ui.select({
      label: "Block",
      options: BLOCKS.map((b, i) => ({ value: String(i), label: `${i + 1}. ${b.title}` })),
      value: String(selected),
      onChange: (v) => {
        selected = Number(v);
        show();
      },
    });
    view.canvas.style.cursor = "pointer";
    view.canvas.addEventListener("click", (ev) => {
      const [px, py] = view.toLocal(ev);
      const hit = rects.find((q) => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h);
      if (!hit) return;
      selected = hit.i;
      blockSelect.value = String(selected);
      show();
    });

    ctx.text.append(
      ui.p("Zahlen aus einem Bild der Aufnahme:"),
      exSwitch,
      blockSelect,
      detail,
      ui.quiz({
        question: "Welche Größe muss bekannt sein, bevor die Bild-Jacobi-Matrix $J_I$ aufgestellt werden kann?",
        options: ["die Tiefe $z$ des Kreises", "das Quaternion der Hand", "der goto-Befehl der letzten Runde"],
        correct: 0,
        hints: ["", "Das Quaternion braucht man erst danach, für die Drehung in die Basis.", "Der alte Befehl spielt keine Rolle, jede Runde fängt beim neuen Bild an."],
        explain: "In $J_I$ steht $z$ in jedem Element ($-f/z$, $u/z$, $fD/z^2$). Darum kommt erst <code>estimateCircleDepth</code>, dann <code>getImageJacobianCFToFF</code>.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      codeBox,
      ui.callout("bericht", "Bericht A3, Teil B, Tasks 2 bis 5, in derselben Reihenfolge wie die Blöcke 3 bis 8."),
      ui.callout("beobachtung", "Die Zahlen rechnet die Lernumgebung mit denselben Formeln wie <code>controlRobot</code> aus dem Kreis, der Position und dem Quaternion der Aufnahme. Die Befehle stimmen mit dem Log des Simulators im Mittel auf 0.3 mm überein.")
    );
    compute();
    show();
  },
};

// error over time: vision loop every dt, robot follows its target quickly (time constant tauRobot)
function clockModel(t0, dt = 0.1, tEnd = 1.5, tauRobot = 0.025) {
  const h = 0.002;
  const out = { t: [], e: [], target: [], rounds: [] };
  let e = 1, target = 1;
  for (let k = 0; k * h <= tEnd + 1e-9; k++) {
    const t = k * h;
    if (k % Math.round(dt / h) === 0) {
      target = e - (dt / t0) * e;   // step = (error / t0) * dt
      out.rounds.push({ t, e, target });
    }
    out.t.push(t); out.e.push(e); out.target.push(target);
    e += (target - e) * (1 - Math.exp(-h / tauRobot));
  }
  return out;
}

const STEP_TAKTE = {
  id: "takte",
  title: "Zwei Takte: Bildschleife und Roboterregler",
  mount(ctx) {
    const { ui } = ctx;
    const stage = ctx.stage.custom();
    const st = { t0: 0.3 };
    let model = clockModel(st.t0);
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = themeColors();
        const left = 46, right = w - 12, laneH = 22;
        const tx = (t) => left + (t / 1.5) * (right - left);
        caption(g, { x: 0, y: 0, w, h }, "Takte und Fehler über der Zeit (vereinfachtes Modell)");
        // lanes
        const y1 = 30, y2 = y1 + laneH + 6;
        g.fillStyle = T.text;
        g.font = "11.5px system-ui, sans-serif";
        g.textBaseline = "middle";
        g.fillText("Bildschleife: alle 0.1 s ein Bild, ein goto-Befehl", left, y1 - 4);
        model.rounds.forEach((r) => {
          g.fillStyle = T.force;
          g.beginPath(); g.arc(tx(r.t), y1 + 8, 4, 0, 2 * Math.PI); g.fill();
        });
        g.fillStyle = themed("#2a78d633", "bg");
        g.fillRect(left, y2 + 4, right - left, 10);
        g.fillStyle = T.text;
        g.fillText("Regler des Roboters (gotoControl): rechnet in jedem Takt, viel schneller", left, y2 + 22);
        // error plot
        const top = y2 + 58, bottom = h - 26;
        const ey = (e) => top + (1 - (e + 1) / 2) * (bottom - top);
        g.strokeStyle = T.grid; g.lineWidth = 1;
        [-1, -0.5, 0, 0.5, 1].forEach((e) => { g.beginPath(); g.moveTo(left, ey(e)); g.lineTo(right, ey(e)); g.stroke(); });
        g.fillStyle = T.muted;
        g.textAlign = "right";
        [-1, 0, 1].forEach((e) => g.fillText(e.toFixed(0), left - 6, ey(e)));
        g.textAlign = "left";
        [0, 0.5, 1, 1.5].forEach((t) => {
          g.textAlign = t === 1.5 ? "right" : "left";
          g.fillText(t.toFixed(1) + " s", t === 1.5 ? tx(t) : tx(t) - 8, bottom + 12);
        });
        g.textAlign = "left";
        const line = (ys, color, dash) => {
          g.strokeStyle = color; g.lineWidth = 2; g.setLineDash(dash || []);
          g.beginPath();
          model.t.forEach((t, i) => (i ? g.lineTo(tx(t), ey(ys[i])) : g.moveTo(tx(t), ey(ys[i]))));
          g.stroke(); g.setLineDash([]);
        };
        line(model.target, T.desired, [5, 4]);
        line(model.e, T.actual);
        model.rounds.forEach((r) => {
          g.fillStyle = T.force;
          g.beginPath(); g.arc(tx(r.t), ey(r.e), 3.5, 0, 2 * Math.PI); g.fill();
        });
        label(g, "Fehler (relativ)", [left, top - 14], T.actual);
        label(g, "Ziel des goto-Befehls (gestrichelt)", [left + 120, top - 14], T.desired);
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    const live = ui.tex("", { display: true });
    const update = () => {
      model = clockModel(st.t0);
      const q = 1 - 0.1 / st.t0;
      live.set(`\\frac{\\Delta t}{t_0} = \\frac{0.1}{${st.t0.toFixed(2)}} = ${(0.1 / st.t0).toFixed(2)}, \\qquad e_{k+1} = \\left(1 - \\frac{\\Delta t}{t_0}\\right) e_k = ${q.toFixed(2)}\\, e_k, \\qquad e_6 = ${Math.pow(q, 6).toFixed(3)}\\, e_0`);
      view.redraw();
    };
    const slider = ui.slider({ label: "t_0", min: 0.05, max: 1, step: 0.01, value: st.t0, unit: "s", color: ui.COLORS.force, onInput: (v) => { st.t0 = v; update(); } });

    ctx.text.append(
      ui.p("Zwei Schleifen laufen gleichzeitig. Die <b>Bildschleife</b> (<code>cv_main.cpp</code>) läuft mit 10 Hz und schickt Positionsziele (<code>goto</code>). Der <b>Regler des Roboters</b> (<code>gotoControl</code> in der <code>control.cpp</code> der Vorlage, nicht unser Code) fährt in vielen kleinen Takten dorthin."),
      ui.p("Pro Runde ist der Schritt $\\dot p\\,\\Delta t$ mit $\\dot s = e / t_0$. Also wird pro Runde der Anteil $\\Delta t / t_0$ des Fehlers abgebaut."),
      ui.predict({
        question: "$t_0 = 0.3$ s, $\\Delta t = 0.1$ s. Wie viel vom Fehler bleibt nach einer Runde übrig?",
        options: ["ein Drittel", "zwei Drittel", "nichts"],
        correct: 1,
        answer: "Zwei Drittel. Abgebaut wird $\\Delta t / t_0 = 1/3$, es bleibt $2/3$. Nach 6 Runden (0.6 s) sind es noch $(2/3)^6 \\approx 9$ %.",
      }),
      slider,
      ui.quiz({
        question: "Stell $t_0 = 0.05$ s ein. Was passiert?",
        options: ["Jeder Schritt schießt über das Ziel hinaus, der Fehler springt hin und her", "Der Fehler ist nach einer Runde null", "Der Roboter wird langsamer"],
        correct: 0,
        hints: ["", "Das gilt für $t_0 = \\Delta t = 0.1$ s.", "Kleineres $t_0$ heißt größere Geschwindigkeit."],
        explain: "Mit $\\Delta t / t_0 = 2$ wird doppelt so weit gefahren wie nötig: $e_{k+1} = -e_k$. Darum muss $t_0$ deutlich größer als $\\Delta t$ sein.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Pro Runde, live" }, live),
      ctx.code.show({ file: "cv_control.cpp", from: "PrVector3 vel_f_ff = error_s_ff / t0;", lines: 13, mark: ["PrVector3 vel_f_ff = error_s_ff / t0;", "PrVector3 step_ee_bf = vel_ee_bf * dt;"], title: "controlRobot: Fehler → Geschwindigkeit → Schritt" }),
      ui.callout("code", "In <code>initVisualServoing</code> steht <code>t0 = 0.3;</code> (vorgegeben). <code>cv_main.cpp</code> setzt <code>dt = VISIONLOOP_PERIOD</code> = 0.1 s und schickt höchstens alle 0.08 s einen Befehl."),
      ui.callout("bericht", "Bericht A3, Task 5: $p = p_{current} + \\dot p\\,\\Delta t$. Abschnitt „Test in the simulator“: Nach der Farbwahl ist der Fehler in etwa 2 s weg."),
      ui.callout("beobachtung", "Das Bild ist ein vereinfachtes Modell: Der Roboter erreicht jedes Ziel fast sofort. In der Aufnahme dauert es etwa 2 s statt 0.6 s, vermutlich weil der Roboter das Ziel nicht in jeder Runde ganz erreicht und der Tiefpass in <code>findCircleFeature</code> die Messung verzögert.")
    );
    update();
  },
};

// tasks of the sheet with points, function in cv_control.cpp and chapter
const TASKS = [
  { task: "A (a)", pts: 5, what: "Eigenfrequenz und Dämpfung", code: "nur Rechnung", ch: "k12" },
  { task: "A (b)", pts: 5, what: "PD-Regler", code: "nur Rechnung", ch: "k13" },
  { task: "A (c)", pts: 5, what: "Partitionierung, Coulomb-Reibung", code: "nur Rechnung", ch: "k13" },
  { task: "A (d)", pts: 5, what: "bleibender Fehler", code: "nur Rechnung", ch: "k13" },
  { task: "B1", pts: 15, what: "Tabelle: drei Merkmale", code: "nur Bericht", ch: "k14" },
  { task: "B2 (a)", pts: 10, what: "Kreis finden (Hough)", code: "findCircleFeature", ch: "k15" },
  { task: "B2 (b)", pts: 5, what: "OpenCV- → Feature-Frame", code: "transformFromOpenCVFToFF", ch: "k15" },
  { task: "B3 (a)", pts: 10, what: "Tiefe z", code: "estimateCircleDepth", ch: "k16" },
  { task: "B3 (b)", pts: 10, what: "Brennweite messen", code: "nur Bericht", ch: "k16" },
  { task: "B3 (c)", pts: 10, what: "Bild-Jacobi-Matrix", code: "getImageJacobianCFToFF", ch: "k17" },
  { task: "B4", pts: 10, what: "Kamera → Hand → Basis", code: "transformVelocity…", ch: "k18" },
  { task: "B5", pts: 10, what: "Arbeitsraumgrenze 0.85 m", code: "controlRobot", ch: "k19" },
];

const STEP_ABGABE = {
  id: "abgabe",
  title: "Abgabe und Aufgaben",
  mount(ctx) {
    const { ui } = ctx;
    const stage = ctx.stage.custom();
    let hover = -1;
    let rows = [];
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = themeColors();
        caption(g, { x: 0, y: 0, w, h }, "Punkte je Aufgabe (100 insgesamt; Teil A grau, Teil B blau): Balken anklicken");
        const top = 24, left = 62, right = w - 92;
        const rowH = Math.max(14, Math.min(28, (h - top - 6) / TASKS.length));
        const scale = (right - left) / 15;
        g.font = `${rowH < 18 ? 10.5 : 12}px system-ui, sans-serif`;
        g.textBaseline = "middle";
        rows = TASKS.map((t, i) => {
          const y = top + i * rowH;
          const isA = t.task.startsWith("A");
          g.fillStyle = T.text;
          g.fillText(t.task, 4, y + rowH / 2);
          g.fillStyle = i === hover ? T.force : isA ? T.desired : T.actual;
          g.fillRect(left, y + 3, t.pts * scale, rowH - 6);
          g.fillStyle = T.muted;
          g.fillText(`${t.pts} · ${chLabel(t.ch)}`, left + t.pts * scale + 6, y + rowH / 2);
          return { i, y, h: rowH };
        });
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());
    const rowAt = (ev) => {
      const [, py] = view.toLocal(ev);
      const r = rows.find((q) => py >= q.y && py < q.y + q.h);
      return r ? r.i : -1;
    };
    view.canvas.addEventListener("pointermove", (ev) => {
      const i = rowAt(ev);
      view.canvas.style.cursor = i >= 0 ? "pointer" : "";
      if (i !== hover) { hover = i; view.redraw(); }
    });
    view.canvas.addEventListener("pointerleave", () => { hover = -1; view.redraw(); });
    view.canvas.addEventListener("click", (ev) => {
      const i = rowAt(ev);
      if (i >= 0) ctx.app.go(TASKS[i].ch, 0);
    });

    const table = ui.valueTable({
      head: ["Aufgabe", "Punkte", "Was", "Im Code", "Kapitel"],
      rows: TASKS.map((t) => {
        const btn = ui.button(chLabel(t.ch), () => ctx.app.go(t.ch, 0), { variant: "small", title: chTitle(t.ch) });
        btn.style.whiteSpace = "nowrap";
        return [t.task, String(t.pts), t.what, t.code.includes(" ") ? t.code : ui.h("code", {}, t.code), btn];
      }),
    });
    // text columns left-aligned
    table.querySelectorAll("tr").forEach((tr) => [...tr.children].forEach((td, i) => { if (i === 2 || i === 3) td.style.textAlign = "left"; }));
    ctx.text.append(
      ui.p("Abgegeben werden <b>nur zwei Dinge</b>: <code>cv/cv_control.cpp</code> und ein PDF. Andere Quelltexte dürfen nicht geändert werden, und der Code muss ohne zusätzliche Bibliotheken bauen."),
      ui.p("Das PDF enthält die Rechnungen zu Teil A, die Tabelle und die Texte zu Teil B und die Contribution-Tabelle mit den Spalten B2, B3, B4, B5. Wer was gemacht hat, steht noch nicht fest."),
      ui.callout("achtung", "Laut Blatt muss <b>jedes</b> Gruppenmitglied allgemeine Fragen zu <b>allen</b> Aufgaben beantworten können. Die Präsentation ist am echten Roboter."),
      ui.quiz({
        question: "Welche Dateien gebt ihr in Assignment 3 ab?",
        options: ["nur <code>cv_control.cpp</code> und ein PDF", "<code>cv_control.cpp</code>, <code>cv_main.cpp</code> und ein PDF", "<code>cv_control.cpp</code>, <code>gains_1.txt</code> und ein PDF"],
        correct: 0,
        hints: ["", "<code>cv_main.cpp</code> ist Vorlage und darf nicht geändert werden.", "Gains gab es in Assignment 1 und 2. In Assignment 3 regelt der vorgegebene <code>gotoControl</code>."],
        explain: "Nur <code>cv_control.cpp</code> und das PDF. Teil A ist reine Rechnung, B1 und B3 (b) stehen nur im Bericht.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Aufgaben, Code und Kapitel" }, table),
      ui.callout("bericht", "Bericht A3: Teil A (Task 1 (a)–(d)), Teil B (Tasks 1–5, Test im Simulator) und die Contribution-Tabelle am Ende.")
    );
  },
};

export const STEPS_MITTE = [STEP_RUNDE, STEP_TAKTE, STEP_ABGABE];
