// Chapter 3: forward kinematics (tasks A2 and A3).
// Model of the sheet (Fig. 1, y0 points down) everywhere, except the last step (simulator frame).

const PI = Math.PI;
const HL = "var(--hl)"; // highlighted cells (theme token in css/base.css)

// TeX names of the transforms (kept in normal strings, so "${" never appears in a template literal)
const N = {
  "01": "{}^0_1T",
  "12": "{}^1_2T",
  "23": "{}^2_3T",
  "3E": "{}^3_ET",
  "02": "{}^0_2T",
  "03": "{}^0_3T",
  "0E": "{}^0_ET",
  gen: "{}^{i-1}_{\\;\\;i}T",
};

const ZERO_ROWS = [
  ["0", "0", "1", "0"],
  ["0", "0", "0", "1"],
];

// symbolic matrices as in the report (Task 2)
const SYM = {
  general: [
    ["$c\\theta_i$", "$-s\\theta_i$", "0", "$a_{i-1}$"],
    ["$s\\theta_i\\, c\\alpha_{i-1}$", "$c\\theta_i\\, c\\alpha_{i-1}$", "$-s\\alpha_{i-1}$", "$-s\\alpha_{i-1}\\, d_i$"],
    ["$s\\theta_i\\, s\\alpha_{i-1}$", "$c\\theta_i\\, s\\alpha_{i-1}$", "$c\\alpha_{i-1}$", "$c\\alpha_{i-1}\\, d_i$"],
    ["0", "0", "0", "1"],
  ],
  simple: [["$c\\theta_i$", "$-s\\theta_i$", "0", "$a_{i-1}$"], ["$s\\theta_i$", "$c\\theta_i$", "0", "0"], ...ZERO_ROWS],
  "01": [["$c_1$", "$-s_1$", "0", "0"], ["$s_1$", "$c_1$", "0", "0"], ...ZERO_ROWS],
  "12": [["$s_2$", "$c_2$", "0", "$L_1$"], ["$-c_2$", "$s_2$", "0", "0"], ...ZERO_ROWS],
  "23": [["$c_3$", "$-s_3$", "0", "$L_2$"], ["$s_3$", "$c_3$", "0", "0"], ...ZERO_ROWS],
  "3E": [["1", "0", "0", "$L_3$"], ["0", "1", "0", "0"], ...ZERO_ROWS],
  "02raw": [["$c_1 s_2 + s_1 c_2$", "$c_1 c_2 - s_1 s_2$", "0", "$L_1 c_1$"], ["$s_1 s_2 - c_1 c_2$", "$s_1 c_2 + c_1 s_2$", "0", "$L_1 s_1$"], ...ZERO_ROWS],
  "02": [["$s_{12}$", "$c_{12}$", "0", "$L_1 c_1$"], ["$-c_{12}$", "$s_{12}$", "0", "$L_1 s_1$"], ...ZERO_ROWS],
  "03raw": [
    ["$s_{12} c_3 + c_{12} s_3$", "$c_{12} c_3 - s_{12} s_3$", "0", "$L_1 c_1 + L_2 s_{12}$"],
    ["$s_{12} s_3 - c_{12} c_3$", "$s_{12} c_3 + c_{12} s_3$", "0", "$L_1 s_1 - L_2 c_{12}$"],
    ...ZERO_ROWS,
  ],
  "03": [["$s_{123}$", "$c_{123}$", "0", "$L_1 c_1 + L_2 s_{12}$"], ["$-c_{123}$", "$s_{123}$", "0", "$L_1 s_1 - L_2 c_{12}$"], ...ZERO_ROWS],
  "0E": [
    ["$s_{123}$", "$c_{123}$", "0", "$L_1 c_1 + L_2 s_{12} + L_3 s_{123}$"],
    ["$-c_{123}$", "$s_{123}$", "0", "$L_1 s_1 - L_2 c_{12} - L_3 c_{123}$"],
    ...ZERO_ROWS,
  ],
};

const PRESETS = [
  { label: "Nullstellung", q: [0, 0, 0] },
  { label: "q = (0.3, 0.6, −0.7)", q: [0.3, 0.6, -0.7] },
  { label: "q = (π/4, −π/4, π/4)", q: [PI / 4, -PI / 4, PI / 4] },
];

// matrix with the usual row/column look of a homogeneous transform
function mat(ui, name, values, digits = 2) {
  return ui.matrix({ name, values, digits, width: 3.4 });
}

// small labelled block on the board: caption above a matrix
function block(ui, caption, ...children) {
  return ui.h("div", { style: { minWidth: "0" } }, ui.h("div", { class: "ui-quiz-hint", style: { margin: "0 0 4px" }, html: ui.rich(caption) }), ...children);
}

function maxAbsDiff(A, B) {
  let m = 0;
  for (let r = 0; r < A.length; r++) for (let c = 0; c < A[r].length; c++) m = Math.max(m, Math.abs(A[r][c] - B[r][c]));
  return m;
}

