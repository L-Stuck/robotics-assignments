// Chapter 16, steps 6-7: measuring the focal length (B3 b), with one and with two camera positions.
import { HIDDEN_F, gauss, splitBoxes, caption, drawPinhole, drawCameraBox, eeForCircle, stageCanvas, label, arrow, numberField } from "./16-kamera-helfer.js";

const B3B = "Bericht A3, Teil B, Task 3 (b)";

// pinhole of the unknown camera lies this far behind the front of the housing (unknown to the learner)
const OFFSET = 0.02 + Math.round(Math.random() * 30) / 1000;

// one reading of the diameter with a little noise (rounded to 0.1 px)
function readDiameter(f, D, z, sigma = 0.6) {
  return Math.round(((f * D) / z + sigma * gauss()) * 10) / 10;
}

// ---------------------------------------------------------------------------
export const brennweite = {
  id: "brennweite",
  title: "Brennweite messen",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const D = V.CAM.D;
    const cam = Object.assign({}, V.CAM, { f: HIDDEN_F });
    const st = { z: 0.8, d: 0 };
    const rows = [];
    const view = stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.5);
      caption(g, ui, a, "Aufbau von oben (Brennweite unbekannt)");
      drawPinhole(g, ui, a, { axis: "X_c", zMax: 1.5, objects: [{ a: [st.z, -D / 2], b: [st.z, D / 2], label: "D = " + ui.fmt(D, 3) + " m" }] });
      const c = V.featureToOpencv([0, 0, st.d], cam);
      const m = drawCameraBox(g, V, ui, b, { cam, eePos: eeForCircle(V, [0, 0, st.z]), detected: { u: c[0], v: c[1], d: st.d }, text: ["d=" + st.d.toFixed(1) + " px"] }, null, "Bild der unbekannten Kamera");
      const [lx, ly] = m.toCanvas(160, 0);
      label(g, ui, "abgelesen: d = " + st.d.toFixed(1) + " px", lx, ly + 14, ui.themeColors().text, { align: "center", bold: true });
    });
    const table = ui.valueTable({ head: ["Nr.", "$z$ [m]", "$d$ [px]", "$f = d\\,z / D$ [px]"], rows: [] });
    const mean = ui.tex("", { display: true });
    const feedback = ui.h("div", { class: "ui-quiz-feedback", "aria-live": "polite" });
    function showTable() {
      table.setRows(rows.map((r, i) => [String(i + 1), ui.fmt(r.z, 3), ui.fmt(r.d, 1), ui.fmt((r.d * r.z) / D, 1)]));
      if (!rows.length) {
        mean.set("\\text{noch keine Messung}");
        return;
      }
      const fs = rows.map((r) => (r.d * r.z) / D);
      const m = fs.reduce((s, v) => s + v, 0) / fs.length;
      mean.set(`\\bar f = \\frac{1}{${fs.length}} \\sum f_i = ${ui.num(m, 1)}\\,\\text{px}`);
    }
    function update() {
      st.d = readDiameter(HIDDEN_F, D, st.z);
      view.redraw();
    }
    const sz = ui.slider({ label: "z", min: 0.4, max: 1.4, step: 0.01, value: st.z, unit: "m", color: C.axisZ, onInput: (v) => { st.z = v; update(); } });
    const measure = () => {
      update();
      rows.push({ z: st.z, d: st.d });
      showTable();
    };
    const check = numberField(ui, {
      labelText: "Deine Brennweite $f \\approx$",
      placeholder: "px",
      onEnter: (x) => {
        if (!isFinite(x) || x <= 0) {
          feedback.className = "ui-quiz-feedback no";
          feedback.innerHTML = "Gib eine Zahl in Pixeln ein.";
        } else if (Math.abs(x - HIDDEN_F) / HIDDEN_F <= 0.02) {
          feedback.className = "ui-quiz-feedback ok";
          feedback.innerHTML = ui.rich(`<strong>Richtig.</strong> Diese Kamera hat $f = ${HIDDEN_F}$ px. Die simulierte Kamera im Simulator hat 320 px, die echte Kamera am Roboter 355 px (<code>cv_main.cpp</code>).`);
          ctx.done();
        } else {
          feedback.className = "ui-quiz-feedback no";
          feedback.innerHTML = ui.rich(rows.length < 3
            ? "<strong>Noch nicht.</strong> Miss bei mindestens drei Abständen und rechne $f = d\\,z/D$."
            : "<strong>Noch nicht.</strong> Nimm den Mittelwert der Spalte $f$ in der Tabelle.");
        }
      },
    });

    ctx.text.append(
      ui.p("Jetzt drehst du die Formel um: Kennst du $z$, folgt $f = d\\,z / D$. Diese Kamera ist neu, ihre Brennweite kennst du nicht. Miss sie so wie im Bericht:"),
      ui.h("ol", { style: { margin: "4px 0 8px 1.2em", padding: 0 } },
        ui.h("li", { html: ui.rich("Kreis mit bekanntem $D$ parallel zur Bildebene aufstellen.") }),
        ui.h("li", { html: ui.rich("Abstand $z$ zur Lochblende einstellen (wie mit dem Lineal gemessen).") }),
        ui.h("li", { html: ui.rich("$d$ im Bild ablesen: Knopf „Messen“.") }),
        ui.h("li", { html: ui.rich("$f = d\\,z/D$ rechnen, für mehrere Abstände wiederholen und mitteln.") })
      ),
      sz,
      ui.buttons(ui.button("Messen", measure, { variant: "primary" }), ui.button("Tabelle leeren", () => { rows.length = 0; showTable(); })),
      ui.h("div", { class: "ui-quiz" }, ui.h("div", { class: "ui-quiz-title" }, "Kontrollfrage"), check, feedback)
    );
    ctx.board.append(
      ui.card({ title: "Deine Messungen" }, table, mean),
      ui.callout("bericht", B3B + ": „Repeat this for several distances and take the mean, so that measurement errors matter less.“ Das Ergebnis ist in Pixeln: $\\text{px} \\cdot \\text{m} / \\text{m} = \\text{px}$."),
      ui.callout("beobachtung", "In der Lernumgebung bekommt jede Ablesung ein zufälliges Messrauschen von etwa 0.6 px. Deshalb schwanken die einzelnen $f$ etwas, und Mitteln hilft."),
      ui.callout("code", "$f$ steht nicht im Code fest. <code>cv_main.cpp</code> übergibt es an <code>initVisualServoing</code>, je nach Kamera 320 px (Simulator) oder 355 px (echte Kamera)."),
      ctx.code.show({ file: "cv_control.cpp", from: "void initVisualServoing", mark: ["f = _f;"], title: "initVisualServoing" })
    );
    showTable();
    update();
  },
};

