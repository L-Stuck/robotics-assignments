// Chapter 5: cubic splines and the via point (task B1).
// Notation: in B1 (sheet and report) the coefficients are a1..a4, in control.cpp a0..a3.
// This chapter uses the notation of the sheet, except in the last step.

const PI = Math.PI;
const T = 2.5; // duration of one segment in B1 [s]

// coefficient table of the report (B1 (a), "Cubic spline parameters"), rows: joint 1 seg 1, joint 1 seg 2, ...
const REPORT_B1 = [
  [0.0, 0.0, -0.25, 0.05],
  [-0.79, -0.31, -0.13, 0.05],
  [0.0, 0.0, 0.75, -0.2],
  [1.57, 0.0, -0.38, 0.1],
  [0.0, 0.0, 0.0, 0.0],
  [0.0, 0.0, 0.0, 0.0],
];

// ---------------------------------------------------------------------------
// local helpers
// ---------------------------------------------------------------------------

// samples of f(t) on [t0, t1]
function sampleFn(f, t0, t1, n = 240) {
  const x = [], y = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    x.push(t);
    y.push(f(t));
  }
  return { x, y };
}

// two segments glued at T: f(c, local t) per segment, x from 0 to 2T (jump at T stays visible)
function sampleTwo(c1, c2, which, n = 160) {
  const x = [], y = [];
  for (let i = 0; i <= n; i++) {
    const t = (T * i) / n;
    x.push(t);
    y.push(which(c1, t));
  }
  for (let i = 0; i <= n; i++) {
    const t = (T * i) / n;
    x.push(T + t);
    y.push(which(c2, t));
  }
  return { x, y };
}

// moves the ghost arm without rebuilding it every frame (RobotView.setGhost rebuilds the meshes)
function poseGhost(robot, q, opts) {
  if (robot.ghost && typeof robot._poseArm === "function") {
    robot._poseArm(robot.ghost, q);
    if (robot._ghost) robot._ghost.q = q.slice();
    robot.requestRender();
  } else robot.setGhost(q, opts);
}

function badge(ui, ok, text) {
  return ui.h(
    "span",
    {
      style: {
        display: "inline-block",
        padding: "1px 8px",
        borderRadius: "999px",
        fontSize: "12.5px",
        fontWeight: "600",
        background: ok ? "var(--ok-soft)" : "var(--no-soft)",
        color: ok ? "var(--ok)" : "var(--no)",
      },
    },
    (ok ? "✓ " : "✗ ") + text
  );
}

const val = (kin, c, t) => kin.evalSpline(c, t);