export default {
  id: "k3",
  title: "Vorwärts­kinematik",
  kurz: "Von den Gelenkwinkeln zur Position der Hand",
  aufgabe: "A2, A3",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "frage",
      title: "Die Frage: Wo ist die Hand?",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.showFrame("0");
        robot.enableDrag(true);
        robot.addMarker({ at: "ee", label: "Hand", color: C.ee });

        const T = mat(ui, N["0E"], kin.T0E([0, 0, 0]));
        T.highlight([[0, 3], [1, 3]], HL).label(0, 3, "$x$").label(1, 3, "$y$");
        const live = ui.tex("", { display: true });
        const sliders = ui.jointSliders(robot, { presets: PRESETS, onChange: update });
        function update(q) {
          T.set(kin.T0E(q));
          const f = kin.F(q);
          const n = ui.num;
          live.set(`q = (${n(q[0])},\\ ${n(q[1])},\\ ${n(q[2])}) \\;\\longmapsto\\; F(q) = (x, y, \\alpha) = (${n(f[0])},\\ ${n(f[1])},\\ ${n(f[2])})`);
        }

        ctx.text.append(
          ui.p("Die Vorwärtskinematik (forward kinematics) beantwortet genau eine Frage: Du kennst die drei Gelenkwinkel $q = (q_1, q_2, q_3)$. Wo ist dann die Hand (end effector), und wie ist sie gedreht?"),
          ui.p("Beweg die Regler oder zieh direkt an den Gliedern. Rechts siehst du die Antwort in zwei Formen: als 4×4-Matrix ${}^0_ET(q)$ (Task A2) und als Vektor $F(q) = (x, y, \\alpha)$ (Task A3)."),
          sliders,
          ui.toggle({ label: "Spur der Hand zeichnen", onChange: (on) => robot.setTrace(on, { color: C.actual }) }),
          ui.quiz({
            question: "Was ist bei der Vorwärtskinematik gegeben, und was wird gesucht?",
            options: [
              "Gegeben sind die Gelenkwinkel $q$, gesucht ist die Lage der Hand.",
              "Gegeben ist die Lage der Hand, gesucht sind die Gelenkwinkel $q$.",
              "Gegeben sind die Drehmomente, gesucht sind die Gelenkwinkel.",
            ],
            correct: 0,
            hints: ["", "Das ist die Umkehrung (inverse Kinematik). Die braucht ihr in A2 nicht.", "Das ist Dynamik. Für die Vorwärtskinematik spielen Kräfte keine Rolle."],
            explain: "$q$ rein, $(x, y, \\alpha)$ raus. Die Funktion ist eindeutig: Zu jedem $q$ gehört genau eine Lage der Hand.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Eingabe und Ausgabe (Modell von Fig. 1)" }, live, T),
          ui.callout("bericht", "Teil A, Task 2 leitet ${}^0_ET(q)$ her, Task 3 macht daraus $F(q)$. Alle Winkel in Radiant."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "void ForwardKinematicsPuma2D::setJoints",
            mark: ["computeT0_E();", "computeF();"],
            title: "setJoints ruft alle compute-Funktionen der Reihe nach auf",
          })
        );
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "dh-matrix",
      title: "Die allgemeine DH-Matrix schrumpft",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const PREV = ["0", "1", "2", "3"];
        const CUR = ["1", "2", "3", "E"];
        let row = 1;
        let alpha = 0, d = 0;
        robot.setJoints([0.3, 0.6, -0.7]);

        // imagined frame i for alpha != 0 or d != 0 (drawn with thin arrows)
        function hypPose(q) {
          const r = kin.dhTable(q)[row];
          const T0prev = kin.framePoses(q)[PREV[row]];
          return kin.matMul(T0prev, kin.dhTransform(alpha, r[1], d, r[3]));
        }
        const hyp = [0, 1, 2].map((j) =>
          robot.addArrow({
            from: (q) => {
              const T = hypPose(q);
              return [T[0][3], T[1][3], T[2][3]];
            },
            // hidden by zero length: RobotView makes arrows visible again on every joint change
            vec: (q) => {
              if (Math.abs(alpha) < 1e-9 && Math.abs(d) < 1e-9) return [0, 0, 0];
              const T = hypPose(q);
              return [T[0][j] * 0.13, T[1][j] * 0.13, T[2][j] * 0.13];
            },
            color: [C.axisX, C.axisY, C.axisZ][j],
            label: ["x'", "y'", "z'"][j],
            width: 0.7,
            frame: "sheet",
          })
        );
        function showFrames() {
          robot.hideFrames();
          robot.showFrame(PREV[row], true, { length: 0.11 });
          robot.showFrame(CUR[row], true, { length: 0.16 });
          hyp.forEach((a) => a.set({}));
        }

        const general = mat(ui, N.gen, SYM.general);
        const simple = mat(ui, N.gen, SYM.simple);
        const numeric = mat(ui, "", kin.identity(4));
        const params = ui.tex("", { display: true });

        function update() {
          const q = robot.getJoints();
          const r = kin.dhTable(q)[row];
          const M = kin.dhTransform(alpha, r[1], d, r[3]);
          const S = kin.dhTransform(0, r[1], 0, r[3]);
          numeric.set(M).clearHighlight();
          const diff = [];
          for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (Math.abs(M[i][j] - S[i][j]) > 1e-9) diff.push([i, j]);
          numeric.highlight(diff, HL);
          const n = ui.num;
          params.set(
            `\\begin{gathered}\\text{Zeile ${CUR[row]}:}\\ \\alpha_{i-1} = ${n(alpha)},\\ a_{i-1} = ${n(r[1])},\\ d_i = ${n(d)},\\ \\theta_i = ${n(r[3])} \\\\ c\\alpha_{i-1} = ${n(Math.cos(alpha))},\\quad s\\alpha_{i-1} = ${n(Math.sin(alpha))}\\end{gathered}`
          );
          hyp.forEach((a) => a.set({}));
        }

        const rowSel = ui.segmented({
          options: CUR.map((c, i) => ({ value: String(i), label: "Zeile " + c })),
          value: String(row),
          onChange: (v) => {
            row = Number(v);
            showFrames();
            update();
          },
        });
        let iso = false;
        const tilt = () => {
          if (!iso) robot.setCamera("iso");
          iso = true;
        };
        const aSlider = ui.slider({
          label: "\\alpha_{i-1}",
          min: -PI / 2,
          max: PI / 2,
          step: 0.01,
          value: 0,
          unit: "rad",
          color: C.text,
          onInput: (v) => {
            alpha = v;
            tilt();
            showFrames();
            update();
          },
        });
        const dSlider = ui.slider({
          label: "d_i",
          min: -0.2,
          max: 0.2,
          step: 0.005,
          value: 0,
          unit: "m",
          color: C.text,
          digits: 3,
          onInput: (v) => {
            d = v;
            tilt();
            showFrames();
            update();
          },
        });
        const sliders = ui.jointSliders(robot, { onChange: () => update() });

        ctx.text.append(
          ui.p("Jede Zeile der DH-Tabelle (Kapitel 2) liefert eine Transformation ${}^{i-1}_{\\;\\;i}T$ von Frame $i-1$ nach Frame $i$. Die allgemeine Form nach Craig (Tutorial, S. 74) hat vier Parameter: $\\alpha_{i-1}$, $a_{i-1}$, $d_i$, $\\theta_i$."),
          ui.p("<b>Probier es aus:</b> Stell $\\alpha_{i-1}$ oder $d_i$ auf etwas anderes als 0. Gelb markiert sind die Einträge, die dann anders sind. In 3D erscheint ein gedachter Frame $i$ mit dünnen Pfeilen ($x'$, $y'$, $z'$), der aus der Ebene kippt oder sich entlang $z$ verschiebt."),
          rowSel,
          aSlider,
          dSlider,
          ui.buttons(
            ui.button(
              "Wie bei uns: α = 0, d = 0",
              () => {
                alpha = 0;
                d = 0;
                aSlider.set(0);
                dSlider.set(0);
                robot.setCamera("front");
                iso = false;
                showFrames();
                update();
              },
              { variant: "primary" }
            )
          ),
          sliders,
          ui.callout("achtung", "$\\alpha_{i-1}$ ist hier ein DH-Parameter (Verdrehung der $z$-Achsen). Mit dem Winkel $\\alpha$ der Hand in $F(q)$ hat er nichts zu tun."),
          ui.quiz({
            question: "Was bleibt von der Matrix übrig, wenn $\\alpha_{i-1} = 0$ und $d_i = 0$ sind?",
            options: [
              "Eine Drehung um $z$ um $\\theta_i$ und eine Verschiebung um $a_{i-1}$ entlang $x$",
              "Nur eine Verschiebung um $a_{i-1}$",
              "Eine Drehung um $x$ um $\\alpha_{i-1}$",
            ],
            correct: 0,
            hints: ["", "Schau auf die linke obere 2×2-Ecke: $c\\theta_i$ und $s\\theta_i$ bleiben stehen.", "Mit $\\alpha_{i-1} = 0$ gibt es gerade keine Drehung um $x$."],
            explain: "Mit $c\\alpha = 1$ und $s\\alpha = 0$ fällt die dritte Zeile und Spalte weg. Bericht: „This is just a rotation about $z$ by $\\theta_i$ and a shift by $a_{i-1}$ along $x$.“",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Original und vereinfacht" },
            ui.row(block(ui, "Original (Craig)", general), block(ui, "Vereinfacht mit $\\alpha_{i-1} = 0$, $d_i = 0$", simple))
          ),
          ui.card({ title: "Mit deinen Werten" }, params, numeric),
          ui.callout("bericht", "Task 2, „Simplification“: Für unseren Roboter ist $\\alpha_{i-1} = 0$ und $d_i = 0$ in allen Zeilen, also $c\\alpha_{i-1} = 1$ und $s\\alpha_{i-1} = 0$. Grund (Task 1): Der Arm ist eben, alle Gelenkachsen sind parallel, und es gibt keine Verschiebung entlang $z$."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "updates the variable T0_1",
            to: "so T0_1 is a pure rotation",
            mark: ["All joint axes of the planar arm are parallel"],
            title: "Herleitung im Kommentar über computeT0_1",
          })
        );
        showFrames();
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "gliedmatrizen",
      title: "Die vier Gliedmatrizen live",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const KEYS = ["01", "12", "23", "3E"];
        const PREV = ["0", "1", "2", "3"];
        const CUR = ["1", "2", "3", "E"];
        const FN = ["computeT0_1", "computeT1_2", "computeT2_3", "computeT3_E"];
        const ANCHOR = ["updates the variable T0_1", "updates the variable T1_2", "updates the variable T2_3", "updates the variable T3_E"];
        const MARK = [["T0_1[0][0] = c1;", "T0_1[1][0] = s1;"], ["T1_2[0][0] = s2;", "T1_2[0][3] = l1;"], ["T2_3[0][0] = c3;", "T2_3[0][3] = l2;"], ["T3_E[0][3] = l3;"]];
        const NOTE = [
          "Frame 0 und Frame 1 liegen im selben Punkt ($a_0 = 0$). ${}^0_1T$ ist deshalb eine reine Drehung um $q_1$.",
          "Frame 2 sitzt am Ende von Glied 1 ($a_1 = L_1$). Oben links steht $s_2$ statt $c_2$, das erklärt der nächste Schritt.",
          "Frame 3 sitzt am Ende von Glied 2 ($a_2 = L_2$). $x_2$ und $x_3$ zeigen in der Nullstellung beide nach oben, also kein Versatz.",
          "Zwischen Frame 3 und E gibt es kein Gelenk ($\\theta_4 = 0$). ${}^3_ET$ verschiebt nur um $L_3$ entlang $x_3$ und ist konstant.",
        ];
        let k = 0;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);

        const symHolder = ui.h("div");
        const numeric = mat(ui, "", kin.identity(4));
        const dhRow = ui.valueTable({ head: ["Zeile", "$\\alpha_{i-1}$", "$a_{i-1}$", "$d_i$", "$\\theta_i$ [rad]"], rows: [["", 0, 0, 0, 0]] });
        const note = ui.h("div");
        const codeHolder = ui.h("div");

        function select(i) {
          k = i;
          symHolder.textContent = "";
          symHolder.append(mat(ui, N[KEYS[k]], SYM[KEYS[k]]));
          note.innerHTML = ui.rich(NOTE[k]);
          codeHolder.textContent = "";
          codeHolder.append(ctx.code.show({ file: "forwardkinematics.cpp", from: ANCHOR[k], mark: MARK[k], title: FN[k], maxHeight: 300 }));
          robot.hideFrames();
          robot.showFrame(PREV[k], true, { length: 0.11 });
          robot.showFrame(CUR[k], true, { length: 0.17 });
          robot.highlight(k < 3 ? { joint: k + 1 } : { link: 3 });
          update(robot.getJoints());
        }
        function update(q) {
          numeric.set(kin.linkTransforms(q)[k]);
          const r = kin.dhTable(q)[k];
          dhRow.setRows([[CUR[k], r[0], r[1], r[2], r[3]]]);
        }

        const sel = ui.segmented({
          options: KEYS.map((key, i) => ({ value: String(i), label: "$" + N[key] + "$" })),
          value: "0",
          onChange: (v) => select(Number(v)),
        });
        const sliders = ui.jointSliders(robot, { presets: PRESETS, onChange: update });

        ctx.text.append(
          ui.p("Setzt du die vier Zeilen der DH-Tabelle in die vereinfachte Matrix ein, bekommst du vier Matrizen. Wähle eine aus und beweg die Gelenke. Im Arm leuchten die zwei Frames auf, die sie verbindet (der neue Frame mit längeren Achsen)."),
          sel,
          sliders,
          ui.predict({
            question: "Eine der vier Matrizen ändert sich nie, egal wie du die Gelenke stellst. Welche?",
            options: ["$" + N["01"] + "$", "$" + N["12"] + "$", "$" + N["3E"] + "$"],
            correct: 2,
            answer: "${}^3_ET$: Zwischen Frame 3 und der Hand gibt es kein Gelenk. Die Matrix verschiebt nur um $L_3 = 0.06$ m entlang $x_3$. Wähle sie oben aus und beweg die Regler: Die Zahlen bleiben stehen.",
            onReveal: () => {
              sel.value = "3";
              select(3);
            },
          }),
          ui.quiz({
            question: "Wo in ${}^{i-1}_{\\;\\;i}T$ steht die Gliedlänge $a_{i-1}$?",
            options: ["Letzte Spalte, oberste Zeile (Verschiebung entlang $x_{i-1}$)", "Letzte Spalte, zweite Zeile", "Auf der Diagonalen"],
            correct: 0,
            hints: ["", "Die zweite Zeile wäre eine Verschiebung entlang $y_{i-1}$. Die gibt es bei uns nicht.", "Auf der Diagonalen stehen Kosinus-Terme der Drehung."],
            explain: "Die letzte Spalte ist die Lage des neuen Ursprungs, geschrieben im alten Frame. Bei uns liegt er immer $a_{i-1}$ entlang $x_{i-1}$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Formel (Bericht, Task 2) und Zahlen" }, ui.row(symHolder, numeric), note),
          ui.card({ title: "Die eingesetzte DH-Zeile" }, dhRow),
          codeHolder
        );
        select(0);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "verschiebung",
      title: "Warum in ¹₂T s₂ und c₂ vertauscht sind",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.2, 0, -0.4]);
        robot.showFrame("1", true, { length: 0.14 });
        robot.showFrame("2", true, { length: 0.18 });
        robot.highlight({ joint: 2 });
        robot.enableDrag(true);

        const xs = [], cosShift = [], s2 = [], sinShift = [], mc2 = [];
        for (let i = 0; i <= 200; i++) {
          const q2 = -PI + (2 * PI * i) / 200;
          xs.push(q2);
          cosShift.push(Math.cos(q2 - PI / 2));
          s2.push(Math.sin(q2));
          sinShift.push(Math.sin(q2 - PI / 2));
          mc2.push(-Math.cos(q2));
        }
        const p1 = plot.create({
          height: 150,
          xLabel: "q₂ [rad]",
          yLabel: "",
          yRange: [-1.1, 1.1],
          series: [
            { id: "a", label: "cos(q₂ − π/2)", color: C.joint[1], width: 4, x: xs, y: cosShift },
            { id: "b", label: "s₂ = sin q₂", color: C.text, dash: [5, 4], width: 1.6, x: xs, y: s2 },
          ],
          legendValues: false,
        });
        const p2 = plot.create({
          height: 150,
          xLabel: "q₂ [rad]",
          yLabel: "",
          yRange: [-1.1, 1.1],
          series: [
            { id: "a", label: "sin(q₂ − π/2)", color: C.joint[1], width: 4, x: xs, y: sinShift },
            { id: "b", label: "−c₂ = −cos q₂", color: C.text, dash: [5, 4], width: 1.6, x: xs, y: mc2 },
          ],
          legendValues: false,
        });
        const live = ui.tex("", { display: true });
        const T = mat(ui, N["12"], kin.T12([0, 0, 0]));
        T.highlight([[0, 0], [1, 0]], HL);

        function update(q) {
          const q2 = q[1];
          const n = ui.num;
          const a = Math.cos(q2 - PI / 2), b = Math.sin(q2 - PI / 2);
          live.set(
            `\\begin{gathered}\\cos(q_2 - \\tfrac{\\pi}{2}) = \\cos(${n(q2 - PI / 2)}) = ${n(a)} = s_2 \\\\ \\sin(q_2 - \\tfrac{\\pi}{2}) = \\sin(${n(q2 - PI / 2)}) = ${n(b)} = -c_2\\end{gathered}`
          );
          T.set(kin.T12(q));
          const wrapped = kin.wrapAngle(q2);
          p1.setPoint("now", wrapped, a, { color: C.joint[1] });
          p2.setPoint("now", wrapped, b, { color: C.joint[1] });
        }
        const sliders = ui.jointSliders(robot, { presets: [{ label: "q₂ = 0", q: [0.2, 0, -0.4] }, { label: "q₂ = π/2", q: [0.2, PI / 2, -0.4] }], onChange: update });

        ctx.text.append(
          ui.p("In Zeile 2 der DH-Tabelle steht $\\theta_2 = q_2 - \\frac{\\pi}{2}$. In der Matrix stünde also $\\cos(q_2 - \\frac{\\pi}{2})$. Die Verschiebungs-Identitäten (shift identities) machen daraus etwas Kurzes: $\\cos(q_2 - \\frac{\\pi}{2}) = s_2$ und $\\sin(q_2 - \\frac{\\pi}{2}) = -c_2$."),
          ui.predict({
            question: "Bei $q_2 = 0$: Welche Zahl steht oben links in ${}^1_2T$?",
            options: ["1", "0", "−1"],
            correct: 1,
            answer: "$s_2 = \\sin 0 = 0$. Die erste Spalte ist $x_2$, geschrieben in Frame 1: $(s_2, -c_2) = (0, -1)$. $y_1$ zeigt nach unten, also heißt $-1$: $x_2$ zeigt nach <b>oben</b>, wie Glied 2 in der Nullstellung.",
            onReveal: () => robot.setJoints([0.2, 0, -0.4], { animate: true }),
          }),
          ui.p("Beweg $q_2$. Die dicke orange Kurve und die gestrichelte liegen genau übereinander."),
          sliders,
          ui.quiz({
            question: "Warum steht in ${}^1_2T$ oben links $s_2$ und nicht $c_2$?",
            options: [
              "Weil $\\theta_2 = q_2 - \\frac{\\pi}{2}$ ist und $\\cos(q_2 - \\frac{\\pi}{2}) = s_2$ gilt",
              "Weil Gelenk 2 andersherum dreht als die anderen",
              "Weil Glied 2 länger ist als Glied 1",
            ],
            correct: 0,
            hints: ["", "Alle Gelenke drehen um parallele $z$-Achsen in dieselbe Richtung.", "Die Länge steht in der letzten Spalte, nicht in der Drehung."],
            explain: "Der Versatz $-\\frac{\\pi}{2}$ aus der DH-Tabelle steckt in $\\theta_2$. Die Identitäten verschieben Sinus und Kosinus um eine Viertelperiode gegeneinander.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Verschiebungs-Identitäten live" }, live, ui.row(p1.el, p2.el)),
          ui.card({ title: "Eingesetzt in die Matrix" }, T),
          ui.callout("bericht", "Task 2: „For row 2 we use $\\cos(q_2 - \\frac{\\pi}{2}) = s_2$ and $\\sin(q_2 - \\frac{\\pi}{2}) = -c_2$.“ Das Blatt verweist dafür auf die Liste der trigonometrischen Identitäten (Reflections, shifts, periodicity)."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "updates the variable T1_2",
            mark: ["cos(q2 - pi/2) = sin(q2) = s2", "sin(q2 - pi/2) = -cos(q2) = -c2", "T1_2[0][0] = s2;", "T1_2[1][0] = -c2;"],
            title: "computeT1_2",
            maxHeight: 280,
          })
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "kette",
      title: "Die Kette, Schritt für Schritt",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const KEYS = ["01", "02", "03", "0E"];
        const FR = ["1", "2", "3", "E"];
        const PRODUCT = [
          "{}^0_1T",
          "{}^0_2T = {}^0_1T\\;{}^1_2T",
          "{}^0_3T = {}^0_2T\\;{}^2_3T",
          "{}^0_ET = {}^0_3T\\;{}^3_ET",
        ];
        let k = 1;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        robot.highlight({ link: 4 }); // no part matches: the arm is drawn faded, frames and arrow stay visible
        const origin = robot.addArrow({
          from: [0, 0],
          to: (q) => {
            const T = kin.framePoses(q)[FR[k]];
            return [T[0][3], T[1][3]];
          },
          color: C.force,
          label: "letzte Spalte",
          width: 0.8,
          frame: "sheet",
        });

        const productTex = ui.tex("", { display: true });
        const rawHolder = ui.h("div");
        const simpleHolder = ui.h("div");
        const numeric = mat(ui, "", kin.identity(4));
        const ident = ui.tex("", { display: true });

        function select(i) {
          k = i;
          productTex.set(PRODUCT[k]);
          rawHolder.textContent = "";
          simpleHolder.textContent = "";
          if (k === 1 || k === 2) {
            rawHolder.append(block(ui, "ausmultipliziert", mat(ui, "", SYM[KEYS[k] + "raw"])));
            simpleHolder.append(block(ui, "mit den Additionstheoremen", mat(ui, "", SYM[KEYS[k]])));
          } else {
            simpleHolder.append(block(ui, k === 0 ? "erster Faktor" : "Ergebnis (Bericht, eingerahmt)", mat(ui, "", SYM[KEYS[k]])));
          }
          robot.hideFrames();
          robot.showFrame("0", true, { length: 0.1 });
          for (let j = 0; j < k; j++) robot.showFrame(FR[j], true, { length: 0.07, showZ: false });
          robot.showFrame(FR[k], true, { length: 0.18 });
          origin.set({});
          update(robot.getJoints());
        }
        function update(q) {
          numeric.set(kin.framePoses(q)[FR[k]]);
          numeric.clearHighlight().highlight([[0, 3], [1, 3]], HL);
          const t = kin.trig(q);
          const n = ui.num;
          if (k === 0) ident.set(`\\theta_1 = q_1 = ${n(q[0])}\\ \\text{rad: eine reine Drehung, Ursprung bleibt bei } (0, 0)`);
          if (k === 1)
            ident.set(
              `c_1 s_2 + s_1 c_2 = ${n(t.c1 * t.s2 + t.s1 * t.c2)} = s_{12} \\qquad c_1 c_2 - s_1 s_2 = ${n(t.c1 * t.c2 - t.s1 * t.s2)} = c_{12}`
            );
          if (k === 2)
            ident.set(
              `s_{12} c_3 + c_{12} s_3 = ${n(t.s12 * t.c3 + t.c12 * t.s3)} = s_{123} \\qquad c_{12} c_3 - s_{12} s_3 = ${n(t.c12 * t.c3 - t.s12 * t.s3)} = c_{123}`
            );
          if (k === 3) {
            const p3 = kin.framePoses(q)["3"];
            const f = kin.F(q);
            ident.set(
              `p_E = p_3 + L_3 \\begin{pmatrix} s_{123} \\\\ -c_{123} \\end{pmatrix} = \\begin{pmatrix} ${n(p3[0][3])} \\\\ ${n(p3[1][3])} \\end{pmatrix} + 0.06 \\begin{pmatrix} ${n(t.s123)} \\\\ ${n(-t.c123)} \\end{pmatrix} = \\begin{pmatrix} ${n(f[0])} \\\\ ${n(f[1])} \\end{pmatrix}`
            );
          }
        }

        const sel = ui.segmented({
          options: KEYS.map((key, i) => ({ value: String(i), label: "$" + N[key] + "$" })),
          value: String(k),
          onChange: (v) => select(Number(v)),
        });
        const sliders = ui.jointSliders(robot, { presets: PRESETS, onChange: (q) => update(q) });

        ctx.text.append(
          ui.p("Die ganze Transformation ist ein Produkt: ${}^0_ET = {}^0_1T\\,{}^1_2T\\,{}^2_3T\\,{}^3_ET$. Die Reihenfolge zählt, denn Matrixmultiplikation ist nicht kommutativ (Tutorial). Die Indizes „kürzen sich“ wie bei einer Kette."),
          ui.p("Klick dich durch die Kette. Nach jedem Faktor kennst du die Lage des nächsten Frames in Frame 0. Der violette Pfeil ist die letzte Spalte: der Ursprung dieses Frames."),
          sel,
          ui.p("Beim Ausmultiplizieren entstehen Ausdrücke wie $c_1 s_2 + s_1 c_2$. Die Additionstheoreme (angle sum identities) $s_{12} = s_1 c_2 + c_1 s_2$ und $c_{12} = c_1 c_2 - s_1 s_2$ machen daraus $s_{12}$ und $c_{12}$."),
          sliders,
          ui.quiz({
            question: "Was steht in ${}^0_2T$ in der letzten Spalte (oben)?",
            options: [
              "$(L_1 c_1,\\ L_1 s_1)$: der Ursprung von Frame 2 in Frame 0",
              "$(L_1,\\ 0)$",
              "$(L_1 c_1 + L_2 s_{12},\\ L_1 s_1 - L_2 c_{12})$",
            ],
            correct: 0,
            hints: ["", "Das ist die letzte Spalte von ${}^1_2T$, also in Frame 1 geschrieben. Frame 1 ist um $q_1$ gedreht.", "Das ist schon der Ursprung von Frame 3."],
            explain: "Frame 2 sitzt am Ende von Glied 1. Glied 1 zeigt in Richtung $q_1$, also liegt der Ursprung bei $L_1 (c_1, s_1)$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Produkt" }, productTex, ui.row(rawHolder, simpleHolder), ident),
          ui.card({ title: "Zahlen (Produkt der Matrizen)" }, numeric),
          ui.callout("code", "Der Code multipliziert nicht. <code>computeT0_E</code> schreibt direkt die fertig vereinfachte Matrix hin (Bericht: „In computeT0_E() we use this final matrix directly“)."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "This function updates the variable T0_E",
            mark: ["All four transforms rotate about the same z axis", "T0_E[0][0] = s123;", "T0_E[1][0] = -c123;"],
            title: "computeT0_E",
            maxHeight: 300,
          })
        );
        select(k);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "gliedvektoren",
      title: "Die Position ist die Summe von drei Gliedvektoren",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.highlight({ link: 4 }); // no part matches: the whole arm is drawn faded, the arrows stay visible
        robot.enableDrag(true);
        const pts = (q) => kin.jointPoints(q);
        [0, 1, 2].forEach((j) =>
          robot.addArrow({ from: (q) => pts(q)[j], to: (q) => pts(q)[j + 1], color: C.joint[j], label: `L_${j + 1}`, width: 1.5, frame: "sheet" })
        );
        robot.addArrow({ from: [0, 0], to: "ee", color: C.force, label: "(x, y)", width: 1, frame: "sheet" });

        const table = ui.valueTable({
          head: ["", "Gliedvektor", "Richtung [rad]", "$x$ [m]", "$y$ [m]"],
          rows: [
            ["Glied 1", "$L_1 (c_1,\\ s_1)$", 0, 0, 0],
            ["Glied 2", "$L_2 (s_{12},\\ -c_{12})$", 0, 0, 0],
            ["Glied 3", "$L_3 (s_{123},\\ -c_{123})$", 0, 0, 0],
            ["Summe", "$(x, y)$", "", 0, 0],
          ],
          rowColors: [C.joint[0], C.joint[1], C.joint[2], C.force],
        });
        const sumTex = ui.tex("", { display: true });
        function update(q) {
          const p = pts(q);
          const dir = [q[0], q[0] + q[1] - PI / 2, q[0] + q[1] + q[2] - PI / 2];
          for (let j = 0; j < 3; j++) {
            table.setCell(j, 2, dir[j]).setCell(j, 3, p[j + 1][0] - p[j][0]).setCell(j, 4, p[j + 1][1] - p[j][1]);
          }
          table.setCell(3, 3, p[3][0]).setCell(3, 4, p[3][1]);
          const n = ui.num;
          const t = kin.trig(q);
          sumTex.set(
            `x = L_1 c_1 + L_2 s_{12} + L_3 s_{123} = ${n(kin.L1 * t.c1)} + ${n(kin.L2 * t.s12)} + ${n(kin.L3 * t.s123)} = ${n(p[3][0])}\\,\\text{m}`.replace(/\+ -/g, "- ")
          );
        }
        const sliders = ui.jointSliders(robot, { presets: PRESETS, onChange: update });

        ctx.text.append(
          ui.p("Alle vier Matrizen drehen um dieselbe Achse $z$. Deshalb addieren sich die Winkel einfach. Glied 1 zeigt in Richtung $q_1$, Glied 2 in Richtung $q_1 + q_2 - \\frac{\\pi}{2}$, Glied 3 in Richtung $q_1 + q_2 + q_3 - \\frac{\\pi}{2}$."),
          ui.p("Die Hand liegt dann an der Spitze von drei aneinandergehängten Pfeilen: $(x, y)$ ist die <b>Summe der drei Gliedvektoren</b>. Genau das steht in der letzten Spalte von ${}^0_ET$."),
          ui.predict({
            question: "Du drehst nur $q_3$. Welche der drei Pfeile ändern sich?",
            options: ["Nur Pfeil 3 (grün)", "Pfeil 2 und 3", "Alle drei"],
            correct: 0,
            answer: "Nur der grüne Pfeil dreht sich, denn nur seine Richtung $q_1 + q_2 + q_3 - \\frac{\\pi}{2}$ enthält $q_3$. Drehst du dagegen $q_1$, drehen sich alle drei mit: $q_1$ steckt in jeder Richtung.",
            onReveal: () => {
              const q = robot.getJoints();
              robot.setJoints([q[0], q[1], q[2] + 0.9], { animate: true, duration: 1000 });
            },
          }),
          sliders,
          ui.quiz({
            question: "Warum steht beim Gliedvektor 2 in der $x$-Komponente $s_{12}$ und nicht $c_{12}$?",
            options: [
              "Weil seine Richtung $q_1 + q_2 - \\frac{\\pi}{2}$ ist und $\\cos(q_1 + q_2 - \\frac{\\pi}{2}) = s_{12}$",
              "Weil Glied 2 immer senkrecht auf Glied 1 steht",
              "Weil $y_0$ nach unten zeigt",
            ],
            correct: 0,
            hints: ["", "Nur in der Nullstellung. Stell $q_2 = 0.5$ ein: Dann steht es schräg.", "Das erklärt das Vorzeichen in der $y$-Komponente, aber nicht den Sinus in $x$."],
            explain: "Es ist dieselbe Verschiebungs-Identität wie bei ${}^1_2T$, jetzt mit der Winkelsumme $q_1 + q_2$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Drei Gliedvektoren und ihre Summe" }, table, sumTex),
          ui.callout("bericht", "Task 2: ${}^3_ET$ verschiebt nur um $L_3$ entlang $x_3$, „so the rotation stays the same and the position changes by $L_3$ times the first column“. So entsteht Schritt für Schritt die Summe."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "This function updates the variable T0_E",
            mark: ["- The position is the sum of the three link vectors", "l1 * (c1, s1)", "+ l2 * (cos(q12 - pi/2)", "+ l3 * (cos(q123 - pi/2)", "T0_E[0][3] =", "T0_E[1][3] ="],
            title: "computeT0_E: Kommentar und Position",
            maxHeight: 320,
          })
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "orientierung",
      title: "F = (x, y, α) und woher das −π/2 kommt",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.showFrame("0", true, { length: 0.14 });
        robot.showFrame("E", true, { length: 0.16 });
        robot.enableDrag(true);
        const R = 0.09;
        // reference direction x0 at the hand and the angle alpha as an arc
        robot.addPath({ points: (q) => { const p = kin.jointPoints(q)[3]; return [p, [p[0] + 0.15, p[1]]]; }, color: C.desired, dashed: true, width: 1.5, frame: "sheet" });
        robot.addPath({
          points: (q) => {
            const p = kin.jointPoints(q)[3];
            const a = kin.wrapAngle(kin.F(q)[2]);
            const out = [];
            for (let i = 0; i <= 40; i++) out.push([p[0] + R * Math.cos((a * i) / 40), p[1] + R * Math.sin((a * i) / 40)]);
            return out;
          },
          color: C.force,
          width: 2.5,
          frame: "sheet",
        });
        robot.addMarker({ at: (q) => { const p = kin.jointPoints(q)[3]; const a = kin.wrapAngle(kin.F(q)[2]) / 2; return [p[0] + 1.35 * R * Math.cos(a), p[1] + 1.35 * R * Math.sin(a)]; }, label: "α", color: C.force, size: 0.01, frame: "sheet" });
        // hidden by zero length (RobotView makes arrows visible again on every joint change)
        let wrongOn = false;
        const wrong = robot.addArrow({
          from: "ee",
          vec: (q) => { const a = q[0] + q[1] + q[2]; return wrongOn ? [0.16 * Math.cos(a), 0.16 * Math.sin(a)] : [0, 0]; },
          color: C.desired,
          label: "ohne −π/2",
          width: 0.8,
          frame: "sheet",
        });

        const table = ui.valueTable({
          head: ["", "erste Komponente", "zweite Komponente"],
          rows: [
            ["erste Spalte von ${}^0_ET$: $(s_{123},\\ -c_{123})$", 0, 0],
            ["$(\\cos\\alpha,\\ \\sin\\alpha)$ mit $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$", 0, 0],
            ["$(\\cos\\alpha,\\ \\sin\\alpha)$ ohne $-\\frac{\\pi}{2}$", 0, 0],
          ],
        });
        const Ftex = ui.tex("", { display: true });
        function update(q) {
          const t = kin.trig(q);
          const f = kin.F(q);
          const a2 = q[0] + q[1] + q[2];
          table.setCell(0, 1, t.s123).setCell(0, 2, -t.c123);
          table.setCell(1, 1, Math.cos(f[2])).setCell(1, 2, Math.sin(f[2]));
          table.setCell(2, 1, Math.cos(a2)).setCell(2, 2, Math.sin(a2));
          const n = ui.num;
          Ftex.set(
            `F(q) = \\begin{pmatrix} x \\\\ y \\\\ \\alpha \\end{pmatrix} = \\begin{pmatrix} L_1 c_1 + L_2 s_{12} + L_3 s_{123} \\\\ L_1 s_1 - L_2 c_{12} - L_3 c_{123} \\\\ q_1 + q_2 + q_3 - \\frac{\\pi}{2} \\end{pmatrix} = \\begin{pmatrix} ${n(f[0])} \\\\ ${n(f[1])} \\\\ ${n(f[2])} \\end{pmatrix}`
          );
        }
        const sliders = ui.jointSliders(robot, { presets: PRESETS, onChange: update });

        ctx.text.append(
          ui.p("Für $F(q) = (x, y, \\alpha)$ nimmst du $x$ und $y$ aus der letzten Spalte von ${}^0_ET$. $\\alpha$ ist der Winkel von $x_0$ nach $x_E$ (violetter Bogen an der Hand)."),
          ui.p("Die erste Spalte der Drehung ist die Achse $x_E$, geschrieben in Frame 0: $(s_{123}, -c_{123})$. Vergleich sie mit $(\\cos\\alpha, \\sin\\alpha)$. Daraus folgt $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$, die Summe aller $\\theta_i$ der DH-Tabelle."),
          ui.predict({
            question: "In der Nullstellung zeigt die Hand nach oben. Welchen Wert hat $\\alpha$?",
            options: ["$0$", "$-\\frac{\\pi}{2} = -1.57$", "$+\\frac{\\pi}{2} = 1.57$"],
            correct: 1,
            answer: "$\\alpha = -\\frac{\\pi}{2} = -1.57$. Positive Winkel drehen in Richtung $y_0$, also nach unten (im Uhrzeigersinn). „Oben“ liegt eine Vierteldrehung in die andere Richtung.",
            onReveal: () => robot.setJoints([0, 0, 0], { animate: true }),
          }),
          sliders,
          ui.toggle({ label: "Pfeil für $\\alpha$ <b>ohne</b> $-\\frac{\\pi}{2}$ zeigen", onChange: (on) => { wrongOn = on; wrong.set({}); } }),
          ui.quiz({
            question: "Warum steht in $\\alpha$ das $-\\frac{\\pi}{2}$?",
            options: [
              "$x_E$ zeigt in der Nullstellung nach oben, $x_0$ nach rechts. Ohne den Term wäre $\\cos\\alpha = c_{123}$ statt $s_{123}$.",
              "Weil im Simulator aufrecht $\\alpha = 0$ ist",
              "Damit $\\alpha$ immer negativ ist",
            ],
            correct: 0,
            hints: ["", "Der Simulator hat einen anderen Frame. In Teil A zählt nur Fig. 1.", "$\\alpha$ wird positiv, sobald $q_1 + q_2 + q_3 > \\frac{\\pi}{2}$."],
            explain: "Es ist derselbe Versatz wie $\\theta_2 = q_2 - \\frac{\\pi}{2}$ in der DH-Tabelle. Vergleich Zeile 1 und 3 der Tabelle: Ohne den Term passt $\\alpha$ nicht zur Drehmatrix.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Vergleich mit der Drehmatrix" }, table, Ftex),
          ui.callout("bericht", "Task 3: $\\cos\\alpha = s_{123}$, $\\sin\\alpha = -c_{123}$ $\\Rightarrow$ $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$. „This is also the sum of all $\\theta_i$ in the DH table.“ Check: $F(0, 0, 0) = (0.41, -0.49, -1.57)$."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "This function updates the variables ee_x",
            mark: ["alpha = q1 + q2 + q3 - pi/2", "F[2] = angles[0]"],
            title: "computeF (HALF_PI = π/2)",
          })
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "checks",
      title: "Sanity Checks: erst vorhersagen",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.showFrame("0");
        robot.showFrame("E", true, { length: 0.13 });
        robot.addMarker({ at: "ee", label: "Hand", color: C.ee });

        const T = mat(ui, N["0E"], kin.T0E([0, 0, 0]));
        const Ft = ui.valueTable({ head: ["", "$x$ [m]", "$y$ [m]", "$\\alpha$ [rad]"], rows: [["$F(q)$", 0, 0, 0]] });
        const qTex = ui.tex("");
        const check = ui.tex("");
        function update(q) {
          T.set(kin.T0E(q));
          const f = kin.F(q);
          Ft.setCell(0, 1, f[0]).setCell(0, 2, f[1]).setCell(0, 3, f[2]);
          const n = ui.num;
          qTex.set(`q = (${n(q[0])},\\ ${n(q[1])},\\ ${n(q[2])})`);
          const L = kin.linkTransforms(q);
          const prod = kin.matMul(kin.matMul(kin.matMul(L[0], L[1]), L[2]), L[3]);
          check.set(`\\max \\left| {}^0_1T\\,{}^1_2T\\,{}^2_3T\\,{}^3_ET - {}^0_ET \\right| = ${n(maxAbsDiff(prod, kin.T0E(q)), 2)}`);
        }
        robot.enableDrag(true);
        const sliders = ui.jointSliders(robot, { onChange: update });
        const go = (q) => () => robot.setJoints(q, { animate: true, duration: 900 });

        const cases = [
          {
            q: [0, 0, 0],
            question: "$q = (0, 0, 0)$: Wo ist die Hand?",
            options: ["$(0.41,\\ -0.49)$", "$(0.41,\\ 0.49)$", "$(0.90,\\ 0)$"],
            correct: 0,
            answer: "$(L_1,\\ -L_2 - L_3) = (0.41,\\ -0.49)$ m. Glied 1 zeigt nach rechts, Glied 2 und 3 nach oben, wie in Fig. 1. $y$ ist negativ, weil $y_0$ nach unten zeigt.",
          },
          {
            q: [0, PI / 2, 0],
            question: "$q = (0, \\frac{\\pi}{2}, 0)$: Wo ist die Hand, und wie sieht die Drehung aus?",
            options: ["$(0.90,\\ 0)$, Drehung = Einheitsmatrix", "$(0.41,\\ -0.49)$, Drehung um $\\frac{\\pi}{2}$", "$(0,\\ 0.90)$, Drehung = Einheitsmatrix"],
            correct: 0,
            answer: "$(L_1 + L_2 + L_3,\\ 0) = (0.90,\\ 0)$ m, die Drehung ist die Einheitsmatrix. Der Arm liegt gestreckt entlang $x_0$, und $x_E$ zeigt wie $x_0$ nach rechts.",
          },
          {
            q: [PI / 4, -PI / 4, PI / 4],
            question: "$q = (\\frac{\\pi}{4}, -\\frac{\\pi}{4}, \\frac{\\pi}{4})$ (Beispiel aus dem Blatt): Wo ist die Hand?",
            options: ["$(0.33,\\ -0.18)$", "$(0.33,\\ 0.18)$", "$(0.18,\\ -0.33)$"],
            correct: 0,
            answer: "$(0.33,\\ -0.18)$ m. Glied 1 zeigt schräg nach rechts unten, Glied 2 wieder senkrecht nach oben ($q_1 + q_2 = 0$), Glied 3 ist um $\\frac{\\pi}{4}$ nach rechts gekippt.",
          },
          {
            q: [0, PI / 4, 0],
            question: "$q = (0, \\frac{\\pi}{4}, 0)$ (Check aus Task 3): Wie lautet $F(q)$?",
            options: ["$(0.76,\\ -0.35,\\ -0.79)$", "$(0.76,\\ -0.35,\\ 0.79)$", "$(0.35,\\ -0.76,\\ -0.79)$"],
            correct: 0,
            answer: "$F = (0.76,\\ -0.35,\\ -0.79)$. Glied 2 und 3 stehen um $\\frac{\\pi}{4}$ nach rechts gekippt, also $\\alpha = \\frac{\\pi}{4} - \\frac{\\pi}{2} = -0.79$.",
          },
        ];
        const preds = cases.map((c) =>
          ui.predict({ question: c.question, options: c.options, correct: c.correct, answer: c.answer, onReveal: go(c.q) })
        );

        ctx.text.append(
          ui.p("Das Blatt verlangt Sanity Checks mit Vielfachen von $\\frac{\\pi}{4}$. Sag für jede Stellung zuerst voraus, was herauskommt. Nach deiner Wahl fährt der Arm hin und rechts stehen die Zahlen."),
          ...preds,
          ui.p("Danach kannst du eigene Stellungen ausprobieren:"),
          sliders,
          ui.quiz({
            question: "Warum ist $y$ in der Nullstellung negativ, obwohl die Hand oben ist?",
            options: [
              "Weil $y_0$ in Fig. 1 nach unten zeigt. Die Hand ist $L_2 + L_3 = 0.49$ m über Gelenk 2.",
              "Weil Gelenk 2 einen Versatz von $-\\frac{\\pi}{2}$ hat",
              "Das ist ein Vorzeichenfehler, im Simulator ist es richtig",
            ],
            correct: 0,
            hints: ["", "Der Versatz erklärt, warum Glied 2 nach oben zeigt, aber nicht das Vorzeichen von $y$.", "Kein Fehler: Zwei Frames, zwei Vorzeichen. Im Simulator zeigt $y$ nach oben."],
            explain: "Bericht: „$y$ is negative because $y_0$ points down.“",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Aktuelle Stellung" }, qTex, T, Ft),
          ui.card({ title: "Gegenprobe: Produkt gegen geschlossene Form" }, check, ui.p("Die vereinfachte Matrix stimmt mit dem Produkt der vier Matrizen überein (bis auf Rundung). Diesen Vergleich habt ihr auch in eurem eigenen Test gemacht.")),
          ui.callout("bericht", "Task 2, „Checks“: $q = 0$ ergibt $(0.41, -0.49)$, $q = (0, \\frac{\\pi}{2}, 0)$ ergibt $(0.90, 0)$ mit Einheitsmatrix, $q = (\\frac{\\pi}{4}, -\\frac{\\pi}{4}, \\frac{\\pi}{4})$ ergibt $(0.33, -0.18)$. Task 3: $F(0, \\frac{\\pi}{4}, 0) = (0.76, -0.35, -0.79)$."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "int main()", mark: ["fk->setJoints(0.0,0.0,0.0);"], title: "main() zum Testen (q = 0)" })
        );
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "simframe",
      title: "Fig. 1 und Simulatorframe",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        robot.showFrame("0", true, { length: 0.2 });
        robot.showFrame("sim", true, { length: 0.2 });
        robot.addMarker({ at: "ee", label: "Hand", color: C.ee });

        const table = ui.valueTable({
          head: ["", "$x$ [m]", "$y$ [m]", "$\\alpha$ [rad]"],
          rows: [
            ["Fig. 1: $F(q)$ (Teil A)", 0, 0, 0],
            ["umgerechnet: $(x,\\ -y,\\ \\alpha + \\frac{\\pi}{2})$", 0, 0, 0],
            ["Simulator: <code>gv.x</code> (Modell des Simulators)", 0, 0, 0],
          ],
        });
        function update(q) {
          const f = kin.F(q);
          const s = kin.sheetToSim(f);
          const g = kin.simF(q);
          [f, s, g].forEach((v, r) => table.setCell(r, 1, v[0]).setCell(r, 2, v[1]).setCell(r, 3, v[2]));
        }
        const model = ui.segmented({
          options: [
            { value: "sheet", label: "Arm wie in Fig. 1" },
            { value: "sim", label: "Arm wie im Simulator" },
          ],
          value: "sheet",
          onChange: (v) => {
            model.value = v;
            robot.setModel(v);
          },
        });
        const sliders = ui.jointSliders(robot, { presets: [{ label: "Nullstellung", q: [0, 0, 0] }, { label: "proj1-Ziel", q: kin.PROJ1_GOAL }], onChange: update });

        ctx.text.append(
          ui.p("Teil A rechnet im Frame von Fig. 1: $x_0$ nach rechts, $y_0$ nach <b>unten</b>. Der Simulator meldet in <code>gv.x</code> Werte in seinem eigenen Frame: $y$ nach <b>oben</b>, und $\\alpha = 0$ heißt aufrecht. Beide Frames haben ihren Ursprung in Gelenk 1."),
          ui.p("Beweg den Arm und vergleich die Zeilen. Schalte auch das Armmodell um: Der Simulator rechnet mit anderen Maßen."),
          model,
          sliders,
          ui.quiz({
            question: "Im Simulator ist aufrecht $\\alpha = 0$, bei euch $-\\frac{\\pi}{2}$. Ist das ein Widerspruch?",
            options: [
              "Nein, das sind zwei Frames. Teil A rechnet in Fig. 1, Teil C nimmt nur Werte des Simulators.",
              "Ja, euer $\\alpha$ in Teil A ist falsch",
              "Ja, der Simulator hat einen Fehler",
            ],
            correct: 0,
            hints: ["", "Euer $\\alpha$ passt zur Drehmatrix in Fig. 1 (vorheriger Schritt).", "Der Simulator zählt $\\alpha$ einfach ab der Senkrechten, mit $y$ nach oben."],
            explain: "Umrechnung: $y_{sim} = -y_0$ und $\\alpha_{sim} = \\alpha_0 + \\frac{\\pi}{2}$. Teil C benutzt nur <code>gv.x</code>, <code>gv.Jtranspose</code> und <code>gv.G</code> aus dem Simulator.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Die Hand in beiden Frames" }, table),
          ui.callout(
            "beobachtung",
            "Zeile 2 und 3 sind nicht gleich. Der Simulator rechnet mit den Maßen des echten Puma: Oberarm 0.4318 m, ein Versatz von 0.0203 m am Ellbogen, und der Punkt in <code>gv.x</code> liegt 0.16 m hinter dem Handgelenk. Das haben wir aus den Aufnahmen bestimmt. Werte aus <code>gv.x</code> deshalb nie mit $F(q)$ aus Teil A vergleichen."
          ),
          ui.callout("bericht", "Teil C beginnt mit: „In this part everything is in the simulator frame ($x$ to the right, $y$ up).“ Auch das Blatt weist darauf hin, dass $y$ im Simulator andersherum zeigt als in Fig. 1."),
          ctx.code.show({
            file: "forwardkinematics.cpp",
            from: "This function updates the variables ee_x",
            mark: ["In the zero configuration the end effector points up", "because y0 points down."],
            title: "computeF: Kommentar zum Vorzeichen",
          }),
          ui.presentation({
            items: [
              {
                q: { de: "Habt ihr vereinfacht? Was war die Originalgleichung?", en: "Did you simplify? What was the original equation?" },
                a: {
                  de: "Ja. Original ist die allgemeine DH-Matrix nach Craig. Erst haben wir $\\alpha = 0$ und $d = 0$ eingesetzt, dann für Zeile 2 die Verschiebungs-Identitäten $\\cos(q_2 - \\frac{\\pi}{2}) = s_2$, $\\sin(q_2 - \\frac{\\pi}{2}) = -c_2$, und beim Multiplizieren die Additionstheoreme. So steht im Ergebnis nur noch $s_{12}$, $c_{123}$ usw.",
                  en: "Yes. The original is the general DH matrix (Craig). First we put in $\\alpha = 0$ and $d = 0$, then for row 2 the shift identities $\\cos(q_2 - \\frac{\\pi}{2}) = s_2$, $\\sin(q_2 - \\frac{\\pi}{2}) = -c_2$, and when multiplying the angle sum identities. So the result only contains $s_{12}$, $c_{123}$ etc.",
                },
              },
              {
                q: { de: "Warum ist $y$ in der Nullstellung negativ?", en: "Why is $y$ negative in the zero configuration?" },
                a: {
                  de: "Weil $y_0$ in Fig. 1 nach unten zeigt. Die Hand ist $L_2 + L_3 = 0.49$ m über Gelenk 2, also bei $y = -0.49$.",
                  en: "Because $y_0$ points down in Fig. 1. The end effector is $L_2 + L_3 = 0.49$ m above joint 2, so at $y = -0.49$.",
                },
              },
              {
                q: { de: "Warum steht in $\\alpha$ das $-\\frac{\\pi}{2}$?", en: "Why does $\\alpha$ contain $-\\frac{\\pi}{2}$?" },
                a: {
                  de: "$\\alpha$ ist der Winkel zwischen $x_0$ und $x_E$. In der Nullstellung zeigt $x_E$ nach oben, $x_0$ nach rechts, das sind $-\\frac{\\pi}{2}$. Ohne den Term würde $\\alpha$ nicht zur Rotationsmatrix passen: $\\cos\\alpha$ muss $s_{123}$ sein, nicht $c_{123}$. Es ist derselbe Versatz wie $\\theta_2$ in der DH-Tabelle.",
                  en: "$\\alpha$ is the angle between $x_0$ and $x_E$. In the zero configuration $x_E$ points up and $x_0$ points right, that is $-\\frac{\\pi}{2}$. Without the term $\\alpha$ would not fit the rotation matrix: $\\cos\\alpha$ must be $s_{123}$, not $c_{123}$. It is the same offset as $\\theta_2$ in the DH table.",
                },
              },
              {
                q: { de: "Woher wisst ihr, dass die vereinfachte Form stimmt?", en: "How do you know the simplified form is correct?" },
                a: {
                  de: "Aus den Checks mit Vielfachen von $\\frac{\\pi}{4}$, wie das Blatt es verlangt: $q = 0$ ergibt $(0.41, -0.49)$, $q = (0, \\frac{\\pi}{2}, 0)$ ergibt $(0.90, 0)$. Außerdem haben wir in unserem eigenen Test ${}^0_ET$ mit dem Produkt der vier Matrizen verglichen.",
                  en: "From the checks with multiples of $\\frac{\\pi}{4}$, as the sheet asks: $q = 0$ gives $(0.41, -0.49)$, $q = (0, \\frac{\\pi}{2}, 0)$ gives $(0.90, 0)$. We also compared ${}^0_ET$ with the product of the four matrices in our own test.",
                },
              },
              {
                q: { de: "Im Simulator ist aufrecht $\\alpha = 0$, bei euch $-\\frac{\\pi}{2}$. Widerspruch?", en: "In the simulator upright is $\\alpha = 0$, for you it is $-\\frac{\\pi}{2}$. Contradiction?" },
                a: {
                  de: "Nein, das sind zwei Frames. Teil A rechnet in Fig. 1 ($y$ nach unten), der Simulator hat $y$ nach oben und zählt $\\alpha$ ab der Senkrechten. Teil C benutzt nur die Werte des Simulators.",
                  en: "No, these are two frames. Part A works in Fig. 1 ($y$ down), the simulator has $y$ up and counts $\\alpha$ from the vertical. Part C only uses the values of the simulator.",
                },
              },
            ],
          })
        );
      },
    },
  ],
};
