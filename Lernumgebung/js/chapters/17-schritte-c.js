// Chapter 17, step 5: the finished matrix, every element explained.
import { stageCanvas, label, circleFromFeature } from "./16-kamera-helfer.js";
import { IMG, drawField, drawScene, drawFeatureMotion } from "./17-helfer.js";
import { B3C } from "./17-schritte-a.js";

const SPEED = 0.1;   // camera speed used for the arrows [m/s]
const AXES = ["v_x", "v_y", "v_z"];

// groups of elements with their explanation (Bericht, Task 3 (c)) and code lines
const GROUPS = {
  diag: {
    cells: [[0, 0], [1, 1]],
    mark: ["Jv[0][0] = -f / z;", "Jv[1][1] = -f / z;"],
    text: (n, z) => `$J_{11} = J_{22} = -f/z = -${n.f}/${n.z} = ${n.fz}$ px/m. Fährt die Kamera nach rechts (oder unten), wandert der Kreis im Bild nach links (oder oben): daher das Minus. Je weiter der Kreis weg ist, desto weniger bewegt er sich im Bild.`,
  },
  zeroTop: {
    cells: [[0, 1], [1, 0]],
    mark: ["Jv[0][1] = 0.0f;", "Jv[1][0] = 0.0f;"],
    text: () => "$J_{12} = J_{21} = 0$: Eine Bewegung entlang $x$ ändert $v$ nicht, eine Bewegung entlang $y$ ändert $u$ nicht. Schau aufs Bild: Bei $v_x$ zeigen alle Pfeile genau waagerecht.",
  },
  approach: {
    cells: [[0, 2], [1, 2]],
    mark: ["Jv[0][2] = u / z;", "Jv[1][2] = v / z;"],
    text: (n) => `$J_{13} = u/z = ${n.uz}$, $J_{23} = v/z = ${n.vz}$ px/m. Fährt die Kamera auf den Kreis zu, wird das Bild größer und alles wandert von der Bildmitte weg. Ein Kreis genau in der Mitte ($u = v = 0$) bleibt dort.`,
  },
  zeroBottom: {
    cells: [[2, 0], [2, 1]],
    mark: ["Jv[2][0] = 0.0f;", "Jv[2][1] = 0.0f;"],
    text: () => "$J_{31} = J_{32} = 0$: Seitwärts fahren ändert den Durchmesser nicht. Der Abstand zur Ebene bleibt ja gleich (der Kreis steht parallel zur Bildebene).",
  },
  scale: {
    cells: [[2, 2]],
    mark: ["Jv[2][2] = f * diameter / (z * z);"],
    text: (n) => `$J_{33} = fD/z^2 = d/z = ${n.dz}$ px/m. Fährt die Kamera auf den Kreis zu, wächst der Durchmesser. Wegen $z^2$ ist der Effekt viel stärker, wenn der Kreis nah ist.`,
  },
};
const ORDER = ["diag", "zeroTop", "approach", "zeroBottom", "scale"];
const groupOf = (r, c) => ORDER.find((k) => GROUPS[k].cells.some(([a, b]) => a === r && b === c));

