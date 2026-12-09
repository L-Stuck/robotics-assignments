// Chapter 6: trajectory in joint space (task B2): computeTf, computeSpline, followSpline, proj1.
// Notation of control.cpp: a0..a3. All arms use the simulator model (proj1 runs in the simulator).

const PI = Math.PI;
const AMBER = "#c9820a"; // colour of the D term (only used here)

// ---------------------------------------------------------------------------
// local helpers
// ---------------------------------------------------------------------------

function sampleFn(f, t0, t1, n = 240) {
  const x = [], y = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    x.push(t);
    y.push(f(t));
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

function strong(ui, text, color) {
  return ui.h("b", { style: { color: color || "inherit" } }, text);
}

const gains = (s) => String(s).split("/").map(Number);

// Everything we need from the proj1 recording: gains, numerical dq_d, the terms of the control law.
// G is not recorded; it is the rest tau - P - D (own evaluation, marked as "Beobachtung" in the text).
function analyse(run, kin) {
  if (run._k6) return run._k6;
  const kp = gains(run.kp), kv = gains(run.kv);
  const n = run.n, t = run.t;
  const dqd = [0, 1, 2].map((j) => {
    const out = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) out[i] = (run.qd[j][i + 1] - run.qd[j][i - 1]) / (t[i + 1] - t[i - 1]);
    return out;
  });
  // the PD terms act only while the spline runs (0 <= t <= tf); before and after, float applies tau = G
  const tf = kin.computeTf([0, 0, 0], kin.PROJ1_GOAL);
  const active = (i) => t[i] >= 0 && t[i] <= tf;
  const P = [0, 1, 2].map((j) => run.q[j].map((q, i) => (active(i) ? -kp[j] * (q - run.qd[j][i]) : 0)));
  const D = [0, 1, 2].map((j) => run.dq[j].map((dq, i) => (active(i) ? -kv[j] * (dq - dqd[j][i]) : 0)));
  const DA1 = [0, 1, 2].map((j) => run.dq[j].map((dq) => -kv[j] * dq));
  const G = [0, 1, 2].map((j) => run.tau[j].map((tau, i) => tau - P[j][i] - D[j][i]));
  const err = [0, 1, 2].map((j) => run.q[j].map((q, i) => q - run.qd[j][i]));
  const maxErr = [0, 1, 2].map((j) => {
    let m = 0;
    for (let i = 0; i < n; i++) if (t[i] >= 0 && t[i] <= tf) m = Math.max(m, Math.abs(err[j][i]));
    return m;
  });
  // largest |tau| per joint and the first time it is (within 0.05 Nm) reached
  const maxTau = [0, 1, 2].map((j) => {
    let m = 0;
    for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(run.tau[j][i]));
    let first = t[0];
    for (let i = 0; i < n; i++) {
      if (Math.abs(run.tau[j][i]) >= m - 0.05) {
        first = t[i];
        break;
      }
    }
    return { value: m, t: first };
  });
  run._k6 = { kp, kv, dqd, P, D, DA1, G, err, tf, maxErr, maxTau };
  return run._k6;
}

// value of a series at time t (linear interpolation on run.t)
function at(run, arr, t) {
  const i = run.indexAt(t);
  if (i < 0) return arr[0];
  if (i >= run.n - 1) return arr[run.n - 1];
  const f = (t - run.t[i]) / (run.t[i + 1] - run.t[i]);
  return arr[i] + f * (arr[i + 1] - arr[i]);
}

async function loadProj1(ctx) {
  const wait = ctx.ui.p("Lade die Aufnahme <code>data/proj1.json</code> …");
  ctx.text.append(wait);
  const run = await ctx.data.loadRun("proj1");
  if (!ctx.active) return null;
  wait.remove();
  return run;
}

const PRES = [
  {
    q: { de: "Woher kommen die zwei Grenzen für $t_f$?", en: "Where do the two limits for $t_f$ come from?" },
    a: {
      de: "Aus den Ableitungen des Splines. Die Geschwindigkeit ist eine Parabel mit Maximum bei $t_f/2$: $\\frac{3|\\Delta q|}{2t_f}$. Die Beschleunigung ist eine Gerade mit Maximum bei $t = 0$: $\\frac{6|\\Delta q|}{t_f^2}$. Beides $\\le$ Grenze setzen und nach $t_f$ auflösen.",
      en: "From the derivatives of the spline. The velocity is a parabola with its maximum at $t_f/2$: $\\frac{3|\\Delta q|}{2t_f}$. The acceleration is a straight line with its maximum at $t = 0$: $\\frac{6|\\Delta q|}{t_f^2}$. Set both $\\le$ the limit and solve for $t_f$.",
    },
  },
  {
    q: { de: "Warum das Maximum über alle Gelenke? Warum kommen alle gleichzeitig an?", en: "Why the maximum over all joints? Why do all joints arrive at the same time?" },
    a: {
      de: "Jedes Gelenk muss seine Grenzen einhalten, also bestimmt das langsamste Gelenk die Dauer. Alle Splines haben dasselbe $t_0$ und $t_f$ und sind bei $t_f$ genau am Ziel, deshalb kommen alle gleichzeitig an (verlangt in B2c). Die anderen Gelenke bleiben dabei unter ihren Grenzen. Bei proj1: $t_f = 2.47$ s aus der Beschleunigungsgrenze von Gelenk 3.",
      en: "Every joint has to stay within its limits, so the slowest joint decides the duration. All splines have the same $t_0$ and $t_f$ and are exactly at the goal at $t_f$, so all joints arrive together (required in B2c). The other joints stay below their limits. For proj1: $t_f = 2.47$ s from the acceleration limit of joint 3.",
    },
  },
  {
    q: { de: "Was passiert nach $t_f$?", en: "What happens after $t_f$?" },
    a: {
      de: "Der Regler schaltet auf Float ($\\tau = G$), wie im Blatt verlangt. Float gleicht nur die Schwerkraft aus, ohne Positions- und Geschwindigkeitsterm. Es zieht den Arm also nicht zum Ziel und bremst nicht aktiv. Bei uns bleibt der Arm trotzdem stehen, weil der Spline mit Geschwindigkeit 0 endet und die Reibung den Rest stoppt. Der kleine Fehler vom Ende bleibt.",
      en: "The controller switches to float ($\\tau = G$), as the sheet asks. Float only compensates gravity, it has no position and no velocity term. So it does not pull the arm to the goal and does not actively brake. Our arm still stays, because the spline ends with zero velocity and friction stops the rest. The small error from the end stays.",
    },
  },
  {
    q: { de: "Warum dürfen die Gains viel höher sein als in A1?", en: "Why can the gains be much higher than in A1?" },
    a: {
      de: "In A1 sprang der Sollwert um $0.17$ rad ($10^\\circ$), der Fehler war am Anfang groß und damit auch das Drehmoment. Hier ändert sich $q_d$ langsam und springt nicht, der Fehler bleibt klein. Deshalb bleibt auch $\\tau$ mit großem $k_p$ unter der Grenze.",
      en: "In A1 the desired angle jumped by $0.17$ rad ($10^\\circ$), the error was large at the start and so was the torque. Here $q_d$ changes slowly and does not jump, the error stays small. So $\\tau$ stays below the limit even with a large $k_p$.",
    },
  },
  {
    q: { de: "Warum $\\dot q - \\dot q_d$ statt nur $\\dot q$ wie in A1?", en: "Why $\\dot q - \\dot q_d$ instead of only $\\dot q$ as in A1?" },
    a: {
      de: "Das Blatt verlangt, auch die Soll-Geschwindigkeit zu verfolgen. Der Arm soll sich ja bewegen. Mit nur $-k_v\\dot q$ würde der D-Term die gewollte Bewegung bremsen, mit $\\dot q - \\dot q_d$ dämpft er nur die Abweichung.",
      en: "The sheet asks to track the desired velocity as well. The arm is supposed to move. With only $-k_v\\dot q$ the D term would brake the wanted motion, with $\\dot q - \\dot q_d$ it only damps the deviation.",
    },
  },
];

