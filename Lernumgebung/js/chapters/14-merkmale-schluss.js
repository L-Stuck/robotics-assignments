// Chapter 14, three points (square 6 x 6, singular on a line) and four points (8 x 6, least squares).
import * as S from "./14-szene.js";
import { drawImage, imageStage, animator } from "./14-zeichnen.js";
import { STEPS_D } from "./14-merkmale-ende.js";

const START_DIST = 0.08; // distance of P3 from the line P1-P2 at the start [m]
const threePoints = (dist) => {
  const pts = S.clonePoints(S.SCENES.three);
  pts[2][1] = pts[0][1] - dist;
  return pts;
};
const REQUEST = [0, 0, 0, 0, 0, 10]; // P3 moves down with 10 px/s, P1 and P2 stay

const stepDreiPunkte = {
  id: "dreipunkte",
  title: "Drei Punkte: quadratisch, aber nicht immer invertierbar",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const state = { dist: START_DIST };
    const detRef = S.det(S.stackJacobian(threePoints(START_DIST)));
    const view = imageStage(ctx, (g, w, h) =>
      drawImage(g, w, h, ui, { points: threePoints(state.dist), polygon: true, line: [0, 1], arrows: [[0, 0], [0, 0], [0, REQUEST[5] * 2]], note: "Pfeil: gewünschte Bildbewegung von P3" })
    );
    const xs = Array.from({ length: 81 }, (_, i) => (i * START_DIST) / 80);
    const plot = ctx.plot.create({
      height: 180, xLabel: "Abstand P3 – Linie [m]", yLabel: "det J / det J(Start)",
      series: [{ id: "det", label: "det J_I (relativ)", color: C.actual, x: xs, y: xs.map((d) => S.det(S.stackJacobian(threePoints(d))) / detRef) }],
      points: [{ id: "now", x: START_DIST, y: 1, color: C.warn }],
      legend: false,
    });
    const table = ui.valueTable({ head: ["", "Wert"], rows: [] });
    const pTex = ui.tex("", { display: true });
    const update = () => {
      const J = S.stackJacobian(threePoints(state.dist));
      const ratio = S.det(J) / detRef;
      const p = S.solve(J, REQUEST);
      plot.setPoint("now", state.dist, ratio);
      table.setRows([
        ["$\\det J_I$ relativ zum Start", ratio],
        ["$|v|$ der Kamera [m/s]", p ? S.vnorm(p.slice(0, 3)) : "$\\infty$"],
        ["$|\\omega|$ der Kamera [rad/s]", p ? S.vnorm(p.slice(3)) : "$\\infty$"],
      ]);
      pTex.set(p ? `\\dot p_c = J_I^{-1}\\dot s = (${p.map((x) => ui.num(x)).join(",\\ ")})^T` : "J_I^{-1}\\ \\text{existiert nicht}");
      view.redraw();
    };
    ctx.text.append(
      ui.p("Drei Punkte geben 6 Gleichungen für 6 Unbekannte. $J_I$ ist $6 \\times 6$, also quadratisch (well-formed), und der Regler kann $\\dot p_c = J_I^{-1}\\dot s$ rechnen. Gilt das immer? Der Regler $a$ ist der Abstand von P3 zur Linie durch P1 und P2."),
      ui.predict({
        question: "Du schiebst P3 auf die Linie durch P1 und P2. Was passiert mit $\\det J_I$?",
        options: ["Sie bleibt ungefähr gleich", "Sie geht gegen 0", "Sie wird sehr groß"],
        correct: 1,
        answer: "Liegen die drei Punkte auf einer Linie, wird $J_I$ singulär: $\\det J_I = 0$. Kurz davor braucht die Kamera für dieselbe kleine Bildbewegung riesige Geschwindigkeiten.",
      }),
      ui.slider({ label: "a", min: 0, max: START_DIST, step: 0.001, value: START_DIST, unit: "m", digits: 3, color: C.joint[2], onInput: (v) => { state.dist = v; update(); } }),
      ui.quiz({
        question: "Was bedeutet $\\det J_I = 0$ für den Regler?",
        options: ["$J_I^{-1}$ gibt es nicht; nahe daran werden die Kamerageschwindigkeiten riesig", "Die Kamera steht still, alles ist gut", "Man braucht einen vierten Freiheitsgrad"],
        correct: 0,
        hints: ["", "Schau in die Tabelle: $|v|$ und $|\\omega|$ wachsen ohne Grenze.", "Die Kamera hat schon 6 Freiheitsgrade; das Problem liegt in der Lage der Punkte."],
        explain: "Wie bei der Singularität des Arms in Assignment 2: Manche Bildbewegungen sind nicht mehr erreichbar, und kurz davor explodiert die Lösung.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "P3 soll 10 px/s nach unten, P1 und P2 bleiben stehen" }, pTex, table),
      plot.el,
      ui.callout("bericht", "Bericht A3, Teil B, Task 1, Spalte <i>Three points</i>: kleinstes Merkmal für alle 6 DoF, $J_I$ quadratisch und direkt invertierbar. Nachteil: „$J_I$ becomes singular for some configurations (for example if the three points are on one line in the image)“, keine Redundanz, Rauschen geht direkt in die Bewegung. Außerdem muss man in jedem Bild wissen, welcher Punkt welcher ist."),
      ui.callout("beobachtung", "Kurve und Tabelle rechnet diese Lernumgebung mit der Punkt-Jacobi-Matrix des Tutorials (Punkte 0.5 m vor der Kamera). In dieser Szene wird $\\det J_I$ nur auf der Linie null; es gibt aber auch andere singuläre Lagen.")
    );
    update();
  },
};

const TRUE_P = [0.05, 0, 0, 0, 0, 0];
const HISTORY = 60;

const stepVierPunkte = {
  id: "vierpunkte",
  title: "Vier Punkte: mehr Gleichungen als Unbekannte",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const pts = S.SCENES.four;
    const J4 = S.stackJacobian(pts);
    const J3 = J4.slice(0, 6);
    const sTrue = S.matVec(J4, TRUE_P);
    const rand = S.makeRandom(11);
    const state = { sigma: 3, measured: sTrue.slice(), k: 0, acc: 0, err3: [0, 0], err4: [0, 0], n: 0, h3: [], h4: [], idx: [] };
    const view = imageStage(ctx, (g, w, h) => {
      const arrows = pts.map((_, i) => [state.measured[2 * i], state.measured[2 * i + 1]]);
      const ghostArrows = pts.map((_, i) => [sTrue[2 * i], sTrue[2 * i + 1]]);
      drawImage(g, w, h, ui, { points: pts, polygon: true, arrows, ghostArrows, note: "gestrichelt: ohne Rauschen, farbig: gemessen" });
    });
    const plot = ctx.plot.create({
      height: 190, xLabel: "Messung", yLabel: "geschätztes vₓ [m/s]",
      series: [
        { id: "p3", label: "3 Punkte (J⁻¹)", color: C.joint[1], x: [], y: [] },
        { id: "p4", label: "4 Punkte (J⁺)", color: C.joint[0], x: [], y: [] },
      ],
      hLines: [{ y: TRUE_P[0], label: "wahr", color: C.desired, dash: [5, 4] }],
      legend: true,
    });
    const table = ui.valueTable({ head: ["", "3 Punkte", "4 Punkte"], rows: [], digits: 3 });
    const resTex = ui.tex("", { display: true });
    const rms = (e) => Math.sqrt(e / Math.max(1, state.n));
    const update = () => {
      table.setRows([
        ["RMS-Fehler $v$ [m/s]", rms(state.err3[0]), rms(state.err4[0])],
        ["RMS-Fehler $\\omega$ [rad/s]", rms(state.err3[1]), rms(state.err4[1])],
        ["Messungen", String(state.n), String(state.n)],
      ]);
      view.redraw();
    };
    const measure = () => {
      state.measured = sTrue.map((x) => x + state.sigma * rand());
      const x3 = S.solve(J3, state.measured.slice(0, 6));
      const x4 = S.leastSquares(J4, state.measured);
      const e = (x) => [S.vnorm(x.slice(0, 3).map((v, i) => v - TRUE_P[i])) ** 2, S.vnorm(x.slice(3).map((v, i) => v - TRUE_P[i + 3])) ** 2];
      const e3 = e(x3), e4 = e(x4);
      state.err3 = state.err3.map((v, i) => v + e3[i]);
      state.err4 = state.err4.map((v, i) => v + e4[i]);
      state.n++;
      state.idx.push(state.n); state.h3.push(x3[0]); state.h4.push(x4[0]);
      if (state.idx.length > HISTORY) { state.idx.shift(); state.h3.shift(); state.h4.shift(); }
      plot.setData("p3", state.idx, state.h3);
      plot.setData("p4", state.idx, state.h4);
      const r = S.vnorm(S.matVec(J4, x4).map((v, i) => v - state.measured[i]));
      resTex.set(`|J_I\\,\\dot p_c - \\dot s| = ${ui.num(r, 1)}\\ \\text{px/s} \\ne 0\\quad (\\text{4 Punkte})`);
      update();
    };
    const reset = () => {
      Object.assign(state, { err3: [0, 0], err4: [0, 0], n: 0, h3: [], h4: [], idx: [] });
      plot.setData("p3", [], []);
      plot.setData("p4", [], []);
      update();
    };
    const anim = animator(ctx, (dt) => {
      state.acc += dt;
      if (state.acc >= 0.1) { state.acc = 0; measure(); }
      return true;
    });
    const playBtn = ui.button("Messen", () => {
      if (anim.running) { anim.stop(); playBtn.textContent = "Messen"; } else { anim.start(); playBtn.textContent = "Anhalten"; }
    }, { variant: "primary" });
    ctx.text.append(
      ui.p("Vier Ecken eines Quadrats geben 8 Werte. Das Quadrat ist aber starr und hat nur 6 Freiheitsgrade, also sind nur 6 Werte unabhängig. $J_I$ ist $8 \\times 6$: überbestimmt (overconstrained). Mit Rauschen erfüllt meist keine Kamerabewegung alle 8 Gleichungen. Die Pseudoinverse $J_I^+ = (J_I^T J_I)^{-1} J_I^T$ nimmt die Lösung mit dem kleinsten quadratischen Fehler (least squares)."),
      ui.p("Die Kamera fährt mit $v_x = 0.05$ m/s. Aus verrauschten Bildgeschwindigkeiten schätzen wir $\\dot p_c$ einmal mit drei Ecken und einmal mit allen vier. $\\sigma$ ist die Stärke des Rauschens."),
      ui.slider({ label: "\\sigma", min: 0, max: 10, step: 0.5, value: state.sigma, unit: "px/s", digits: 1, color: C.warn, onInput: (v) => { state.sigma = v; reset(); } }),
      ui.buttons(playBtn, ui.button("Neu beginnen", reset)),
      ui.quiz({
        question: "Warum braucht man bei vier Punkten die Pseudoinverse?",
        options: ["$J_I$ ist $8 \\times 6$, also nicht quadratisch", "$J_I$ ist bei vier Punkten immer singulär", "Weil die Punkte ein Quadrat bilden"],
        correct: 0,
        hints: ["", "Nicht singulär, nur nicht quadratisch: mehr Zeilen als Spalten.", "Die Form ist egal; entscheidend ist die Zahl der Gleichungen."],
        explain: "Eine nicht quadratische Matrix hat keine Inverse. $J_I^+$ liefert die Kamerageschwindigkeit, die alle 8 Gleichungen im Mittel am besten erfüllt. Darum stört Rauschen in einem Punkt weniger.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Schätzung von $\\dot p_c$ aus verrauschtem $\\dot s$" }, table, resTex),
      plot.el,
      ui.callout("bericht", "Bericht A3, Teil B, Task 1, Spalte <i>Four points</i>: „More equations than needed, so noise in one point matters less (pseudoinverse = least squares).“ Nachteil: mehr Bildverarbeitung (Ecken finden und richtig ordnen), und meist erfüllt keine Kamerabewegung alle 8 Gleichungen genau."),
      ui.callout("beobachtung", "Rauschen und Schätzung rechnet diese Lernumgebung (Quadrat 0.1 m, 0.5 m vor der Kamera, normalverteiltes Rauschen). Die vier Ecken streuen hier immer weniger als drei, weil die vierte Ecke zusätzliche Gleichungen beiträgt.")
    );
    reset();
    measure();
  },
};

export const STEPS_C = [stepDreiPunkte, stepVierPunkte, ...STEPS_D];
