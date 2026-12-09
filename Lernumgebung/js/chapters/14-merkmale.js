// Chapter 14: image features (task B1 of Assignment 3). Point features in a pinhole camera,
// the point Jacobian of the tutorial, and why our circle (u, v, d) gives a 3 x 3 matrix.
import * as S from "./14-szene.js";
import { drawImage, POINT_COLORS, SCENE_OPTIONS, DOF_COLORS, ARROW_TIME, imageStage, animator, velocitySliders, featureTex } from "./14-zeichnen.js";
import { STEPS_B } from "./14-merkmale-teile.js";

const stepMerkmal = {
  id: "merkmal",
  title: "Was ist ein Bildmerkmal?",
  mount(ctx) {
    const { ui } = ctx;
    const state = { scene: "three", cam: [0, 0, 0] };
    const points = () => S.SCENES[state.scene].map((q) => [q[0] - state.cam[0], q[1] - state.cam[1], q[2] - state.cam[2]]);
    const view = imageStage(ctx, (g, w, h) => drawImage(g, w, h, ui, { points: points(), polygon: true, labelSingle: true }));

    const table = ui.valueTable({ head: ["", "$u$ [px]", "$v$ [px]"], rows: [], digits: 1 });
    const sTex = ui.tex("", { display: true });
    const dimTex = ui.tex("", { display: true });
    const update = () => {
      const pts = points();
      table.setRows(pts.map((q, i) => [`<span style="color:${POINT_COLORS[i]}">P${i + 1}</span>`, ...S.project(q)]));
      sTex.set(featureTex(pts, ui));
      dimTex.set(`n = ${pts.length}\\ \\text{Punkte} \\;\\Rightarrow\\; \\dim s = 2n = ${2 * pts.length}`);
      view.redraw();
    };
    const camSlider = (k, label, min, max) =>
      ui.slider({ label, min, max, step: 0.005, value: 0, unit: "m", digits: 3, color: DOF_COLORS[k], onInput: (v) => { state.cam[k] = v; update(); } });

    ctx.text.append(
      ui.p("Beim bildbasierten Visual Servoing (image-based) regelt der Roboter auf Zahlen im Bild. Diese Zahlen stehen in einem Vektor, dem <b>Merkmal</b> (feature) $s$. Ein Punkt liefert zwei Zahlen: seine Bildkoordinaten $u$ und $v$."),
      ui.p("Wähle ein Merkmal und verschieb die Kamera entlang ihrer Achsen ($x$ nach rechts, $y$ nach unten, $z$ nach vorn). Beobachte, welche Zahlen sich ändern."),
      ui.segmented({ options: SCENE_OPTIONS, value: state.scene, onChange: (v) => { state.scene = v; update(); } }),
      camSlider(0, "\\Delta x", -0.1, 0.1),
      camSlider(1, "\\Delta y", -0.1, 0.1),
      camSlider(2, "\\Delta z", -0.2, 0.2),
      ui.quiz({
        question: "Wie viele Zahlen hat das Merkmal $s$, wenn du vier Punkte benutzt?",
        options: ["4", "6", "8", "12"],
        correct: 2,
        hints: ["Jeder Punkt hat zwei Bildkoordinaten.", "6 ist die Zahl der Freiheitsgrade der Kamera, nicht die Länge von $s$.", "", "Im Bild gibt es nur $u$ und $v$, keine dritte Koordinate."],
        explain: "Zwei Zahlen pro Punkt: $s = (u_1, v_1, \\dots, u_4, v_4)$, also 8 Werte.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Merkmal live (Ursprung in der Bildmitte)" }, sTex, table, dimTex),
      ui.callout("merke", "Die Kamera blickt entlang ihrer $z$-Achse, $x$ zeigt im Bild nach rechts, $y$ nach unten. Ein Punkt $q = (q_x, q_y, q_z)$ im Kamera-Frame landet bei $s_u = f\\,q_x / q_z$, $s_v = f\\,q_y / q_z$ (Tutorial, Lochkamera mit $f = 320$ px)."),
      ui.callout("bericht", "Bericht A3, Teil B, Task 1: Tabelle „Three example features“, Zeile <i>Parametrization</i>: $s = (u, v)$, $s = (u_1, v_1, u_2, v_2, u_3, v_3)$ und $s = (u_1, v_1, \\dots, u_4, v_4)$.")
    );
    update();
  },
};

