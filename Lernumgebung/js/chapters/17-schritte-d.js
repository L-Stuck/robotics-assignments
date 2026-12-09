// Chapter 17, steps 6-7: why the feature frame, and the inversion used by controlRobot.
import { stageCanvas, label, arrow, circleFromFeature } from "./16-kamera-helfer.js";
import { IMG, SHOW_T, numericJacobian, drawScene, drawFeatureMotion, pmatrix } from "./17-helfer.js";
import { B3C } from "./17-schritte-a.js";

// ---------------------------------------------------------------------------
export const featureFrame = {
  id: "feature-frame",
  title: "Warum u und v im Feature-Frame?",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const VZ = 0.1;
    const st = { u: 160, v: 120, z: 0.62 };
    const qc = () => circleFromFeature(V, [st.u, st.v, (f * D) / st.z]);
    const rates = () => {
      const vel = [0, 0, VZ];
      const real = V.mul3(numericJacobian(V, qc()), vel);
      const ff = V.mul3(V.imageJacobian(st.u - 160, st.v - 120, st.z), vel);
      const cv = V.mul3(V.imageJacobian(st.u, st.v, st.z), vel);
      return { real, ff, cv };
    };
    const view = stageCanvas(ctx, (g, w, h) => {
      const r = rates();
      const m = drawScene(g, V, ui, { x: 0, y: 0, w, h }, qc(), {
        title: "Kamera fährt mit vz = 0.1 m/s auf den Kreis zu (Weg in 0.5 s)",
        extra: (g2, sc, s) => {
          drawFeatureMotion(g2, sc, s, r.real);
          g2.save();
          g2.setLineDash([6 / sc, 4 / sc]);
          arrow(g2, s[0], s[1], s[0] + r.cv[0] * SHOW_T, s[1] + r.cv[1] * SHOW_T, IMG.wrong, 2 / sc, 9 / sc);
          g2.restore();
        },
      });
      const [lx, ly] = m.toCanvas(316, 236);
      label(g, ui, "violett: wirklich   rot gestrichelt: Matrix mit OpenCV-Werten", lx, ly, ui.themeColors().text, { align: "right", base: "bottom", size: 11 });
    });
    const table = ui.valueTable({ head: ["", "$\\dot u$ [px/s]", "$\\dot v$ [px/s]"], rows: [], digits: 1 });
    function update() {
      const r = rates();
      table.setRows([
        ["wirklich (Projektion, numerisch)", r.real[0], r.real[1]],
        [`$J_I$ mit Feature-Frame: $u = ${ui.num(st.u - 160, 0)}$, $v = ${ui.num(st.v - 120, 0)}$`, r.ff[0], r.ff[1]],
        [`$J_I$ mit OpenCV-Werten: $u = ${ui.num(st.u, 0)}$, $v = ${ui.num(st.v, 0)}$`, r.cv[0], r.cv[1]],
      ]);
      view.redraw();
    }
    const sl = [
      ui.slider({ label: "u_{cv}", min: 20, max: 300, step: 1, value: st.u, unit: "px", color: C.axisX, digits: 0, onInput: (x) => { st.u = x; update(); } }),
      ui.slider({ label: "v_{cv}", min: 20, max: 220, step: 1, value: st.v, unit: "px", color: C.axisY, digits: 0, onInput: (x) => { st.v = x; update(); } }),
    ];

    ctx.text.append(
      ui.p("OpenCV liefert $u$ und $v$ ab der oberen linken Ecke des Bildes. Die Herleitung zählt aber ab der Bildmitte, denn dort trifft die optische Achse das Bild ($q_x = 0 \\Rightarrow u = 0$). Darum rechnet <code>controlRobot</code> zuerst in den Feature-Frame um: $u_{ff} = u_{cv} - w/2$, $v_{ff} = v_{cv} - h/2$."),
      ui.predict({
        question: "Der Kreis ist genau in der Bildmitte, die Kamera fährt auf ihn zu. Was sagt $J_I$, wenn man die OpenCV-Werte $u = 160$, $v = 120$ einsetzt?",
        options: ["Der Kreis wandert nach rechts unten", "Der Kreis bleibt stehen"],
        correct: 0,
        answer: "$\\dot u = \\frac{160}{z}\\,v_z \\neq 0$: Die Matrix sagt eine Bewegung voraus, die es nicht gibt (roter Pfeil). Wirklich bleibt der Kreis in der Mitte. Mit dem Feature-Frame ($u = v = 0$) stimmt es.",
      }),
      ...sl,
      ui.quiz({
        question: "Warum müssen $u$ und $v$ vor <code>getImageJacobianCFToFF</code> in den Feature-Frame?",
        options: [
          "Die Herleitung misst $u$, $v$ ab der Bildmitte; mit OpenCV-Werten wären $u/z$ und $v/z$ falsch",
          "Weil OpenCV keine negativen Pixel kennt",
          "Damit der Durchmesser $d$ stimmt",
        ],
        correct: 0,
        hints: ["", "Es geht nicht um das Speichern, sondern um die Formel.", "$d$ ist eine Länge und ändert sich bei der Verschiebung gar nicht."],
        explain: "Nur die Einträge $u/z$ und $v/z$ hängen von $u$, $v$ ab. Mit dem falschen Ursprung würde der Regler bei jedem Näherkommen eine Seitwärtsbewegung erwarten und falsch gegensteuern.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Vorhersage gegen Wirklichkeit" }, table),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (b): $u_{ff} = u_{cv} - \\frac{w}{2}$, $v_{ff} = v_{cv} - \\frac{h}{2}$, $d_{ff} = d_{cv}$ mit $w = 320$, $h = 240$. " + B3C + ": $u$, $v$ sind die Mitte des Kreises im Feature-Frame."),
      ctx.code.show({ file: "cv_control.cpp", from: "PrVector3 desired_s_ff;", to: "getImageJacobianCFToFF(Jv, current_s_ff[0]", mark: ["transformFromOpenCVFToFF(current_s_opencvf, current_s_ff);", "getImageJacobianCFToFF(Jv, current_s_ff[0]"], title: "controlRobot: erst umrechnen, dann die Matrix" })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const umkehrung = {
  id: "umkehrung",
  title: "Umkehrung: vom Fehler zur Kamerageschwindigkeit",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const s = [230, 80, 40];   // current circle (u, v, d) in the OpenCV frame
    let map = null;
    let dragging = false;
    const step = () => V.controlStep({ circle: { u: s[0], v: s[1], d: s[2] }, x: V.WALL_POSE });
    const view = stageCanvas(ctx, (g, w, h) => {
      const r = step();
      map = drawScene(g, V, ui, { x: 0, y: 0, w, h }, circleFromFeature(V, s), {
        title: "Zieh den Kreis mit der Maus (grau gestrichelt: Soll)",
        extra: (g2, sc) => {
          g2.save();
          g2.strokeStyle = IMG.desired;
          g2.lineWidth = 1.5 / sc;
          g2.setLineDash([5 / sc, 4 / sc]);
          g2.beginPath();
          g2.arc(160, 120, V.CAM.dDesired / 2, 0, 2 * Math.PI);
          g2.stroke();
          g2.restore();
          arrow(g2, s[0], s[1], 160, 120, IMG.error, 2 / sc, 9 / sc);
        },
      });
      const [lx, ly] = map.toCanvas(316, 236);
      label(g, ui, `e = (${ui.fmt(r.error[0], 0)}, ${ui.fmt(r.error[1], 0)}, ${ui.fmt(r.error[2], 0)}) px`, lx, ly, ui.themed(IMG.error), { align: "right", base: "bottom", bold: true });
    });
    const cv = view.canvas;
    cv.style.touchAction = "none";
    const moveTo = (ev) => {
      if (!map) return;
      const [px, py] = view.toLocal(ev);
      const [x, y] = map.toImage(px, py);
      s[0] = Math.min(310, Math.max(10, x));
      s[1] = Math.min(230, Math.max(10, y));
      sl[0].set(s[0]);
      sl[1].set(s[1]);
      update();
    };
    cv.addEventListener("pointerdown", (ev) => {
      dragging = true;
      moveTo(ev);
      if (ev.isTrusted) cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener("pointermove", (ev) => { if (dragging) moveTo(ev); });
    cv.addEventListener("pointerup", () => { dragging = false; });
    cv.addEventListener("pointercancel", () => { dragging = false; });

    const Jm = ui.matrix({ name: "J_I", values: V.imageJacobian(0, 0, 1), digits: 1, rowLabels: ["$\\dot u$", "$\\dot v$", "$\\dot d$"], colLabels: ["$v_x$", "$v_y$", "$v_z$"], colColors: [C.axisX, C.axisY, C.axisZ] });
    const Ji = ui.matrix({ name: "J_I^{-1}", values: V.imageJacobian(0, 0, 1), digits: 4, width: 4.6 });
    const chain = ui.tex("", { display: true });
    const det = ui.tex("", { display: true });
    function update() {
      const r = step();
      const n = ui.num;
      const vec = (a, k) => pmatrix(a.map((x) => [n(x, k)]));
      Jm.set(r.J);
      Ji.set(r.Jinv);
      chain.set(`\\begin{aligned} e &= s_d - s = ${vec(r.error, 0)}\\text{px}, \\quad \\dot s = \\frac{e}{t_0} = ${vec(r.vFeature, 0)}\\tfrac{\\text{px}}{\\text{s}} \\\\ \\dot p_c &= J_I^{-1}\\,\\dot s = ${vec(r.vCam, 3)}\\tfrac{\\text{m}}{\\text{s}} \\end{aligned}`);
      const zz = r.z;
      det.set(`z = ${n(zz, 3)}\\,\\text{m}, \\qquad \\det J_I = \\left(-\\frac{f}{z}\\right)^2 \\cdot \\frac{f\\,D}{z^2} = ${n(V.det3(r.J), 0)} \\neq 0`);
      view.redraw();
    }
    const sl = [
      ui.slider({ label: "u_{cv}", min: 10, max: 310, step: 1, value: s[0], unit: "px", color: C.axisX, digits: 0, onInput: (x) => { s[0] = x; update(); } }),
      ui.slider({ label: "v_{cv}", min: 10, max: 230, step: 1, value: s[1], unit: "px", color: C.axisY, digits: 0, onInput: (x) => { s[1] = x; update(); } }),
      ui.slider({ label: "d", min: 20, max: 130, step: 1, value: s[2], unit: "px", color: C.axisZ, digits: 0, onInput: (x) => { s[2] = x; update(); } }),
    ];
    const place = (u, v, d) => { s[0] = u; s[1] = v; s[2] = d; sl.forEach((x, i) => x.set(s[i])); update(); };

    ctx.text.append(
      ui.p("Der Regler braucht die Gegenrichtung: Er kennt den Fehler im Bild und sucht die Kamerageschwindigkeit. Gewünscht ist $\\dot s = e / t_0$ mit $e = s_d - s$ und $t_0 = 0.3$ s, also"),
      ui.tex("\\dot p_c = J_I^{-1}\\,\\dot s", { display: true }),
      ui.predict({
        question: "Der Kreis ist rechts von der Mitte, sonst stimmt alles. In welche Richtung muss die Kamera fahren?",
        options: ["Nach rechts ($v_x > 0$), dann wandert der Kreis nach links", "Nach links ($v_x < 0$)"],
        correct: 0,
        answer: "$e_u = 0 - u < 0$, also $\\dot s_u < 0$. Mit $\\dot u = -\\frac{f}{z} v_x$ folgt $v_x > 0$: Die Kamera fährt dem Kreis hinterher.",
        onReveal: () => place(240, 120, 55),
      }),
      ...sl,
      ui.quiz({
        question: "Warum ist $J_I$ hier immer invertierbar?",
        options: [
          "Obere Dreiecksmatrix, die Diagonale $-f/z$, $-f/z$, $fD/z^2$ ist nie 0",
          "Weil $t_0 = 0.3$ s ist",
          "Weil $u$ und $v$ klein sind",
        ],
        correct: 0,
        hints: ["", "$t_0$ steht gar nicht in $J_I$.", "Zieh den Kreis in eine Ecke: $\\det J_I$ ändert sich nicht."],
        explain: "Die Determinante einer Dreiecksmatrix ist das Produkt der Diagonale: $(f/z)^2 \\cdot fD/z^2 > 0$ für jedes endliche $z > 0$. $u$ und $v$ stehen nur oberhalb der Diagonale.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Ein Durchlauf von controlRobot bis zur Kamerageschwindigkeit" }, chain, ui.row(Jm, Ji), det),
      ui.callout("code", "<code>controlRobot</code> ruft <code>Jv.pseudoInverse(Jv_inv)</code> auf (vorgegeben). Für eine quadratische, invertierbare Matrix ist die Pseudoinverse genau die normale Inverse. Gebraucht würde sie erst bei mehr Merkmalen als Freiheitsgraden (B1: vier Punkte)."),
      ui.callout("bericht", B3C + " leitet $J_I$ her; <code>controlRobot</code> nutzt es so: Fehler im Feature-Frame, $\\dot s = e / t_0$, $\\dot p_c = J_I^{-1}\\dot s$. Danach dreht Kapitel 18 $\\dot p_c$ vom Kamera-Frame in die Basis."),
      ctx.code.show({ file: "cv_control.cpp", from: "PrVector3 error_s_ff = desired_s_ff - current_s_ff;", to: "PrVector3 vel_ee_cf = Jv_inv*vel_f_ff;", mark: ["Jv.pseudoInverse(Jv_inv);", "PrVector3 vel_f_ff = error_s_ff / t0;", "PrVector3 vel_ee_cf = Jv_inv*vel_f_ff;"], title: "controlRobot" })
    );
    update();
  },
};