// ---------------------------------------------------------------------------
export const zweiPositionen = {
  id: "zwei-positionen",
  title: "Lochblende unbekannt: zwei Positionen",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const D = V.CAM.D;
    const cam = Object.assign({}, V.CAM, { f: HIDDEN_F });
    const st = { zm: 0.8, d: 0 };
    const pos = [null, null];
    const view = stageCanvas(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const [a, b] = splitBoxes(w, h, 0.5);
      const z = st.zm + OFFSET;
      caption(g, ui, a, "Von oben: Lochblende sitzt im Gehäuse");
      const m = drawPinhole(g, ui, a, { axis: "X_c", zMax: 1.5, dims: false, objects: [{ a: [z, -D / 2], b: [z, D / 2], label: "D" }] });
      const [fx, fy] = m.P(OFFSET, 0);
      const yTop = fy - 0.2 * m.sy, yBot = fy + 0.2 * m.sy;
      g.save();
      g.strokeStyle = T.text;
      g.lineWidth = 1.5;
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(fx, yTop); g.lineTo(fx, yBot); g.stroke();
      g.restore();
      label(g, ui, "Gehäuse vorne", fx + 4, yBot + 10, T.text, { size: 11 });
      const [cx] = m.P(z, 0);
      const yd = yBot + 26;
      arrow(g, fx, yd, cx, yd, T.text, 1.2, 6);
      arrow(g, cx, yd, fx, yd, T.text, 1.2, 6);
      label(g, ui, "gemessen: " + ui.fmt(st.zm, 2) + " m", (fx + cx) / 2, yd - 10, T.text, { align: "center", size: 11 });
      const c = V.featureToOpencv([0, 0, st.d], cam);
      const mc = drawCameraBox(g, V, ui, b, { cam, eePos: eeForCircle(V, [0, 0, z]), detected: { u: c[0], v: c[1], d: st.d }, text: ["d=" + st.d.toFixed(1) + " px"] }, null, "Bild der unbekannten Kamera");
      const [lx, ly] = mc.toCanvas(160, 0);
      label(g, ui, "abgelesen: d = " + st.d.toFixed(1) + " px", lx, ly + 14, T.text, { align: "center", bold: true });
    });
    const table = ui.valueTable({ head: ["", "gemessen $z_m$ [m]", "$d$ [px]", "$d\\,z_m / D$ [px]"], rows: [] });
    const result = ui.tex("", { display: true });
    function show() {
      table.setRows(pos.map((p, i) => [`Position ${i + 1}`, p ? ui.fmt(p.zm, 2) : "–", p ? ui.fmt(p.d, 1) : "–", p ? ui.fmt((p.d * p.zm) / D, 1) : "–"]));
      const [p1, p2] = pos;
      if (!p1 || !p2 || Math.abs(1 / p1.d - 1 / p2.d) < 1e-6) {
        result.set("\\text{Miss an zwei verschiedenen Positionen.}");
        return;
      }
      const dz = p1.zm - p2.zm;
      const fEst = dz / (D * (1 / p1.d - 1 / p2.d));
      const n = ui.num;
      result.set(`f = \\frac{\\Delta z}{D\\left(\\frac{1}{d_1} - \\frac{1}{d_2}\\right)} = \\frac{${n(dz, 2)}}{${n(D, 4)} \\cdot \\left(\\frac{1}{${n(p1.d, 1)}} - \\frac{1}{${n(p2.d, 1)}}\\right)} = ${n(fEst, 1)}\\,\\text{px}`);
    }
    function update() {
      st.d = readDiameter(HIDDEN_F, D, st.zm + OFFSET, 0.2);
      view.redraw();
    }
    const sz = ui.slider({ label: "z_m", min: 0.3, max: 1.3, step: 0.01, value: st.zm, unit: "m", color: C.axisZ, onInput: (v) => { st.zm = v; update(); } });
    const take = (i) => () => {
      update();
      pos[i] = { zm: st.zm, d: st.d };
      show();
    };
    const sim = 0.218 / (D * (1 / 55.2 - 1 / 85.6));

    ctx.text.append(
      ui.p("Der Bericht nennt ein Problem: Wo genau die Lochblende in der Kamera liegt, weiß man nicht. Hier misst du den Abstand $z_m$ nur bis zur Vorderseite des Gehäuses. Die Lochblende liegt ein unbekanntes Stück dahinter, deshalb ist $d\\,z_m/D$ zu klein."),
      ui.p("Lösung: Miss an zwei Positionen. Am Roboter weißt du genau, wie weit die Kamera gefahren ist: $\\Delta z = z_1 - z_2$. Aus $z = fD/d$ folgt $\\Delta z = fD\\,(1/d_1 - 1/d_2)$."),
      sz,
      ui.buttons(ui.button("Position 1 messen", take(0), { variant: "primary" }), ui.button("Position 2 messen", take(1), { variant: "primary" })),
      ui.quiz({
        question: "Warum fällt der unbekannte Versatz der Lochblende bei zwei Positionen heraus?",
        options: [
          "Er steckt in $z_1$ und $z_2$ gleich, in der Differenz $\\Delta z$ hebt er sich auf",
          "Weil $d$ nicht vom Abstand abhängt",
          "Weil der Roboter weiß, wo die Lochblende ist",
        ],
        correct: 0,
        hints: ["", "Doch: $d = fD/z$.", "Der Roboter weiß nur, wie weit er gefahren ist."],
        explain: "$z_1 - z_2 = (z_{m,1} + \\delta) - (z_{m,2} + \\delta) = z_{m,1} - z_{m,2}$. Vergleich in der Tabelle: $d\\,z_m/D$ liegt bei jeder Position anders daneben, die Formel mit zwei Positionen trifft.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Zwei Messungen" }, table, result),
      ui.callout("bericht", `${B3B}, eigene Probe im Simulator: $d_1 = 55.2$ px, dann $\\Delta z = 0.218$ m näher, $d_2 = 85.6$ px. Das gibt $f = 0.218 / (${ui.num(D, 4)} \\cdot (1/55.2 - 1/85.6)) = ${ui.num(sim, 1)} \\approx 315$ px. In <code>cv_main.cpp</code> steht 320 px.`),
      ui.callout("merke", "Bei der Präsentation am echten Roboter: $f = 355$ px, $D = 0.15$ m, Soll-Durchmesser 65 px (<code>cv_main.cpp</code>, echte Kamera)."),
      ui.callout("beobachtung", "Auch im Simulator liegt die Lochblende nicht am Punkt <code>gv.x</code>, sondern etwa 0.16 m dahinter (Szenenmodell der Lernumgebung). Mit $z$ aus <code>gv.x</code> und nur einer Position läge man also daneben. Das Messrauschen ist hier kleiner (etwa 0.2 px) als im vorigen Schritt: Die Differenz $1/d_1 - 1/d_2$ reagiert empfindlich auf Rauschen, deshalb die zwei Positionen möglichst weit auseinander legen.")
    );
    show();
    update();
  },
};