const stepJacobi = {
  id: "jacobi",
  title: "Kamera bewegen, Merkmal bewegt sich",
  mount(ctx) {
    const { ui } = ctx;
    const pdot = [0.05, 0, 0, 0, 0, 0];
    const state = { scene: "one", points: S.clonePoints(S.SCENES.one), trails: [] };
    const view = imageStage(ctx, (g, w, h) => {
      const arrows = state.points.map((q) => S.matVec(S.pointJacobian(q), pdot).map((x) => x * ARROW_TIME));
      drawImage(g, w, h, ui, { points: state.points, arrows, trails: state.trails, polygon: true, labelSingle: true, note: "Pfeil: Bildbewegung in 1 s" });
    });
    const board = ui.h("div");
    const sdotTex = ui.tex("", { display: true });
    let J = null;
    const rebuild = () => {
      const Jm = S.stackJacobian(state.points);
      J = ui.matrix({ name: "J_I", values: Jm, digits: 1, width: 3.6, colLabels: S.DOF_NAMES.map((n) => `$${n}$`), colColors: DOF_COLORS });
      board.replaceChildren(J);
    };
    const update = () => {
      const Jm = S.stackJacobian(state.points);
      if (!J || J.cells.length !== Jm.length) rebuild();
      J.set(Jm);
      const sd = S.matVec(Jm, pdot);
      sdotTex.set(`\\dot s = J_I\\,\\dot p_c = (${sd.map((x) => ui.num(x, 1)).join(",\\ ")})^T\\ \\text{px/s}`);
      view.redraw();
    };
    const reset = () => {
      anim.stop();
      state.points = S.clonePoints(S.SCENES[state.scene]);
      state.trails = state.points.map(() => []);
      playBtn.textContent = "Abspielen";
      update();
    };
    const anim = animator(ctx, (dt) => {
      state.points = S.moveCamera(state.points, pdot, dt);
      state.points.forEach((q, i) => state.trails[i].push(S.project(q)));
      update();
      const ok = state.points.every((q) => q[2] > 0.15 && Math.abs(S.project(q)[0]) < 200 && Math.abs(S.project(q)[1]) < 160);
      if (!ok) playBtn.textContent = "Abspielen";
      return ok;
    });
    const playBtn = ui.button("Abspielen", () => {
      if (anim.running) {
        anim.stop();
        playBtn.textContent = "Abspielen";
      } else {
        anim.start();
        playBtn.textContent = "Anhalten";
      }
    }, { variant: "primary" });

    ctx.text.append(
      ui.p("Die Kamera kann sich in 6 Richtungen bewegen: verschieben ($v_x, v_y, v_z$) und drehen ($\\omega_x, \\omega_y, \\omega_z$). Zusammen ist das $\\dot p_c$. Die Bild-Jacobi-Matrix (image Jacobian) $J_I$ sagt, wie schnell sich dabei das Merkmal im Bild bewegt."),
      ui.segmented({ options: SCENE_OPTIONS, value: state.scene, onChange: (v) => { state.scene = v; reset(); } }),
      ...velocitySliders(ui, pdot, update),
      ui.buttons(playBtn, ui.button("Zurücksetzen", reset)),
      ui.quiz({
        question: "Welche Größe hat $J_I$ für <b>einen</b> Punkt, wenn alle 6 Freiheitsgrade (DoF) der Kamera zählen?",
        options: ["$2 \\times 6$", "$6 \\times 2$", "$2 \\times 2$", "$6 \\times 6$"],
        correct: 0,
        hints: ["", "Zeilen = Merkmalswerte, Spalten = Kamerageschwindigkeiten.", "Dann fehlten die Drehungen und $v_z$.", "Das wären drei Punkte."],
        explain: "Zwei Merkmalswerte ($\\dot s_u$, $\\dot s_v$) als Zeilen, sechs Kamerageschwindigkeiten als Spalten. $n$ Punkte ergeben $2n \\times 6$.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Bild-Jacobi-Matrix live" }, board, sdotTex),
      ui.card(
        { title: "Zwei Zeilen pro Punkt (Tutorial)" },
        ui.tex(String.raw`\begin{pmatrix}\dot s_u\\ \dot s_v\end{pmatrix} = \begin{pmatrix} -\frac{f}{q_z} & 0 & \frac{s_u}{q_z} & \frac{s_u s_v}{f} & -\frac{f^2 + s_u^2}{f} & s_v \\ 0 & -\frac{f}{q_z} & \frac{s_v}{q_z} & \frac{f^2 + s_v^2}{f} & -\frac{s_u s_v}{f} & -s_u \end{pmatrix} \dot p_c`, { display: true })
      ),
      ui.callout("bericht", "Bericht A3, Teil B, Task 1: „Every point gives the two rows of the point Jacobian from the tutorial, so $n$ points give a $2n \\times 6$ matrix.“ Die Tiefe $q_z$ steckt in der Matrix, man muss sie also kennen.")
    );
    reset();
  },
};

export default {
  id: "k14",
  title: "Bildmerkmale",
  kurz: "Punkt, Dreieck, Quadrat: was man damit regeln kann",
  aufgabe: "B1",
  steps: [stepMerkmal, stepJacobi, ...STEPS_B],
};