// ---------------------------------------------------------------------------
export const matrix = {
  id: "matrix",
  title: "Die fertige Bild-Jacobi-Matrix",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const st = { u: 60, v: -40, z: 0.62, group: "diag", col: 0 };
    const qc = () => circleFromFeature(V, [st.u + 160, st.v + 120, (f * D) / st.z]);
    const vel = () => { const v = [0, 0, 0]; v[st.col] = SPEED; return v; };
    const view = stageCanvas(ctx, (g, w, h) => {
      const J = V.imageJacobian(st.u, st.v, st.z);
      const rate = V.mul3(J, vel());
      const m = drawScene(g, V, ui, { x: 0, y: 0, w, h }, qc(), {
        title: `Kamera fährt mit ${AXES[st.col].replace("_", "")} = ${SPEED} m/s: Pfeile = Weg in 0.5 s`,
        extra: (g2, sc, s) => {
          drawField(g2, sc, (u, v) => { const Jp = V.imageJacobian(u, v, st.z); return V.mul3(Jp, vel()); });
          drawFeatureMotion(g2, sc, s, rate);
        },
      });
      const [lx, ly] = m.toCanvas(316, 236);
      label(g, ui, `u̇ = ${ui.fmt(rate[0], 1)}  v̇ = ${ui.fmt(rate[1], 1)}  ḋ = ${ui.fmt(rate[2], 1)} px/s`, lx, ly, ui.themed(IMG.motion), { align: "right", base: "bottom", bold: true });
    });
    const M = ui.matrix({
      name: "J_I", values: V.imageJacobian(st.u, st.v, st.z), digits: 1, width: 4.6,
      rowLabels: ["$\\dot u$", "$\\dot v$", "$\\dot d$"], colLabels: ["$v_x$", "$v_y$", "$v_z$"], colColors: [C.axisX, C.axisY, C.axisZ],
    });
    const explain = ui.h("div", { style: { minHeight: "4.5em" } });
    const codeHolder = ui.h("div");
    function select(group, col) {
      st.group = group;
      st.col = col;
      M.clearHighlight().highlight(GROUPS[group].cells);
      codeHolder.textContent = "";
      codeHolder.append(ctx.code.show({ file: "cv_control.cpp", from: "void getImageJacobianCFToFF", mark: GROUPS[group].mark, title: "getImageJacobianCFToFF" }));
      update();
    }
    M.cells.forEach((row, r) => row.forEach((td, c) => {
      td.style.cursor = "pointer";
      td.title = "Element erklären";
      td.addEventListener("click", () => select(groupOf(r, c), c));
    }));
    function update() {
      const J = V.imageJacobian(st.u, st.v, st.z);
      M.set(J);
      const n = { f: String(f), z: ui.num(st.z), fz: ui.num(J[0][0], 1), uz: ui.num(J[0][2], 1), vz: ui.num(J[1][2], 1), dz: ui.num(J[2][2], 1) };
      explain.innerHTML = ui.rich(GROUPS[st.group].text(n, st.z));
      view.redraw();
    }
    const next = () => {
      const k = ORDER[(ORDER.indexOf(st.group) + 1) % ORDER.length];
      select(k, GROUPS[k].cells[GROUPS[k].cells.length - 1][1]);
    };
    const sl = [
      ui.slider({ label: "u", min: -150, max: 150, step: 1, value: st.u, unit: "px", color: C.axisX, digits: 0, onInput: (x) => { st.u = x; update(); } }),
      ui.slider({ label: "v", min: -110, max: 110, step: 1, value: st.v, unit: "px", color: C.axisY, digits: 0, onInput: (x) => { st.v = x; update(); } }),
      ui.slider({ label: "z", min: 0.3, max: 1.5, step: 0.01, value: st.z, unit: "m", color: C.axisZ, onInput: (x) => { st.z = x; update(); } }),
    ];

    ctx.text.append(
      ui.p("Die drei Gleichungen aus Schritt 3 als Matrix geschrieben:"),
      ui.tex("\\begin{pmatrix} \\dot u \\\\ \\dot v \\\\ \\dot d \\end{pmatrix} = \\underbrace{\\begin{pmatrix} -\\dfrac{f}{z} & 0 & \\dfrac{u}{z} \\\\[1.2ex] 0 & -\\dfrac{f}{z} & \\dfrac{v}{z} \\\\[1.2ex] 0 & 0 & \\dfrac{f\\,D}{z^2} \\end{pmatrix}}_{J_I} \\begin{pmatrix} v_x \\\\ v_y \\\\ v_z \\end{pmatrix}", { display: true }),
      ui.p("<b>Klick ein Element</b> der Matrix auf der Tafel an (oder „Nächstes Element“). Das Bild zeigt dann die Bewegung für die Spalte dieses Elements. Verschieb auch den Kreis mit $u$, $v$, $z$."),
      ui.buttons(ui.button("Nächstes Element", next, { variant: "primary" })),
      ...sl,
      ui.quiz({
        question: "Der Kreis ist genau in der Bildmitte ($u = v = 0$). Die Kamera fährt auf ihn zu. Was machen $u$ und $v$?",
        options: ["Sie bleiben 0, nur $d$ wächst", "Sie wandern nach außen", "Sie wandern zur Mitte"],
        correct: 0,
        hints: ["", "Stell $u = v = 0$ ein und klick auf $J_{13}$.", "Beim Näherkommen wandert nichts zur Mitte."],
        explain: "$\\dot u = \\frac{u}{z}v_z = 0$ und $\\dot v = \\frac{v}{z}v_z = 0$. Darum kann der Regler $d$ mit $v_z$ einstellen, ohne den mittigen Kreis zu verschieben.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Bild-Jacobi-Matrix live ($f = 320$ px, $D = 0.107$ m)" }, M, explain),
      ui.callout("bericht", B3C + ": Die Bedeutung jedes Elements steht dort als Liste. Die ersten zwei Zeilen sind der Translationsteil der Punkt-Jacobi-Matrix aus dem Tutorial."),
      codeHolder
    );
    select("diag", 0);
  },
};
