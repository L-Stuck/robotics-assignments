// Chapter 1: coordinate frames and homogeneous transformations (foundation for part A).
// Steps 1-7 use generic frames A, B, C in the orientation of the tutorial (x right, y up,
// z towards the viewer, positive angles counter-clockwise). They are drawn in the "sim"
// orientation of the 3D view. The last step goes to the robot and frame 0 of Fig. 1 (y down).

// ---------------------------------------------------------------------------
// local helpers
// ---------------------------------------------------------------------------

// homogeneous 4x4: rotation about z by theta, then translation (tx, ty)
function pose(theta, tx = 0, ty = 0) {
  const c = Math.cos(theta), s = Math.sin(theta);
  return [
    [c, -s, 0, tx],
    [s, c, 0, ty],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

function rot3(theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  return [
    [c, -s, 0],
    [s, c, 0],
    [0, 0, 1],
  ];
}

function apply(T, p) {
  return [T[0][0] * p[0] + T[0][1] * p[1] + T[0][3], T[1][0] * p[0] + T[1][1] * p[1] + T[1][3]];
}

// TeX pmatrix from numbers (or TeX strings)
function pm(ui, M, d = 2) {
  return "\\begin{pmatrix}" + M.map((r) => r.map((v) => (typeof v === "number" ? ui.num(v, d) : v)).join(" & ")).join(" \\\\ ") + "\\end{pmatrix}";
}

function col(ui, v, d = 2) {
  return pm(ui, v.map((x) => [x]), d);
}

// A frame drawn with arrows (x red, y green, optional z blue). T is a 4x4 in the given overlay frame.
// Own helper because RobotView.showFrame only knows the DH frames. Hiding works by drawing zero-length
// arrows (see report: handle.setVisible of an arrow is undone by the next update).
function makeFrame(robot, C, { name, length = 0.16, width = 0.8, showZ = false, frame = "sim" }) {
  const colors = [C.axisX, C.axisY, C.axisZ];
  const idx = showZ ? [0, 1, 2] : [0, 1];
  let T = pose(0), visible = true;
  const arrows = idx.map((j) =>
    robot.addArrow({ from: [0, 0, 0], vec: [0, 0, 0], color: colors[j], label: "xyz"[j] + "_{" + name + "}", width, frame })
  );
  const draw = () => {
    const o = [T[0][3], T[1][3], T[2][3]];
    idx.forEach((j, k) =>
      arrows[k].set({ from: o, vec: visible ? [T[0][j] * length, T[1][j] * length, T[2][j] * length] : [0, 0, 0] })
    );
  };
  const api = {
    set(Tn) {
      T = Tn;
      draw();
      return api;
    },
    setVisible(on) {
      visible = !!on;
      draw();
      return api;
    },
  };
  draw();
  return api;
}

// arc points around center c (sim orientation) from angle a0 to a1
function arc(c, r, a0, a1, n = 40) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n;
    pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return pts;
}

function ease(x) {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

// small animation runner: run([phase(s), ...], msPerPhase) -> Promise; stop() cancels
function animator() {
  let raf = 0, token = 0;
  return {
    run(phases, ms = 900) {
      const my = ++token;
      cancelAnimationFrame(raf);
      let i = 0, start = performance.now();
      return new Promise((resolve) => {
        const tick = (now) => {
          if (my !== token) return resolve(false);
          const x = Math.min(1, (now - start) / ms);
          phases[i](ease(x));
          if (x >= 1) {
            i++;
            start = now;
            if (i >= phases.length) return resolve(true);
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      });
    },
    stop() {
      token++;
      cancelAnimationFrame(raf);
    },
  };
}

// generic scene: arm faded (highlight of a joint that does not exist), view on the area of the frames
// the arm is parked hanging down in front of the pedestal, out of the way of the frames
function genericScene(robot, min = [-0.3, -0.28], max = [0.9, 0.72], view = "front") {
  robot.setJoints([Math.PI / 2, Math.PI / 2, 0]);
  robot.highlight({ joint: 4 });
  // fitView takes coordinates of the active model ("sheet", y down)
  robot.fitView([min[0], -min[1]], [max[0], -max[1]], view);
}

function legend(ui, items) {
  return ui.h(
    "div",
    { style: { display: "flex", flexWrap: "wrap", gap: "6px 14px", fontSize: "13px", color: "var(--muted)", marginTop: "6px" } },
    items.map(([color, text]) =>
      ui.h(
        "span",
        { style: { display: "inline-flex", alignItems: "center", gap: "6px" } },
        ui.h("i", { style: { width: "14px", height: "14px", borderRadius: "3px", background: color, border: "1px solid var(--line-strong)", display: "inline-block" } }),
        ui.h("span", { html: ui.rich(text) })
      )
    )
  );
}

const HL_R = "#fff3c4";
const HL_T = "#e3effc";
const HL_ROW = "#eceff3";
const HL_X = "#fde8e8";
const HL_Y = "#e6f4ea";

// ---------------------------------------------------------------------------
// chapter
// ---------------------------------------------------------------------------
export default {
  id: "k1",
  title: "Frames und homogene Transfor­mationen",
  kurz: "Koordinatensysteme, Drehung und Verschiebung",
  aufgabe: "Basis A",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "frame",
      title: "Was ist ein Frame?",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        genericScene(robot);

        makeFrame(robot, C, { name: "A", length: 0.22, width: 0.6, showZ: true });
        const B = makeFrame(robot, C, { name: "B", length: 0.14, width: 0.85 });
        const plate = [[-0.05, -0.05], [0.3, -0.05], [0.3, 0.13], [-0.05, 0.13]];
        const body = robot.addPath({ points: plate, color: C.muted, width: 2.5, closed: true, frame: "sim" });
        const P = robot.addMarker({ at: [0, 0], label: "P", color: C.ee, frame: "sim" });

        const t = [0.35, 0.3];
        let attached = true;
        let pB = [0.2, 0.07];
        let pA = [t[0] + pB[0], t[1] + pB[1]];

        const table = ui.valueTable({
          head: ["", "$x$ [m]", "$y$ [m]"],
          rows: [
            ["$P$ im Frame $A$: &nbsp;${}^A P$", 0, 0],
            ["$P$ im Frame $B$: &nbsp;${}^B P$", 0, 0],
          ],
        });

        function update() {
          B.set(pose(0, t[0], t[1]));
          body.setPoints(plate.map((p) => [p[0] + t[0], p[1] + t[1]]));
          if (attached) pA = [t[0] + pB[0], t[1] + pB[1]];
          else pB = [pA[0] - t[0], pA[1] - t[1]];
          P.set({ at: pA });
          table.setCell(0, 1, pA[0]).setCell(0, 2, pA[1]).setCell(1, 1, pB[0]).setCell(1, 2, pB[1]);
        }

        const sx = ui.slider({ label: "x", min: -0.2, max: 0.6, step: 0.01, value: t[0], unit: "m", color: C.muted, onInput: (v) => ((t[0] = v), update()) });
        const sy = ui.slider({ label: "y", min: -0.2, max: 0.5, step: 0.01, value: t[1], unit: "m", color: C.muted, onInput: (v) => ((t[1] = v), update()) });
        const attach = ui.toggle({
          label: "$P$ sitzt fest auf der Platte",
          value: true,
          onChange: (on) => {
            attached = on;
            update();
          },
        });

        ctx.text.append(
          ui.p("Ein <b>Frame</b> (coordinate frame) ist ein Koordinatensystem: ein Ursprung und drei Achsen $x$, $y$, $z$. $z$ steht senkrecht auf $x$ und $y$ (Rechte-Hand-Regel, right-hand rule). Ein Frame hängt fest an einem Körper, zum Beispiel an einem Glied (link) des Roboters."),
          ui.p("Rechts siehst du den Welt-Frame $A$ und eine Platte mit ihrem eigenen Frame $B$. Verschieb die Platte und beobachte die Zahlen von $P$. Schalte danach $P$ von der Platte los."),
          ui.p("<b>Ursprung von $B$ verschieben:</b>"),
          sx,
          sy,
          attach,
          ui.quiz({
            question: "$P$ sitzt fest auf der Platte. In welchem Frame ändern sich seine Koordinaten nie, egal wie sich die Platte bewegt?",
            options: ["im Welt-Frame $A$", "im Frame $B$ der Platte", "in beiden"],
            correct: 1,
            hints: ["Schieb die Platte: Die Zahlen in der Zeile ${}^A P$ laufen mit.", "", "Schieb die Platte und vergleich beide Zeilen."],
            explain: "Genau dafür legt man Frames an die Glieder: Im Frame des Glieds bleibt jeder Punkt des Glieds an derselben Stelle (Tutorial T1). Nur die Lage des Frames ändert sich.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Derselbe Punkt, zwei Beschreibungen" }, table),
          ui.callout("merke", "${}^A P$ heißt: der Punkt $P$, in Koordinaten von Frame $A$ geschrieben. Der Punkt ist derselbe, nur die Zahlen hängen vom Frame ab. Schalte oben rechts auf <b>Schräg</b>, dann siehst du auch $z_A$."),
          ui.callout("bericht", "Teil A rechnet mit den Frames aus Fig. 1: $0$ an der Basis, $1$, $2$, $3$ an den Gelenken und $E$ an der Hand (Kapitel 2)."),
          ui.callout("code", "Die Matrizen <code>T0_1</code>, <code>T1_2</code>, <code>T2_3</code>, <code>T3_E</code> und <code>T0_E</code> in <code>forwardkinematics.cpp</code> rechnen zwischen diesen Frames um. Wie, zeigen die nächsten Schritte.")
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "drehung",
      title: "Drehung um z: die Spalten sind die Achsen",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        const anim = animator();
        genericScene(robot, [-0.32, -0.3], [0.42, 0.34]);

        const LEN = 0.22;
        makeFrame(robot, C, { name: "A", length: 0.27, width: 0.5 });
        const B = makeFrame(robot, C, { name: "B", length: LEN, width: 0.95 });
        const projX = robot.addPath({ points: [[0, 0], [0, 0]], color: C.axisX, dashed: true, width: 1.6, frame: "sim" });
        const projY = robot.addPath({ points: [[0, 0], [0, 0]], color: C.axisX, dashed: true, width: 1.6, frame: "sim" });
        const mc = robot.addMarker({ at: [0, 0], label: "cθ", color: C.axisX, size: 0.45, frame: "sim" });
        const ms = robot.addMarker({ at: [0, 0], label: "sθ", color: C.axisX, size: 0.45, frame: "sim" });
        const arcPath = robot.addPath({ points: [[0, 0], [0, 0]], color: C.ee, width: 2, frame: "sim" });
        const mt = robot.addMarker({ at: [0, 0], label: "θ", color: C.ee, size: 0.01, frame: "sim" });

        const M = ui.matrix({
          name: "R_z(\\theta)",
          values: rot3(0),
          rowLabels: ["$x_A$", "$y_A$", "$z_A$"],
          colLabels: ["$x_B$", "$y_B$", "$z_B$"],
          colColors: [C.axisX, C.axisY, C.axisZ],
        });
        M.highlight({ col: 0 }, HL_X).highlight({ col: 1 }, HL_Y);
        const live = ui.tex("", { display: true });

        let theta = 0.5;
        function update() {
          const c = Math.cos(theta), s = Math.sin(theta);
          B.set(pose(theta));
          const tip = [LEN * c, LEN * s];
          projX.setPoints([tip, [tip[0], 0]]);
          projY.setPoints([tip, [0, tip[1]]]);
          mc.set({ at: [tip[0], 0] });
          ms.set({ at: [0, tip[1]] });
          arcPath.setPoints(arc([0, 0], 0.11, 0, theta));
          mt.set({ at: [0.13 * Math.cos(theta / 2), 0.13 * Math.sin(theta / 2)] });
          M.set(rot3(theta));
          live.set("\\theta = " + ui.num(theta) + ":\\quad x_B = \\begin{pmatrix} c\\theta \\\\ s\\theta \\\\ 0 \\end{pmatrix} = " + col(ui, [c, s, 0]) + ",\\quad y_B = \\begin{pmatrix} -s\\theta \\\\ c\\theta \\\\ 0 \\end{pmatrix} = " + col(ui, [-s, c, 0]));
        }
        const slider = ui.slider({ label: "\\theta", min: -Math.PI, max: Math.PI, step: 0.01, value: theta, unit: "rad", color: C.ee, onInput: (v) => ((theta = v), update()) });
        const setTheta = (v) => {
          theta = v;
          slider.set(v);
          update();
        };

        ctx.text.append(
          ui.p("Jetzt dreht sich Frame $B$ um die gemeinsame $z$-Achse um den Winkel $\\theta$ (rotation about $z$). $z$ zeigt hier aus dem Bildschirm heraus, wie im Tutorial."),
          ui.predict({
            question: "Stell dir $\\theta = \\frac{\\pi}{2}$ vor. Wohin zeigt dann $x_B$?",
            options: ["nach oben, wie $y_A$", "nach unten", "nach links, gegen $x_A$"],
            correct: 0,
            answer: "Nach oben. Ein positives $\\theta$ dreht gegen den Uhrzeigersinn, weil $z$ zum Betrachter zeigt (Rechte-Hand-Regel). Die erste Spalte der Matrix wird $(0, 1, 0)^T$, also genau $y_A$.",
            onReveal: () => {
              const from = theta;
              anim.run([(s) => setTheta(from + (Math.PI / 2 - from) * s)], 1000);
            },
          }),
          ui.p("Dreh mit dem Regler und vergleiche die Pfeile mit den <b>Spalten</b> der Matrix rechts. Die gestrichelten Linien zeigen die Anteile von $x_B$ auf $x_A$ und $y_A$."),
          slider,
          ui.quiz({
            question: "Was steht in der zweiten Spalte von $R_z(\\theta)$?",
            options: ["die Achse $y_B$, in Koordinaten von $A$ geschrieben", "die Achse $y_A$, in Koordinaten von $B$ geschrieben", "die Lage des Ursprungs von $B$"],
            correct: 0,
            hints: ["", "Die Matrix beschreibt $B$ von $A$ aus gesehen. Schau, welcher Pfeil sich mit der Spalte mitdreht.", "Bei einer reinen Drehung bleibt der Ursprung, wo er ist. Er steht in keiner Spalte von $R$."],
            explain: "Spalte 1 ist $x_B$, Spalte 2 ist $y_B$, Spalte 3 ist $z_B$, jeweils in Koordinaten von $A$. Das brauchst du später für $\\alpha$: Die erste Spalte von ${}^0_ET$ ist $x_E$ im Frame 0 (Bericht, Task 3).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Die Drehmatrix live" },
            ui.tex("R_z(\\theta) = \\begin{pmatrix} c\\theta & -s\\theta & 0 \\\\ s\\theta & c\\theta & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}", { display: true }),
            M,
            live
          ),
          ui.callout("merke", "Die <b>Spalten</b> einer Drehmatrix sind die Achsen des gedrehten Frames, geschrieben im alten Frame. Herleitung im Tutorial (T1) über Polarkoordinaten: $p_x' = p_x c\\theta - p_y s\\theta$, $p_y' = p_x s\\theta + p_y c\\theta$."),
          ui.callout("code", "<code>computeT0_1</code> ist genau diese Drehung mit $\\theta = q_1$ (Bericht, Task 2: ${}^0_1T$). In Fig. 1 zeigt $z$ allerdings in die Seite hinein, dazu mehr im letzten Schritt."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeT0_1()", mark: ["T0_1[0][0] = c1;", "T0_1[0][1] = -s1;", "T0_1[1][0] = s1;", "T0_1[1][1] = c1;"], maxHeight: 230 })
        );
        update();
        return () => anim.stop();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "verschiebung",
      title: "Verschiebung (Translation)",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        genericScene(robot);

        makeFrame(robot, C, { name: "A", length: 0.2, width: 0.6 });
        const B = makeFrame(robot, C, { name: "B", length: 0.14, width: 0.85 });
        const pB = [0.18, -0.12];
        const t = [0.4, 0.25];
        const tArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.muted, width: 0.7, frame: "sim" });
        const bArrow = robot.addArrow({ from: [0, 0], vec: pB, color: C.muted, width: 0.55, frame: "sim" });
        const aArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.ee, width: 0.55, frame: "sim" });
        const P = robot.addMarker({ at: [0, 0], label: "P", color: C.ee, size: 0.8, frame: "sim" });
        // labels in the middle of the arrows (arrow labels would all sit on P)
        const lt = robot.addMarker({ at: [0, 0], label: "t", color: C.muted, size: 0.01, frame: "sim" });
        const lb = robot.addMarker({ at: [0, 0], label: "ᴮp", color: C.muted, size: 0.01, frame: "sim" });
        const la = robot.addMarker({ at: [0, 0], label: "ᴬp", color: C.ee, size: 0.01, frame: "sim" });

        const live = ui.tex("", { display: true });
        function update() {
          B.set(pose(0, t[0], t[1]));
          tArrow.set({ vec: t.slice() });
          bArrow.set({ from: t.slice() });
          aArrow.set({ vec: [t[0] + pB[0], t[1] + pB[1]] });
          P.set({ at: [t[0] + pB[0], t[1] + pB[1]] });
          lt.set({ at: [t[0] / 2 - 0.04, t[1] / 2 + 0.03] });
          lb.set({ at: [t[0] + pB[0] / 2 + 0.01, t[1] + pB[1] / 2 + 0.01] });
          la.set({ at: [(t[0] + pB[0]) / 2 + 0.01, (t[1] + pB[1]) / 2 - 0.05] });
          live.set("{}^A p = {}^B p + t = " + col(ui, pB) + " + " + col(ui, t) + " = " + col(ui, [t[0] + pB[0], t[1] + pB[1]]));
          robot.requestRender();
        }
        const sx = ui.slider({ label: "t_x", min: -0.3, max: 0.6, step: 0.01, value: t[0], unit: "m", color: C.muted, onInput: (v) => ((t[0] = v), update()) });
        const sy = ui.slider({ label: "t_y", min: -0.25, max: 0.5, step: 0.01, value: t[1], unit: "m", color: C.muted, onInput: (v) => ((t[1] = v), update()) });

        ctx.text.append(
          ui.p("Eine Verschiebung (translation) schiebt Frame $B$ um den Vektor $t$, ohne zu drehen. Die Achsen bleiben parallel zu $A$."),
          ui.p("Der Punkt $P$ sitzt im Frame $B$ fest bei ${}^B p = (0.18, -0.12)$. Verschieb $B$ und beobachte ${}^A p$."),
          sx,
          sy,
          ui.p("Die Pfeile bilden ein Dreieck: erst $t$ zum Ursprung von $B$, dann ${}^B p$ zum Punkt. Zusammen ergibt das ${}^A p$."),
          ui.quiz({
            question: "$B$ ist nur verschoben, um $t = (0.30, 0.20)$. $P$ hat in $B$ die Koordinaten $(0.10, 0)$. Wo liegt $P$ im Frame $A$?",
            options: ["$(0.40,\\ 0.20)$", "$(0.20,\\ 0.20)$", "$(0.10,\\ 0)$"],
            correct: 0,
            hints: ["", "Das wäre ${}^B p - t$. Hier wird addiert.", "Das sind die Koordinaten in $B$, nicht in $A$."],
            explain: "${}^A p = {}^B p + t = (0.10 + 0.30,\\ 0 + 0.20)$. Stell es mit den Reglern ein und prüf es.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Verschiebung live (Tutorial T1: $p' = p + t$)" }, live),
          ui.callout("bericht", "In Task 2 ist jede Matrix der Glieder „eine Drehung um $z$ um $\\theta_i$ und eine Verschiebung um $a_{i-1}$ entlang $x$“. Die Verschiebung ist dort die Gliedlänge, z. B. $L_1$ in ${}^1_2T$."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeT1_2()", mark: ["T1_2[0][3] = l1;"], maxHeight: 230, title: "Verschiebung um L1" })
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "homogen",
      title: "Beides in einer 4×4-Matrix",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        genericScene(robot);

        makeFrame(robot, C, { name: "A", length: 0.2, width: 0.6, showZ: true });
        const B = makeFrame(robot, C, { name: "B", length: 0.16, width: 0.9, showZ: true });
        const tArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.muted, label: "t", width: 0.6, frame: "sim" });

        let theta = 0.6;
        const t = [0.4, 0.25];
        const M = ui.matrix({
          name: "{}^A_BT",
          values: pose(0),
          colLabels: ["$x_B$", "$y_B$", "$z_B$", "Ursprung"],
          colColors: [C.axisX, C.axisY, C.axisZ, C.muted],
        });
        const rCells = [];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) rCells.push([r, c]);
        M.highlight(rCells, HL_R).highlight([[0, 3], [1, 3], [2, 3]], HL_T).highlight({ row: 3 }, HL_ROW);
        const check = ui.tex("", { display: true });

        function update() {
          const T = pose(theta, t[0], t[1]);
          B.set(T);
          tArrow.set({ vec: t.slice() });
          M.set(T);
          check.set("{}^A_BT \\begin{pmatrix} 0 \\\\ 0 \\\\ 0 \\\\ 1 \\end{pmatrix} = " + col(ui, [t[0], t[1], 0, 1]) + "\\quad \\text{(der Ursprung von } B \\text{ in } A)");
        }
        const st = ui.slider({ label: "\\theta", min: -Math.PI, max: Math.PI, step: 0.01, value: theta, unit: "rad", color: C.ee, onInput: (v) => ((theta = v), update()) });
        const sx = ui.slider({ label: "t_x", min: -0.3, max: 0.6, step: 0.01, value: t[0], unit: "m", color: C.muted, onInput: (v) => ((t[0] = v), update()) });
        const sy = ui.slider({ label: "t_y", min: -0.25, max: 0.5, step: 0.01, value: t[1], unit: "m", color: C.muted, onInput: (v) => ((t[1] = v), update()) });

        ctx.text.append(
          ui.p("Eine <b>homogene Transformation</b> (homogeneous transformation) packt Drehung und Verschiebung in eine 4×4-Matrix: oben links der Drehteil $R$, rechts die Verschiebung $t$, unten die feste Zeile $(0\\ 0\\ 0\\ 1)$."),
          ui.p("Lies die Indizes so: oben das Bezugs-Frame, unten das beschriebene Frame. ${}^A_BT$ ist Frame $B$, beschrieben im Frame $A$."),
          st,
          sx,
          sy,
          ui.predict({
            question: "Die untere Zeile $(0\\ 0\\ 0\\ 1)$ ändert sich nie. Wozu ist sie dann gut?",
            answer: "Sie macht die Matrix quadratisch. Dann lassen sich mehrere Transformationen einfach <b>multiplizieren</b> (Tutorial T1, T4). Dafür bekommt jeder Punkt unten eine zusätzliche 1: $(p_x, p_y, p_z, 1)^T$.",
          }),
          ui.quiz({
            question: "Wo stehen in ${}^A_BT$ die Koordinaten des Ursprungs von $B$?",
            options: ["in der letzten Spalte, oberste drei Einträge", "in der letzten Zeile", "auf der Diagonalen"],
            correct: 0,
            hints: ["", "Die letzte Zeile ist immer $(0\\ 0\\ 0\\ 1)$.", "Die Diagonale gehört zum Drehteil. Schieb $t_x$ und schau, welche Zahl mitläuft."],
            explain: "Die letzte Spalte ist $t$. Genau so liest <code>computeF</code> später die Hand aus ${}^0_ET$ ab: $x$ und $y$ sind die ersten zwei Einträge der letzten Spalte (Bericht, Task 3).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Homogene Transformation live" },
            ui.tex("{}^A_BT = \\begin{pmatrix} R & t \\\\ 0\\;0\\;0 & 1 \\end{pmatrix}", { display: true }),
            M,
            legend(ui, [[HL_R, "Drehteil $R$ (3×3)"], [HL_T, "Verschiebung $t$"], [HL_ROW, "feste Zeile"]]),
            check
          ),
          ui.callout("code", "<code>computeT0_E</code> füllt genau so eine Matrix: Zeile für Zeile, die Lage der Hand in <code>T0_E[0][3]</code> und <code>T0_E[1][3]</code>, unten $(0\\ 0\\ 0\\ 1)$."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeT0_E()", mark: ["T0_E[0][3] =", "T0_E[1][3] =", "T0_E[3][0] = 0.0;", "T0_E[3][1] = 0.0;", "T0_E[3][2] = 0.0;", "T0_E[3][3] = 1.0;"], maxHeight: 260 })
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "punkt",
      title: "Einen Punkt von B nach A umrechnen",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        const anim = animator();
        genericScene(robot);

        makeFrame(robot, C, { name: "A", length: 0.2, width: 0.6 });
        const B = makeFrame(robot, C, { name: "B", length: 0.15, width: 0.85 });
        const tArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.muted, width: 0.55, frame: "sim" });
        const bArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.muted, width: 0.55, frame: "sim" });
        const aArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.ee, width: 0.55, frame: "sim" });
        const lt = robot.addMarker({ at: [0, 0], label: "t", color: C.muted, size: 0.01, frame: "sim" });
        const lb = robot.addMarker({ at: [0, 0], label: "ᴮp", color: C.muted, size: 0.01, frame: "sim" });
        const la = robot.addMarker({ at: [0, 0], label: "ᴬp", color: C.ee, size: 0.01, frame: "sim" });
        const P = robot.addMarker({ at: [0, 0], label: "P", color: C.ee, size: 0.8, frame: "sim" });

        const s = { theta: 0.5, tx: 0.35, ty: 0.2, px: 0.2, py: 0.05 };
        const live = ui.tex("", { display: true });
        const live2 = ui.tex("", { display: true });

        function update() {
          const T = pose(s.theta, s.tx, s.ty);
          const pA = apply(T, [s.px, s.py]);
          B.set(T);
          tArrow.set({ vec: [s.tx, s.ty] });
          bArrow.set({ from: [s.tx, s.ty], vec: [pA[0] - s.tx, pA[1] - s.ty] });
          aArrow.set({ vec: pA });
          P.set({ at: pA });
          lt.set({ at: [s.tx / 2 - 0.04, s.ty / 2 + 0.03] });
          lb.set({ at: [(s.tx + pA[0]) / 2 + 0.01, (s.ty + pA[1]) / 2 + 0.01] });
          la.set({ at: [pA[0] / 2 + 0.01, pA[1] / 2 - 0.05] });
          live.set(col(ui, [pA[0], pA[1], 0, 1]) + " = " + pm(ui, T) + col(ui, [s.px, s.py, 0, 1]));
          const c = Math.cos(s.theta), sn = Math.sin(s.theta);
          live2.set("{}^A p = R\\,{}^B p + t = " + col(ui, [c * s.px - sn * s.py, sn * s.px + c * s.py]) + " + " + col(ui, [s.tx, s.ty]) + " = " + col(ui, pA));
        }
        const sliders = {};
        const mk = (key, label, min, max, unit, color) =>
          (sliders[key] = ui.slider({ label, min, max, step: 0.01, value: s[key], unit, color, onInput: (v) => ((s[key] = v), update()) }));
        const setAll = (v) => {
          Object.assign(s, v);
          for (const k of Object.keys(v)) sliders[k].set(s[k]);
          update();
        };

        ctx.text.append(
          ui.p("Jetzt kommt alles zusammen. $P$ sitzt im Frame $B$ bei ${}^B p$. Wo liegt $P$ im Frame $A$? Du multiplizierst mit ${}^A_BT$:"),
          ui.tex("{}^A p = {}^A_BT\\; {}^B p", { display: true }),
          ui.p("<b>Lage von $B$:</b>"),
          mk("theta", "\\theta", -Math.PI, Math.PI, "rad", C.ee),
          mk("tx", "t_x", -0.3, 0.6, "m", C.muted),
          mk("ty", "t_y", -0.25, 0.5, "m", C.muted),
          ui.p("<b>Punkt im Frame $B$:</b>"),
          mk("px", "{}^Bp_x", -0.2, 0.3, "m", C.ee),
          mk("py", "{}^Bp_y", -0.2, 0.3, "m", C.ee),
          ui.predict({
            question: "Du änderst nur $\\theta$, ${}^B p$ bleibt gleich. Was macht $P$?",
            options: ["$P$ dreht sich mit $B$ um den Ursprung von $B$", "$P$ bleibt stehen", "$P$ dreht sich um den Ursprung von $A$"],
            correct: 0,
            answer: "$P$ hängt am Frame $B$ und dreht sich mit ihm, um den Ursprung von $B$. Die Matrix dreht zuerst (${}^B p$ mit $R$) und verschiebt danach (um $t$).",
            onReveal: () => {
              const from = s.theta;
              anim.run([(x) => setAll({ theta: from + 1.2 * x }), (x) => setAll({ theta: from + 1.2 * (1 - x) })], 900);
            },
          }),
          ui.quiz({
            question: "$\\theta = \\frac{\\pi}{2}$, $t = (0.30, 0)$, ${}^B p = (0.20, 0)$. Wo liegt $P$ im Frame $A$?",
            options: ["$(0.30,\\ 0.20)$", "$(0.50,\\ 0)$", "$(0.20,\\ 0.30)$"],
            correct: 0,
            hints: ["", "Das wäre ohne Drehung. Erst dreht $R$ den Vektor $(0.20, 0)$ um $\\frac{\\pi}{2}$.", "Erst drehen: $(0.20, 0)$ wird $(0, 0.20)$. Dann $t$ addieren."],
            explain: "Erst drehen: $R\\,(0.20, 0)^T = (0, 0.20)^T$. Dann verschieben: $+ (0.30, 0)$ ergibt $(0.30, 0.20)$.",
            onSolved: ctx.done,
          }),
          ui.buttons(ui.button("Werte der Frage einstellen", () => setAll({ theta: Math.PI / 2, tx: 0.3, ty: 0, px: 0.2, py: 0 }), { variant: "small" }))
        );
        ctx.board.append(
          ui.card({ title: "Matrix mal Punkt, live" }, live, live2, ui.p("Das ist „erst drehen, dann verschieben“ aus dem Tutorial (T1): $p' = R\\,p + t$.")),
          ui.callout("bericht", "Setz ${}^B p = (0, 0)$: Dann kommt genau die letzte Spalte heraus. Die Hand ist der Ursprung von Frame $E$, darum stehen $x$ und $y$ in der letzten Spalte von ${}^0_ET$ (Task 3)."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeF()", mark: ["F[0] = T0_E[0][3];", "F[1] = T0_E[1][3];"], title: "Hand aus der letzten Spalte" })
        );
        update();
        return () => anim.stop();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "reihenfolge",
      title: "Die Reihenfolge zählt",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const anim = animator();
        genericScene(robot, [-0.35, -0.25], [0.65, 0.6]);

        makeFrame(robot, C, { name: "A", length: 0.2, width: 0.55 });
        const B = makeFrame(robot, C, { name: "B", length: 0.15, width: 0.9 }).setVisible(false);
        const Cf = makeFrame(robot, C, { name: "C", length: 0.15, width: 0.9 }).setVisible(false);
        // paths with fewer than two points are not drawn; they get their points after the reveal
        const pathB = robot.addPath({ points: [], color: C.muted, dashed: true, width: 2, frame: "sim" });
        const pathC = robot.addPath({ points: [], color: C.muted, dashed: true, width: 2, frame: "sim" });

        let theta = Math.PI / 2, a = 0.4, revealed = false;
        const D = (x) => pose(0, x, 0);
        const R = (th) => pose(th);

        const mR = ui.matrix({ name: "R_z(\\theta)", values: R(0), width: 3 });
        const mD = ui.matrix({ name: "D_x(a)", values: D(0), width: 3 });
        const mDR = ui.matrix({ name: "D_x(a)\\,R_z(\\theta)", values: R(0), width: 3 });
        const mRD = ui.matrix({ name: "R_z(\\theta)\\,D_x(a)", values: R(0), width: 3 });
        mDR.highlight([[0, 3], [1, 3]], HL_T);
        mRD.highlight([[0, 3], [1, 3]], HL_T);
        const diff = ui.tex("", { display: true });
        const products = ui.card({ title: "Die beiden Produkte (nach dem Aufdecken)" }, mDR, ui.h("div", { style: { marginTop: "8px" } }, mRD), diff);
        products.hidden = true;

        function finals() {
          B.set(kin.matMul(D(a), R(theta)));
          Cf.set(kin.matMul(R(theta), D(a)));
          pathB.setPoints([[0, 0], [a, 0]]);
          pathC.setPoints([[a, 0]].concat(arc([0, 0], a, 0, theta)));
        }
        function update() {
          mR.set(R(theta));
          mD.set(D(a));
          mDR.set(kin.matMul(D(a), R(theta)));
          mRD.set(kin.matMul(R(theta), D(a)));
          diff.set("\\text{letzte Spalte: } " + col(ui, [a, 0]) + " \\;\\neq\\; " + col(ui, [a * Math.cos(theta), a * Math.sin(theta)]) + "\\;\\text{ (außer } \\theta = 0 \\text{ oder } a = 0)");
          if (revealed) finals();
        }
        // B: first rotate (about A's origin), then shift along x_A.  C: first shift, then rotate about A's origin.
        const playB = () => {
          B.setVisible(true);
          return anim.run([(s) => B.set(R(theta * s)), (s) => B.set(kin.matMul(D(a * s), R(theta)))], 900).then((ok) => ok && finals());
        };
        const playC = () => {
          Cf.setVisible(true);
          return anim.run([(s) => Cf.set(D(a * s)), (s) => Cf.set(kin.matMul(R(theta * s), D(a)))], 900).then((ok) => ok && finals());
        };
        function reveal() {
          revealed = true;
          products.hidden = false;
          B.setVisible(true);
          Cf.setVisible(true);
          finals();
          playB().then((ok) => ok && ctx.active && playC());
        }

        const st = ui.slider({ label: "\\theta", min: -Math.PI, max: Math.PI, step: 0.01, value: theta, unit: "rad", color: C.ee, onInput: (v) => ((theta = v), update()) });
        const sa = ui.slider({ label: "a", min: 0, max: 0.5, step: 0.01, value: a, unit: "m", color: C.muted, onInput: (v) => ((a = v), update()) });

        ctx.text.append(
          ui.p("Zwei Bewegungen eines Frames im Frame $A$: drehen um den Ursprung von $A$, $R_z(\\theta)$, und verschieben entlang $x_A$, $D_x(a)$. Im Produkt wirkt die Matrix ganz rechts zuerst."),
          ui.p("$B = D_x(a)\\,R_z(\\theta)$: erst drehen, dann verschieben. <br>$C = R_z(\\theta)\\,D_x(a)$: erst verschieben, dann drehen."),
          st,
          sa,
          ui.predict({
            question: "Landen $B$ und $C$ am selben Ort?",
            options: ["Ja, gleiche Bewegungen ergeben dasselbe", "Nein, die Reihenfolge ändert das Ergebnis"],
            correct: 1,
            answer: "Nein. $B$ dreht sich an Ort und Stelle und fährt dann nach rechts. $C$ fährt erst nach rechts und schwenkt dann auf einem Kreis um den Ursprung von $A$ herum. Die Achsen sind gleich gedreht, aber die Ursprünge liegen verschieden.",
            onReveal: reveal,
          }),
          ui.buttons(
            ui.button("B abspielen", () => (revealed ? playB() : null), { variant: "small", title: "erst drehen, dann verschieben" }),
            ui.button("C abspielen", () => (revealed ? playC() : null), { variant: "small", title: "erst verschieben, dann drehen" })
          ),
          ui.quiz({
            question: "Wann ist $R_z(\\theta)\\,D_x(a) = D_x(a)\\,R_z(\\theta)$?",
            options: ["immer", "nur wenn $\\theta = 0$ oder $a = 0$", "nie"],
            correct: 1,
            hints: ["Stell $\\theta = 1$, $a = 0.4$ ein und vergleiche die letzten Spalten.", "", "Stell $\\theta = 0$ ein: Dann sind beide gleich."],
            explain: "Die Drehteile sind gleich, die letzten Spalten sind $(a, 0)$ und $(a\\,c\\theta, a\\,s\\theta)$. Gleich nur ohne Drehung oder ohne Verschiebung. Matrixmultiplikation ist nicht kommutativ (Tutorial T4).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Die beiden Bausteine" }, ui.row(mR, mD)),
          products,
          ui.callout("merke", "In ${}^0_ET = {}^0_1T\\,{}^1_2T\\,{}^2_3T\\,{}^3_ET$ ist die Reihenfolge deshalb fest. Die Indizes „kürzen sich“ wie eine Kette: Der untere Index einer Matrix ist der obere der nächsten (Tutorial T4)."),
          ui.callout("bericht", "Task 2: „We multiply them one after another.“ Danach steht in <code>computeT0_E</code> direkt das vereinfachte Ergebnis.")
        );
        update();
        return () => anim.stop();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "verwendungen",
      title: "Drei Verwendungen einer Transformation",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        genericScene(robot);

        makeFrame(robot, C, { name: "A", length: 0.2, width: 0.6 });
        const B = makeFrame(robot, C, { name: "B", length: 0.15, width: 0.9 });
        const P = robot.addMarker({ at: [0, 0], label: "P", color: C.ee, size: 0.8, frame: "sim" });
        const P2 = robot.addMarker({ at: [0, 0], label: "P'", color: C.force, size: 0.8, frame: "sim" });
        const move = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.force, width: 0.75, frame: "sim" });
        const tArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: C.muted, label: "t", width: 0.55, frame: "sim" });

        const s = { theta: 0.6, tx: 0.35, ty: 0.15 };
        let use = "1";
        const pWorld = [0.55, 0.45]; // use 2: point fixed in space
        const pMove = [0.2, 0.05]; // use 3: point before the move, in A
        const info = ui.h("div");
        const live = ui.tex("", { display: true });
        const M = ui.matrix({ name: "T", values: pose(0), width: 3 });

        const TEXT = {
          "1": "<b>Frame beschreiben.</b> ${}^A_BT$ sagt, wo Frame $B$ liegt (letzte Spalte) und wie er gedreht ist (Spalten 1 bis 3), von $A$ aus gesehen.",
          "2": "<b>Zwischen Frames umrechnen.</b> $P$ bleibt im Raum stehen. Du hast ihn in $B$ gegeben und willst ihn in $A$. Der Punkt bewegt sich nicht, nur seine Beschreibung wechselt.",
          "3": "<b>Punkt bewegen.</b> Es gibt nur Frame $A$. Die Matrix dreht und verschiebt den Punkt $P$ zu $P'$, beide in $A$ geschrieben.",
        };

        function update() {
          const T = pose(s.theta, s.tx, s.ty);
          const c = Math.cos(s.theta), sn = Math.sin(s.theta);
          M.set(T);
          M.clearHighlight();
          B.set(T).setVisible(use !== "3");
          tArrow.set({ vec: use === "3" ? [0, 0] : [s.tx, s.ty] });
          info.innerHTML = ui.rich(TEXT[use]);
          if (use === "1") {
            M.highlight([[0, 3], [1, 3]], HL_T).highlight([[0, 0], [1, 0], [0, 1], [1, 1]], HL_R);
            P.setVisible(false);
            P2.setVisible(false);
            move.set({ vec: [0, 0] });
            live.set("\\text{Ursprung von } B = " + col(ui, [s.tx, s.ty]) + ",\\quad x_B = " + col(ui, [c, sn]) + ",\\quad y_B = " + col(ui, [-sn, c]));
          } else if (use === "2") {
            const d = [pWorld[0] - s.tx, pWorld[1] - s.ty];
            const pB = [c * d[0] + sn * d[1], -sn * d[0] + c * d[1]]; // R^T (p - t)
            P.set({ at: pWorld }).setVisible(true);
            P2.setVisible(false);
            move.set({ vec: [0, 0] });
            live.set("{}^B p = " + col(ui, pB) + "\\;\\Rightarrow\\; {}^A p = {}^A_BT\\,{}^B p = " + col(ui, apply(T, pB)) + "\\quad \\text{(derselbe Punkt)}");
          } else {
            const p2 = apply(T, pMove);
            P.set({ at: pMove }).setVisible(true);
            P2.set({ at: p2 }).setVisible(true);
            move.set({ from: pMove, vec: [p2[0] - pMove[0], p2[1] - pMove[1]] });
            live.set("p = " + col(ui, pMove) + "\\;\\Rightarrow\\; p' = T\\,p = " + col(ui, p2) + "\\quad \\text{(beide in } A)");
          }
        }
        const seg = ui.segmented({
          options: [
            { value: "1", label: "1 · Frame beschreiben" },
            { value: "2", label: "2 · Umrechnen" },
            { value: "3", label: "3 · Punkt bewegen" },
          ],
          value: use,
          onChange: (v) => {
            use = v;
            seg.value = v;
            update();
          },
        });
        const mk = (key, label, min, max, unit, color) => ui.slider({ label, min, max, step: 0.01, value: s[key], unit, color, onInput: (v) => ((s[key] = v), update()) });

        ctx.text.append(
          ui.p("Dieselbe Matrix kann man auf drei Arten benutzen (Vorlesung, im Tutorial T4 wiederholt). Schalte durch und beobachte, was sich bewegt."),
          seg,
          info,
          mk("theta", "\\theta", -Math.PI, Math.PI, "rad", C.ee),
          mk("tx", "t_x", -0.3, 0.6, "m", C.muted),
          mk("ty", "t_y", -0.25, 0.5, "m", C.muted),
          ui.quiz({
            question: "Die Hand liegt im Frame $E$ bei $(0, 0)$. Mit ${}^0_ET$ bekommst du ihre Lage im Frame $0$. Welche Verwendung ist das?",
            options: ["1: Frame beschreiben", "2: Zwischen Frames umrechnen", "3: Punkt bewegen"],
            correct: 1,
            hints: ["Fast: ${}^0_ET$ beschreibt Frame $E$. Hier geht es aber um einen Punkt, der in $E$ gegeben ist.", "", "Die Hand bewegt sich dabei nicht. Nur die Beschreibung wechselt von $E$ nach $0$."],
            explain: "Der Punkt bleibt, wo er ist. Er ist in $E$ gegeben und wird in Frame 0 umgerechnet. Für den Puma braucht man alle drei: Die Frames kommen aus den DH-Parametern, gesucht ist die Hand im Basis-Frame.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(ui.card({ title: "Was die Matrix hier bedeutet" }, M, live), ui.callout("bericht", "Teil A nutzt vor allem 1 und 2: Die Matrizen ${}^{i-1}_{\\ \\ i}T$ beschreiben die Frames der Glieder (Task 2), und aus ${}^0_ET$ wird die Lage der Hand im Frame 0 (Task 3)."));
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "roboter",
      title: "Am Roboter: Frames 0, 1, 2, 3, E",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.enableDrag(true);
        robot.fitView([-0.3, 0.35], [1.0, -0.75]);
        const names = ["0", "1", "2", "3", "E"];
        const shown = new Set(["0", "1"]);
        robot.showFrames(Array.from(shown));

        const toggles = names.map((n) =>
          ui.toggle({
            label: "Frame " + n,
            value: shown.has(n),
            onChange: (on) => {
              if (on) shown.add(n);
              else shown.delete(n);
              robot.showFrame(n, on);
            },
          })
        );

        const mats = ["{}^0_1T", "{}^1_2T", "{}^2_3T", "{}^3_ET"].map((name) => ui.matrix({ name, values: kin.identity(4), width: 2.9 }));
        const prod = ui.matrix({ name: "{}^0_ET", values: kin.identity(4), width: 3.2 });
        prod.highlight([[0, 3], [1, 3]], HL_T).highlight([[0, 0], [1, 0]], HL_X);
        const hand = ui.tex("", { display: true });
        function update(q) {
          kin.linkTransforms(q).forEach((T, i) => mats[i].set(T));
          const T = kin.T0E(q);
          prod.set(T);
          const pE = kin.jointPoints(q)[3];
          hand.set("\\text{letzte Spalte} = " + col(ui, [T[0][3], T[1][3]]) + " = \\text{Hand } (x, y) = " + col(ui, pE) + ",\\qquad \\text{erste Spalte} = x_E = " + col(ui, [T[0][0], T[1][0]]));
        }
        const sliders = ui.jointSliders(robot, {
          presets: [
            { label: "Nullstellung", q: [0, 0, 0] },
            { label: "(π/4, −π/4, π/4)", q: [Math.PI / 4, -Math.PI / 4, Math.PI / 4] },
          ],
          onChange: update,
        });

        ctx.text.append(
          ui.p("Jetzt der Roboter. Jedes Glied bekommt einen Frame (Fig. 1): $0$ an der Basis, $1$, $2$, $3$ an den Gelenken, $E$ an der Hand. <b>Achtung:</b> In Fig. 1 zeigt $y_0$ nach unten."),
          ui.predict({
            question: "In Schritt 2 drehte ein positives $\\theta$ gegen den Uhrzeigersinn. Du drehst jetzt $q_1$ positiv. Wie dreht sich Frame 1 im Bild?",
            options: ["gegen den Uhrzeigersinn", "im Uhrzeigersinn"],
            correct: 1,
            answer: "Im Uhrzeigersinn. $x_0$ zeigt nach rechts, $y_0$ nach unten, also zeigt $z_0$ in die Seite hinein. ${}^0_1T$ ist dieselbe Drehmatrix $R_z(q_1)$, aber du schaust von der anderen Seite auf die Drehung.",
            onReveal: () => robot.setJoints([0.8, 0, 0], { animate: true, duration: 1200 }),
          }),
          ui.p("Die Hand im Frame 0 bekommst du, indem du die Matrizen der Glieder in der Reihenfolge der Kette multiplizierst. Das ist die Vorwärtskinematik (forward kinematics, Kapitel 3)."),
          sliders,
          ui.h("div", { class: "ui-row" }, toggles),
          ui.quiz({
            question: "Wie bekommst du ${}^0_ET$?",
            options: ["${}^0_1T\\,{}^1_2T\\,{}^2_3T\\,{}^3_ET$, genau in dieser Reihenfolge", "die Summe der vier Matrizen", "das Produkt in beliebiger Reihenfolge"],
            correct: 0,
            hints: ["", "Transformationen werden multipliziert, nicht addiert.", "Schritt 6: Die Reihenfolge ändert das Ergebnis."],
            explain: "Jede Matrix führt vom Frame eines Glieds zum nächsten. Die letzte Spalte des Produkts ist die Hand, die erste Spalte ist $x_E$ (daraus kommt $\\alpha$, Kapitel 3).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Kette der Transformationen (Fig. 1, live)" },
            ui.tex("{}^0_ET = {}^0_1T\\;{}^1_2T\\;{}^2_3T\\;{}^3_ET", { display: true }),
            ui.h("div", { style: { display: "flex", flexWrap: "wrap", gap: "10px 18px" } }, mats),
            ui.h("div", { style: { marginTop: "10px" } }, prod),
            hand
          ),
          ui.callout("bericht", "Task 2 („Forward kinematics“): ${}^0_ET$ ist das Produkt der vier Matrizen, vereinfacht mit $s_{12} = s_1 c_2 + c_1 s_2$ und $c_{12} = c_1 c_2 - s_1 s_2$. Check aus dem Bericht: bei $q = 0$ liegt die Hand bei $(0.41, -0.49)$; $y$ ist negativ, weil $y_0$ nach unten zeigt."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeT0_E()", mark: ["T0_E[0][0] = s123;", "T0_E[1][0] = -c123;", "T0_E[0][3] =", "T0_E[1][3] ="], maxHeight: 260 }),
          ui.presentation({
            items: [
              {
                q: { de: "Was bedeuten die Indizes in ${}^0_ET$?", en: "What do the indices in ${}^0_ET$ mean?" },
                a: {
                  de: "Oben steht das Bezugs-Frame, unten das beschriebene Frame. ${}^0_ET$ ist die Lage und Orientierung des Endeffektor-Frames $E$, ausgedrückt im Frame 0.",
                  en: "The upper index is the reference frame, the lower index is the frame that is described. ${}^0_ET$ is the position and orientation of the end effector frame $E$, expressed in frame 0.",
                },
              },
              {
                q: { de: "Wozu die zusätzliche Zeile $(0\\ 0\\ 0\\ 1)$ in einer homogenen Transformation?", en: "Why the extra row $(0\\ 0\\ 0\\ 1)$ in a homogeneous transformation?" },
                a: {
                  de: "Oben links steht die Rotation, rechts die Translation. Die feste untere Zeile macht die Matrix quadratisch, so kann man mehrere Transformationen einfach multiplizieren. Punkte bekommen dafür eine 1 als vierten Eintrag.",
                  en: "The rotation is at the top left, the translation in the right column. The constant bottom row makes the matrix square, so several transformations can simply be multiplied. Points get a 1 as their fourth entry.",
                },
              },
              {
                q: { de: "Wie bekommt ihr ${}^0_ET$, und darf man die Reihenfolge ändern?", en: "How do you get ${}^0_ET$, and can you change the order?" },
                a: {
                  de: "${}^0_ET = {}^0_1T\\,{}^1_2T\\,{}^2_3T\\,{}^3_ET$, Schritt für Schritt multipliziert und mit den Additionstheoremen vereinfacht. Die Reihenfolge ist fest, weil Matrixmultiplikation nicht kommutativ ist.",
                  en: "${}^0_ET = {}^0_1T\\,{}^1_2T\\,{}^2_3T\\,{}^3_ET$, multiplied step by step and simplified with the angle sum identities. The order is fixed, because matrix multiplication is not commutative.",
                },
              },
              {
                q: { de: "Wie lest ihr $x$, $y$ und $\\alpha$ aus ${}^0_ET$ ab?", en: "How do you read $x$, $y$ and $\\alpha$ from ${}^0_ET$?" },
                a: {
                  de: "Position aus der letzten Spalte, Winkel aus der ersten Spalte der Rotation. Die erste Spalte ist $x_E$ im Frame 0, also $(s_{123}, -c_{123})$. Vergleich mit $(\\cos\\alpha, \\sin\\alpha)$ gibt $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$.",
                  en: "Position from the last column, angle from the first column of the rotation. The first column is $x_E$ in frame 0, which is $(s_{123}, -c_{123})$. Comparing with $(\\cos\\alpha, \\sin\\alpha)$ gives $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$.",
                },
              },
              {
                q: { de: "Warum ist $y$ in der Nullstellung negativ?", en: "Why is $y$ negative in the zero configuration?" },
                a: {
                  de: "Weil $y_0$ in Fig. 1 nach unten zeigt. Die Hand ist $L_2 + L_3 = 0.49$ m über Gelenk 2, also bei $y = -0.49$.",
                  en: "Because $y_0$ points down in Fig. 1. The end effector is $L_2 + L_3 = 0.49$ m above joint 2, so it is at $y = -0.49$.",
                },
              },
            ],
          })
        );
        update(robot.getJoints());
      },
    },
  ],
};