// ===========================================================================
export default {
  id: "k5",
  title: "Kubische Splines und Via-Punkt",
  kurz: "Glatte Bahnen durch drei Punkte",
  aufgabe: "B1",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "bahnpunkte",
      title: "Bahnpunkte und Trajektorie",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const B = kin.B1;
        const via = kin.viaPointSplines();
        const poses = [B.qa, B.qb, B.qc];
        const names = ["q_a", "q_b", "q_c"];
        poses.forEach((q, i) => robot.addMarker({ at: kin.eePosition("sheet", q), label: names[i], color: C.desired }));
        robot.setJoints(B.qa);

        const qPlot = plot.create({
          height: 190,
          xLabel: "t [s]",
          yLabel: "q [rad]",
          series: [0, 1, 2].map((j) => {
            const s = sampleFn((t) => via.at(t).q[j], 0, 2 * T);
            return { id: "q" + j, label: "q" + (j + 1), color: C.joint[j], x: s.x, y: s.y };
          }),
          points: [0, 1, 2].flatMap((j) => poses.map((q, i) => ({ id: `p${j}${i}`, x: i * T, y: q[j], color: C.joint[j], radius: 4 }))),
          vMarkers: [{ x: T, label: "Via-Punkt" }],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const player = ui.player({
          t0: 0,
          t1: 2 * T,
          onTime: (t) => {
            robot.setJoints(via.at(t).q);
            qPlot.setCursor(t);
          },
        });
        const jump = (i) => {
          player.pause();
          player.seek(i * T, { silent: true });
          qPlot.setCursor(i * T);
          robot.setJoints(poses[i]);
        };

        ctx.text.append(
          ui.p("Ein Regler wie <code>jgoto</code> aus Assignment 1 fährt jedes Gelenk direkt zum Ziel. Wann der Arm wo ist, legt dabei niemand fest."),
          ui.p("<b>Bahnpunkte</b> (path points) sind nur Stellungen: Start, Ziel und Zwischenpunkte. Eine <b>Trajektorie</b> (trajectory) sagt zusätzlich, <i>wann</i> der Arm wo ist: Position, Geschwindigkeit und Beschleunigung über der Zeit, für jedes Gelenk."),
          ui.p("In B1 fährt der Arm in 5 s von $q_a$ nach $q_c$ und nach der Hälfte der Zeit durch den <b>Via-Punkt</b> (via point) $q_b$. Spring erst zwischen den Bahnpunkten hin und her, dann spiel die Trajektorie ab."),
          ui.buttons(...names.map((nm, i) => ui.h("button", { type: "button", class: "ui-btn ui-btn-secondary", html: ui.rich(`Bahnpunkt $${nm}$`), onclick: () => jump(i) }))),
          player,
          ui.quiz({
            question: "Was enthält eine Trajektorie, eine Liste von Bahnpunkten aber nicht?",
            options: ["den zeitlichen Verlauf von Position, Geschwindigkeit und Beschleunigung", "den Zielpunkt", "die Gliedlängen des Arms"],
            correct: 0,
            hints: ["", "Das Ziel ist selbst ein Bahnpunkt.", "Die Gliedlängen gehören zum Arm, nicht zur Bahn."],
            explain: "Die Bahnpunkte sagen nur <i>wo</i>, die Trajektorie auch <i>wann</i> und <i>wie schnell</i> (Tutorial T5).",
            onSolved: ctx.done,
          })
        );

        ctx.board.append(
          ui.card(
            { title: "Bahnpunkte aus dem Aufgabenblatt (B1)" },
            ui.valueTable({
              head: ["", "$q_1$", "$q_2$", "$q_3$", "Zeit"],
              rows: poses.map((q, i) => [`$${names[i]}$`, q[0], q[1], q[2], ["0 s", "2.5 s", "5 s"][i]]),
            })
          ),
          qPlot.el,
          ui.callout("bericht", "Teil B, Task 1 (a): zwei Splines pro Gelenk, $q_a \\to q_b$ (0 bis 2.5 s) und $q_b \\to q_c$ (2.5 bis 5 s). B1 ist eine Rechnung im Bericht, Code gibt es dazu nicht.")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "linear",
      title: "Warum nicht einfach linear?",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const B = kin.B1;
        const qs = B.qa, qe = B.qb; // first segment of B1, all joints
        const cub = qs.map((_, j) => kin.splineRestToRest(qs[j], qe[j], T));
        const clamp = (t) => Math.min(Math.max(t, 0), T);
        const lin = (j, t) => qs[j] + ((qe[j] - qs[j]) * clamp(t)) / T;
        const J = 1; // joint 2 is plotted (largest motion)
        const v = (qe[J] - qs[J]) / T;
        const tA = -0.5, tB = T + 0.5;

        robot.setJoints(qs);
        robot.setGhost(qs, { opacity: 0.35 });

        const mk = (yLabel, cubic, linear, extra = {}) =>
          plot.create(
            Object.assign(
              {
                height: 120,
                xLabel: "t [s]",
                yLabel,
                xRange: [tA, tB],
                series: [
                  { id: "lin", label: "linear", color: C.muted, x: linear.x, y: linear.y },
                  { id: "cub", label: "kubischer Spline", color: C.joint[J], x: cubic.x, y: cubic.y },
                ],
                cursor: true,
                onCursor: (t) => player.seek(t),
              },
              extra
            )
          );
        const cubAt = (t, k) => (t < 0 ? (k === "q" ? qs[J] : 0) : t > T ? (k === "q" ? qe[J] : 0) : val(kin, cub[J], t)[k]);
        const pq = mk("q₂ [rad]", sampleFn((t) => cubAt(t, "q"), tA, tB), { x: [tA, 0, T, tB], y: [qs[J], qs[J], qe[J], qe[J]] });
        const pdq = mk("q̇₂ [rad/s]", sampleFn((t) => cubAt(t, "dq"), tA, tB), { x: [tA, 0, 0, T, T, tB], y: [0, 0, v, v, 0, 0] });
        const ddqCub = { x: [tA, 0], y: [0, 0] };
        const s = sampleFn((t) => val(kin, cub[J], t).ddq, 0, T, 200);
        ddqCub.x.push(...s.x, T, tB);
        ddqCub.y.push(...s.y, 0, 0);
        const pddq = mk("q̈₂ [rad/s²]", ddqCub, { x: [tA, tB], y: [0, 0] }, {
          vMarkers: [
            { x: 0, label: "linear: ∞", color: C.warn },
            { x: T, label: "linear: ∞", color: C.warn },
          ],
        });
        const plots = [pq, pdq, pddq];
        const now = ui.tex("", { display: true });

        const player = ui.player({
          t0: tA,
          t1: tB,
          speeds: [0.25, 0.5, 1],
          speed: 0.5,
          onTime: (t) => {
            robot.setJoints(qs.map((_, j) => (t < 0 ? qs[j] : t > T ? qe[j] : val(kin, cub[j], t).q)));
            poseGhost(robot, qs.map((_, j) => lin(j, t)), { opacity: 0.35 });
            plots.forEach((p) => p.setCursor(t));
            const dl = t >= 0 && t <= T ? v : 0;
            now.set(`t = ${ui.num(t)}\\,\\text{s}: \\quad \\dot q_{2,\\text{linear}} = ${ui.num(dl)}, \\quad \\dot q_{2,\\text{Spline}} = ${ui.num(cubAt(t, "dq"))}\\ \\text{rad/s}`);
          },
        });

        const guess = ui.predict({
          question: "Bei linearer Interpolation (linear interpolation) wächst $q$ gleichmäßig von $q_s$ nach $q_e$. Wie sieht die Geschwindigkeit bei $t = 0$ aus?",
          options: ["Sie springt sofort auf einen festen Wert.", "Sie steigt langsam von 0 an.", "Sie bleibt 0."],
          correct: 0,
          answer: [
            ui.p(`Sie springt von 0 auf $\\frac{q_e - q_s}{T} = \\frac{${ui.num(qe[J])}}{2.5} = ${ui.num(v)}$ rad/s, am Ende springt sie zurück auf 0. Ein Sprung in null Zeit hieße <b>unendliche Beschleunigung</b> (Tutorial T6). Das kann kein Roboter.`),
            ui.p("Spiel es ab: der <b>graue</b> Geist-Arm fährt linear, der farbige Arm mit einem kubischen Spline (cubic spline)."),
          ],
          onReveal: () => player.play(),
        });

        ctx.text.append(
          ui.p("Die einfachste Trajektorie: jedes Gelenk fährt mit konstanter Geschwindigkeit vom Start $q_s$ zum Ende $q_e$. Zwei Parameter, zwei Bedingungen, fertig. Hier das erste Segment von B1 ($q_a \\to q_b$ in 2.5 s), geplottet ist Gelenk 2."),
          guess,
          player,
          ui.quiz({
            question: "Warum ist lineare Interpolation für einen echten Roboter schlecht?",
            options: [
              "Die Geschwindigkeit springt am Start und am Ziel, das wäre unendliche Beschleunigung.",
              "Die Bahn geht nicht durch das Ziel.",
              "Sie braucht zu viel Rechenzeit.",
            ],
            correct: 0,
            hints: ["", "Doch: $q(T) = q_e$ stimmt genau.", "Die Rechnung ist sogar die einfachste von allen."],
            explain: "Darum nimmt man kubische Splines: Dort kann man die Geschwindigkeit an beiden Enden vorgeben (z. B. 0).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          pdq.el,
          pddq.el,
          now,
          ui.callout("beobachtung", "Auch beim Spline springt $\\ddot q$ am Start und am Ende, aber nur auf einen endlichen Wert. Laut Tutorial hat man mit vier Parametern keine Kontrolle mehr über die Beschleunigung. Dafür bräuchte man Polynome höheren Grades."),
          ui.callout("bericht", "Präsentationsfrage „Warum kubisch und nicht linear?“ im Spickzettel zu B1. Im Code gibt es keine lineare Interpolation.")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "vier-bedingungen",
      title: "Vier Bedingungen, vier Parameter",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        const st = { qs: 0, qe: PI / 2, dqs: 0, dqe: 0, T: 2.5 };
        let c = [0, 0, 0, 0];

        const mk = (id, yLabel, color) =>
          plot.create({
            height: 115,
            xLabel: "t [s]",
            yLabel,
            series: [{ id, label: yLabel.split(" ")[0], color, x: [], y: [] }],
            cursor: true,
            onCursor: (t) => player.seek(t),
          });
        const pq = mk("q", "q [rad]", C.joint[1]);
        const pdq = mk("dq", "q̇ [rad/s]", C.joint[1]);
        const pddq = mk("ddq", "q̈ [rad/s²]", C.joint[1]);
        const coefTex = ui.tex("", { display: true });
        const polyTex = ui.tex("", { display: true });
        const check = ui.valueTable({
          head: ["Bedingung", "gefordert", "Spline liefert", ""],
          rows: [
            ["$q(0)$", 0, 0, ""],
            ["$q(T)$", 0, 0, ""],
            ["$\\dot q(0)$", 0, 0, ""],
            ["$\\dot q(T)$", 0, 0, ""],
          ],
        });

        let player = null;
        function update() {
          c = kin.splineCoeffs(st.qs, st.qe, st.T, st.dqs, st.dqe);
          const a = sampleFn((t) => val(kin, c, t).q, 0, st.T);
          const b = sampleFn((t) => val(kin, c, t).dq, 0, st.T);
          const d = sampleFn((t) => val(kin, c, t).ddq, 0, st.T);
          pq.setData("q", a.x, a.y);
          pdq.setData("dq", b.x, b.y);
          pddq.setData("ddq", d.x, d.y);
          coefTex.set(
            `\\begin{aligned} a_1 &= q_s = ${n(c[0])} \\\\ a_2 &= \\dot q_s = ${n(c[1])} \\\\ a_3 &= \\tfrac{3}{T^2}(q_e - q_s) - \\tfrac{2}{T}\\dot q_s - \\tfrac{1}{T}\\dot q_e = ${n(c[2])} \\\\ a_4 &= -\\tfrac{2}{T^3}(q_e - q_s) + \\tfrac{1}{T^2}(\\dot q_s + \\dot q_e) = ${n(c[3])} \\end{aligned}`
          );
          polyTex.set(`q(t) = ${n(c[0])} ${sgn(c[1])}\\,t ${sgn(c[2])}\\,t^2 ${sgn(c[3])}\\,t^3`);
          const e0 = val(kin, c, 0), e1 = val(kin, c, st.T);
          const rows = [
            [st.qs, e0.q],
            [st.qe, e1.q],
            [st.dqs, e0.dq],
            [st.dqe, e1.dq],
          ];
          rows.forEach(([want, got], i) => {
            check.setCell(i, 1, want).setCell(i, 2, got).setCell(i, 3, badge(ui, Math.abs(want - got) < 1e-9, "erfüllt"));
          });
          if (player) {
            const t = Math.min(player.time, st.T);
            player.seek(t, { silent: true });
            draw(t);
          }
        }
        const sgn = (v) => (v < 0 ? "- " + n(-v) : "+ " + n(v));
        function draw(t) {
          const tt = Math.min(t, st.T);
          robot.setJoints([0, val(kin, c, tt).q, 0]);
          [pq, pdq, pddq].forEach((p) => p.setCursor(tt));
        }

        const sl = (label, key, min, max, unit) =>
          ui.slider({
            label,
            min,
            max,
            step: 0.01,
            value: st[key],
            unit,
            color: C.joint[1],
            onInput: (v) => {
              st[key] = v;
              update();
            },
          });
        const sliders = [
          sl("q_s", "qs", -PI, PI, "rad"),
          sl("q_e", "qe", -PI, PI, "rad"),
          sl("\\dot q_s", "dqs", -1.5, 1.5, "rad/s"),
          sl("\\dot q_e", "dqe", -1.5, 1.5, "rad/s"),
          sl("T", "T", 1, 5, "s"),
        ];
        player = ui.player({ t0: 0, t1: 5, loop: true, onTime: (t) => {
          if (t > st.T) {
            player.seek(0, { silent: true });
            t = 0;
          }
          draw(t);
        } });
        update();

        const guess = ui.predict({
          question: "Ein Polynom dritten Grades $q(t) = a_1 + a_2 t + a_3 t^2 + a_4 t^3$ hat vier Parameter. Wie viele Bedingungen kannst du damit erfüllen?",
          options: ["zwei", "vier", "sechs"],
          correct: 1,
          answer: "Vier: Startwinkel $q_s$, Endwinkel $q_e$, Startgeschwindigkeit $\\dot q_s$ und Endgeschwindigkeit $\\dot q_e$. Die Lösung (Tutorial, Bericht B1) steht rechts mit den aktuellen Zahlen.",
        });

        ctx.text.append(
          ui.p("Ein kubischer Spline ist ein Polynom dritten Grades in der Zeit. Er hat vier Parameter, und damit kannst du nicht nur Start- und Endwinkel festlegen, sondern auch die Geschwindigkeit an beiden Enden."),
          guess,
          ui.p("Stell die vier Randwerte (boundary conditions) und die Dauer $T$ ein. Gelenk 2 des Arms fährt den Spline ab. Rechts siehst du $q$, $\\dot q$, $\\ddot q$ und die vier Parameter."),
          ...sliders,
          player,
          ui.quiz({
            question: "Welcher Parameter ist direkt die Startgeschwindigkeit $\\dot q_s$?",
            options: ["$a_1$", "$a_2$", "$a_3$", "$a_4$"],
            correct: 1,
            hints: ["$a_1$ ist der Startwinkel: $q(0) = a_1$.", "", "Leite $q(t)$ ab und setz $t = 0$ ein.", "Leite $q(t)$ ab und setz $t = 0$ ein."],
            explain: "$\\dot q(t) = a_2 + 2a_3 t + 3a_4 t^2$, also $\\dot q(0) = a_2$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          pdq.el,
          pddq.el,
          ui.card({ title: "Die vier Parameter (Schreibweise des Blatts)" }, coefTex, polyTex, check),
          ui.callout("bericht", "Teil B, Task 1 (a): „These are four conditions for the four parameters. The solution from the tutorial is …“ – genau die Formeln oben.")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "ruhe",
      title: "Sonderfall: Start und Ende in Ruhe",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        const st = { dq: PI / 2, T: 2.5 };
        let c = [0, 0, 0, 0];
        const mk = (id, yLabel) =>
          plot.create({
            height: 120,
            xLabel: "t [s]",
            yLabel,
            series: [{ id, label: yLabel.split(" ")[0], color: C.joint[1], x: [], y: [] }],
            cursor: true,
            onCursor: (t) => player.seek(t),
          });
        const pq = mk("q", "q [rad]");
        const pdq = mk("dq", "q̇ [rad/s]");
        const pddq = mk("ddq", "q̈ [rad/s²]");
        const coefTex = ui.tex("", { display: true });
        const maxTex = ui.tex("", { display: true });
        let player = null;
        let revealed = false;

        function update() {
          c = kin.splineRestToRest(0, st.dq, st.T);
          const a = sampleFn((t) => val(kin, c, t).q, 0, st.T);
          const b = sampleFn((t) => val(kin, c, t).dq, 0, st.T);
          const d = sampleFn((t) => val(kin, c, t).ddq, 0, st.T);
          pq.setData("q", a.x, a.y);
          pdq.setData("dq", b.x, b.y);
          pddq.setData("ddq", d.x, d.y);
          const vmax = (3 * st.dq) / (2 * st.T), amax = (6 * st.dq) / (st.T * st.T);
          if (revealed) {
            pq.setVMarkers([{ x: st.T / 2, label: "T/2" }]);
            pdq.setVMarkers([{ x: st.T / 2, label: "Maximum bei T/2" }]);
            pdq.setPoint("max", st.T / 2, vmax, { color: C.warn, radius: 5 });
            pddq.setPoint("max0", 0, amax, { color: C.warn, radius: 5 });
            pddq.setPoint("max1", st.T, -amax, { color: C.warn, radius: 5 });
          }
          coefTex.set(
            `\\begin{aligned} a_1 &= q_s = ${n(c[0])}, \\qquad a_2 = \\dot q_s = ${n(c[1])} \\\\ a_3 &= \\tfrac{3}{T^2}(q_e - q_s) = ${n(c[2])} \\\\ a_4 &= -\\tfrac{2}{T^3}(q_e - q_s) = ${n(c[3])} \\end{aligned}`
          );
          maxTex.set(
            `\\begin{aligned} \\dot q\\left(\\tfrac{T}{2}\\right) &= \\tfrac{3\\,(q_e - q_s)}{2T} = ${n(vmax)}\\ \\text{rad/s} \\\\ \\ddot q(0) &= 2a_3 = \\tfrac{6\\,(q_e - q_s)}{T^2} = ${n(amax)}\\ \\text{rad/s}^2 \\end{aligned}`
          );
          maxTex.style.display = revealed ? "" : "none";
          if (player) draw(Math.min(player.time, st.T));
        }
        function draw(t) {
          const tt = Math.min(t, st.T);
          robot.setJoints([0, val(kin, c, tt).q, 0]);
          [pq, pdq, pddq].forEach((p) => p.setCursor(tt));
        }
        player = ui.player({ t0: 0, t1: 5, loop: true, onTime: (t) => {
          if (t > st.T) {
            player.seek(0, { silent: true });
            t = 0;
          }
          draw(t);
        } });

        const guess = ui.predict({
          question: "Start und Ende in Ruhe: $\\dot q_s = \\dot q_e = 0$. Welche Form hat dann die Geschwindigkeit $\\dot q(t)$?",
          options: ["eine Parabel mit dem Maximum in der Mitte", "eine Gerade", "konstant"],
          correct: 0,
          answer: [
            ui.p("Mit $a_2 = 0$ ist $\\dot q(t) = 2a_3 t + 3a_4 t^2$, also eine <b>Parabel</b>: 0 am Start, Maximum bei $T/2$, 0 am Ende. Die Position ist eine <b>S-Kurve</b> (sanfter Start, sanftes Ende), die Beschleunigung $\\ddot q = 2a_3 + 6a_4 t$ eine <b>Gerade</b>: maximal am Anfang, 0 in der Mitte, maximal negativ am Ende (Tutorial T6)."),
          ],
          onReveal: () => {
            revealed = true;
            update();
          },
        });

        ctx.text.append(
          ui.p("Meistens soll der Arm am Start und am Ende stillstehen. Dann sind zwei der vier Bedingungen $\\dot q_s = 0$ und $\\dot q_e = 0$, und die Formeln werden kurz."),
          guess,
          ui.slider({ label: "q_e - q_s", min: -2.5, max: 2.5, step: 0.01, value: st.dq, unit: "rad", color: C.joint[1], onInput: (v) => ((st.dq = v), update()) }),
          ui.slider({ label: "T", min: 1, max: 5, step: 0.01, value: st.T, unit: "s", color: C.joint[1], onInput: (v) => ((st.T = v), update()) }),
          player,
          ui.quiz({
            question: "Wo ist beim Spline mit Start und Ende in Ruhe $|\\ddot q|$ am größten?",
            options: ["am Anfang und am Ende", "in der Mitte bei $T/2$", "überall gleich"],
            correct: 0,
            hints: ["", "In der Mitte ist $\\ddot q = 0$, dort ist die Geschwindigkeit maximal.", "$\\ddot q$ ist eine Gerade, keine Konstante."],
            explain: "$\\ddot q$ ist eine Gerade von $+\\frac{6\\,(q_e - q_s)}{T^2}$ nach $-\\frac{6\\,(q_e - q_s)}{T^2}$. Genau das braucht ihr in B2 für $t_f$ (Kapitel 6).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          pdq.el,
          pddq.el,
          ui.card({ title: "Parameter und Extremwerte" }, coefTex, maxTex),
          ui.callout("code", "Genau diesen Spline rechnet <code>computeSpline()</code> in <code>control.cpp</code> für <code>njtrack</code> und <code>proj1</code>, dort heißen die Parameter $a_0 \\ldots a_3$ (Kapitel 6)."),
          ui.callout("bericht", "Teil B, Task 2 (a): „The velocity is a parabola. It is largest in the middle, at $t = t_f/2$. The acceleration is a straight line. It is largest at the start and at the end.“")
        );
        update();
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "via-punkt",
      title: "Zwei Splines am Via-Punkt",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        const B = kin.B1;
        const qa = B.qa[0], qb = B.qb[0], qc = B.qc[0]; // joint 1
        let dqb = 0;
        let c1, c2;
        const mk = (id, yLabel, extra = {}) =>
          plot.create(
            Object.assign(
              {
                height: 115,
                xLabel: "t [s]",
                yLabel,
                xRange: [0, 2 * T],
                series: [{ id, label: yLabel.split(" ")[0], color: C.joint[0], x: [], y: [] }],
                vMarkers: [{ x: T, label: "Via-Punkt" }],
                cursor: true,
                onCursor: (t) => player.seek(t),
              },
              extra
            )
          );
        const pq = mk("q", "q₁ [rad]", {
          points: [
            { id: "a", x: 0, y: qa, color: C.desired, label: "q_a" },
            { id: "b", x: T, y: qb, color: C.desired, label: "q_b" },
            { id: "c", x: 2 * T, y: qc, color: C.desired, label: "q_c" },
          ],
        });
        const pdq = mk("dq", "q̇₁ [rad/s]");
        const pddq = mk("ddq", "q̈₁ [rad/s²]");
        const coef = ui.valueTable({
          head: ["Spline", "$a_1$", "$a_2$", "$a_3$", "$a_4$"],
          rows: [
            ["1: $q_a \\to q_b$", 0, 0, 0, 0],
            ["2: $q_b \\to q_c$", 0, 0, 0, 0],
          ],
        });
        const joinTex = ui.tex("", { display: true });
        const at = (t) => (t < T ? val(kin, c1, Math.max(0, t)) : val(kin, c2, Math.min(T, t - T)));

        function update() {
          c1 = kin.splineCoeffs(qa, qb, T, 0, dqb);
          c2 = kin.splineCoeffs(qb, qc, T, dqb, 0);
          const a = sampleTwo(c1, c2, (c, t) => val(kin, c, t).q);
          const b = sampleTwo(c1, c2, (c, t) => val(kin, c, t).dq);
          const d = sampleTwo(c1, c2, (c, t) => val(kin, c, t).ddq);
          pq.setData("q", a.x, a.y);
          pdq.setData("dq", b.x, b.y);
          pddq.setData("ddq", d.x, d.y);
          coef.setRows([
            ["1: $q_a \\to q_b$", ...c1],
            ["2: $q_b \\to q_c$", ...c2],
          ]);
          const l = val(kin, c1, T), r = val(kin, c2, 0);
          joinTex.set(
            `\\begin{aligned} &\\text{Ende Spline 1} && \\text{Anfang Spline 2} \\\\ q:\\ & ${n(l.q)} && ${n(r.q)} \\\\ \\dot q:\\ & ${n(l.dq)} && ${n(r.dq)} \\\\ \\ddot q:\\ & ${n(l.ddq)} && ${n(r.ddq)} \\end{aligned}`
          );
          if (player) draw(player.time);
        }
        function draw(t) {
          robot.setJoints([at(t).q, 0, 0]);
          [pq, pdq, pddq].forEach((p) => p.setCursor(t));
        }
        const player = ui.player({ t0: 0, t1: 2 * T, onTime: draw });

        const guess = ui.predict({
          question: "Spline 1 endet am Via-Punkt mit $\\dot q_b$, Spline 2 beginnt dort mit demselben $\\dot q_b$. Kann $\\dot q$ am Via-Punkt dann springen?",
          options: ["Nein, beide haben dort dieselbe Geschwindigkeit.", "Ja, je nach Wert von $\\dot q_b$."],
          correct: 0,
          answer: "Nein. Egal welchen Wert du einstellst: $\\dot q$ ist am Via-Punkt stetig, weil beide Splines dieselbe Randbedingung bekommen. Nur die <b>Form</b> der Kurve ändert sich. Schau dir auch $\\ddot q$ an.",
        });

        ctx.text.append(
          ui.p("Für einen Via-Punkt hängst du <b>zwei</b> Splines aneinander: Spline 1 von $q_a$ nach $q_b$, Spline 2 von $q_b$ nach $q_c$. Jeder braucht seine vier Bedingungen. Der zweite zählt die Zeit ab $t_{start} = 2.5$ s."),
          ui.p("Am Via-Punkt kennst du den Winkel $q_b$, aber das Blatt sagt: die Geschwindigkeit dort ist <i>nicht festgelegt</i>. Hier Gelenk 1 von B1. Probier verschiedene $\\dot q_b$ aus."),
          guess,
          ui.slider({ label: "\\dot q_b", min: -1.0, max: 0.6, step: 0.01, value: dqb, unit: "rad/s", color: C.joint[0], onInput: (v) => ((dqb = v), update()) }),
          player,
          ui.quiz({
            question: "Was haben die beiden Splines am Via-Punkt gemeinsam?",
            options: ["den Winkel $q_b$", "die Geschwindigkeit $\\dot q_b$", "die Beschleunigung $\\ddot q$"],
            correct: [0, 1],
            hints: ["", "", "Schau in die Tabelle: $\\ddot q$ ist links und rechts verschieden."],
            explain: "Winkel und Geschwindigkeit sind Randbedingungen beider Splines. Die Beschleunigung ist nicht vorgegeben und springt im Allgemeinen. Offen bleibt: welches $\\dot q_b$ nimmt man? Das klärt der nächste Schritt.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          pdq.el,
          pddq.el,
          ui.card({ title: "Parameter beider Splines (Gelenk 1)" }, coef, joinTex),
          ui.callout("beobachtung", "Bei großen positiven $\\dot q_b$ läuft Gelenk 1 kurz in die falsche Richtung und schießt über $q_b$ hinaus. Ein unpassendes $\\dot q_b$ macht die Bahn also unnötig lang."),
          ui.callout("bericht", "Teil B, Task 1 (a): „We need two cubic splines for every joint … $t_{start}$ is 0 for the first spline and 2.5 s for the second one.“")
        );
        update();
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "heuristik",
      title: "Die Heuristik für die Via-Geschwindigkeit",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        const B = kin.B1;
        const qb = B.qb.slice();
        let via = kin.viaPointSplines(B.qa, qb, B.qc, T);

        robot.addMarker({ at: kin.eePosition("sheet", B.qa), label: "q_a", color: C.desired });
        robot.addMarker({ at: kin.eePosition("sheet", B.qc), label: "q_c", color: C.desired });
        const mb = robot.addMarker({ at: kin.eePosition("sheet", qb), label: "q_b", color: C.desired });
        robot.setGhost(qb, { opacity: 0.25 });

        const mk = (yLabel, key) =>
          plot.create({
            height: 140,
            xLabel: "t [s]",
            yLabel,
            xRange: [0, 2 * T],
            series: [0, 1, 2].map((j) => ({ id: "s" + j, label: key + (j + 1), color: C.joint[j], x: [], y: [] })),
            vMarkers: [{ x: T, label: "Via-Punkt" }],
            cursor: true,
            onCursor: (t) => player.seek(t),
          });
        const pq = mk("q [rad]", "q");
        const pdq = mk("q̇ [rad/s]", "q̇");
        const table = ui.valueTable({
          head: ["Gelenk", "$v_1$", "$v_2$", "Richtung", "Regel", "$\\dot q_b$"],
          rows: [0, 1, 2].map((j) => [`Gelenk ${j + 1}`, 0, 0, "", "", 0]),
          rowColors: C.joint,
        });
        const vTex = ui.tex("", { display: true });

        function update() {
          via = kin.viaPointSplines(B.qa, qb, B.qc, T);
          for (let j = 0; j < 3; j++) {
            const a = sampleTwo(via.joints[j][0], via.joints[j][1], (c, t) => val(kin, c, t).q);
            const b = sampleTwo(via.joints[j][0], via.joints[j][1], (c, t) => val(kin, c, t).dq);
            pq.setData("s" + j, a.x, a.y);
            pdq.setData("s" + j, b.x, b.y);
            pq.setPoint("b" + j, T, qb[j], { color: C.joint[j], radius: 4 });
            pdq.setPoint("b" + j, T, via.dqb[j], { color: C.joint[j], radius: 4 });
            const v1 = via.v1[j], v2 = via.v2[j];
            const still = Math.abs(v1) < 1e-12 || Math.abs(v2) < 1e-12;
            const change = v1 * v2 < 0;
            table.setCell(j, 1, v1).setCell(j, 2, v2);
            table.setCell(j, 3, still ? "ein Segment steht" : change ? "wechselt" : "gleich");
            table.setCell(j, 4, still || change ? "$\\dot q_b = 0$" : "Mittelwert");
            table.setCell(j, 5, via.dqb[j]);
          }
          vTex.set(
            `v_1 = \\frac{q_b - q_a}{T} = \\begin{pmatrix} ${n(via.v1[0])} \\\\ ${n(via.v1[1])} \\\\ ${n(via.v1[2])} \\end{pmatrix}, \\quad v_2 = \\frac{q_c - q_b}{T} = \\begin{pmatrix} ${n(via.v2[0])} \\\\ ${n(via.v2[1])} \\\\ ${n(via.v2[2])} \\end{pmatrix}, \\quad \\dot q_b = \\begin{pmatrix} ${n(via.dqb[0])} \\\\ ${n(via.dqb[1])} \\\\ ${n(via.dqb[2])} \\end{pmatrix}`
          );
          mb.set({ at: kin.eePosition("sheet", qb) });
          poseGhost(robot, qb, { opacity: 0.25 });
          if (player) draw(player.time);
        }
        function draw(t) {
          robot.setJoints(via.at(t).q);
          pq.setCursor(t);
          pdq.setCursor(t);
        }
        const player = ui.player({ t0: 0, t1: 2 * T, onTime: draw });
        const sliders = [0, 1, 2].map((j) =>
          ui.slider({
            label: `q_{b,${j + 1}}`,
            min: -2.5,
            max: 2.5,
            step: 0.01,
            value: qb[j],
            unit: "rad",
            color: C.joint[j],
            onInput: (v) => {
              qb[j] = v;
              update();
            },
          })
        );

        const guess = ui.predict({
          question: "Gelenk 2 fährt erst von 0 auf $\\frac{\\pi}{2}$ und dann zurück auf $\\frac{\\pi}{4}$. Welche Geschwindigkeit setzt die Heuristik am Via-Punkt?",
          options: ["0", `den Mittelwert ${ui.fmt(0.5 * (via.v1[1] + via.v2[1]))} rad/s`, `${ui.fmt(via.v1[1])} rad/s`],
          correct: 0,
          answer: "0, weil Gelenk 2 die Richtung wechselt (erst hoch, dann runter). Es bleibt am Via-Punkt kurz stehen. Gelenk 1 fährt in beiden Segmenten in dieselbe Richtung und bekommt den Mittelwert $-0.31$ rad/s.",
        });

        ctx.text.append(
          ui.p("Das Blatt gibt eine einfache <b>Heuristik</b> (heuristic) vor, die auch im Craig steht. Für jedes Gelenk einzeln: Berechne die Durchschnittsgeschwindigkeiten $v_1$ und $v_2$ der beiden Segmente."),
          ui.p("<b>Wechselt die Richtung</b> (Vorzeichen von $v_1$ und $v_2$ verschieden), ist $\\dot q_b = 0$. <b>Sonst</b> ist $\\dot q_b = \\frac{1}{2}(v_1 + v_2)$."),
          guess,
          ui.p("Verschieb jetzt den Via-Punkt $q_b$ und schau, wann die Regel pro Gelenk umspringt."),
          ...sliders,
          ui.buttons(ui.button("Via-Punkt aus B1", () => {
            B.qb.forEach((v, j) => {
              qb[j] = v;
              sliders[j].set(v);
            });
            update();
          }, { variant: "small" })),
          player,
          ui.quiz({
            question: "Du schiebst $q_{b,1}$ auf $-1.80$ rad, also über $q_{c,1} = -1.57$ hinaus. Was setzt die Heuristik jetzt für Gelenk 1?",
            options: ["$\\dot q_{b,1} = 0$", "den Mittelwert von $v_1$ und $v_2$", "$v_1$"],
            correct: 0,
            hints: ["", "Schau auf die Vorzeichen: Gelenk 1 fährt erst nach $-1.80$ und dann zurück nach $-1.57$.", "$v_1$ allein kommt in der Heuristik nicht vor."],
            explain: "Dann wechselt die Richtung ($v_1 < 0$, $v_2 > 0$), also $\\dot q_{b,1} = 0$. Probier es mit dem Regler aus.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Heuristik pro Gelenk (live)" }, table, vTex),
          pq.el,
          pdq.el,
          ui.callout("merke", "Gelenk 3 bewegt sich in B1 gar nicht ($v_1 = v_2 = 0$). Dann ist $\\dot q_b = 0$, wie im Bericht: „it does not move, so $\\dot q_{b,3} = 0$“."),
          ui.callout("bericht", "Teil B, Task 1 (a), Absatz „Velocities“: $v_1$, $v_2$ und die Entscheidung für jedes Gelenk.")
        );
        update();
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "b1",
      title: "Die Aufgabe B1 komplett",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        const B = kin.B1;
        const via = kin.viaPointSplines();
        const poses = [B.qa, B.qb, B.qc];
        ["q_a", "q_b", "q_c"].forEach((l, i) => robot.addMarker({ at: kin.eePosition("sheet", poses[i]), label: l, color: C.desired }));
        robot.setJoints(B.qa);
        robot.setTrace(true, { color: C.actual });

        // coefficient table, compared with the report
        const rows = [];
        const segName = ["$q_a \\to q_b$", "$q_b \\to q_c$"];
        let allOk = true;
        for (let j = 0; j < 3; j++) {
          for (let s = 0; s < 2; s++) {
            const c = via.joints[j][s];
            const rep = REPORT_B1[2 * j + s];
            const ok = c.every((v, k) => n(v) === n(rep[k]));
            allOk = allOk && ok;
            rows.push([`${j + 1}`, segName[s], s === 0 ? "0" : "2.5", ...c, badge(ui, ok, "Bericht")]);
          }
        }
        const table = ui.valueTable({
          head: ["Gelenk", "Segment", "$t_{start}$", "$a_1$", "$a_2$", "$a_3$", "$a_4$", ""],
          rows,
        });

        // worked example: joint 1, first spline
        const T2 = T * T, T3 = T2 * T;
        const dq = B.qb[0] - B.qa[0];
        const e = via.dqb[0];
        const a3a = (3 / T2) * dq, a3b = -(1 / T) * e;
        const a4a = (-2 / T3) * dq, a4b = (1 / T2) * e;
        const example = ui.tex(
          `\\begin{aligned} a_3 &= \\frac{3}{2.5^2}\\left(-\\frac{\\pi}{4}\\right) - \\frac{${n(e)}}{2.5} = ${n(a3a)} + ${n(a3b)} = ${n(a3a + a3b)} \\\\ a_4 &= -\\frac{2}{2.5^3}\\left(-\\frac{\\pi}{4}\\right) + \\frac{${n(e)}}{2.5^2} = ${n(a4a)} ${a4b < 0 ? "-" : "+"} ${n(Math.abs(a4b))} = ${n(a4a + a4b)} \\end{aligned}`,
          { display: true }
        );

        const mk = (yLabel, key, pts) =>
          plot.create({
            height: 150,
            xLabel: "t [s]",
            yLabel,
            xRange: [0, 2 * T],
            series: [0, 1, 2].map((j) => {
              const s = sampleTwo(via.joints[j][0], via.joints[j][1], (c, t) => val(kin, c, t)[key]);
              return { id: "s" + j, label: (key === "q" ? "q" : "q̇") + (j + 1), color: C.joint[j], x: s.x, y: s.y };
            }),
            points: pts,
            vMarkers: [{ x: T, label: "q_b" }],
            cursor: true,
            onCursor: (t) => player.seek(t),
          });
        const pq = mk("q [rad]", "q", [0, 1, 2].flatMap((j) => poses.map((q, i) => ({ id: `p${j}${i}`, x: i * T, y: q[j], color: C.joint[j], radius: 4 }))));
        const pdq = mk("q̇ [rad/s]", "dq", []);
        const player = ui.player({
          t0: 0,
          t1: 2 * T,
          onTime: (t) => {
            robot.setJoints(via.at(t).q);
            pq.setCursor(t);
            pdq.setCursor(t);
          },
        });

        ctx.text.append(
          ui.p("Jetzt alles zusammen, so wie im Bericht. Annahme: Der Arm steht am Start und am Ende still, $\\dot q_a = \\dot q_c = 0$. Die Heuristik liefert $\\dot q_b = (" + via.dqb.map((v) => n(v)).join(",\\ ") + ")$ rad/s."),
          ui.p("Mit den Formeln aus Schritt 3 bekommst du für jedes Gelenk zwei Sätze $a_1 \\ldots a_4$. Rechts stehen sie mit zwei Nachkommastellen, live gerechnet und mit der Tabelle im Bericht verglichen. Darunter das Rechenbeispiel aus dem Bericht."),
          ui.p("Spiel die Fahrt ab. Achte auf Gelenk 2 (orange) am Via-Punkt."),
          player,
          ui.quiz({
            question: "Mit welcher Geschwindigkeit fährt Gelenk 1 durch den Via-Punkt?",
            options: ["$-0.31$ rad/s", "$0$ rad/s", "$-0.63$ rad/s"],
            correct: 0,
            hints: ["", "0 hat Gelenk 2, weil es die Richtung wechselt.", "Das wäre doppelt so schnell wie $v_1 = v_2 = -0.31$ rad/s."],
            explain: "Gelenk 1 fährt in beiden Segmenten mit $-0.31$ rad/s im Mittel, der Mittelwert ist wieder $-0.31$ rad/s. Gelenk 2 bleibt am Via-Punkt kurz stehen und fährt dann zurück.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Spline-Parameter B1 (Winkel in rad, Zeit in s)" }, table, allOk ? null : ui.callout("achtung", "Mindestens ein Wert weicht vom Bericht ab.")),
          ui.card({ title: "Beispiel: Gelenk 1, erster Spline" }, ui.p(`$q_s = 0$, $q_e = -\\frac{\\pi}{4}$, $\\dot q_s = 0$, $\\dot q_e = ${n(e)}$`), example),
          pq.el,
          pdq.el,
          ui.callout("bericht", "Teil B, Task 1 (a): Tabelle „Cubic spline parameters“. Task 1 (b): Abbildung <code>b1_splines.png</code> mit Winkeln (oben) und Geschwindigkeiten (unten). „The curves go through $q_a$, $q_b$ and $q_c$ … The velocity has no jump at the via point.“")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "schreibweise",
      title: "Namensfalle: a1…a4 oder a0…a3?",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        const via = kin.viaPointSplines();
        const c = via.joints[1][0]; // joint 2, first spline
        robot.setJoints(kin.B1.qb, { animate: true, duration: 900 });

        const formula = ui.tex("", { display: true });
        const table = ui.valueTable({ head: ["", "", "", "", ""], rows: [["", "", "", "", ""]] });
        const head = table.querySelector("thead tr");
        function show(mode) {
          const names = mode === "sheet" ? ["a_1", "a_2", "a_3", "a_4"] : ["a_0", "a_1", "a_2", "a_3"];
          formula.set(
            mode === "sheet"
              ? "q(t) = a_1 + a_2\\,(t - t_{start}) + a_3\\,(t - t_{start})^2 + a_4\\,(t - t_{start})^3"
              : "q_d(t) = a_0 + a_1\\,(t - t_0) + a_2\\,(t - t_0)^2 + a_3\\,(t - t_0)^3"
          );
          ["", ...names].forEach((nm, i) => (head.cells[i].innerHTML = nm ? ui.rich(`$${nm}$`) : ""));
          table.setRows([["Gelenk 2, $q_a \\to q_b$", ...c]]);
        }
        const seg = ui.segmented({
          options: [
            { value: "sheet", label: "Blatt und Bericht B1" },
            { value: "code", label: "Code (<code>CubicSpline</code>)" },
          ],
          value: "sheet",
          onChange: (v) => {
            seg.value = v;
            show(v);
          },
        });
        show("sheet");

        ctx.text.append(
          ui.p("Achtung, zwei Schreibweisen für dasselbe Polynom: Das Blatt (und euer Bericht in B1) nummeriert die Parameter $a_1 \\ldots a_4$. Die Folien des Tutorials und das <code>CubicSpline</code>-Struct im Code zählen $a_0 \\ldots a_3$. Es ist nur um eins verschoben."),
          ui.p("Schalt um und vergleiche: die Zahlen bleiben gleich, nur die Namen wandern."),
          seg,
          ui.quiz({
            question: "Der Parameter vor $(t - t_{start})^2$ heißt im Blatt $a_3$. Wie heißt er in <code>control.cpp</code>?",
            options: ["<code>a2</code>", "<code>a3</code>", "<code>a1</code>"],
            correct: 0,
            hints: ["", "<code>a3</code> steht im Code vor $t^3$.", "<code>a1</code> ist im Code die Startgeschwindigkeit (immer 0)."],
            explain: "Code-Index = Blatt-Index − 1. Der Index im Code ist also gleich der Potenz von $t$. B1 nutzt die Schreibweise des Blatts, B2 die des Structs.",
            onSolved: ctx.done,
          }),
          ui.presentation({
            items: [
              {
                q: { de: "Welche vier Bedingungen legen einen kubischen Spline fest?", en: "Which four conditions define a cubic spline?" },
                a: {
                  de: "Startwinkel, Endwinkel, Startgeschwindigkeit und Endgeschwindigkeit. Das sind vier Bedingungen für die vier Parameter $a_1 \\ldots a_4$. In B1 stehen Start und Ende still, $\\dot q_a = \\dot q_c = 0$.",
                  en: "Start angle, end angle, start velocity and end velocity. These are four conditions for the four parameters $a_1 \\ldots a_4$. In B1 the robot stands still at the start and at the end, $\\dot q_a = \\dot q_c = 0$.",
                },
              },
              {
                q: { de: "Warum kubisch und nicht linear?", en: "Why cubic and not linear?" },
                a: {
                  de: "Bei linearer Interpolation springt die Geschwindigkeit am Anfang und am Ende, das hieße unendliche Beschleunigung (Tutorial). Mit kubischen Splines kann man die Geschwindigkeit an beiden Enden vorgeben, dadurch ist sie auch am Via-Punkt stetig.",
                  en: "With linear interpolation the velocity jumps at the start and at the end, which would mean infinite acceleration (tutorial). With cubic splines we can set the velocity at both ends, so it is also continuous at the via point.",
                },
              },
              {
                q: { de: "Wann ist die Via-Geschwindigkeit null, wann der Mittelwert?", en: "When is the via velocity zero, when is it the average?" },
                a: {
                  de: "Pro Gelenk: Wechselt die Richtung (Gelenk 2 geht erst hoch, dann runter), ist sie 0. Sonst der Mittelwert der beiden Durchschnittsgeschwindigkeiten (Gelenk 1: $-0.31$ rad/s). Gelenk 3 bewegt sich nicht, also 0.",
                  en: "Per joint: if the direction changes (joint 2 first goes up, then down), it is 0. Otherwise the average of the two average velocities (joint 1: $-0.31$ rad/s). Joint 3 does not move, so 0.",
                },
              },
              {
                q: { de: "Was zeigt euer Plot in B1 (b)?", en: "What does your plot in B1 (b) show?" },
                a: {
                  de: "Die Kurven gehen durch $q_a$, $q_b$ und $q_c$, also stimmen die Parameter. Die Geschwindigkeit springt am Via-Punkt nicht. Gelenk 1 fährt mit $-0.31$ rad/s durch, Gelenk 2 bleibt kurz stehen und fährt dann zurück.",
                  en: "The curves go through $q_a$, $q_b$ and $q_c$, so the parameters are correct. The velocity has no jump at the via point. Joint 1 moves through it with $-0.31$ rad/s, joint 2 stops there for a moment and then moves back.",
                },
              },
              {
                q: { de: "Im Blatt heißen die Parameter $a_1 \\ldots a_4$, im Code $a_0 \\ldots a_3$?", en: "The sheet calls the parameters $a_1 \\ldots a_4$, the code $a_0 \\ldots a_3$?" },
                a: {
                  de: "Dasselbe, nur um eins verschoben. B1 nutzt die Schreibweise des Blatts, B2 die des <code>CubicSpline</code>-Structs.",
                  en: "Same thing, only shifted by one. B1 uses the notation of the sheet, B2 the one of the <code>CubicSpline</code> struct.",
                },
              },
            ],
          })
        );
        ctx.board.append(
          ui.card({ title: "Dasselbe Polynom, zwei Schreibweisen" }, formula, table),
          ctx.code.show({ file: "control.cpp", from: "struct CubicSpline", to: "CubicSpline spline;", mark: ["PrVector a0, a1, a2, a3;"], title: "Struct aus dem Blatt (B2)" }),
          ctx.code.show({ file: "control.cpp", from: "void computeSpline", mark: ["spline.a0 = gv.q;", "spline.a1 = PrVector(gv.dof);", "spline.a2 = distance", "spline.a3 = distance"], title: "a0 … a3 im Code" }),
          ui.callout("bericht", "B1 im Bericht: $q(t) = a_1 + a_2 (t - t_{start}) + \\ldots$ (Form aus dem Blatt). B2 (a): $q_d(t) = a_0 + a_1 (t - t_0) + \\ldots$ (Form des Structs).")
        );
      },
    },
  ],
};