// ===========================================================================
export default {
  id: "k6",
  title: "Trajektorie im Gelenkraum",
  kurz: "t_f, Spline und PD-Regler (proj1)",
  aufgabe: "B2",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "aufgabe",
      title: "Was initNjtrackControl tun muss",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const q0 = [0, 0, 0];
        const goal = kin.PROJ1_GOAL.slice();
        robot.setJoints(q0);
        robot.setGhost(goal, { opacity: 0.3 });
        const goalMarker = robot.addMarker({ at: kin.eePosition("sim", goal), label: "Ziel", color: C.desired, frame: "sim" });
        let traj = kin.jointTrajectory(q0, goal);

        const pq = plot.create({
          height: 170,
          xLabel: "t − t₀ [s]",
          yLabel: "q_d [rad]",
          xRange: [0, 4],
          series: [0, 1, 2].map((j) => ({ id: "s" + j, label: "q_d" + (j + 1), color: C.joint[j], x: [], y: [] })),
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const table = ui.valueTable({
          head: ["", "Gelenk 1", "Gelenk 2", "Gelenk 3"],
          colColors: [null, ...C.joint],
          rows: ["Start $q(t_0)$", "Ziel $q_d$", "$\\Delta q = q_d - q(t_0)$", "$a_0 = q(t_0)$", "$a_1 = 0$", "$a_2 = \\frac{3}{t_f^2}\\Delta q$", "$a_3 = -\\frac{2}{t_f^3}\\Delta q$"].map((r) => [r, 0, 0, 0]),
        });
        const tfTex = ui.tex("", { display: true });

        function update() {
          traj = kin.jointTrajectory(q0, goal);
          for (let j = 0; j < 3; j++) {
            const s = sampleFn((t) => traj.at(t).qd[j], 0, 4);
            pq.setData("s" + j, s.x, s.y);
            const c = traj.coeffs[j];
            [q0[j], goal[j], goal[j] - q0[j], c[0], c[1], c[2], c[3]].forEach((v, r) => table.setCell(r, j + 1, v));
          }
          pq.setVMarkers([{ x: traj.tf, label: "t_f" }]);
          tfTex.set(`t_f = \\texttt{computeTf()} = ${n(traj.tf)}\\ \\text{s}`);
          goalMarker.set({ at: kin.eePosition("sim", goal) });
          poseGhost(robot, goal, { opacity: 0.3 });
          if (player) draw(player.time);
        }
        function draw(t) {
          robot.setJoints(traj.at(t).qd);
          pq.setCursor(t);
        }
        const sliders = [0, 1, 2].map((j) =>
          ui.slider({
            label: `q_{d,${j + 1}}`,
            min: -2,
            max: 2,
            step: 0.01,
            value: goal[j],
            unit: "rad",
            color: C.joint[j],
            onInput: (v) => {
              goal[j] = v;
              player.pause();
              player.seek(0);
              update();
            },
          })
        );
        const player = ui.player({ t0: 0, t1: 4, onTime: draw, label: "t − t₀" });

        ctx.text.append(
          ui.p("Wählst du im Simulator <code>njtrack</code> und drückst Start, ruft er <b>einmal</b> <code>initNjtrackControl()</code> auf. In <code>gv.q</code> steht die aktuelle Stellung, in <code>gv.qd</code> das Ziel aus der GUI."),
          ui.p("Die Funktion rechnet für jedes Gelenk einen kubischen Spline von <code>gv.q</code> nach <code>gv.qd</code>, Start und Ende in Ruhe (Kapitel 5). Dazu merkt sie sich die Startzeit $t_0$ (<code>gv.curTime</code>) und die Dauer $t_f$. Danach läuft in <b>jedem</b> Regeltakt <code>njtrackControl()</code> und folgt dem Spline."),
          ui.p("Stell ein Ziel ein (grauer Geist-Arm) und drück Start. Voreingestellt ist das Ziel von proj1."),
          ...sliders,
          ui.buttons(
            ui.button("Start (njtrack)", () => {
              player.seek(0);
              player.play();
            }, { variant: "primary" }),
            ui.button("Ziel von proj1", () => {
              kin.PROJ1_GOAL.forEach((v, j) => {
                goal[j] = v;
                sliders[j].set(v);
              });
              update();
            }, { variant: "small" })
          ),
          player,
          ui.quiz({
            question: "Was rechnet <code>initNjtrackControl()</code> beim Start aus?",
            options: ["$a_0, a_1, a_2, a_3$ für jedes Gelenk", "$t_0$ und $t_f$", "das Drehmoment $\\tau$ für die ganze Bewegung"],
            correct: [0, 1],
            hints: ["", "", "$\\tau$ rechnet der Regler in jedem Takt neu, aus dem aktuellen Fehler."],
            explain: "Das Blatt nennt genau diese Werte: „compute the parameters of the cubic spline: $a_0, a_1, a_2, a_3, t_0, t_f$ for each joint“. Das Drehmoment kommt erst in <code>njtrackControl()</code>.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          ui.card(
            { title: "Spline von $q(t_0)$ nach $q_d$ (Schreibweise des Codes)" },
            ui.tex("q_d(t) = a_0 + a_1 (t - t_0) + a_2 (t - t_0)^2 + a_3 (t - t_0)^3, \\qquad t_0 \\le t \\le t_0 + t_f", { display: true }),
            table,
            tfTex
          ),
          ui.row(
            ctx.code.show({ file: "control.cpp", from: "void initNjtrackControl", mark: ["computeSpline(gv);"] }),
            ctx.code.show({ file: "control.cpp", from: "void computeSpline", lines: 4, mark: ["spline.t0 = gv.curTime;", "spline.tf = computeTf(gv);"] })
          ),
          ui.callout("bericht", "Teil B, Task 2 (a): „When the controller starts, <code>initNjtrackControl()</code> computes one cubic spline for every joint. It goes from the current angles <code>gv.q</code> to the desired angles <code>gv.qd</code>.“")
        );
        update();
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "tf-grenzen",
      title: "Woher kommt t_f?",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const VM = kin.DQ_MAX, AM = kin.DDQ_MAX;
        const st = { d: Math.abs(kin.PROJ1_GOAL[2]), tf: 1.5 };
        let found = false;
        let c = [0, 0, 0, 0];

        const mk = (id, yLabel, limit, limLabel) =>
          plot.create({
            height: 150,
            xLabel: "t − t₀ [s]",
            yLabel,
            xRange: [0, 4],
            series: [{ id, label: yLabel.split(" ")[0], color: C.joint[2], x: [], y: [] }],
            hLines: [
              { y: limit, label: limLabel, color: C.warn },
              { y: -limit, color: C.warn },
            ],
            cursor: true,
            onCursor: (t) => player.seek(t),
          });
        const pdq = mk("dq", "q̇_d [rad/s]", VM, "q̇max = π/4 = 0.79");
        const pddq = mk("ddq", "q̈_d [rad/s²]", AM, "q̈max = π/3 = 1.05");
        const status = ui.h("div", { style: { display: "grid", gap: "6px" } });
        const success = ui.h("div");
        const formulaCard = ui.card({ title: "Herleitung mit deinen Zahlen" });
        formulaCard.style.display = "none";
        const fTex = ui.tex("", { display: true });
        const lTex = ui.tex("", { display: true });
        formulaCard.append(fTex, lTex);

        function update() {
          c = kin.splineRestToRest(0, st.d, st.tf);
          const e = (t) => kin.evalSpline(c, Math.min(t, st.tf));
          const b = sampleFn((t) => (t > st.tf ? 0 : e(t).dq), 0, 4, 320);
          const d = sampleFn((t) => (t > st.tf ? 0 : e(t).ddq), 0, 4, 320);
          pdq.setData("dq", b.x, b.y);
          pddq.setData("ddq", d.x, d.y);
          pdq.setVMarkers([{ x: st.tf, label: "t_f" }]);
          pddq.setVMarkers([{ x: st.tf, label: "t_f" }]);
          // largest values numerically from the curves
          const vmax = Math.max(...b.y.map(Math.abs)), amax = Math.max(...d.y.map(Math.abs));
          const okV = vmax <= VM + 1e-9, okA = amax <= AM + 1e-9;
          status.textContent = "";
          status.append(
            ui.h("div", {}, `größte Geschwindigkeit: ${ui.fmt(vmax)} rad/s (Grenze ${ui.fmt(VM)})  `, badge(ui, okV, okV ? "eingehalten" : "zu schnell")),
            ui.h("div", {}, `größte Beschleunigung: ${ui.fmt(amax)} rad/s² (Grenze ${ui.fmt(AM)})  `, badge(ui, okA, okA ? "eingehalten" : "zu stark"))
          );
          const tV = (1.5 * st.d) / VM, tA = Math.sqrt((6 * st.d) / AM), tmin = Math.max(tV, tA);
          if (okV && okA && st.tf - tmin <= 0.011 && !found) {
            found = true;
            reveal();
          }
          if (found || formulaCard.style.display !== "none") {
            success.innerHTML = ui.rich(
              found
                ? `<b>Gefunden.</b> Kürzer geht es nicht: unter $t_f = ${n(tmin)}$ s verletzt ${tA >= tV ? "die Beschleunigung" : "die Geschwindigkeit"} ihre Grenze.`
                : ""
            );
          }
          fTex.set(
            `\\begin{aligned} \\dot q_d(t) &= 2a_2 t + 3a_3 t^2 = \\frac{6\\,\\Delta q}{t_f^2}\\,t - \\frac{6\\,\\Delta q}{t_f^3}\\,t^2 \\\\ \\ddot q_d(t) &= 2a_2 + 6a_3 t = \\frac{6\\,\\Delta q}{t_f^2} - \\frac{12\\,\\Delta q}{t_f^3}\\,t \\end{aligned}`
          );
          const vNow = (1.5 * st.d) / st.tf, aNow = (6 * st.d) / (st.tf * st.tf);
          const rel = (ok) => (ok ? "\\le" : "\\color{#c0392b}{>}");
          lTex.set(
            `\\begin{aligned} |\\dot q|_{\\max} &= \\left|\\dot q_d\\!\\left(\\tfrac{t_f}{2}\\right)\\right| = \\frac{3\\,|\\Delta q|}{2\\,t_f} = ${n(vNow)} ${rel(vNow <= VM + 1e-9)} \\dot q_{\\max} &&\\Rightarrow\\ t_f \\ge \\frac{3\\,|\\Delta q|}{2\\,\\dot q_{\\max}} = ${n(tV)}\\ \\text{s} \\\\ |\\ddot q|_{\\max} &= |\\ddot q_d(0)| = \\frac{6\\,|\\Delta q|}{t_f^2} = ${n(aNow)} ${rel(aNow <= AM + 1e-9)} \\ddot q_{\\max} &&\\Rightarrow\\ t_f \\ge \\sqrt{\\frac{6\\,|\\Delta q|}{\\ddot q_{\\max}}} = ${n(tA)}\\ \\text{s} \\end{aligned}`
          );
          if (player) draw(player.time);
        }
        function reveal() {
          formulaCard.style.display = "";
        }
        function draw(t) {
          robot.setJoints([0, 0, -kin.evalSpline(c, Math.min(t, st.tf)).q]);
          pdq.setCursor(t);
          pddq.setCursor(t);
        }
        const player = ui.player({ t0: 0, t1: 4, loop: true, onTime: draw, label: "t − t₀" });

        const guess = ui.predict({
          question: "Gelenk 3 muss bei proj1 um $|\\Delta q| = 1.06$ rad drehen. Du machst $t_f$ immer kürzer. Welche Grenze wird zuerst verletzt?",
          options: ["die Beschleunigungsgrenze $\\ddot q_{\\max}$", "die Geschwindigkeitsgrenze $\\dot q_{\\max}$", "beide gleichzeitig"],
          correct: 0,
          answer: "Probier es mit dem Regler $t_f$ aus und achte auf die roten Linien. Die Beschleunigung ist am Start am größten, die Geschwindigkeit in der Mitte.",
        });

        ctx.text.append(
          ui.p("Das Blatt verlangt $|\\dot q_i| \\le \\dot q_{\\max}$ (<code>gv.dqmax</code>) und $|\\ddot q_i| \\le \\ddot q_{\\max}$ (<code>gv.ddqmax</code>). Im Simulator sind das $\\frac{\\pi}{4} = 0.79$ rad/s und $\\frac{\\pi}{3} = 1.05$ rad/s² für alle Gelenke. Daraus sollt ihr die Dauer $t_f$ bestimmen."),
          guess,
          ui.p("<b>Aufgabe:</b> Finde das <b>kürzeste</b> $t_f$, bei dem beide Kurven zwischen den roten Linien bleiben."),
          ui.slider({ label: "|\\Delta q|", min: 0.05, max: 2.5, step: 0.01, value: st.d, unit: "rad", color: C.joint[2], onInput: (v) => ((st.d = v), (found = false), update()) }),
          ui.slider({ label: "t_f", min: 0.5, max: 4, step: 0.01, value: st.tf, unit: "s", color: C.joint[2], onInput: (v) => ((st.tf = v), update()) }),
          status,
          success,
          ui.buttons(ui.button("Herleitung zeigen", () => (reveal(), update()), { variant: "small" })),
          player,
          ui.quiz({
            question: "Wann ist beim Spline $|\\dot q_d|$ am größten, wann $|\\ddot q_d|$?",
            options: ["$|\\dot q_d|$ bei $t_f/2$, $|\\ddot q_d|$ bei $t = 0$ (und $t_f$)", "beide bei $t_f/2$", "$|\\dot q_d|$ bei $t = 0$, $|\\ddot q_d|$ bei $t_f/2$"],
            correct: 0,
            hints: ["", "Bei $t_f/2$ ist $\\ddot q_d = 0$.", "Am Start ist $\\dot q_d = 0$."],
            explain: "Die Geschwindigkeit ist eine Parabel, die Beschleunigung eine Gerade. Diese zwei Zeitpunkte einsetzen, $\\le$ Grenze setzen, nach $t_f$ auflösen.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pdq.el,
          pddq.el,
          formulaCard,
          ctx.code.show({ file: "control.cpp", from: "double computeTf", mark: ["double tf_velocity", "double tf_acceleration"] }),
          ui.callout("bericht", "Teil B, Task 2 (a), Absatz „Duration $t_f$“: Ableitungen des Splines, Parabel und Gerade, die zwei Ungleichungen.")
        );
        update();
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "proj1-tf",
      title: "proj1: welches Gelenk bestimmt t_f?",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const goal = kin.PROJ1_GOAL;
        robot.setJoints([0, 0, 0]);
        robot.setGhost(goal, { opacity: 0.3 });
        robot.addMarker({ at: kin.eePosition("sim", goal), label: "Ziel proj1", color: C.desired, frame: "sim" });
        let revealed = false;

        const table = ui.valueTable({
          head: ["", "Gelenk 1", "Gelenk 2", "Gelenk 3"],
          colColors: [null, ...C.joint],
          rows: [
            ["$|\\Delta q|$ [rad]", 0, 0, 0],
            ["$t_f$ aus der Geschwindigkeit [s]", 0, 0, 0],
            ["$t_f$ aus der Beschleunigung [s]", 0, 0, 0],
          ],
        });
        const tfTex = ui.tex("", { display: true });
        const bound = plot.create({
          height: 170,
          xLabel: "|Δq| [rad]",
          yLabel: "kleinstes t_f [s]",
          xRange: [0, 2.5],
          series: [
            { id: "v", label: "aus Geschwindigkeit", color: C.muted, ...sampleFn((d) => (1.5 * d) / kin.DQ_MAX, 0, 2.5) },
            { id: "a", label: "aus Beschleunigung", color: C.warn, ...sampleFn((d) => Math.sqrt((6 * d) / kin.DDQ_MAX), 0, 2.5) },
          ],
          vMarkers: [{ x: PI / 2, label: "π/2" }],
          legendValues: false,
        });

        function update(q0) {
          const per = kin.tfPerJoint(q0, goal);
          const tf = Math.max(...per.map((p) => p.tf));
          let who = { j: 0, kind: "v" };
          per.forEach((p, j) => {
            if (Math.abs(p.tfVelocity - tf) < 1e-12) who = { j, kind: "v" };
            if (Math.abs(p.tfAcceleration - tf) < 1e-12) who = { j, kind: "a" };
          });
          per.forEach((p, j) => {
            table.setCell(0, j + 1, p.distance);
            const mark = (v, kind) => (revealed && who.j === j && who.kind === kind ? strong(ui, ui.fmt(v), C.warn) : v);
            table.setCell(1, j + 1, mark(p.tfVelocity, "v"));
            table.setCell(2, j + 1, mark(p.tfAcceleration, "a"));
            bound.setPoint("j" + j, p.distance, Math.max(p.tfVelocity, p.tfAcceleration), { color: C.joint[j], label: "Gelenk " + (j + 1), radius: 5 });
          });
          tfTex.set(
            revealed
              ? `t_f = \\max_i \\left(\\tfrac{3|\\Delta q_i|}{2\\dot q_{\\max}},\\ \\sqrt{\\tfrac{6|\\Delta q_i|}{\\ddot q_{\\max}}}\\right) = ${n(tf)}\\ \\text{s} \\quad (\\text{Gelenk } ${who.j + 1}, \\text{ ${who.kind === "a" ? "Beschleunigung" : "Geschwindigkeit"}})`
              : `t_f = \\max_i \\left(\\tfrac{3|\\Delta q_i|}{2\\dot q_{\\max}},\\ \\sqrt{\\tfrac{6|\\Delta q_i|}{\\ddot q_{\\max}}}\\right) = \\;?`
          );
        }
        const sliders = ui.jointSliders(robot, {
          min: -2,
          max: 2,
          presets: [{ label: "Nullstellung (wie proj1)", q: [0, 0, 0] }],
          onChange: (q) => update(q),
        });

        const guess = ui.predict({
          question: "proj1 startet in der Nullstellung und fährt nach $q_d = (0.10,\\ 0.97,\\ -1.06)$ rad. Welches Gelenk bestimmt $t_f$?",
          options: ["Gelenk 1", "Gelenk 2", "Gelenk 3"],
          correct: 2,
          answer: "Gelenk 3: es muss am weitesten drehen ($|\\Delta q| = 1.06$ rad), und bei dieser Strecke ist die Beschleunigungsgrenze strenger. Der rote Wert in der Tabelle ist das Maximum.",
          onReveal: () => {
            revealed = true;
            update(robot.getJoints());
          },
        });

        ctx.text.append(
          ui.p("<code>computeTf()</code> rechnet beide Grenzen für <b>jedes</b> Gelenk aus und nimmt den größten Wert. So hält jedes Gelenk seine Grenzen ein."),
          guess,
          ui.p("Die Tabelle rechnet live mit $\\dot q_{\\max} = \\frac{\\pi}{4}$ und $\\ddot q_{\\max} = \\frac{\\pi}{3}$. Verstell die <b>Startstellung</b> (der farbige Arm) und schau, wann ein anderes Gelenk oder die andere Grenze bestimmt."),
          sliders,
          ui.quiz({
            question: "Bei proj1 ist $t_f = 2.47$ s. Woher kommt dieser Wert?",
            options: ["aus der Beschleunigungsgrenze von Gelenk 3", "aus der Geschwindigkeitsgrenze von Gelenk 3", "aus der Beschleunigungsgrenze von Gelenk 2"],
            correct: 0,
            hints: ["", "Aus der Geschwindigkeit kommen bei Gelenk 3 nur 2.03 s.", "Gelenk 2 braucht nur 2.35 s."],
            explain: "Bericht: „The largest value is $t_f = 2.47$ s. It comes from the acceleration limit of joint 3.“",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Kleinstes $t_f$ pro Gelenk (live)" }, table, tfTex),
          ui.callout("bericht", "Teil B, Task 2 (c), Tabelle „Smallest possible $t_f$ for each joint in <code>proj1Control</code>“: 0.10 / 0.97 / 1.06 rad, 0.18 / 1.85 / 2.03 s, 0.74 / 2.35 / 2.47 s."),
          bound.el,
          ui.callout("beobachtung", "Beide Grenzen sind gleich bei $\\frac{3\\,|\\Delta q|}{2 \\cdot \\pi/4} = \\sqrt{\\frac{6\\,|\\Delta q|}{\\pi/3}}$, also genau bei $|\\Delta q| = \\frac{\\pi}{2}$. Darunter bestimmt immer die Beschleunigung, darüber die Geschwindigkeit."),
          ctx.code.show({ file: "control.cpp", from: "double computeTf", mark: ["tf = max(tf, max(tf_velocity, tf_acceleration));"] })
        );
        return () => sliders.dispose && sliders.dispose();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "gemeinsam",
      title: "Ein t_f für alle Gelenke",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        robot.setModel("sim");
        const q0 = [0, 0, 0];
        const goal = kin.PROJ1_GOAL;
        const common = kin.jointTrajectory(q0, goal);
        const per = kin.tfPerJoint(q0, goal);
        const own = per.map((p, j) => kin.splineRestToRest(q0[j], goal[j], p.tf));
        const ownAt = (t) => own.map((c, j) => kin.evalSpline(c, Math.min(Math.max(t, 0), per[j].tf)));
        const t1 = 3;

        robot.setJoints(q0);
        robot.setGhost(q0, { opacity: 0.35 });
        // hand paths of both variants (simulator frame)
        const pathC = sampleFn((t) => t, 0, common.tf, 120).x.map((t) => kin.eePosition("sim", common.at(t).qd));
        const pathO = sampleFn((t) => t, 0, t1, 160).x.map((t) => kin.eePosition("sim", ownAt(t).map((e) => e.q)));
        robot.addPath({ points: pathC, color: C.actual, width: 2.5, frame: "sim" });
        const pO = robot.addPath({ points: pathO, color: C.muted, width: 2, frame: "sim" });
        robot.addMarker({ at: kin.eePosition("sim", goal), label: "Ziel", color: C.desired, frame: "sim" });

        const series = (key) =>
          [0, 1, 2].flatMap((j) => {
            const a = sampleFn((t) => common.at(t)[key === "q" ? "qd" : "dqd"][j], 0, t1);
            const b = sampleFn((t) => (t > per[j].tf ? (key === "q" ? goal[j] : 0) : ownAt(t)[j][key]), 0, t1);
            return [
              { id: "c" + j, label: (key === "q" ? "q" : "q̇") + (j + 1) + " gemeinsam", color: C.joint[j], x: a.x, y: a.y },
              { id: "o" + j, label: (key === "q" ? "q" : "q̇") + (j + 1) + " eigene t_f", color: C.joint[j], dash: [2, 3], width: 1.6, x: b.x, y: b.y },
            ];
          });
        const vm = per.map((p, j) => ({ x: p.tf, label: `G${j + 1}`, color: C.joint[j] }));
        const pq = plot.create({ height: 170, xLabel: "t − t₀ [s]", yLabel: "q [rad]", xRange: [0, t1], series: series("q"), vMarkers: vm, cursor: true, onCursor: (t) => player.seek(t) });
        const pdq = plot.create({
          height: 150,
          xLabel: "t − t₀ [s]",
          yLabel: "q̇ [rad/s]",
          xRange: [0, t1],
          series: series("dq"),
          hLines: [
            { y: kin.DQ_MAX, label: "q̇max", color: C.warn },
            { y: -kin.DQ_MAX, color: C.warn },
          ],
          cursor: true,
          onCursor: (t) => player.seek(t),
          legend: false,
        });
        const player = ui.player({
          t0: 0,
          t1,
          speeds: [0.25, 0.5, 1],
          speed: 0.5,
          onTime: (t) => {
            robot.setJoints(common.at(t).qd);
            poseGhost(robot, ownAt(t).map((e) => e.q), { opacity: 0.35 });
            pq.setCursor(t);
            pdq.setCursor(t);
          },
        });

        const guess = ui.predict({
          question: "Angenommen, jedes Gelenk nimmt seine <b>eigene</b> kürzeste Zeit (0.74 / 2.35 / 2.47 s). Was siehst du?",
          options: ["Die Gelenke kommen nacheinander an, Gelenk 1 zuerst.", "Alle kommen trotzdem gleichzeitig an."],
          correct: 0,
          answer: "Gelenk 1 ist schon nach 0.74 s fertig, Gelenk 2 nach 2.35 s, Gelenk 3 nach 2.47 s. Der <b>graue</b> Geist-Arm zeigt das, der farbige Arm fährt mit dem gemeinsamen $t_f$ wie euer Code. Das Blatt verlangt in B2 (c): „All joints have to reach their goal position at the same time.“",
          onReveal: () => {
            player.seek(0);
            player.play();
          },
        });

        ctx.text.append(
          ui.p("<code>computeSpline()</code> rechnet <b>ein</b> $t_f$ und benutzt es für alle drei Splines. Warum nicht für jedes Gelenk sein eigenes?"),
          guess,
          player,
          ui.toggle({ label: "Handbahn mit eigenen $t_f$ zeigen (grau)", value: true, onChange: (on) => pO.setVisible(on) }),
          ui.quiz({
            question: "Warum kommen in eurem Code alle Gelenke gleichzeitig an?",
            options: ["Alle Splines haben dasselbe $t_0$ und $t_f$ und sind bei $t_f$ genau am Ziel.", "Der Regler wartet, bis alle Gelenke da sind.", "Weil Gelenk 3 am langsamsten ist."],
            correct: 0,
            hints: ["", "Im Code gibt es kein Warten, nur den Spline.", "Das erklärt, wie lang $t_f$ ist, aber nicht, warum alle gleichzeitig ankommen."],
            explain: "Gelenk 1 und 2 fahren dafür langsamer als erlaubt und bleiben unter ihren Grenzen. Nur Gelenk 3 nutzt seine Beschleunigungsgrenze ganz aus.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          pdq.el,
          ui.callout("beobachtung", "Mit eigenen Zeiten läuft die Hand auf einer anderen Bahn (grau) als mit dem gemeinsamen $t_f$ (blau), obwohl Start und Ziel gleich sind."),
          ctx.code.show({ file: "control.cpp", from: "void computeSpline", lines: 4, mark: ["spline.tf = computeTf(gv);"] }),
          ui.callout("bericht", "Teil B, Task 2 (a): „All joints use the same $t_f$, so they also arrive at the same time.“ Task 2 (c): „All joints use this time and reach the goal together.“")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "regelgesetz",
      title: "Das Regelgesetz mit q̇_d",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const run = await loadProj1(ctx);
        if (!run) return;
        const A = analyse(run, kin);
        let J = 1;
        const tA = -0.5, tB = 3.5;
        robot.setJoints(run.qAt(1.5));
        robot.setGhost(run.qAt(1.5), { opacity: 0.3 });

        const termPlot = plot.create({
          height: 200,
          xLabel: "t [s]",
          yLabel: "Nm",
          xRange: [tA, tB],
          series: [
            { id: "tau", label: "τ (Aufnahme)", color: C.text, x: run.t, y: run.tau[J] },
            { id: "P", label: "P-Term", color: C.force, x: run.t, y: A.P[J] },
            { id: "D", label: "D-Term", color: AMBER, x: run.t, y: A.D[J] },
            { id: "G", label: "G (Rest)", color: C.muted, x: run.t, y: A.G[J] },
            { id: "DA1", label: "nur −kv·q̇ (A1)", color: C.warn, dash: [4, 3], x: run.t, y: A.DA1[J] },
          ],
          vMarkers: [{ x: 0, label: "Start" }, { x: A.tf, label: "t_f" }],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        termPlot.setVisible("DA1", false);
        const table = ui.valueTable({
          head: ["", "Gelenk 1", "Gelenk 2", "Gelenk 3"],
          colColors: [null, ...C.joint],
          rows: [
            ["$q - q_d$ [rad]", "", "", ""],
            ["$\\dot q - \\dot q_d$ [rad/s]", "", "", ""],
            ["P-Term $-k_p(q - q_d)$ [Nm]", 0, 0, 0],
            ["D-Term $-k_v(\\dot q - \\dot q_d)$ [Nm]", 0, 0, 0],
            ["$G$ (Rest) [Nm]", 0, 0, 0],
            ["$\\tau$ (Aufnahme) [Nm]", 0, 0, 0],
            ["nur $-k_v \\dot q$ wie in A1 [Nm]", 0, 0, 0],
          ],
        });
        const live = ui.tex("", { display: true });
        const tLabel = ui.h("div", { class: "crumb" });

        function draw(t) {
          const q = run.qAt(t);
          const s = run.sample(t);
          robot.setJoints(q);
          poseGhost(robot, s.qd, { opacity: 0.3 });
          termPlot.setCursor(t);
          tLabel.textContent = `t = ${ui.fmt(t)} s`;
          const v = (arr, j) => at(run, arr[j], t);
          for (let j = 0; j < 3; j++) {
            table.setCell(0, j + 1, ui.fmt(v(A.err, j), 4));
            table.setCell(1, j + 1, ui.fmt(s.dq[j] - v(A.dqd, j), 3));
            table.setCell(2, j + 1, v(A.P, j)).setCell(3, j + 1, v(A.D, j)).setCell(4, j + 1, v(A.G, j)).setCell(5, j + 1, s.tau[j]).setCell(6, j + 1, v(A.DA1, j));
          }
          live.set(
            `\\tau_${J + 1} = \\underbrace{${n(v(A.P, J))}}_{\\text{P}} \\; ${v(A.D, J) < 0 ? "-" : "+"} \\underbrace{${n(Math.abs(v(A.D, J)))}}_{\\text{D}} \\; ${v(A.G, J) < 0 ? "-" : "+"} \\underbrace{${n(Math.abs(v(A.G, J)))}}_{G} = ${n(s.tau[J])}\\ \\text{Nm}`
          );
        }
        const player = ui.player({ t0: tA, t1: tB, speeds: [0.25, 0.5, 1], speed: 0.5, onTime: draw });
        setTimeout(() => ctx.active && player.seek(1.5), 0);

        const jointSel = ui.segmented({
          options: [0, 1, 2].map((j) => ({ value: j, label: `Gelenk ${j + 1}` })),
          value: J,
          onChange: (v) => {
            J = v;
            jointSel.value = v;
            ["tau", "P", "D", "G", "DA1"].forEach((id) => termPlot.setData(id, run.t, { tau: run.tau, P: A.P, D: A.D, G: A.G, DA1: A.DA1 }[id][J]));
            draw(player.time);
          },
        });
        // values at t = 1.5 s for the prediction (joint 2)
        const i15 = run.nearestIndex(1.5);
        const dq15 = run.dq[1][i15], dA1 = A.DA1[1][i15], dNow = A.D[1][i15];

        const guess = ui.predict({
          question: `Bei $t = 1.50$ s dreht Gelenk 2 mit $\\dot q_2 = ${n(dq15)}$ rad/s, genau wie geplant. Was würde der D-Term $-k_v \\dot q$ aus A1 jetzt tun?`,
          options: ["den Arm bremsen, gegen die gewollte Bewegung", "nichts", "den Arm zusätzlich beschleunigen"],
          correct: 0,
          answer: [
            ui.p(`Er würde mit $-k_v \\dot q_2 = -70 \\cdot ${n(dq15)} \\approx ${n(dA1, 1)}$ Nm bremsen. Mit $\\dot q - \\dot q_d$ dämpft er nur die Abweichung vom Plan: hier ${ui.fmt(dNow)} Nm.`),
            ui.p("Schalt unten die gestrichelte rote Kurve ein, dann siehst du den Unterschied über die ganze Fahrt."),
          ],
          onReveal: () => player.seek(1.5),
        });

        ctx.text.append(
          ui.p("In jedem Takt schreibt <code>followSpline()</code> den Spline in <code>gv.qd</code> und seine Ableitung in <code>gv.dqd</code>. Dann gilt das Regelgesetz aus dem Blatt, ein PD-Regler mit Schwerkraftkompensation (gravity compensation):"),
          ui.tex("\\tau = \\underbrace{-k_p\\,(q - q_d)}_{\\text{P: zieht zum Sollwinkel}} \\; \\underbrace{-\\,k_v\\,(\\dot q - \\dot q_d)}_{\\text{D: dämpft die Abweichung}} \\; \\underbrace{+\\,G(q)}_{\\text{trägt den Arm}}", { display: true }),
          ui.p("Neu gegenüber A1: der D-Term vergleicht mit der <b>Soll-Geschwindigkeit</b> $\\dot q_d$. Rechts siehst du die drei Terme in der echten Aufnahme proj1."),
          guess,
          jointSel,
          player,
          ui.toggle({ label: "D-Term wie in A1 ($-k_v \\dot q$) einblenden", value: false, onChange: (on) => termPlot.setVisible("DA1", on) }),
          ui.quiz({
            question: "Warum vergleicht der D-Term mit $\\dot q_d$?",
            options: ["Damit er nur die Abweichung dämpft und nicht die gewollte Bewegung bremst.", "Damit der Arm schneller fährt als geplant.", "Weil <code>gv.dq</code> sonst falsch wäre."],
            correct: 0,
            hints: ["", "Er soll dem Plan folgen, nicht schneller sein.", "<code>gv.dq</code> ist die gemessene Geschwindigkeit und stimmt."],
            explain: "Das Blatt: „here we will both track the desired position (P) and its derivative (D), the desired velocity!“",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          termPlot.el,
          ui.card({ title: "Die Terme zur Zeit des Cursors" }, tLabel, table, live),
          ui.callout("beobachtung", `$G$ ist nicht aufgezeichnet. Hier ist es der Rest $\\tau - P - D$, mit $\\dot q_d$ aus der Ableitung des aufgezeichneten $q_d$. Vor dem Start und nach $t_f$ läuft Float, dort sind P und D null und $\\tau = G$; in der Nullstellung ist das $(${n(run.tau[0][0])},\\ ${n(run.tau[1][0])},\\ ${n(run.tau[2][0])})$ Nm. <code>gv.G</code> kommt aus dem Simulator, <code>PreprocessControl()</code> überschreibt es nicht mehr.`),
          ctx.code.show({ file: "control.cpp", from: "void followSpline", mark: ["gv.tau = -gv.kp * (gv.q - gv.qd) - gv.kv * (gv.dq - gv.dqd) + gv.G;"] }),
          ui.callout("bericht", "Teil B, Task 2 (b): „In every cycle <code>njtrackControl()</code> computes the spline and its derivative for the current time … For $G$ we use <code>gv.G</code> from the simulator.“")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "aufnahme",
      title: "proj1 im Simulator: die Aufnahme",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const run = await loadProj1(ctx);
        if (!run) return;
        const A = analyse(run, kin);
        robot.setJoints(run.qAt(run.tStart));
        robot.setGhost(run.qAt(run.tStart), { opacity: 0.3 });
        robot.setTrace(true, { color: C.actual });
        robot.addMarker({ at: kin.eePosition("sim", kin.PROJ1_GOAL), label: "Ziel", color: C.desired, frame: "sim" });
        const vm = [{ x: 0, label: "Start" }, { x: A.tf, label: "t_f" }];
        const onCursor = (t) => player.seek(t);

        const pq = plot.create({
          height: 165,
          xLabel: "t [s]",
          yLabel: "q [rad]",
          series: [0, 1, 2].flatMap((j) => [
            { id: "q" + j, label: "q" + (j + 1), color: C.joint[j], x: run.t, y: run.q[j] },
            { id: "qd" + j, label: "q_d" + (j + 1), color: C.desired, dash: [6, 4], x: run.t, y: run.qd[j] },
          ]),
          vMarkers: vm,
          cursor: true,
          onCursor,
        });
        const pe = plot.create({
          height: 145,
          xLabel: "t [s]",
          yLabel: "q − q_d [rad]",
          series: [0, 1, 2].map((j) => ({ id: "e" + j, label: "Gelenk " + (j + 1), color: C.joint[j], x: run.t, y: A.err[j] })),
          hLines: [
            { y: 0.01, label: "0.01 rad", color: C.warn },
            { y: -0.01, color: C.warn },
          ],
          vMarkers: vm,
          cursor: true,
          onCursor,
        });
        const limitLines = (j) => [
          { y: kin.TAU_MAX[j], label: `τmax,${j + 1} = ${kin.TAU_MAX[j]}`, color: C.warn },
          { y: -kin.TAU_MAX[j], color: C.warn },
        ];
        const ptau = plot.create({
          height: 165,
          xLabel: "t [s]",
          yLabel: "τ [Nm]",
          series: [0, 1, 2].map((j) => ({ id: "t" + j, label: "τ" + (j + 1), color: C.joint[j], x: run.t, y: run.tau[j] })),
          hLines: limitLines(0),
          vMarkers: vm,
          cursor: true,
          onCursor,
        });
        const limSel = ui.segmented({
          options: [0, 1, 2].map((j) => ({ value: j, label: `Grenze Gelenk ${j + 1}` })),
          value: 0,
          onChange: (v) => {
            limSel.value = v;
            ptau.setHLines(limitLines(v));
          },
        });
        const readout = ui.valueTable({
          head: ["", "Gelenk 1", "Gelenk 2", "Gelenk 3"],
          colColors: [null, ...C.joint],
          rows: [
            ["$q$ [rad]", 0, 0, 0],
            ["$q_d$ [rad]", 0, 0, 0],
            ["$q - q_d$ [rad]", "", "", ""],
            ["$\\tau$ [Nm]", 0, 0, 0],
          ],
        });
        const player = ui.player({
          t0: run.tStart,
          t1: run.tEnd,
          onTime: (t) => {
            const s = run.sample(t);
            robot.setJoints(s.q);
            poseGhost(robot, s.qd, { opacity: 0.3 });
            [pq, pe, ptau].forEach((p) => p.setCursor(t));
            for (let j = 0; j < 3; j++) {
              readout.setCell(0, j + 1, s.q[j]).setCell(1, j + 1, s.qd[j]).setCell(2, j + 1, ui.fmt(s.q[j] - s.qd[j], 4)).setCell(3, j + 1, s.tau[j]);
            }
          },
        });

        const guess = ui.predict({
          question: "Mit $k_p = 3000/1350/300$ und $k_v = 245/70/21$: wie groß ist der Folgefehler $q - q_d$ während der Fahrt höchstens?",
          options: ["unter 0.01 rad", "etwa 0.1 rad", "etwa 0.5 rad"],
          correct: 0,
          answer: `Unter 0.01 rad. Aus der Aufnahme: höchstens ${A.maxErr.map((e) => ui.fmt(e, 4)).join(" / ")} rad an Gelenk 1 / 2 / 3 zwischen Start und $t_f$. $q$ und $q_d$ liegen im oberen Plot übereinander.`,
          onReveal: () => player.play(),
        });

        ctx.text.append(
          ui.p(`Das ist die echte Aufnahme von <code>proj1</code> aus dem Simulator (3-DOF-Modus, Gains $k_p$ = ${run.kp}, $k_v$ = ${run.kv}). Der farbige Arm ist $q$, der graue Geist-Arm $q_d$. Bei $t = 0$ startet die Bewegung, bei $t_f = ${n(A.tf)}$ s ist der Spline zu Ende.`),
          guess,
          player,
          limSel,
          ui.callout("achtung", "Im Bericht (Abb. <code>proj1_track.png</code>) beginnt die Bewegung bei $t = 1$ s. Hier ist $t = 0$ der Start, davor siehst du 0.5 s Vorlauf."),
          ui.quiz({
            question: `Das größte Drehmoment im Lauf ist ${ui.fmt(A.maxTau[0].value, 1)} Nm an Gelenk 1. Wann tritt es auf?`,
            options: ["nach $t_f$, wenn der Arm am Ziel steht und nur noch $\\tau = G$ wirkt", "beim Anfahren bei $t = 0$", "in der Mitte der Fahrt"],
            correct: 0,
            hints: ["", "Schau in den unteren Plot: bei $t = 0$ ist $|\\tau_1|$ noch etwa 43 Nm.", "Zieh den Cursor im Drehmoment-Plot nach rechts."],
            explain: "Ab $t_f$ ist $\\tau_1$ konstant. Das ist die Schwerkraft in der Zielstellung: der Arm ist dort weiter ausgestreckt als in der Nullstellung. Die Grenze 156.4 Nm ist weit weg.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pq.el,
          pe.el,
          ptau.el,
          ui.card({ title: "Werte am Cursor" }, readout),
          ui.callout("beobachtung", `Folgefehler zwischen Start und $t_f$ höchstens ${A.maxErr.map((e) => ui.fmt(e, 4)).join(" / ")} rad. Größtes $|\\tau|$: ${A.maxTau.map((m) => ui.fmt(m.value, 1)).join(" / ")} Nm; bei Gelenk 1 liegt es ab etwa $t = ${n(A.maxTau[0].t)}$ s an, also in der Float-Phase.`),
          ui.callout("bericht", "Teil B, Task 2 (c): „$q$ and $q_d$ lie on top of each other. The error is always below 0.01 rad. The largest torque is 55.5 Nm at joint 1, which is far below the limit of 156.4 Nm.“")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "nach-tf",
      title: "Was nach t_f passiert",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const run = await loadProj1(ctx);
        if (!run) return;
        const A = analyse(run, kin);
        const tA = 1.8, tB = run.tEnd;
        robot.setJoints(run.qAt(tA));
        robot.setGhost(run.qAt(tA), { opacity: 0.3 });
        const vm = [{ x: A.tf, label: "t_f: Float" }];
        const onCursor = (t) => player.seek(t);
        const pe = plot.create({
          height: 160,
          xLabel: "t [s]",
          yLabel: "q − q_d [rad]",
          xRange: [tA, tB],
          series: [0, 1, 2].map((j) => ({ id: "e" + j, label: "Gelenk " + (j + 1), color: C.joint[j], x: run.t, y: A.err[j] })),
          vMarkers: vm,
          cursor: true,
          onCursor,
        });
        const pdq = plot.create({
          height: 140,
          xLabel: "t [s]",
          yLabel: "q̇ [rad/s]",
          xRange: [tA, tB],
          series: [0, 1, 2].map((j) => ({ id: "d" + j, label: "q̇" + (j + 1), color: C.joint[j], x: run.t, y: run.dq[j] })),
          vMarkers: vm,
          cursor: true,
          onCursor,
        });
        const ptau = plot.create({
          height: 150,
          xLabel: "t [s]",
          yLabel: "τ [Nm]",
          xRange: [tA, tB],
          series: [0, 1, 2].map((j) => ({ id: "t" + j, label: "τ" + (j + 1), color: C.joint[j], x: run.t, y: run.tau[j] })),
          vMarkers: vm,
          cursor: true,
          onCursor,
        });
        const table = ui.valueTable({
          head: ["", "Gelenk 1", "Gelenk 2", "Gelenk 3"],
          colColors: [null, ...C.joint],
          rows: [
            ["Restfehler $q - q_d$ [rad]", "", "", ""],
            ["P-Term, falls PD weiterliefe [Nm]", 0, 0, 0],
            ["P-Term bei Float [Nm]", 0, 0, 0],
          ],
        });
        const phase = ui.h("div", { class: "crumb" });
        const player = ui.player({
          t0: tA,
          t1: tB,
          onTime: (t) => {
            const s = run.sample(t);
            robot.setJoints(s.q);
            poseGhost(robot, s.qd, { opacity: 0.3 });
            [pe, pdq, ptau].forEach((p) => p.setCursor(t));
            phase.textContent = `t = ${ui.fmt(t)} s: ` + (t <= A.tf ? "Spline läuft, PD-Regler mit G" : "Float, τ = G");
            for (let j = 0; j < 3; j++) {
              const e = s.q[j] - s.qd[j];
              table.setCell(0, j + 1, ui.fmt(e, 4)).setCell(1, j + 1, -A.kp[j] * e).setCell(2, j + 1, 0);
            }
          },
        });
        const iEnd = run.n - 1;

        const guess = ui.predict({
          question: "Nach $t_f$ schaltet der Regler auf Float ($\\tau = G$), wie es das Blatt verlangt. Was macht der Arm dann?",
          options: ["Er bleibt stehen, der kleine Restfehler bleibt.", "Er fährt den Restfehler noch aus.", "Er fällt herunter."],
          correct: 0,
          answer: [
            ui.p("Float gleicht nur die Schwerkraft aus. Es hat keinen Positions- und keinen Geschwindigkeitsterm, zieht den Arm also nicht zum Ziel und bremst nicht aktiv."),
            ui.p("Der Arm bleibt trotzdem stehen: Der Spline endet mit Geschwindigkeit 0, bei $t_f$ steht der Arm fast still, und die Reibung stoppt den Rest. Der kleine Fehler vom Ende des Splines bleibt (unter 0.01 rad)."),
          ],
          onReveal: () => {
            player.seek(tA);
            player.play();
          },
        });

        ctx.text.append(
          ui.p("Das Blatt sagt: dem Spline bis $t_f$ folgen, „and afterwards switch to float control“. In eurem Code begrenzt <code>min(…, spline.tf)</code> die Zeit, also bleiben $q_d$ und $\\dot q_d$ nach $t_f$ am Ende des Splines stehen: Zielwinkel und Geschwindigkeit 0. Danach kommt Float."),
          guess,
          player,
          phase,
          ui.quiz({
            question: "Warum bleibt der Arm nach $t_f$ trotzdem stehen?",
            options: ["Der Spline endet mit Geschwindigkeit 0, und die Reibung stoppt den Rest.", "Float bremst den Arm aktiv ab.", "Float zieht den Arm zum Ziel."],
            correct: 0,
            hints: ["", "Float hat keinen Geschwindigkeitsterm: $\\tau = G$.", "Float hat keinen Positionsterm, der Restfehler bleibt ja stehen."],
            explain: "So steht es im Bericht. Im mittleren Plot ist $\\dot q$ ab $t_f$ null, im oberen bleibt der Fehler konstant.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pe.el,
          pdq.el,
          ptau.el,
          ui.card({ title: "Würde ein PD-Regler noch ziehen?" }, table),
          ui.callout("beobachtung", `Am Ende der Aufnahme ist der Restfehler ${[0, 1, 2].map((j) => ui.fmt(A.err[j][iEnd], 4)).join(" / ")} rad. Ein weiterlaufender PD-Regler würde mit $-k_p(q - q_d)$ = ${[0, 1, 2].map((j) => ui.fmt(-A.kp[j] * A.err[j][iEnd], 1)).join(" / ")} Nm ziehen; Float zieht mit 0 Nm. Das Drehmoment ist ab $t_f$ konstant, $\\tau = G$.`),
          ui.row(
            ctx.code.show({ file: "control.cpp", from: "void followSpline", mark: ["double t = min(gv.curTime - spline.t0, spline.tf);", "if (gv.curTime - spline.t0 > spline.tf)", "floatControl(gv);", "return;"] }),
            ctx.code.show({ file: "control.cpp", from: "void floatControl", mark: ["gv.tau = gv.G;"] })
          ),
          ui.callout("bericht", "Teil B, Task 2 (c), letzter Absatz: „After $t_f$ the controller is in float mode. Float only compensates gravity ($\\tau = G$). It has no position term and no velocity term, so it does not pull the arm to the goal and it does not actively stop a remaining motion.“")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "gains",
      title: "Warum die Gains so hoch sein dürfen",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const run = await loadProj1(ctx);
        if (!run) return;
        const A = analyse(run, kin);
        const STEP = (10 * PI) / 180; // jump of the desired angle in A1 (10 degrees)
        const KPMAX = [5000, 2500, 600];
        let J = 0;
        const kp = A.kp.slice();
        robot.setJoints(kin.PROJ1_GOAL);

        const p = plot.create({
          height: 210,
          xLabel: "k_p",
          yLabel: "P-Term |k_p·e| [Nm]",
          series: [
            { id: "jump", label: "Sprung 0.17 rad (A1)", color: C.warn, x: [], y: [] },
            { id: "track", label: "Folgefehler proj1", color: C.actual, x: [], y: [] },
          ],
          hLines: [],
          legendValues: false,
        });
        const table = ui.valueTable({
          head: ["", "Fehler $e$ [rad]", "$k_p \\cdot e$ [Nm]", "$\\tau_{\\max}$ [Nm]", ""],
          rows: [
            ["Sprung wie in A1", 0, 0, 0, ""],
            ["Spline (proj1)", 0, 0, 0, ""],
          ],
        });
        function update() {
          const xmax = KPMAX[J];
          const xs = [0, xmax];
          p.setXRange([0, xmax]);
          p.setData("jump", xs, xs.map((k) => k * STEP));
          p.setData("track", xs, xs.map((k) => k * A.maxErr[J]));
          p.setHLines([{ y: kin.TAU_MAX[J], label: `τmax,${J + 1} = ${kin.TAU_MAX[J]}`, color: C.warn }]);
          p.setYRange([0, Math.max(kin.TAU_MAX[J] * 1.3, xmax * STEP * 1.05)]);
          p.setPoint("a", kp[J], kp[J] * STEP, { color: C.warn, label: ui.fmt(kp[J] * STEP, 0) + " Nm" });
          p.setPoint("b", kp[J], kp[J] * A.maxErr[J], { color: C.actual, label: ui.fmt(kp[J] * A.maxErr[J], 1) + " Nm" });
          const r = [
            [STEP, kp[J] * STEP],
            [A.maxErr[J], kp[J] * A.maxErr[J]],
          ];
          r.forEach(([e, tau], i) => {
            table.setCell(i, 1, ui.fmt(e, 4)).setCell(i, 2, tau).setCell(i, 3, kin.TAU_MAX[J]).setCell(i, 4, badge(ui, tau <= kin.TAU_MAX[J], tau <= kin.TAU_MAX[J] ? "unter der Grenze" : "zu groß"));
          });
        }
        const kpSlider = ui.slider({ label: "k_p", min: 0, max: KPMAX[J], step: 10, value: kp[J], digits: 0, color: C.joint[J], onInput: (v) => ((kp[J] = v), update()) });
        const jointSel = ui.segmented({
          options: [0, 1, 2].map((j) => ({ value: j, label: `Gelenk ${j + 1}` })),
          value: J,
          onChange: (v) => {
            J = v;
            jointSel.value = v;
            kpSlider.input.max = KPMAX[J];
            kpSlider.input.style.setProperty("--accent", C.joint[J]);
            const lab = kpSlider.querySelector(".ui-slider-label");
            if (lab) lab.style.color = C.joint[J];
            kpSlider.set(kp[J]);
            update();
          },
        });

        const guess = ui.predict({
          question: "Nimm $k_p = 3000$ (Gelenk 1 bei proj1) und einen Sprung des Sollwinkels um 0.17 rad ($10^\\circ$) wie in A1. Wie groß wäre der P-Term am Anfang?",
          options: ["rund 520 Nm, weit über $\\tau_{\\max,1} = 156.4$ Nm", "rund 50 Nm", "rund 5 Nm"],
          correct: 0,
          answer: `$3000 \\cdot ${n(STEP, 4)} = ${n(3000 * STEP, 0)}$ Nm. Bei proj1 ist der Fehler aber nie größer als ${ui.fmt(A.maxErr[0], 4)} rad, also $3000 \\cdot ${n(A.maxErr[0], 4)} = ${n(3000 * A.maxErr[0], 1)}$ Nm.`,
        });

        ctx.text.append(
          ui.p("Eure Gains für <code>njtrack</code> und <code>proj1</code> sind $k_p = 3000/1350/300$ und $k_v = 245/70/21$, von Hand im Simulator getunt. Das ist viel mehr als in Assignment 1. Warum geht das, ohne dass das Drehmoment über $\\tau_{\\max}$ steigt?"),
          guess,
          ui.p("Der P-Term ist $k_p \\cdot e$. Vergleiche den Fehler $e$ nach einem Sprung wie in A1 mit dem größten Folgefehler, den proj1 wirklich hatte."),
          jointSel,
          kpSlider,
          ui.quiz({
            question: "Warum dürfen die Gains in B2 viel höher sein als in A1?",
            options: ["$q_d$ ändert sich langsam und springt nicht, der Fehler bleibt klein.", "Der Simulator begrenzt das Drehmoment.", "Die Gelenke sind in A2 leichter."],
            correct: 0,
            hints: ["", "Die torque limits sind beim Testen aus, und im Code wird nichts begrenzt (das verbietet das Blatt).", "Es ist derselbe Arm im selben Simulator."],
            explain: "Bericht: „The desired angle changes slowly here and does not jump, so the error stays small and the torque does not get too large.“",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          p.el,
          ui.card({ title: "P-Term für das gewählte Gelenk" }, table),
          ui.callout("beobachtung", "Die Rechnung $k_p \\cdot e$ zeigt nur den P-Term. Sie erklärt aber, warum ein großer Sprung mit hohem $k_p$ sofort über $\\tau_{\\max}$ läge, ein langsamer Spline dagegen nicht."),
          ui.callout("bericht", "Teil B, Task 2 (c): „Gains: $k_p = [3000,\\ 1350,\\ 300]^T$, $k_v = [245,\\ 70,\\ 21]^T$ … They can be much higher than in assignment 1.“"),
          ui.callout("code", "Die Gains stehen nie im Code, nur <code>gv.kp</code> und <code>gv.kv</code>. Gespeichert sind sie in <code>gains_1.txt</code> (Block NJTRACK und PROJ1).")
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "code",
      title: "Rundgang durch den Code",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const n = ui.num;
        robot.setModel("sim");
        const goal = kin.PROJ1_GOAL;
        const per = kin.tfPerJoint([0, 0, 0], goal);
        const traj = kin.jointTrajectory([0, 0, 0], goal);
        robot.setJoints([0, 0, 0]);
        robot.setGhost(goal, { opacity: 0.3 });
        const vec = (arr, d = 2) => `(${arr.map((v) => n(v, d)).join(",\\ ")})`;

        const STOPS = [
          {
            title: "Struct und globale Variable",
            code: [{ from: "struct CubicSpline", to: "CubicSpline spline;", mark: ["CubicSpline spline;"] }],
            text: "Das Struct steht so im Blatt. <code>spline</code> ist <b>global</b>: <code>initNjtrackControl()</code> rechnet den Spline einmal, <code>njtrackControl()</code> liest ihn in jedem Takt. Global und statisch passt auch zu den Coding-Regeln (kein <code>new</code>).",
            live: () => `t_0 = \\texttt{gv.curTime beim Start}, \\quad t_f = ${n(traj.tf)}\\ \\text{s}`,
          },
          {
            title: "computeTf: beide Grenzen pro Gelenk",
            code: [{ from: "double computeTf", mark: ["double distance", "double tf_velocity", "double tf_acceleration", "tf = max(tf, max(tf_velocity, tf_acceleration));"] }],
            text: "Für jedes Gelenk: Strecke $|\\Delta q|$, dann die zwei Grenzen aus der Herleitung (<code>1.5</code> ist $\\frac{3}{2}$). <code>max</code> merkt sich den größten Wert. Die Grenzen kommen aus <code>gv.dqmax</code> und <code>gv.ddqmax</code>, nicht hart codiert.",
            live: () =>
              `\\begin{aligned} \\texttt{distance} &= ${vec(per.map((p) => p.distance))} \\\\ \\texttt{tf\\_velocity} &= ${vec(per.map((p) => p.tfVelocity))} \\\\ \\texttt{tf\\_acceleration} &= ${vec(per.map((p) => p.tfAcceleration))} \\\\ \\texttt{tf} &= ${n(traj.tf)} \\end{aligned}`,
          },
          {
            title: "computeSpline: Startzeit und Dauer",
            code: [{ from: "void computeSpline", mark: ["spline.t0 = gv.curTime;", "spline.tf = computeTf(gv);"] }],
            text: "Zuerst die Startzeit $t_0$ aus <code>gv.curTime</code> und <b>ein</b> $t_f$ für alle Gelenke. Das Blatt verlangt, <code>computeTf()</code> von hier aus aufzurufen.",
            live: () => `\\texttt{spline.tf} = ${n(traj.tf)}\\ \\text{s}`,
          },
          {
            title: "computeSpline: die vier Parameter",
            code: [{ from: "void computeSpline", mark: ["PrVector distance = gv.qd - gv.q;", "spline.a0 = gv.q;", "spline.a1 = PrVector(gv.dof);", "spline.a2 = distance", "spline.a3 = distance", "} else {", "spline.a2 = PrVector(gv.dof);", "spline.a3 = PrVector(gv.dof);"] }],
            text: "$a_0 = q(t_0)$, $a_1 = 0$ (<code>PrVector(gv.dof)</code> ist ein Nullvektor), $a_2 = \\frac{3}{t_f^2}\\Delta q$, $a_3 = -\\frac{2}{t_f^3}\\Delta q$. Der <code>else</code>-Zweig setzt $a_2 = a_3 = 0$, damit es keine Division durch null gibt, wenn der Arm schon am Ziel steht.",
            live: () => {
              const c = traj.coeffs;
              return `\\begin{aligned} a_0 &= ${vec(c.map((x) => x[0]))} \\\\ a_1 &= ${vec(c.map((x) => x[1]))} \\\\ a_2 &= ${vec(c.map((x) => x[2]))} \\\\ a_3 &= ${vec(c.map((x) => x[3]))} \\end{aligned}`;
            },
          },
          {
            title: "Die Init-Funktionen",
            code: [
              { from: "void initNjtrackControl", mark: ["computeSpline(gv);"] },
              { from: "void initProj1Control", mark: ["gv.qd[0] = toRad(5.5);", "gv.qd[1] = toRad(55.4);", "gv.qd[2] = toRad(-60.8);", "computeSpline(gv);"] },
            ],
            text: "<code>njtrack</code> nimmt das Ziel aus der GUI. <code>proj1</code> setzt <code>gv.qd</code> vorher fest auf $(5.5^\\circ, 55.4^\\circ, -60.8^\\circ)$, umgerechnet mit <code>toRad</code>. Danach rufen beide dieselbe Funktion <code>computeSpline()</code>.",
            live: () => `q_d = ${vec(goal, 3)}\\ \\text{rad}`,
          },
          {
            title: "followSpline: Sollwerte für diesen Takt",
            code: [{ from: "void followSpline", mark: ["double t = min(gv.curTime - spline.t0, spline.tf);", "gv.qd = spline.a0", "gv.dqd = spline.a1"] }],
            text: "Zeit seit dem Start, mit <code>min</code> auf $t_f$ begrenzt. Spline und Ableitung auswerten und in <code>gv.qd</code> und <code>gv.dqd</code> schreiben. Nach $t_f$ stehen dort also das Ziel und die Geschwindigkeit 0.",
            live: () => {
              const e = traj.at(1.0);
              return `t = 1.00\\ \\text{s}: \\quad q_d = ${vec(e.qd)}, \\quad \\dot q_d = ${vec(e.dqd)}`;
            },
          },
          {
            title: "followSpline: Float oder Regelgesetz",
            code: [{ from: "void followSpline", mark: ["if (gv.curTime - spline.t0 > spline.tf)", "floatControl(gv);", "return;", "gv.tau = -gv.kp"] }],
            text: "Ist $t_f$ vorbei, übernimmt <code>floatControl()</code> ($\\tau = G$). Sonst das Regelgesetz aus dem Blatt. <code>*</code> zwischen <code>PrVector</code>s ist elementweise, jedes Gelenk hat sein eigenes $k_p$ und $k_v$.",
            live: () => "\\tau = -k_p\\,(q - q_d) - k_v\\,(\\dot q - \\dot q_d) + G",
          },
          {
            title: "Die Regler selbst",
            code: [
              { from: "void njtrackControl", mark: ["followSpline(gv);"] },
              { from: "void proj1Control", mark: ["followSpline(gv);"] },
            ],
            text: "<code>njtrackControl()</code> und <code>proj1Control()</code> rufen nur <code>followSpline()</code> auf. Der Unterschied liegt allein in der Init-Funktion: woher das Ziel kommt.",
            live: () => `t_f^{\\,proj1} = ${n(traj.tf)}\\ \\text{s}`,
          },
        ];

        let k = 0;
        const head = ui.h("div", { class: "crumb" });
        const title = ui.h("h3", { class: "ui-heading" });
        const body = ui.h("div");
        const liveTex = ui.tex("", { display: true });
        const codeBox = ui.h("div", { style: { display: "grid", gap: "12px" } });
        const prev = ui.button("← vorige Stelle", () => go(k - 1));
        const next = ui.button("nächste Stelle →", () => go(k + 1), { variant: "primary" });
        function go(i) {
          k = Math.max(0, Math.min(STOPS.length - 1, i));
          const s = STOPS[k];
          head.textContent = `Stelle ${k + 1} von ${STOPS.length}`;
          title.textContent = s.title;
          body.innerHTML = ui.rich(s.text);
          liveTex.set(s.live());
          codeBox.textContent = "";
          s.code.forEach((c) => codeBox.append(ctx.code.show(Object.assign({ file: "control.cpp" }, c))));
          prev.disabled = k === 0;
          next.disabled = k === STOPS.length - 1;
        }

        ctx.text.append(
          ui.p("Jetzt gehst du den abgegebenen Code einmal von oben nach unten durch. Die markierten Zeilen gehören zur jeweiligen Stelle, die Zahlen darunter sind die Werte für proj1."),
          ui.card({}, head, title, body, ui.buttons(prev, next)),
          ui.quiz({
            question: "Wozu dient der <code>else</code>-Zweig in <code>computeSpline()</code>?",
            options: [
              "Er verhindert eine Division durch null, wenn der Arm schon am Ziel steht ($t_f = 0$).",
              "Er schaltet nach $t_f$ auf Float.",
              "Er begrenzt das Drehmoment.",
            ],
            correct: 0,
            hints: ["", "Das macht das <code>if</code> in <code>followSpline()</code>.", "Drehmomente werden im Code nie begrenzt, das verbietet das Blatt."],
            explain: "Bei $\\Delta q = 0$ für alle Gelenke liefert <code>computeTf()</code> 0, und $\\frac{3}{t_f^2}$ wäre nicht definiert. Dann bleibt der Spline konstant.",
            onSolved: ctx.done,
          }),
          ui.presentation({ items: PRES })
        );
        ctx.board.append(codeBox, ui.card({ title: "Werte für proj1 (Start in der Nullstellung)" }, liveTex), ui.callout("bericht", "Teil B, Task 2 (a) bis (c). Die Zeilennummern stimmen mit der abgegebenen <code>control.cpp</code> überein."));
        go(0);
      },
    },
  ],
};
