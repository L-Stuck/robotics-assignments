// Chapter 4: Jacobian and singularities (tasks A4 and A5). Model of the sheet (Fig. 1, y0 points down).

const PI = Math.PI;
const HL = "var(--hl)"; // highlighted cells (theme token in css/base.css)
const COL_TINT = ["#e6f0fb", "#fdebe3", "#e3f4ea"];
const GREY = "#b0b7c0";

// configurations of A5
const A5 = [
  { key: "i", q: [0, 0, -PI / 2], label: "i", tex: "q = (0,\\ 0,\\ -\\frac{\\pi}{2})" },
  { key: "ii", q: [-PI / 2, PI / 2, 0.1], label: "ii", tex: "q = (-\\frac{\\pi}{2},\\ \\frac{\\pi}{2},\\ 0.1)" },
  { key: "iii", q: [-PI / 2, PI / 2, 0], label: "iii", tex: "q = (-\\frac{\\pi}{2},\\ \\frac{\\pi}{2},\\ 0)" },
];
const A5_PRESETS = A5.map((c) => ({ label: "A5 " + c.label, q: c.q }));

const J_SYM = [
  ["$-L_1 s_1 + L_2 c_{12} + L_3 c_{123}$", "$L_2 c_{12} + L_3 c_{123}$", "$L_3 c_{123}$"],
  ["$L_1 c_1 + L_2 s_{12} + L_3 s_{123}$", "$L_2 s_{12} + L_3 s_{123}$", "$L_3 s_{123}$"],
  ["1", "1", "1"],
];
const ROW_LABELS = ["$x$", "$y$", "$\\alpha$"];
const COL_LABELS = ["$q_1$", "$q_2$", "$q_3$"];

// solve A x = b (3x3) with Cramer's rule; null if A is singular
function solve3(kin, A, b) {
  const d = kin.det3(A);
  if (Math.abs(d) < 1e-12) return null;
  return [0, 1, 2].map((j) => kin.det3(A.map((r, i) => r.map((v, c) => (c === j ? b[i] : v)))) / d);
}

const ee = (kin, q) => kin.jointPoints(q)[3];
const col2 = (kin, q, j) => kin.column(kin.J(q), j).slice(0, 2);
const pair = (ui, v) => `(${ui.fmt(v[0])}, ${ui.fmt(v[1])})`;

// the three Jacobian columns as arrows at the end effector (follow the arm)
// isOn(j) optional: a hidden arrow gets zero length, because RobotView makes arrows visible again
// after every joint change (setArrowMesh sets visible = true), so setVisible(false) does not last.
function columnArrows(robot, kin, C, scale = 1, isOn = null) {
  return [0, 1, 2].map((j) =>
    robot.addArrow({ from: "ee", vec: (q) => (!isOn || isOn(j) ? col2(kin, q, j) : [0, 0]), color: C.joint[j], label: `J_${j + 1}`, scale, frame: "sheet" })
  );
}

// dotted lines joint j -> end effector
function jointLines(robot, kin, C) {
  return [1, 2, 3].map((j) =>
    robot.addPath({
      points: (q) => [kin.jointPosition("sheet", q, j), kin.jointPosition("sheet", q, "E")],
      color: C.joint[j - 1],
      dashed: true,
      width: 1.4,
      frame: "sheet",
    })
  );
}

// columns scaled by the joint velocities, drawn head to tail at the end effector, plus their sum
function velocityArrows(robot, kin, C, getDq, scale) {
  const partial = (q, upto) => {
    const p = ee(kin, q).slice();
    const dq = getDq();
    for (let j = 0; j < upto; j++) {
      const c = col2(kin, q, j);
      p[0] += dq[j] * c[0] * scale;
      p[1] += dq[j] * c[1] * scale;
    }
    return p;
  };
  const parts = [0, 1, 2].map((j) =>
    robot.addArrow({ from: (q) => partial(q, j), to: (q) => partial(q, j + 1), color: C.joint[j], label: `q̇${"₁₂₃"[j]}·J_${j + 1}`, width: 1.2, frame: "sheet" })
  );
  const sum = robot.addArrow({ from: (q) => partial(q, 0), to: (q) => partial(q, 3), color: C.force, label: "ẋ", width: 1, frame: "sheet" });
  return { all: [...parts, sum], refresh: () => [...parts, sum].forEach((a) => a.set({})) };
}

function pmatrix(cells) {
  return "\\begin{pmatrix}" + cells.map((r) => [].concat(r).join(" & ")).join(" \\\\ ") + "\\end{pmatrix}";
}

