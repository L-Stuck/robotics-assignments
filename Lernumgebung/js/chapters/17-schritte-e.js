// Chapter 17, steps 8-9: numeric check of the matrix, and the point Jacobian of the tutorial.
import { stageCanvas, label, arrow, circleFromFeature } from "./16-kamera-helfer.js";
import { IMG, SHOW_T, numericJacobian, drawField, drawScene, drawFeatureMotion, sci } from "./17-helfer.js";
import { B3C } from "./17-schritte-a.js";

const ROWS = ["$\\dot u$", "$\\dot v$", "$\\dot d$"];
const COLS = ["$v_x$", "$v_y$", "$v_z$"];

// ---------------------------------------------------------------------------
export const gegenprobe = {
  id: "gegenprobe",
  title: "Gegenprobe: numerisch ableiten",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const st = { u: 80, v: -50, z: 0.5, col: 2 };
    const qc = () => circleFromFeature(V, [st.u + 160, st.v + 120, (f * D) / st.z]);
    const view = stageCanvas(ctx, (g, w, h) => {
      const vel = [0, 0, 0];
      vel[st.col] = 0.1;
      const rate = V.mul3(numericJacobian(V, qc()), vel);
      drawScene(g, V, ui, { x: 0, y: 0, w, h }, qc(), {
        title: "Kamera ein winziges Stück verschieben, neu projizieren (Pfeil: numerisch, 0.1 m/s, 0.5 s)",
        extra: (g2, sc, s) => drawFeatureMotion(g2, sc, s, rate),
      });
    });
    const Ja = ui.matrix({ name: "J_I", values: V.imageJacobian(0, 0, 1), digits: 3, width: 5, rowLabels: ROWS, colLabels: COLS, colColors: [C.axisX, C.axisY, C.axisZ] });
    const Jn = ui.matrix({ name: "J_{num}", values: V.imageJacobian(0, 0, 1), digits: 3, width: 5, colLabels: COLS, colColors: [C.axisX, C.axisY, C.axisZ] });
    const diff = ui.tex("", { display: true });
    function update() {
      const A = V.imageJacobian(st.u, st.v, st.z);
      const N = numericJacobian(V, qc());
      Ja.set(A);
      Jn.set(N);
      Ja.clearHighlight().highlight({ col: st.col });
      Jn.clearHighlight().highlight({ col: st.col });
      let m = 0;
      A.forEach((r, i) => r.forEach((x, j) => (m = Math.max(m, Math.abs(x - N[i][j])))));
      diff.set(`\\max_{i,j} \\left| J_{I,ij} - J_{num,ij} \\right| = ${sci(m)}`);
      view.redraw();
    }
    const sl = [
      ui.slider({ label: "u", min: -150, max: 150, step: 1, value: st.u, unit: "px", color: C.axisX, digits: 0, onInput: (x) => { st.u = x; update(); } }),
      ui.slider({ label: "v", min: -110, max: 110, step: 1, value: st.v, unit: "px", color: C.axisY, digits: 0, onInput: (x) => { st.v = x; update(); } }),
      ui.slider({ label: "z", min: 0.3, max: 1.5, step: 0.01, value: st.z, unit: "m", color: C.axisZ, onInput: (x) => { st.z = x; update(); } }),
    ];
    const colSel = ui.segmented({ options: COLS.map((c, i) => ({ value: String(i), label: "Spalte " + c })), value: "2", onChange: (v) => { st.col = Number(v); update(); } });

    ctx.text.append(
      ui.p("Stimmt die Herleitung? Das lässt sich ohne Formel prüfen: Verschieb die Kamera um ein winziges Stück $h$ in Richtung $x$, $y$ oder $z$, projiziere den Kreis neu und teile die Änderung von $(u, v, d)$ durch $h$. Das gibt eine Spalte von $J_I$."),
      ui.tex("J_{num,\\,:j} = \\frac{s(q - h\\,e_j) - s(q + h\\,e_j)}{2h}, \\qquad h = 10^{-5}\\,\\text{m}", { display: true }),
      colSel,
      ...sl,
      ui.quiz({
        question: "Warum steht im Zähler $s(q - h\\,e_j)$ und nicht $s(q + h\\,e_j)$ zuerst?",
        options: ["Fährt die Kamera um $+h$, rückt der Kreis im Kamera-Frame um $-h$", "Das ist egal, das Vorzeichen stimmt so oder so", "Weil $h$ negativ ist"],
        correct: 0,
        hints: ["", "Dreh es im Kopf um: Dann hätte jede Spalte das falsche Vorzeichen.", "$h = 10^{-5}$ m ist positiv."],
        explain: "Das ist wieder Schritt 3, $\\dot q = -v$. Der Kreis selbst steht still.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Formel gegen Zahlen" }, Ja, ui.h("div", { style: { marginTop: "10px" } }, Jn), diff),
      ui.callout("bericht", B3C + ": „We checked the matrix in the code against a numeric derivative of the projection for four positions of the circle. The difference was below $10^{-6}$.“"),
      ui.callout("beobachtung", "Hier rechnet die Lernumgebung dieselbe Probe für jede Stellung, die du einstellst (zentraler Differenzenquotient). Welche vier Stellungen im Bericht benutzt wurden, steht dort nicht."),
      ctx.code.show({ file: "cv_control.cpp", from: "void getImageJacobianCFToFF", title: "getImageJacobianCFToFF" })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
// point Jacobian of the tutorial (2 x 6) for a point at (su, sv) with depth qz
function pointJacobian(f, su, sv, qz) {
  return [
    [-f / qz, 0, su / qz, (su * sv) / f, -(f * f + su * su) / f, sv],
    [0, -f / qz, sv / qz, (f * f + sv * sv) / f, (-su * sv) / f, -su],
  ];
}
const COLS6 = ["$v_x$", "$v_y$", "$v_z$", "$\\omega_x$", "$\\omega_y$", "$\\omega_z$"];

function presentationBox(ui) {
  return ui.presentation({
    items: [
      {
        q: { de: "Wie habt ihr die Bild-Jacobi-Matrix hergeleitet?", en: "How did you derive the image Jacobian?" },
        a: {
          de: "In drei Schritten wie im Tutorial: 1. Projektion $u = f q_x/q_z$, $v = f q_y/q_z$, $d = fD/q_z$. 2. Ableitung nach der Zeit (Quotientenregel). 3. Die Kamera bewegt sich ohne Drehung, der Kreis steht still, also $\\dot q = -v$. Einsetzen und $q_x/q_z = u/f$ ersetzen gibt $J_I$.",
          en: "In three steps as in the tutorial: 1. projection $u = f q_x/q_z$, $v = f q_y/q_z$, $d = fD/q_z$. 2. derivative with respect to time (quotient rule). 3. The camera moves without rotation and the circle does not move, so $\\dot q = -v$. Inserting this and replacing $q_x/q_z = u/f$ gives $J_I$.",
        },
      },
      {
        q: { de: "Warum steht $-f/z$ auf der Diagonale?", en: "Why is there $-f/z$ on the diagonal?" },
        a: {
          de: "Fährt die Kamera nach rechts, wandert der Kreis im Bild nach links, daher das Minus. Je weiter der Kreis weg ist, desto weniger bewegt er sich im Bild, daher $1/z$.",
          en: "If the camera moves to the right, the circle moves to the left in the image, that is the minus sign. The further away the circle is, the less it moves in the image, that is the $1/z$.",
        },
      },
      {
        q: { de: "Was bedeuten $u/z$ und $v/z$ in der dritten Spalte?", en: "What do $u/z$ and $v/z$ in the third column mean?" },
        a: {
          de: "Fährt die Kamera auf den Kreis zu, wird das Bild größer und alles wandert von der Bildmitte weg. Ein Kreis genau in der Mitte bleibt dort. Deshalb müssen $u$, $v$ im Feature-Frame (Ursprung in der Bildmitte) stehen.",
          en: "If the camera moves towards the circle, the image gets bigger and everything moves away from the image centre. A circle exactly in the centre stays there. That is why $u$, $v$ must be in the feature frame (origin in the image centre).",
        },
      },
      {
        q: { de: "Ist $J_I$ immer invertierbar? Warum die Pseudoinverse?", en: "Is $J_I$ always invertible? Why the pseudoinverse?" },
        a: {
          de: "Ja: $J_I$ ist eine obere Dreiecksmatrix, die Diagonale $-f/z$, $-f/z$, $fD/z^2$ ist für endliches $z$ nie 0. Die Pseudoinverse war in <code>controlRobot</code> vorgegeben; für eine quadratische, invertierbare Matrix ist sie die normale Inverse.",
          en: "Yes: $J_I$ is upper triangular, and the diagonal $-f/z$, $-f/z$, $fD/z^2$ is never 0 for a finite $z$. The pseudoinverse was given in <code>controlRobot</code>; for a square invertible matrix it is the normal inverse.",
        },
      },
      {
        q: { de: "Wie habt ihr die Matrix geprüft?", en: "How did you check the matrix?" },
        a: {
          de: "Gegen eine numerische Ableitung der Projektion für vier Stellungen des Kreises. Der Unterschied war kleiner als $10^{-6}$.",
          en: "Against a numeric derivative of the projection for four positions of the circle. The difference was below $10^{-6}$.",
        },
      },
      {
        q: { de: "Wie hängt eure $J_I$ mit der Punkt-Jacobi-Matrix des Tutorials zusammen?", en: "How is your $J_I$ related to the point Jacobian of the tutorial?" },
        a: {
          de: "Die ersten zwei Zeilen sind ihr Translationsteil (die ersten drei Spalten). Die Rotationsspalten fallen weg, weil die Orientierung fest ist. Die dritte Zeile für $d$ kommt dazu.",
          en: "The first two rows are its translation part (the first three columns). The rotation columns are not needed because the orientation is fixed. The third row for $d$ is new.",
        },
      },
    ],
  });
}

export const punktJacobi = {
  id: "punkt-jacobi",
  title: "Bezug zum Tutorial und Präsentation",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const st = { u: 70, v: 40, z: 0.62, col: 0 };
    const qc = () => circleFromFeature(V, [st.u + 160, st.v + 120, (f * D) / st.z]);
    const AMOUNT = 0.1;   // 0.1 m/s or 0.1 rad/s
    const view = stageCanvas(ctx, (g, w, h) => {
      const field = (u, v) => { const P = pointJacobian(f, u, v, st.z); return [P[0][st.col] * AMOUNT, P[1][st.col] * AMOUNT]; };
      const m = drawScene(g, V, ui, { x: 0, y: 0, w, h }, qc(), {
        title: "Punkt-Jacobi-Matrix: Bewegung der Bildpunkte für die gewählte Spalte (0.1 pro s, 0.5 s)",
        extra: (g2, sc, s) => {
          drawField(g2, sc, field);
          const r = field(st.u, st.v);
          arrow(g2, s[0], s[1], s[0] + r[0] * SHOW_T, s[1] + r[1] * SHOW_T, IMG.motion, 2.5 / sc, 9 / sc);
        },
      });
      const [lx, ly] = m.toCanvas(316, 236);
      label(g, ui, st.col < 3 ? "Translation: auch in eurer Bild-Jacobi-Matrix" : "Rotation: bei euch Ω = 0, nicht gebraucht", lx, ly, ui.themeColors().text, { align: "right", base: "bottom", bold: true });
    });
    const P = ui.matrix({ name: "J_{Punkt}", values: pointJacobian(f, 0, 0, 1), digits: 1, width: 4.2, rowLabels: ["$\\dot s_u$", "$\\dot s_v$"], colLabels: COLS6, colColors: [C.axisX, C.axisY, C.axisZ, C.desired, C.desired, C.desired] });
    const J = ui.matrix({ name: "J_I", values: V.imageJacobian(0, 0, 1), digits: 1, rowLabels: ["$\\dot u$", "$\\dot v$", "$\\dot d$"], colLabels: COLS6.slice(0, 3), colColors: [C.axisX, C.axisY, C.axisZ] });
    P.highlight([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
    J.highlight([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
    function update() {
      P.set(pointJacobian(f, st.u, st.v, st.z));
      J.set(V.imageJacobian(st.u, st.v, st.z));
      view.redraw();
    }
    const colSel = ui.segmented({ options: COLS6.map((c, i) => ({ value: String(i), label: c })), value: "0", onChange: (v) => { st.col = Number(v); update(); } });
    const sl = [
      ui.slider({ label: "u", min: -150, max: 150, step: 1, value: st.u, unit: "px", color: C.axisX, digits: 0, onInput: (x) => { st.u = x; update(); } }),
      ui.slider({ label: "v", min: -110, max: 110, step: 1, value: st.v, unit: "px", color: C.axisY, digits: 0, onInput: (x) => { st.v = x; update(); } }),
      ui.slider({ label: "z", min: 0.3, max: 1.5, step: 0.01, value: st.z, unit: "m", color: C.axisZ, onInput: (x) => { st.z = x; update(); } }),
    ];

    ctx.text.append(
      ui.p("Das Tutorial hat die Punkt-Jacobi-Matrix für einen Punkt $(s_u, s_v)$ und alle 6 Freiheitsgrade $(v_x, v_y, v_z, \\omega_x, \\omega_y, \\omega_z)$. Eure Kamera dreht sich nicht ($\\Omega = 0$). Es bleiben also die ersten drei Spalten: genau die ersten zwei Zeilen eurer $J_I$ (hinterlegt). Die Zeile für $d$ kommt dazu, weil euer Merkmal auch den Durchmesser hat."),
      ui.p("Wähl eine Spalte und schau, wie sich die Bildpunkte bewegen würden."),
      colSel,
      ...sl,
      ui.quiz({
        question: "Welche Spalten der Punkt-Jacobi-Matrix stecken in eurer $J_I$?",
        options: ["Die ersten drei (Translation), weil die Orientierung fest bleibt", "Die letzten drei (Rotation)", "Alle sechs"],
        correct: 0,
        hints: ["", "Euer Befehl hat immer dasselbe Quaternion: Die Kamera dreht sich nie.", "$J_I$ ist $3 \\times 3$, sie hat nur drei Spalten."],
        explain: "Geregelt wird nur die Position, $\\dot p_c = (v_x, v_y, v_z)$. Bericht: „The first two rows are the same as the translation part of the point Jacobian in the tutorial.“",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Tutorial gegen eure Matrix" }, P, ui.h("div", { style: { marginTop: "10px" } }, J)),
      ui.callout("bericht", B3C + ": „The first two rows are the same as the translation part of the point Jacobian in the tutorial.“ Die Punkt-Jacobi-Matrix steht auch in Task 1 (B1): Jeder Punkt liefert zwei Zeilen."),
      presentationBox(ui)
    );
    update();
  },
};

