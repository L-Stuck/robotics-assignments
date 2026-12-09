// Chapter 17, steps 1-2: the question (camera moves, what does the circle do?) and step 1 (projection).
import { stageCanvas, animate, label } from "./16-kamera-helfer.js";
import { IMG, feature, featureVelocity, drawField, drawScene, drawFeatureMotion } from "./17-helfer.js";

export const B3C = "Bericht A3, Teil B, Task 3 (c)";

// ---------------------------------------------------------------------------
export const frage = {
  id: "frage",
  title: "Die Kamera bewegt sich – und der Kreis?",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const Q0 = [0.06, -0.03, 0.6];
    const st = { q: Q0.slice(), v: [0, 0, 0], field: false };
    let cancel = null;
    const view = stageCanvas(ctx, (g, w, h) => {
      const box = { x: 0, y: 0, w, h };
      const rate = featureVelocity(V, st.q, st.v);
      const m = drawScene(g, V, ui, box, st.q, {
        title: "Kamerabild: Pfeil = Bewegung des Kreises in 0.5 s",
        extra: (g2, sc, s) => {
          if (st.field) drawField(g2, sc, (u, v) => { const J = V.imageJacobian(u, v, st.q[2]); return V.mul3(J, st.v); });
          drawFeatureMotion(g2, sc, s, rate);
        },
      });
      const [lx, ly] = m.toCanvas(316, 236);
      label(g, ui, `u̇ = ${ui.fmt(rate[0], 0)}  v̇ = ${ui.fmt(rate[1], 0)}  ḋ = ${ui.fmt(rate[2], 0)} px/s`, lx, ly, ui.themed(IMG.motion), { align: "right", base: "bottom", bold: true });
    });
    const table = ui.valueTable({ head: ["", "$\\dot u$", "$\\dot v$", "$\\dot d$"], rows: [["[px/s]", 0, 0, 0]], digits: 1 });
    function update() {
      const r = featureVelocity(V, st.q, st.v);
      table.setRows([["[px/s]", r[0], r[1], r[2]]]);
      view.redraw();
    }
    const names = ["v_x", "v_y", "v_z"];
    const cols = [C.axisX, C.axisY, C.axisZ];
    const sl = names.map((n, i) => ui.slider({ label: n, min: -0.3, max: 0.3, step: 0.01, value: 0, unit: "m/s", color: cols[i], onInput: (x) => { st.v[i] = x; update(); } }));
    const setV = (v) => { v.forEach((x, i) => { st.v[i] = x; sl[i].set(x); }); update(); };
    const drive = () => {
      if (cancel) cancel();
      const q0 = Q0.slice();
      const v = st.v.slice();
      cancel = animate(ctx, 1500, (k) => {
        const t = k * 1.0;
        st.q = [q0[0] - v[0] * t, q0[1] - v[1] * t, Math.max(0.25, q0[2] - v[2] * t)];
        update();
      });
    };
    const reset = () => { if (cancel) cancel(); st.q = Q0.slice(); update(); };

    ctx.text.append(
      ui.p("Für die Regelung musst du wissen: Wenn sich die Kamera mit $\\dot p_c = (v_x, v_y, v_z)$ bewegt, wie schnell ändern sich die Merkmale $s = (u, v, d)$ im Bild? Die Antwort ist die Bild-Jacobi-Matrix (image Jacobian) $J_I$ mit $\\dot s = J_I\\,\\dot p_c$."),
      ui.predict({
        question: "Die Kamera fährt nach rechts ($v_x > 0$). Wohin wandert der Kreis im Bild?",
        options: ["Nach links", "Nach rechts", "Er bleibt stehen"],
        correct: 0,
        answer: "Nach links, so wie die Landschaft im Zugfenster nach hinten wandert, wenn der Zug vorwärts fährt.",
        onReveal: () => { setV([0.15, 0, 0]); drive(); },
      }),
      ...sl,
      ui.buttons(
        ui.button("1 s lang so fahren", drive, { variant: "primary" }),
        ui.button("Kamera zurück", reset),
        ui.button("Geschwindigkeit 0", () => setV([0, 0, 0]), { variant: "small" })
      ),
      ui.toggle({ label: "Bewegung aller Punkte der Ebene zeigen", value: false, onChange: (on) => { st.field = on; view.redraw(); } }),
      ui.quiz({
        question: "Die Kamera fährt auf den Kreis zu ($v_z > 0$). Was passiert mit dem Durchmesser $d$?",
        options: ["Er wird größer", "Er wird kleiner", "Er bleibt gleich"],
        correct: 0,
        hints: ["", "Probier $v_z > 0$ aus und achte auf den gestrichelten Kreis.", "Probier $v_z > 0$ aus und achte auf den gestrichelten Kreis."],
        explain: "Näher heißt größer, $\\dot d > 0$. Dabei wandert der Kreis auch von der Bildmitte weg, wenn er nicht genau in der Mitte ist.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Geschwindigkeit der Merkmale" }, table),
      ui.callout("bericht", B3C + ": „Our feature is $s = (u, v, d)$. We only control the position of the camera, so the camera velocity is $\\dot p_c = (v_x, v_y, v_z)^T$ and $J_I$ is a $3 \\times 3$ matrix.“"),
      ui.callout("beobachtung", "Die Pfeile rechnet die Lernumgebung mit derselben Matrix wie euer Code. Beim Fahren wird der Kreis im Kamera-Frame um $-v\\,t$ verschoben und neu projiziert."),
      ctx.code.show({ file: "cv_control.cpp", from: "* If the camera moves with the velocity", lines: 6, title: "Kommentar in getImageJacobianCFToFF" })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const projektion = {
  id: "projektion",
  title: "Schritt 1: Projektion",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const q = [0.06, -0.03, 0.6];
    const view = stageCanvas(ctx, (g, w, h) => {
      const s = feature(V, q);
      const m = drawScene(g, V, ui, { x: 0, y: 0, w, h }, q, { title: "Kamerabild mit erkanntem Kreis" });
      const [lx, ly] = m.toCanvas(316, 236);
      label(g, ui, `u = ${ui.fmt(s[0], 1)}  v = ${ui.fmt(s[1], 1)}  d = ${ui.fmt(s[2], 1)} px (Feature-Frame)`, lx, ly, ui.themeColors().text, { align: "right", base: "bottom", bold: true });
    });
    const live = ui.tex("", { display: true });
    function update() {
      const s = feature(V, q);
      const n = ui.num;
      live.set(`\\begin{aligned} u &= f\\,\\frac{q_x}{q_z} = ${f} \\cdot \\frac{${n(q[0], 3)}}{${n(q[2], 3)}} = ${n(s[0], 1)}\\,\\text{px} \\\\ v &= f\\,\\frac{q_y}{q_z} = ${f} \\cdot \\frac{${n(q[1], 3)}}{${n(q[2], 3)}} = ${n(s[1], 1)}\\,\\text{px} \\\\ d &= \\frac{f\\,D}{q_z} = \\frac{${f} \\cdot ${n(D, 4)}}{${n(q[2], 3)}} = ${n(s[2], 1)}\\,\\text{px} \\end{aligned}`);
      view.redraw();
    }
    const cols = [C.axisX, C.axisY, C.axisZ];
    const lim = [[-0.2, 0.2], [-0.15, 0.15], [0.3, 1.5]];
    const sl = ["q_x", "q_y", "q_z"].map((n, i) => ui.slider({ label: n, min: lim[i][0], max: lim[i][1], step: 0.005, value: q[i], unit: "m", color: cols[i], digits: 3, onInput: (x) => { q[i] = x; update(); } }));

    ctx.text.append(
      ui.p("Der Bericht folgt den drei Schritten des Tutorials. <b>Schritt 1:</b> Die Mitte des Kreises liegt im Kamera-Frame bei $(q_x, q_y, q_z)$ mit $q_z = z$. Mit der Projektion aus Kapitel 16 gilt:"),
      ui.tex("u = f\\,\\frac{q_x}{q_z}, \\qquad v = f\\,\\frac{q_y}{q_z}, \\qquad d = \\frac{f\\,D}{q_z}", { display: true }),
      ui.p("Verschieb den Kreis und vergleich die drei Formeln mit dem Bild."),
      ...sl,
      ui.quiz({
        question: "Welches Merkmal hängt <b>nur</b> von $q_z$ ab?",
        options: ["$d$", "$u$", "$v$"],
        correct: 0,
        hints: ["", "$u$ hängt auch von $q_x$ ab.", "$v$ hängt auch von $q_y$ ab."],
        explain: "$d = fD/q_z$. Deshalb hat später nur die Spalte von $v_z$ einen Eintrag in der $d$-Zeile.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Schritt 1 live ($f = 320$ px, $D = 0.107$ m)" }, live),
      ui.callout("bericht", B3C + ", Step 1: projection. $u$ und $v$ zählen ab der Bildmitte (Feature-Frame)."),
      ctx.code.show({ file: "cv_control.cpp", from: "The pinhole camera gives", lines: 2, title: "Kommentar in getImageJacobianCFToFF" })
    );
    update();
  },
};