export default {
  id: "k4",
  title: "Jacobi-Matrix und Singulari­täten",
  kurz: "Geschwindigkeiten und gestreckte Arme",
  aufgabe: "A4, A5",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "spalte",
      title: "Eine Spalte: nur ein Gelenk dreht sich",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        let j = 1;
        let revealed = false;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        robot.setTrace(true, { color: C.actual });

        let arc = null;
        const line = robot.addPath({
          points: (q) => [kin.jointPosition("sheet", q, j), kin.jointPosition("sheet", q, "E")],
          color: C.joint[0],
          dashed: true,
          width: 1.6,
          frame: "sheet",
        });
        const arrow = robot.addArrow({ from: "ee", vec: (q) => col2(kin, q, j - 1), color: C.joint[0], label: "J_1", frame: "sheet" });

        function drawJoint() {
          // the arc is only created after the guess (setVisible(false) would not last after a joint change)
          if (arc) arc.remove();
          arc = revealed ? robot.addArc({ joint: j, label: "nur Gelenk " + j }) : null;
          line.set({ color: C.joint[j - 1] });
          arrow.set({ color: C.joint[j - 1], label: "J_" + j });
          robot.highlight({ joint: j });
          update(robot.getJoints());
        }

        const values = ui.valueTable({
          head: ["", "Wert"],
          rows: [
            ["Abstand Gelenk – Hand $r_j$ [m]", 0],
            ["Länge des Pfeils $|J_j|$ ($x$, $y$) [m/rad]", 0],
            ["Winkel zwischen Linie und Pfeil [rad]", 0],
          ],
        });
        const live = ui.tex("", { display: true });
        function update(q) {
          const p = kin.jointPosition("sheet", q, j);
          const e = ee(kin, q);
          const r = [e[0] - p[0], e[1] - p[1]];
          const c = col2(kin, q, j - 1);
          const lr = Math.hypot(r[0], r[1]);
          const lc = Math.hypot(c[0], c[1]);
          const ang = lr > 1e-9 && lc > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, (r[0] * c[0] + r[1] * c[1]) / (lr * lc)))) : NaN;
          values.setCell(0, 1, lr).setCell(1, 1, lc).setCell(2, 1, ang);
          const n = ui.num;
          live.set(`J_${j} = \\begin{pmatrix} \\partial x / \\partial q_${j} \\\\ \\partial y / \\partial q_${j} \\end{pmatrix} = \\begin{pmatrix} ${n(c[0])} \\\\ ${n(c[1])} \\end{pmatrix}, \\qquad |J_${j}| = ${n(lc)}\\,\\text{m/rad} = r_${j}`);
        }

        const sel = ui.segmented({
          options: [1, 2, 3].map((i) => ({ value: String(i), label: "Gelenk " + i })),
          value: "1",
          onChange: (v) => {
            j = Number(v);
            drawJoint();
          },
        });
        async function turn() {
          const q = robot.getJoints();
          robot.setTrace(false);
          robot.setTrace(true, { color: C.joint[j - 1] });
          const target = q.slice();
          target[j - 1] += 0.5;
          await robot.setJoints(target, { animate: true, duration: 1300 });
          if (!ctx.active) return;
          await robot.setJoints(q, { animate: true, duration: 900 });
        }
        const sliders = ui.jointSliders(robot, { onChange: update });

        ctx.text.append(
          ui.p("Die Jacobi-Matrix (Jacobian) $J(q)$ hat für jedes Gelenk eine Spalte. Was sagt eine Spalte? Dreh <b>nur ein</b> Gelenk und schau, wie die Hand sich bewegt."),
          sel,
          ui.predict({
            question: "Du drehst nur das gewählte Gelenk. Auf welcher Bahn läuft die Hand?",
            options: ["Auf einem Kreis um dieses Gelenk", "Auf einer Geraden", "Auf einem Kreis um Gelenk 1, egal welches Gelenk"],
            correct: 0,
            answer: "Auf einem Kreis um das Gelenk, der Radius ist der Abstand Gelenk – Hand (gestrichelte Linie). Die Spalte $J_j$ ist die Tangente an diesen Kreis: senkrecht zur Linie, gleich lang wie sie, in Richtung der positiven Drehung (im Bild im Uhrzeigersinn).",
            onReveal: () => {
              revealed = true;
              if (!arc) arc = robot.addArc({ joint: j, label: "nur Gelenk " + j });
              turn();
            },
          }),
          ui.buttons(ui.button("Nur dieses Gelenk um +0.5 rad drehen", turn, { variant: "primary" }), ui.button("Spur löschen", () => robot.clearTrace())),
          sliders,
          ui.quiz({
            question: "Wie lang ist der Pfeil $J_j$ (nur $x$ und $y$)?",
            options: ["So lang wie der Abstand vom Gelenk $j$ zur Hand", "Immer so lang wie Glied $j$", "Immer 1"],
            correct: 0,
            hints: ["", "Probier Gelenk 1: Der Pfeil ist viel länger als $L_1$, denn die Hand ist weiter weg als Glied 1 lang ist.", "1 steht nur in der $\\alpha$-Zeile."],
            explain: "Dreht das Gelenk mit 1 rad/s, läuft die Hand mit $r_j \\cdot 1$ m/s auf dem Kreis. Darum ist der Pfeil von Gelenk 3 so kurz: Es sitzt nah an der Hand (Tutorial).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Spalte des gewählten Gelenks" }, live, values),
          ui.callout("bericht", "Task 5 (a), so habt ihr die Pfeile gezeichnet: Linie vom Gelenk zur Hand (gepunktet). Der Pfeil steht senkrecht darauf und ist genauso lang. Er zeigt in Richtung einer positiven Drehung (im Bild im Uhrzeigersinn). Das Blatt sagt dasselbe: „always perpendicular to the joint axis, and its magnitude is proportional to the distance“."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeJ()", mark: ["J[0][0] =", "J[1][0] =", "J[2][0] ="], title: "computeJ: die erste Spalte" })
        );
        drawJoint();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "ableiten",
      title: "Spalte für Spalte ableiten",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        let j = 0;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        const arrows = columnArrows(robot, kin, C, 1, (k) => k === j);

        const symJ = ui.matrix({ name: "J(q)", values: J_SYM, rowLabels: ROW_LABELS, colLabels: COL_LABELS, colColors: C.joint, width: 3 });
        symJ.cells.flat().forEach((td) => (td.style.whiteSpace = "nowrap"));
        const numJ = ui.matrix({ name: "J(q)", values: kin.J([0, 0, 0]), rowLabels: ROW_LABELS, colLabels: COL_LABELS, colColors: C.joint });
        const terms = ui.tex("", { display: true });
        const deriv = ui.tex("", { display: true });
        const fd = ui.valueTable({ head: ["", "$\\partial x/\\partial q_j$", "$\\partial y/\\partial q_j$", "$\\partial \\alpha/\\partial q_j$"], rows: [["Spalte von $J$", 0, 0, 0], ["Differenzenquotient", 0, 0, 0]] });
        const codeHolder = ui.h("div");

        // term k (1..3) contains q_1 ... q_k; it depends on q_j if j <= k
        const paint = (k, s) => (j + 1 <= k ? `\\color{${C.joint[j]}}{${s}}` : `\\color{${GREY}}{${s}}`);
        function update(q) {
          numJ.set(kin.J(q));
          const t = kin.trig(q);
          const n = ui.num;
          const L = [kin.L1, kin.L2, kin.L3];
          terms.set(
            `x = ${paint(1, "L_1 c_1")} + ${paint(2, "L_2 s_{12}")} + ${paint(3, "L_3 s_{123}")} \\qquad y = ${paint(1, "L_1 s_1")} - ${paint(2, "L_2 c_{12}")} - ${paint(3, "L_3 c_{123}")}`
          );
          const dx = [-L[0] * t.s1, L[1] * t.c12, L[2] * t.c123];
          const dy = [L[0] * t.c1, L[1] * t.s12, L[2] * t.s123];
          const dxs = ["-L_1 s_1", "L_2 c_{12}", "L_3 c_{123}"];
          const dys = ["L_1 c_1", "L_2 s_{12}", "L_3 s_{123}"];
          const kept = [0, 1, 2].filter((k) => k >= j);
          const sx = kept.reduce((a, k) => a + dx[k], 0);
          const sy = kept.reduce((a, k) => a + dy[k], 0);
          const join = (arr) => arr.join(" + ").replace(/\+ -/g, "- ");
          deriv.set(
            `\\begin{aligned} \\frac{\\partial x}{\\partial q_${j + 1}} &= ${join(kept.map((k) => dxs[k]))} = ${n(sx)} \\\\ \\frac{\\partial y}{\\partial q_${j + 1}} &= ${join(kept.map((k) => dys[k]))} = ${n(sy)} \\\\ \\frac{\\partial \\alpha}{\\partial q_${j + 1}} &= 1 \\end{aligned}`
          );
          const h = 1e-5;
          const qh = q.slice();
          qh[j] += h;
          const F0 = kin.F(q), F1 = kin.F(qh);
          const c = kin.column(kin.J(q), j);
          fd.setRows([
            ["Spalte von $J$", c[0], c[1], c[2]],
            ["Differenzenquotient $\\frac{F(q + h e_j) - F(q)}{h}$", (F1[0] - F0[0]) / h, (F1[1] - F0[1]) / h, (F1[2] - F0[2]) / h],
          ]);
        }
        function select(i) {
          j = i;
          symJ.clearHighlight().highlight({ col: j }, COL_TINT[j]);
          numJ.clearHighlight().highlight({ col: j }, COL_TINT[j]);
          arrows.forEach((a) => a.set({}));
          codeHolder.textContent = "";
          codeHolder.append(
            ctx.code.show({ file: "forwardkinematics.cpp", from: "This function updates the variable J", mark: [`J[0][${j}] =`, `J[1][${j}] =`, `J[2][${j}] =`, "q1 appears in every angle sum"], title: "computeJ, Spalte " + (j + 1), maxHeight: 320 })
          );
          update(robot.getJoints());
        }
        const sel = ui.segmented({ options: [0, 1, 2].map((i) => ({ value: String(i), label: "Spalte " + (i + 1) + " ($q_" + (i + 1) + "$)" })), value: "0", onChange: (v) => select(Number(v)) });
        const sliders = ui.jointSliders(robot, { presets: [{ label: "q = 0 (Check im Bericht)", q: [0, 0, 0] }, { label: "q = (0.3, 0.6, −0.7)", q: [0.3, 0.6, -0.7] }], onChange: update });

        ctx.text.append(
          ui.p("Rechnerisch ist $J_{ij} = \\partial F_i / \\partial q_j$: Die Zeilen gehören zu $x$, $y$, $\\alpha$, die Spalten zu den Gelenken 1, 2, 3. Abgeleitet wird mit $\\frac{\\partial}{\\partial q}\\sin = \\cos$ und $\\frac{\\partial}{\\partial q}\\cos = -\\sin$."),
          ui.p("Wähle eine Spalte. Farbig sind die Terme von $F$, in denen $q_j$ vorkommt, grau die anderen (ihre Ableitung ist 0). $q_1$ steckt in jedem Term, $q_2$ nur in 12 und 123, $q_3$ nur in 123. Deshalb werden die Spalten von links nach rechts <b>kürzer</b>."),
          sel,
          sliders,
          ui.quiz({
            question: "Warum ist die letzte Zeile von $J$ immer $(1, 1, 1)$?",
            options: [
              "$\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$: Jedes Gelenk dreht die Hand eins zu eins mit",
              "Weil alle Gelenke gleich stark sind",
              "Weil $L_3$ so klein ist",
            ],
            correct: 0,
            hints: ["", "Mit Kräften hat $J$ hier nichts zu tun, nur mit Geometrie.", "$L_3$ kommt in der $\\alpha$-Zeile gar nicht vor."],
            explain: "Die Ableitung von $q_1 + q_2 + q_3 - \\frac{\\pi}{2}$ nach jedem $q_j$ ist 1. Die Konstante fällt beim Ableiten weg.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Welche Terme hängen von $q_j$ ab?" }, terms, deriv),
          ui.card({ title: "Formel (Bericht, Task 4) und Zahlen" }, symJ, ui.h("div", { style: { marginTop: "10px" } }, numJ)),
          ui.callout("beobachtung", ["Gegenprobe: Der Differenzenquotient mit $h = 10^{-5}$ stimmt mit der Spalte überein.", fd]),
          ui.callout("bericht", "Task 4, Check bei $q = 0$: $J = \\begin{pmatrix} 0.49 & 0.49 & 0.06 \\\\ 0.41 & 0 & 0 \\\\ 1 & 1 & 1 \\end{pmatrix}$. Gelenk 2 liegt $L_2 + L_3 = 0.49$ m unter der Hand und bewegt sie deshalb nur zur Seite (entlang $x_0$)."),
          codeHolder
        );
        select(0);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "geschwindigkeit",
      title: "ẋ = J q̇: Pfeile addieren sich",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const S = 0.5; // arrows show the motion during 0.5 s
        let dq = [0.6, 0.5, 0.4];
        let raf = 0;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        const va = velocityArrows(robot, kin, C, () => dq, S);
        const tip = robot.addMarker({ at: [0, 0], label: "nach 0.5 s (linear)", color: C.force, size: 0.8, frame: "sheet" });
        tip.setVisible(false);

        const live = ui.tex("", { display: true });
        function update() {
          const q = robot.getJoints();
          const Jq = kin.J(q);
          const xd = kin.matVec(Jq, dq);
          const n = ui.num;
          live.set(
            `\\begin{pmatrix} \\dot x \\\\ \\dot y \\\\ \\dot\\alpha \\end{pmatrix} = ${pmatrix(Jq.map((r) => r.map((v) => n(v))))} ${pmatrix(dq.map((v) => n(v)))} = ${pmatrix(xd.map((v) => n(v)))}`
          );
          va.refresh();
        }
        const dqSliders = [0, 1, 2].map((i) =>
          ui.slider({
            label: `\\dot q_${i + 1}`,
            min: -1,
            max: 1,
            step: 0.01,
            value: dq[i],
            unit: "rad/s",
            color: C.joint[i],
            onInput: (v) => {
              dq[i] = v;
              update();
            },
          })
        );
        function setDq(v) {
          dq = v.slice();
          dqSliders.forEach((s, i) => s.set(dq[i]));
          update();
        }
        function play() {
          cancelAnimationFrame(raf);
          const q0 = robot.getJoints();
          const p0 = ee(kin, q0);
          const v = kin.matVec(kin.J(q0), dq);
          tip.set({ at: [p0[0] + v[0] * S, p0[1] + v[1] * S] }).setVisible(true);
          robot.setGhost(q0);
          robot.setTrace(false);
          robot.setTrace(true, { color: C.force });
          const t0 = performance.now();
          const tick = (now) => {
            if (!ctx.active) return;
            const t = Math.min(S, (now - t0) / 2000 * S); // slow motion: 0.5 s take 2 s
            robot.setJoints(q0.map((a, i) => a + dq[i] * t));
            if (t < S) raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
        }
        const sliders = ui.jointSliders(robot, { presets: [{ label: "Nullstellung", q: [0, 0, 0] }, { label: "q = (0.3, 0.6, −0.7)", q: [0.3, 0.6, -0.7] }], onChange: update });

        ctx.text.append(
          ui.p("Drehen sich alle Gelenke gleichzeitig, addieren sich die Spalten, jede mit ihrer Gelenkgeschwindigkeit gewichtet: $\\dot x = J(q)\\,\\dot q = \\dot q_1 J_1 + \\dot q_2 J_2 + \\dot q_3 J_3$. Das Tutorial schreibt es als $\\delta x = J(q)\\,\\delta q$: $J$ ist die Linearisierung der Vorwärtskinematik in der aktuellen Stellung."),
          ui.p("Stell die Gelenkgeschwindigkeiten ein. Die farbigen Pfeile hängen hintereinander, der violette ist ihre Summe $\\dot x$. Alle Pfeile zeigen den Weg in 0.5 s."),
          ...dqSliders,
          ui.buttons(ui.button("0.5 s lang so bewegen (Zeitlupe)", play, { variant: "primary" }), ui.button("Spur löschen", () => { robot.clearTrace(); robot.setGhost(null); tip.setVisible(false); })),
          sliders,
          ui.predict({
            question: "Nullstellung, $\\dot q = (0, 0, 1)$ rad/s. Was macht die Hand?",
            options: ["Sie dreht sich mit 1 rad/s und bewegt sich nur mit 0.06 m/s zur Seite", "Sie bewegt sich mit 0.49 m/s zur Seite", "Sie bleibt ganz stehen"],
            correct: 0,
            answer: "$\\dot x = J_3 = (0.06,\\ 0,\\ 1)$: Gelenk 3 sitzt nur $L_3 = 0.06$ m unter der Hand. Die Hand dreht sich also fast nur ($\\dot\\alpha = 1$ rad/s).",
            onReveal: () => {
              robot.setJoints([0, 0, 0], { animate: true });
              setDq([0, 0, 1]);
            },
          }),
          ui.quiz({
            question: "Was ist $\\dot x$, wenn $\\dot q = (0, 1, 0)$ rad/s ist?",
            options: ["Genau die zweite Spalte $J_2$", "Die zweite Zeile von $J$", "Die Summe aller drei Spalten"],
            correct: 0,
            hints: ["", "Die zweite Zeile gehört zu $y$, sie mischt alle Gelenke.", "Die Summe bekommst du bei $\\dot q = (1, 1, 1)$."],
            explain: "$J\\,e_2 = J_2$. Genau so steht es im Blatt: Jede Spalte ist die Geschwindigkeit der Hand, wenn sich nur das zugehörige Gelenk bewegt.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "$\\dot x = J(q)\\,\\dot q$ live" }, live),
          ui.callout("bericht", "Blatt, Task 5: „Each column vector of the Jacobian matrix indicates the translational and rotational velocity in operational space when the related joint moves.“"),
          ui.callout("code", "In Teil C braucht ihr dieselbe Idee rückwärts: $\\tau = J^T F + G$. Dort kommt $J$ vom Simulator (<code>gv.Jtranspose</code>), siehe Kapitel 7."),
          ctx.code.show({ file: "control.cpp", from: "void operationalSpaceControl", mark: ["gv.tau = gv.Jtranspose"], title: "Teil C: Jᵀ im Regler" })
        );
        update();
        return () => cancelAnimationFrame(raf);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "a5-stellungen",
      title: "Die drei Stellungen aus A5: erst einordnen",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints(A5[0].q);
        robot.enableDrag(true);
        columnArrows(robot, kin, C, 1);
        jointLines(robot, kin, C);

        const tableRows = () => A5.map((c) => [c.label + ": $" + c.tex + "$", ...[0, 1, 2].map((j) => pair(ui, col2(kin, c.q, j)))]);
        const table = ui.valueTable({ head: ["Stellung", "Gelenk 1", "Gelenk 2", "Gelenk 3"], rows: tableRows(), colColors: [null, ...C.joint] });
        const live = ui.valueTable({ head: ["", "Gelenk 1", "Gelenk 2", "Gelenk 3"], rows: [["jetzt", "", "", ""]], colColors: [null, ...C.joint] });
        function update(q) {
          [0, 1, 2].forEach((j) => live.setCell(0, j + 1, pair(ui, col2(kin, q, j))));
        }
        const OPTIONS = ["voll steuerbar (fully controllable)", "nahe an einer Singularität (close to a singularity)", "in einer Singularität (in a singularity)"];
        const ANSWERS = [
          "<b>i: voll steuerbar.</b> Die Pfeile von Gelenk 1 und 2 zeigen in verschiedene Richtungen. Kombiniert man sie, kann sich die Hand in jede Richtung bewegen. Gelenk 3 dreht die Hand fast nur, damit stellt man die Orientierung.",
          "<b>ii: nahe an einer Singularität.</b> Der Arm ist fast gestreckt, die drei Pfeile sind fast parallel. Sie zeigen alle zur Seite und haben nur einen sehr kleinen Anteil entlang des Arms (0.01 m/rad, der $y$-Eintrag). Bewegung entlang des Arms geht noch, aber nur mit sehr schnellen Gelenken. Dazu mehr mit $\\det J$ in Schritt 7.",
          "<b>iii: in einer Singularität.</b> Der Arm ist ganz gestreckt, alle drei Pfeile sind genau parallel. Egal wie sich die Gelenke bewegen: Entlang des Arms kann sich die Hand nicht bewegen. Ein Freiheitsgrad (degree of freedom) ist verloren.",
        ];
        const preds = A5.map((c, i) =>
          ui.predict({
            question: `Stellung <b>${c.label}</b>, $${c.tex}$. Fahr mit dem Knopf „A5 ${c.label}“ hin und schau die Pfeile an. Wie ist die Stellung?`,
            options: OPTIONS,
            correct: i,
            answer: ANSWERS[i],
            onReveal: () => robot.setJoints(c.q, { animate: true }),
          })
        );
        const sliders = ui.jointSliders(robot, { presets: A5_PRESETS, onChange: update });

        ctx.text.append(
          ui.p("A5 fragt für drei Stellungen: voll steuerbar, nahe an einer Singularität oder in einer Singularität? Entschieden wird an der Skizze, also an den drei Pfeilen. Rechts siehst du sie so, wie ihr sie gezeichnet habt (volle Länge, im Bericht halb so lang)."),
          sliders,
          ...preds,
          ui.quiz({
            question: "Woran erkennt man in der Skizze eine Singularität?",
            options: ["Alle Pfeile sind parallel", "Ein Pfeil ist sehr kurz", "Die Pfeile sind sehr lang"],
            correct: 0,
            hints: ["", "Der Pfeil von Gelenk 3 ist immer kurz, auch in Stellung i.", "Lange Pfeile heißen nur: Das Gelenk ist weit von der Hand weg."],
            explain: "Bericht: Zeigen die Pfeile in verschiedene Richtungen, ist der Roboter steuerbar. Je paralleler sie werden, desto näher ist er an einer Singularität. Sind alle parallel, ist er in einer Singularität.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Tabelle aus dem Bericht: $(\\partial x / \\partial q_j,\\ \\partial y / \\partial q_j)$ in m/rad" }, table),
          ui.card({ title: "Die Pfeile in der aktuellen Stellung" }, live),
          ui.callout("merke", "In ii und iii steht der Arm senkrecht. Der Anteil eines Pfeils <b>entlang des Arms</b> ist dort also sein $y$-Eintrag: 0.01 in ii, genau 0 in iii."),
          ui.callout("code", "A5 ist eine Zeichenaufgabe, dafür gibt es keinen eigenen Code. Die Pfeile sind die $x$- und $y$-Einträge der Spalten aus <code>computeJ()</code>. Euer Plot: <code>plotting/a5_jacobian.png</code>, Skript <code>plot_a5.py</code>.")
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "parallel",
      title: "Parallele Pfeile: eine Richtung fehlt",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const S = 0.5;
        let dq = [0.5, -0.4, 0.8];
        robot.setJoints(A5[2].q);
        robot.enableDrag(true);
        const va = velocityArrows(robot, kin, C, () => dq, S);
        robot.addArrow({
          from: "ee",
          vec: (q) => [0.2 * Math.cos(q[0]), 0.2 * Math.sin(q[0])],
          color: C.desired,
          label: "entlang des Arms",
          width: 0.8,
          frame: "sheet",
        });

        const values = ui.valueTable({
          head: ["Anteil von $\\dot x$", "[m/s]"],
          rows: [
            ["entlang des Arms (Richtung von Glied 1)", 0],
            ["quer dazu", 0],
          ],
        });
        const live = ui.tex("", { display: true });
        function update() {
          const q = robot.getJoints();
          const v = kin.matVec(kin.J(q), dq);
          const u = [Math.cos(q[0]), Math.sin(q[0])];
          const along = v[0] * u[0] + v[1] * u[1];
          const across = -v[0] * u[1] + v[1] * u[0];
          values.setCell(0, 1, along).setCell(1, 1, across);
          const n = ui.num;
          live.set(`\\dot x = J\\,\\dot q = (${n(v[0])},\\ ${n(v[1])},\\ ${n(v[2])}) \\qquad \\text{entlang des Arms: } ${n(along, 3)}\\,\\text{m/s}`);
          va.refresh();
        }
        const dqSliders = [0, 1, 2].map((i) =>
          ui.slider({ label: `\\dot q_${i + 1}`, min: -1, max: 1, step: 0.01, value: dq[i], unit: "rad/s", color: C.joint[i], onInput: (v) => { dq[i] = v; update(); } })
        );
        const random = () => {
          dq = [0, 1, 2].map(() => Math.round((Math.random() * 2 - 1) * 100) / 100);
          dqSliders.forEach((s, i) => s.set(dq[i]));
          update();
        };
        const sliders = ui.jointSliders(robot, { presets: A5_PRESETS, onChange: update });

        ctx.text.append(
          ui.p("In Stellung iii zeigen alle drei Pfeile genau zur Seite. <b>Deine Aufgabe:</b> Bring die Hand dazu, sich entlang des Arms zu bewegen (grauer Pfeil). Stell dafür $\\dot q_1$, $\\dot q_2$, $\\dot q_3$ ein."),
          ...dqSliders,
          ui.buttons(ui.button("Zufällige Gelenkgeschwindigkeiten", random, { variant: "primary" })),
          ui.p("Egal was du einstellst: In iii bleibt der Anteil entlang des Arms 0. Jede Summe paralleler Pfeile ist wieder parallel. Wechsle zu ii: Dort gibt es einen winzigen Anteil, in i einen großen."),
          sliders,
          ui.quiz({
            question: "Was bedeutet es, wenn alle drei Pfeile parallel sind?",
            options: [
              "Aus ihnen lässt sich keine Bewegung quer zu dieser Richtung zusammensetzen. Eine Richtung ist nicht erreichbar.",
              "Die Hand kann sich gar nicht mehr bewegen",
              "Die Gelenke sind blockiert",
            ],
            correct: 0,
            hints: ["", "Zur Seite bewegt sie sich sehr wohl, schau auf den violetten Pfeil.", "Die Gelenke drehen ganz normal, nur die Hand kommt nicht in jede Richtung."],
            explain: "Bericht, iii: „No matter how the joints move, the end effector cannot move along the arm. It has lost one degree of freedom.“",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Wohin bewegt sich die Hand?" }, live, values),
          ui.callout("bericht", "Task 5 (b), iii: Der Arm ist ganz gestreckt und alle drei Vektoren sind genau parallel. Die Hand kann sich nicht entlang des Arms bewegen, ein Freiheitsgrad fehlt."),
          ui.callout("merke", "Tutorial T5: Im Arbeitsraum (operational space) können Singularitäten Probleme machen, im Gelenkraum (joint space) nicht. Teil C plant im Arbeitsraum, deshalb ist das für euren Kreis wichtig.")
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "explodieren",
      title: "Nahe der Singularität: riesige Gelenkgeschwindigkeiten",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const V = 0.1; // wanted hand speed along the arm, towards the base [m/s]
        let mode = "stretch";
        let q2 = 1.0, q3 = 0.1;
        columnArrows(robot, kin, C, 0.5);
        const want = robot.addArrow({ from: "ee", vec: [0, 0], color: C.desired, label: "ẋ_d", scale: 2, width: 0.9, frame: "sheet" });

        // stretch: q = (-pi/2, q2, 0); wanted: V towards joint 1, alpha fixed. Solve J dq = xd.
        const stretchQ = (a) => [-PI / 2, a, 0];
        const stretchSolve = (a) => {
          const q = stretchQ(a);
          const p = ee(kin, q);
          const r = Math.hypot(p[0], p[1]);
          const xd = [(-V * p[0]) / r, (-V * p[1]) / r, 0];
          return { q, xd, dq: solve3(kin, kin.J(q), xd) };
        };
        // configuration ii: q = (-pi/2, pi/2, q3). The y row of J is L3 s3 (1, 1, 1),
        // so dy = L3 s3 (dq1 + dq2 + dq3) and dalpha = dq1 + dq2 + dq3.
        const iiQ = (a) => [-PI / 2, PI / 2, a];
        const iiSum = (a) => V / (kin.L3 * Math.sin(a));

        const plt = plot.create({ height: 190, xLabel: "", yLabel: "rad/s", series: [], legendValues: false });
        const values = ui.valueTable({ head: ["", "Wert"], rows: [["", 0]] });
        const formula = ui.tex("", { display: true });
        const holder = ui.h("div");

        const s2 = ui.slider({ label: "q_2", min: 0.3, max: 1.565, step: 0.005, value: q2, unit: "rad", color: C.joint[1], onInput: (v) => { q2 = v; update(); } });
        const s3 = ui.slider({ label: "q_3", min: 0.01, max: 0.6, step: 0.005, value: q3, unit: "rad", color: C.joint[2], onInput: (v) => { q3 = v; update(); } });

        function setMode(m) {
          mode = m;
          holder.textContent = "";
          holder.append(mode === "stretch" ? s2 : s3);
          const xs = [], ys = [];
          if (mode === "stretch") {
            for (let i = 0; i <= 250; i++) {
              const a = 0.3 + ((1.565 - 0.3) * i) / 250;
              const r = stretchSolve(a);
              xs.push(a);
              ys.push(Math.max(...r.dq.map(Math.abs)));
            }
            plt.removeSeries("s");
            plt.addSeries({ id: "s", label: "größtes |q̇_j|", color: C.warn, x: xs, y: ys });
            plt.setXRange([0.3, 1.57]);
            plt.setYRange([0, 6]);
            plt.setHLines([{ y: kin.DQ_MAX, label: "q̇max = π/4 (Simulator)", color: C.muted }]);
            plt.setVMarkers([{ x: PI / 2, label: "gestreckt", color: C.muted }]);
            values.setRows([
              ["$\\dot q_1$ [rad/s]", 0],
              ["$\\dot q_2$ [rad/s]", 0],
              ["$\\dot q_3$ [rad/s]", 0],
              ["$\\det J = -L_1 L_2 c_2$", 0],
            ]);
          } else {
            for (let i = 0; i <= 250; i++) {
              const a = 0.01 + ((0.6 - 0.01) * i) / 250;
              xs.push(a);
              ys.push(iiSum(a));
            }
            plt.removeSeries("s");
            plt.addSeries({ id: "s", label: "nötige Summe q̇₁ + q̇₂ + q̇₃ = α̇", color: C.warn, x: xs, y: ys });
            plt.setXRange([0, 0.6]);
            plt.setYRange([0, 40]);
            plt.setHLines([{ y: 3 * kin.DQ_MAX, label: "3 · q̇max", color: C.muted }]);
            plt.setVMarkers([{ x: 0.1, label: "Stellung ii", color: C.muted }]);
            values.setRows([
              ["$y$-Eintrag jeder Spalte $L_3 s_{123}$ [m/rad]", 0],
              ["nötige Summe $\\dot q_1 + \\dot q_2 + \\dot q_3$ [rad/s]", 0],
              ["dabei $\\dot\\alpha$ [rad/s]", 0],
            ]);
          }
          update();
        }
        function update() {
          const n = ui.num;
          if (mode === "stretch") {
            const r = stretchSolve(q2);
            robot.setJoints(r.q);
            want.set({ vec: [r.xd[0], r.xd[1]] });
            r.dq.forEach((v, i) => values.setCell(i, 1, v));
            values.setCell(3, 1, kin.detJ(r.q));
            const m = Math.max(...r.dq.map(Math.abs));
            plt.setPoint("now", q2, Math.min(m, 6), { color: C.warn, label: ui.fmt(m) + " rad/s" });
            formula.set(`J(q)\\,\\dot q = \\begin{pmatrix} ${n(r.xd[0])} \\\\ ${n(r.xd[1])} \\\\ 0 \\end{pmatrix} \\;\\Rightarrow\\; \\dot q = \\begin{pmatrix} ${n(r.dq[0])} \\\\ ${n(r.dq[1])} \\\\ ${n(r.dq[2])} \\end{pmatrix} \\text{ rad/s}`);
          } else {
            const q = iiQ(q3);
            robot.setJoints(q);
            want.set({ vec: [0, V] });
            const sum = iiSum(q3);
            values.setCell(0, 1, ui.fmt(kin.L3 * Math.sin(q3), 4)).setCell(1, 1, sum).setCell(2, 1, sum);
            plt.setPoint("now", q3, Math.min(sum, 40), { color: C.warn, label: ui.fmt(sum) + " rad/s" });
            formula.set(`\\dot y = L_3 s_{123}\\,(\\dot q_1 + \\dot q_2 + \\dot q_3) \\;\\Rightarrow\\; \\dot q_1 + \\dot q_2 + \\dot q_3 = \\frac{0.10}{${n(kin.L3 * Math.sin(q3), 4)}} = ${n(sum)}\\,\\text{rad/s} = \\dot\\alpha`);
          }
        }
        const modeSel = ui.segmented({
          options: [
            { value: "stretch", label: "Arm strecken ($q_2 \\to \\frac{\\pi}{2}$)" },
            { value: "ii", label: "Stellung ii ($q_3 \\to 0$)" },
          ],
          value: mode,
          onChange: (v) => setMode(v),
        });

        ctx.text.append(
          ui.p("Tutorial T5: Nahe an einer Singularität braucht eine kleine Bewegung im Arbeitsraum eine riesige Bewegung im Gelenkraum. Hier verlangst du von der Hand immer dasselbe: <b>0.1 m/s entlang des Arms zur Basis hin</b> (grauer Pfeil). Rechts steht, wie schnell die Gelenke dafür drehen müssen."),
          ui.predict({
            question: "Was passiert mit den nötigen Gelenkgeschwindigkeiten, wenn sich der Arm streckt?",
            options: ["Sie werden immer größer, gestreckt unendlich", "Sie bleiben ungefähr gleich", "Sie werden kleiner"],
            correct: 0,
            answer: "Sie wachsen ungefähr wie $1/c_2$ und werden bei $q_2 = \\frac{\\pi}{2}$ unendlich: Dort hat $J$ keine Inverse mehr ($\\det J = 0$). Zieh $q_2$ nach rechts.",
          }),
          modeSel,
          holder,
          ui.p("Im Modus „Stellung ii“: Alle drei Spalten haben denselben $y$-Eintrag $L_3 s_{123}$. Die Hand kommt also nur entlang des Arms voran, wenn sie sich <b>gleichzeitig dreht</b>."),
          ui.quiz({
            question: "Warum ist das für eine Bahn im Arbeitsraum wichtig (Teil C)?",
            options: [
              "Führt die Bahn nah an einer Singularität vorbei, verlangt sie riesige Gelenkgeschwindigkeiten",
              "Nahe der Singularität wird der Arm automatisch langsamer",
              "Singularitäten gibt es nur im Gelenkraum",
            ],
            correct: 0,
            hints: ["", "Umgekehrt: Für dieselbe Handgeschwindigkeit müssen die Gelenke schneller werden.", "Andersherum: Im Gelenkraum machen sie keine Probleme (Tutorial T5)."],
            explain: "Tutorial T5: Im Arbeitsraum können Singularitäten Probleme machen. Eure Kreisbahn in Teil C bleibt deshalb weg vom gestreckten Arm.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Nötige Gelenkgeschwindigkeiten" }, formula, values, plt.el),
          ui.callout(
            "beobachtung",
            "Eigene Rechnung mit $J$, nicht aus dem Bericht: Beim Strecken ist $\\dot q$ die Lösung von $J\\dot q = \\dot x_d$ mit $\\dot\\alpha = 0$. Schon bei $q_2 = 1.0$ braucht Gelenk 2 mehr als $\\dot q_{max} = \\frac{\\pi}{4}$ rad/s des Simulators. In Stellung ii braucht die Summe 18.2 rad/s."
          ),
          ui.callout("bericht", "Task 5 (b), ii: „Moving along the arm is still possible, but the joints would have to move very fast for it. This small part only exists because link 3 is turned by 0.1 rad. It is the same for all three joints, so the end effector can only move along the arm while it also turns.“")
        );
        robot.fitView([-0.3, -1.12], [0.95, 0.4]);
        setMode(mode);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "determinante",
      title: "det J = −L₁ L₂ c₂ und die Stellung ii",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        columnArrows(robot, kin, C, 0.5);

        const xs = [], ys = [];
        for (let i = 0; i <= 300; i++) {
          const a = -PI + (2 * PI * i) / 300;
          xs.push(a);
          ys.push(-kin.L1 * kin.L2 * Math.cos(a));
        }
        const plt = plot.create({
          height: 180,
          xLabel: "q₂ [rad]",
          yLabel: "det J",
          series: [{ id: "d", label: "det J = −L₁ L₂ c₂", color: C.joint[1], x: xs, y: ys }],
          hLines: [{ y: 0, color: C.muted }],
          vMarkers: [{ x: -PI / 2, label: "−π/2", color: C.warn }, { x: PI / 2, label: "π/2", color: C.warn }],
          legendValues: false,
        });
        const numJ = ui.matrix({ name: "J", values: kin.J([0, 0, 0]), rowLabels: ROW_LABELS, colLabels: COL_LABELS, colColors: C.joint });
        const opJ = ui.matrix({ name: "J'", values: kin.J([0, 0, 0]), rowLabels: ROW_LABELS, colLabels: ["$J_1 - J_2$", "$J_2 - J_3$", "$J_3$"], colColors: C.joint });
        const live = ui.tex("", { display: true });
        function update(q) {
          const Jq = kin.J(q);
          numJ.set(Jq);
          opJ.set(Jq.map((r) => [r[0] - r[1], r[1] - r[2], r[2]]));
          const d = kin.detJ(q);
          const n = ui.num;
          live.set(`\\det J = -L_1 L_2\\, c_2 = -${n(kin.L1)} \\cdot ${n(kin.L2)} \\cdot ${n(Math.cos(q[1]))} = ${n(-kin.L1 * kin.L2 * Math.cos(q[1]))} \\qquad (\\text{numerisch: } ${n(d)})`);
          plt.setPoint("now", kin.wrapAngle(q[1]), -kin.L1 * kin.L2 * Math.cos(q[1]), { color: C.joint[1] });
        }
        const sliders = ui.jointSliders(robot, { presets: [...A5_PRESETS, { label: "Nullstellung", q: [0, 0, 0] }], onChange: update });

        ctx.text.append(
          ui.p("Die Skizze zeigt nur die Position ($x$, $y$). Für Position <b>und</b> Orientierung habt ihr die Determinante geprüft (Vorlesung: Eine Singularität erkennt man an der Determinante). Für euren Arm kommt etwas sehr Einfaches heraus: $\\det J = -L_1 L_2\\, c_2$."),
          ui.p("Rechenweg: Spalte 2 von Spalte 1 abziehen und Spalte 3 von Spalte 2 (die Determinante ändert sich dabei nicht). In der $\\alpha$-Zeile steht dann $(0, 0, 1)$. Nach dieser Zeile entwickeln, das gibt $-L_1 L_2 (s_1 s_{12} + c_1 c_{12}) = -L_1 L_2\\, c_2$."),
          ui.predict({
            question: "Von welchen Gelenkwinkeln hängt $\\det J$ ab?",
            options: ["Nur von $q_2$", "Von $q_1$ und $q_2$", "Von allen drei"],
            correct: 0,
            answer: "Nur von $q_2$. $\\det J = 0$ genau bei $q_2 = \\pm\\frac{\\pi}{2}$: Dann liegen Glied 1 und 2 in einer Linie. Beweg $q_1$ und $q_3$: Der Punkt im Plot bleibt stehen.",
          }),
          sliders,
          ui.quiz({
            question: "Stellung ii, $q = (-\\frac{\\pi}{2}, \\frac{\\pi}{2}, 0.1)$, mit Orientierung gerechnet: Was gilt?",
            options: [
              "Bereits singulär, denn $q_2 = \\frac{\\pi}{2}$ und damit $\\det J = 0$",
              "Voll steuerbar, weil $q_3 = 0.1 \\neq 0$",
              "Nur nahe an einer Singularität",
            ],
            correct: 0,
            hints: ["", "$q_3$ kommt in $\\det J$ gar nicht vor.", "Das gilt für die Position allein (Skizze). Mit $\\alpha$ ist $\\det J = 0$."],
            explain: "$x$, $y$ und $\\alpha$ lassen sich in ii nicht mehr unabhängig wählen: Die Bewegung entlang des Arms gibt es nur zusammen mit einer Drehung der Hand (vorheriger Schritt).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Determinante live" }, live, plt.el),
          ui.card({ title: "Nach den Spaltenoperationen" }, ui.row(numJ, opJ)),
          ui.callout("bericht", [
            "Task 5 (b), endgültige Fassung: i: $q_2 = 0$, $\\det J = -L_1 L_2 = -0.18 \\neq 0$, Position und Orientierung voll steuerbar. ",
            "<b>ii: $q_2 = \\frac{\\pi}{2}$, also $\\det J = 0$. Für die Position allein ist ii nahe an einer Singularität, wie in der Skizze. Aber $x$, $y$ und $\\alpha$ lassen sich nicht mehr unabhängig wählen, mit Orientierung gerechnet ist ii also bereits singulär.</b> ",
            "iii: ebenfalls $q_2 = \\frac{\\pi}{2}$, $\\det J = 0$, passt zur Skizze.",
          ]),
          ui.callout("code", "$\\det J$ steht nicht im Code. Es ist eine Rechnung für den Bericht (A5 b).")
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "code",
      title: "computeJ im echten Code",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        columnArrows(robot, kin, C, 0.5);
        const EXPR = [
          ["-l1 * s1 + l2 * c12 + l3 * c123", "l2 * c12 + l3 * c123", "l3 * c123"],
          ["l1 * c1 + l2 * s12 + l3 * s123", "l2 * s12 + l3 * s123", "l3 * s123"],
          ["1.0", "1.0", "1.0"],
        ];
        const rows = [];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) rows.push([`<code>J[${r}][${c}]</code>`, `<code>${EXPR[r][c]}</code>`, 0]);
        const table = ui.valueTable({ head: ["Eintrag", "im Code", "Wert"], rows, rowColors: rows.map((_, i) => C.joint[i % 3]) });
        function update(q) {
          const Jq = kin.J(q);
          for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) table.setCell(3 * r + c, 2, Jq[r][c]);
        }
        const sliders = ui.jointSliders(robot, { presets: [{ label: "Nullstellung", q: [0, 0, 0] }, ...A5_PRESETS], onChange: update });

        ctx.text.append(
          ui.p("So steht die Jacobi-Matrix in eurer Abgabe. <code>computeJ()</code> berechnet zuerst Sinus und Kosinus der Winkelsummen (<code>c12</code>, <code>s123</code>, …) und schreibt dann die Matrix Zeile für Zeile. Beweg den Arm und vergleich die Werte jeder Codezeile."),
          sliders,
          ui.quiz({
            question: "Welche Codezeile berechnet $\\partial y / \\partial q_2$?",
            options: ["<code>J[1][1] = l2 * s12 + l3 * s123;</code>", "<code>J[0][1] = l2 * c12 + l3 * c123;</code>", "<code>J[2][1] = 1.0;</code>"],
            correct: 0,
            hints: ["", "Zeile 0 gehört zu $x$.", "Zeile 2 gehört zu $\\alpha$."],
            explain: "Erster Index = Zeile ($x$, $y$, $\\alpha$), zweiter Index = Spalte (Gelenk), beide ab 0 gezählt.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeJ()", mark: ["J[1][1] ="], title: "computeJ" }),
          ui.card({ title: "Jede Codezeile mit ihrem Wert" }, table),
          ui.presentation({
            items: [
              {
                q: { de: "Was bedeutet eine Spalte von $J$?", en: "What does one column of $J$ mean?" },
                a: {
                  de: "Wie sich $x$, $y$ und $\\alpha$ bewegen, wenn sich <b>nur</b> dieses Gelenk dreht ($\\dot x = J\\,\\dot q$). $J$ ist die Linearisierung der Vorwärtskinematik in der aktuellen Stellung (Tutorial).",
                  en: "How $x$, $y$ and $\\alpha$ move when <b>only</b> this joint turns ($\\dot x = J\\,\\dot q$). $J$ is the linearisation of the forward kinematics in the current configuration (tutorial).",
                },
              },
              {
                q: { de: "Warum ist die letzte Zeile $(1, 1, 1)$?", en: "Why is the last row $(1, 1, 1)$?" },
                a: {
                  de: "$\\alpha$ ist die Summe der drei Gelenkwinkel (minus eine Konstante). Jedes Gelenk dreht die Hand eins zu eins mit.",
                  en: "$\\alpha$ is the sum of the three joint angles (minus a constant). Every joint turns the end effector one to one.",
                },
              },
              {
                q: { de: "Woran erkennt man in der Skizze eine Singularität?", en: "How do you see a singularity in the sketch?" },
                a: {
                  de: "An den Richtungen der Pfeile. Zeigen alle in dieselbe Richtung (parallel), kann man aus ihnen keine Bewegung in die andere Richtung zusammensetzen.",
                  en: "From the directions of the arrows. If they all point in the same direction (parallel), you cannot combine them into a motion in the other direction.",
                },
              },
              {
                q: { de: "Warum ist ii nur „nahe“ und iii „in“ der Singularität?", en: "Why is ii only “close to” and iii “in” the singularity?" },
                a: {
                  de: "In ii haben die Pfeile wegen $q_3 = 0.1$ noch einen kleinen Anteil entlang des Arms (0.01 m/rad), in iii ist er genau null. In ii geht die Bewegung also noch, aber nur mit sehr großen Gelenkgeschwindigkeiten. Das gilt für die Position. Mit Orientierung gerechnet ist auch ii schon singulär: $\\det J = -L_1 L_2\\, c_2 = 0$ wegen $q_2 = \\frac{\\pi}{2}$. So steht es auch im Bericht.",
                  en: "In ii the arrows still have a small part along the arm because of $q_3 = 0.1$ (0.01 m/rad), in iii it is exactly zero. So in ii the motion is still possible, but only with very large joint velocities. This is for the position. With the orientation included ii is already singular as well: $\\det J = -L_1 L_2\\, c_2 = 0$ because $q_2 = \\frac{\\pi}{2}$. The report says the same.",
                },
              },
              {
                q: { de: "Was passiert in der Nähe einer Singularität?", en: "What happens close to a singularity?" },
                a: {
                  de: "Eine kleine Bewegung im Arbeitsraum braucht eine riesige Bewegung im Gelenkraum (Tutorial T5). Das sieht man auch im Bonus: Wo $|\\det J|$ klein ist, wird der Fehler größer.",
                  en: "A small motion in operational space needs a huge motion in joint space (tutorial T5). We also see it in the bonus: where $|\\det J|$ is small, the error gets larger.",
                },
              },
            ],
          })
        );
      },
    },
  ],
};
