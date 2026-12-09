// Chapter 8: parabolic blends for the circle angle beta (task C4, proj3Control).
const R = String.raw;
const OMEGA = (2 * Math.PI) / 5; // CIRCLE_ANGULAR_VELOCITY
const ACC = (2 * Math.PI) / 25; // CIRCLE_ANGULAR_ACCELERATION
const TOTAL = 6 * Math.PI; // CIRCLE_TOTAL_ANGLE
const TB = OMEGA / ACC; // 5 s
const TF = TOTAL / OMEGA + TB; // 20 s
const VIEW = [[-0.1, -0.15], [1.0, 0.85]];
const BLEND_COLOR = "#d98c1f";
const LINEAR_COLOR = "#5b8fd6";
const PHASES = ["blend1", "linear", "blend2", "hold"];
const PHASE_LABEL = { before: "vor dem Start", blend1: "Blend 1", linear: "linearer Teil", blend2: "Blend 2", hold: "Halten" };

// ---------------------------------------------------------------------------
// local helpers

// the hand trace would draw a straight line across a jump in time (seeking), so clear it then
let lastTraceT = null;
function guardTrace(robot, t) {
  if (lastTraceT !== null && Math.abs(t - lastTraceT) > 0.25) robot.clearTrace();
  lastTraceT = t;
}
// ---------------------------------------------------------------------------

function circlePoints(kin, n = 120) {
  const pts = [];
  for (let k = 0; k < n; k++) pts.push(kin.circleTarget((2 * Math.PI * k) / n).xd.slice(0, 2));
  return pts;
}

// simulator model, view on arm and circle, dashed circle as desired path
function setupStage(ctx) {
  const { robot, kin, ui } = ctx;
  robot.setModel("sim");
  robot.fitView(VIEW[0], VIEW[1]);
  robot.addPath({ points: circlePoints(kin), color: ui.COLORS.desired, dashed: true, closed: true, width: 2, frame: "sim" });
}

// continuous angle (removes the 2 pi jumps of atan2); NaN stays NaN
function unwrap(values) {
  const out = new Array(values.length);
  let offset = 0, prev = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) {
      out[i] = NaN;
      continue;
    }
    if (prev !== null) {
      if (v - prev > Math.PI) offset -= 2 * Math.PI;
      else if (v - prev < -Math.PI) offset += 2 * Math.PI;
    }
    out[i] = v + offset;
    prev = v;
  }
  return out;
}

// circle angle around the center from the recorded positions (actual) or desired positions
function betaFromRun(run, kin, which) {
  const [cx, cy] = kin.CIRCLE.center;
  const raw = run.t.map((_, i) => {
    if (which === "xd" && Number.isNaN(run.error(i))) return NaN;
    const src = which === "xd" ? run.xd : run.x;
    return Math.atan2(src[1][i] - cy, src[0][i] - cx);
  });
  return unwrap(raw);
}

// central difference over +-half samples
function derivative(t, y, half = 2) {
  const n = t.length;
  return t.map((_, i) => {
    const a = Math.max(0, i - half), b = Math.min(n - 1, i + half);
    if (!Number.isFinite(y[a]) || !Number.isFinite(y[b]) || b === a) return NaN;
    return (y[b] - y[a]) / (t[b] - t[a]);
  });
}

// moving average over k samples (only finite values)
function smooth(y, k = 5) {
  const h = Math.floor(k / 2);
  return y.map((v, i) => {
    if (!Number.isFinite(v)) return NaN;
    let s = 0, c = 0;
    for (let j = i - h; j <= i + h; j++) if (j >= 0 && j < y.length && Number.isFinite(y[j])) (s += y[j]), c++;
    return s / c;
  });
}

// curve of the profile for given omega / acc on [0, tEnd]
function profileCurves(kin, omega, acc, tEnd, dt = 0.02) {
  const t = [], b = [], v = [], a = [];
  for (let x = 0; x <= tEnd + 1e-9; x += dt) {
    const p = kin.blendProfile(x, omega, acc, TOTAL);
    t.push(x);
    b.push(p.beta);
    v.push(p.dbeta);
    a.push(p.ddbeta);
  }
  return { t, b, v, a };
}

// stripes under a curve that look like a filled area: f(x) from x0 to x1
function stripes(f, x0, x1, step = 0.05) {
  const xs = [], ys = [];
  for (let x = x0; x <= x1 + 1e-9; x += step) {
    xs.push(x, x, NaN);
    ys.push(0, f(x), NaN);
  }
  return { x: xs, y: ys };
}

function blendMarkers(tb = TB, tf = TF) {
  return [
    { x: tb, label: "t_b" },
    { x: tf - tb, label: "t_f − t_b" },
    { x: tf, label: "t_f" },
  ];
}

// line elements of a code view by line number (after el.ready)
function codeLines(view) {
  const map = new Map();
  view.querySelectorAll(".cv-line").forEach((el) => {
    const nr = Number(el.querySelector(".cv-num").textContent);
    map.set(nr, el);
  });
  return map;
}

function paintLines(map, lines, on) {
  for (const ln of lines) {
    const el = map.get(ln);
    if (!el) continue;
    el.style.background = on ? "var(--accent-soft)" : "";
    el.style.boxShadow = on ? "inset 3px 0 0 var(--accent)" : "";
  }
}

function range(a, b) {
  const out = [];
  for (let k = a; k <= b; k++) out.push(k);
  return out;
}

// highlight one row of a valueTable
function markRow(table, index) {
  Array.from(table.tBodies[0].rows).forEach((tr, i) => {
    tr.style.background = i === index ? "var(--accent-soft)" : "";
    tr.style.boxShadow = i === index ? "inset 3px 0 0 var(--accent)" : "";
  });
}

function loadError(ctx, err) {
  if (!ctx.active) return;
  ctx.text.append(ctx.ui.callout("achtung", "Die Aufnahme konnte nicht geladen werden: " + err.message));
}

// ---------------------------------------------------------------------------
// chapter
// ---------------------------------------------------------------------------

export default {
  id: "k8",
  title: "Parabolic Blends",
  kurz: "Sanft anfahren und bremsen (proj3)",
  aufgabe: "C4",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "problem",
      title: "Das Problem aus proj2: der Sprung beim Start",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.text.append(ui.p("Lade die Aufnahme <code>proj2</code> …"));
        let run;
        try {
          run = await ctx.data.loadRun("proj2");
        } catch (err) {
          return loadError(ctx, err);
        }
        if (!ctx.active) return;
        ctx.text.textContent = "";

        const kv = 280;
        // desired velocity like proj2Control/setCircleTarget, measured velocity from the recording
        const dxd = run.t.map((t) => (t >= 0 ? kin.circleTarget(OMEGA * t, OMEGA).dxd : [0, 0, 0]));
        const vDes = dxd.map((v) => Math.hypot(v[0], v[1]));
        const vAct = run.t.map((_, i) => Math.hypot(run.dx[0][i], run.dx[1][i]));
        const fD = run.t.map((_, i) => kv * Math.hypot(run.dx[0][i] - dxd[i][0], run.dx[1][i] - dxd[i][1]));

        robot.setJoints(run.qAt(run.tStart));
        robot.setTrace(true, { color: C.actual });
        const target = robot.addMarker({ at: kin.circleTarget(0).xd.slice(0, 2), color: C.desired, label: "x_d", frame: "sim" });

        const xr = [-0.5, 2.5];
        const vPlot = plot.create({
          height: 150, xLabel: "t [s]", yLabel: "|ẋ| [m/s]", xRange: xr,
          series: [
            { id: "vd", label: "Soll |ẋ_d|", color: C.desired, dash: [6, 4], x: run.t, y: vDes },
            { id: "v", label: "Ist |ẋ|", color: C.actual, x: run.t, y: vAct },
          ],
          vMarkers: [{ x: 0, label: "Start" }],
          cursor: true, onCursor: (t) => player.seek(t),
        });
        const tPlot = plot.create({
          height: 160, xLabel: "t [s]", yLabel: "τ₁ [Nm]", xRange: xr,
          series: [{ id: "tau", label: "τ₁ proj2", color: C.joint[0], x: run.t, y: run.tau[0] }],
          hLines: [{ y: -kin.TAU_MAX[0], label: "−τmax,1 = −156.4", color: C.warn }],
          vMarkers: [{ x: 0, label: "Start" }],
          cursor: true, onCursor: (t) => player.seek(t),
        });
        const live = ui.tex("", { display: true });
        const liveTau = ui.tex("", { display: true });

        const player = ui.player({
          t0: run.tStart, t1: 2.5, speeds: [0.1, 0.25, 0.5, 1], speed: 0.25,
          onTime: (t) => {
            guardTrace(robot, t);
            const s = run.sample(t);
            const i = run.nearestIndex(t);
            robot.setJoints(s.q);
            if (!Number.isNaN(s.xd[0])) target.set({ at: [s.xd[0], s.xd[1]] });
            vPlot.setCursor(t);
            tPlot.setCursor(t);
            live.set(R`|F_D| = k_v\,|\dot x - \dot x_d| = 280 \cdot ${ui.num(Math.hypot(run.dx[0][i] - dxd[i][0], run.dx[1][i] - dxd[i][1]), 3)} = ${ui.num(fD[i], 1)}\ \text{N}`);
            liveTau.set(R`t = ${ui.num(t)}\ \text{s}:\quad |\dot x_d| = ${ui.num(vDes[i])}\ \text{m/s},\quad \tau_1 = ${ui.num(run.tau[0][i], 1)}\ \text{Nm}`);
          },
        });

        ctx.text.append(
          ui.p(R`In <code>proj2Control</code> wächst $\beta = \dot\beta\,t$ ab $t = 0$ sofort mit voller Geschwindigkeit $\dot\beta = \frac{2\pi}{5}$. Der Arm steht aber noch still.`),
          ui.predict({
            question: R`Wo liegt die größte Spitze des Drehmoments $\tau_1$ an Gelenk 1?`,
            options: ["genau beim Start", "oben auf dem Kreis", R`$\tau_1$ bleibt etwa gleich groß`],
            correct: 0,
            answer: R`Beim Start springt die Soll-Geschwindigkeit (desired velocity) von 0 auf $r\dot\beta = 0.25$ m/s. Der D-Anteil (D-term) $-k_v(\dot x - \dot x_d)$ sieht sofort einen großen Fehler, $\tau_1$ geht auf ${ui.num(run.maxTorque(0, 0, 5), 0)}$ Nm. Spiel es langsam ab.`,
            onReveal: () => {
              player.seek(-0.2);
              player.play();
            },
          }),
          player,
          ui.quiz({
            question: "Welcher Teil des Regelgesetzes erzeugt die Spitze am Start?",
            options: [R`der P-Anteil $-k_p(x - x_d)$`, R`der D-Anteil $-k_v(\dot x - \dot x_d)$`, R`die Schwerkraftkompensation $G$`],
            correct: 1,
            hints: [R`Am Start liegt $x$ nur wenige mm neben $x_d$, der Positionsfehler ist klein.`, "", R`$G$ hängt nur von $q$ ab. Die Gelenke springen nicht.`],
            explain: R`$\dot x_d$ springt, $\dot x$ nicht. Genau dieses Problem löst C4.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          vPlot.el,
          tPlot.el,
          ui.card({ title: R`D-Anteil der Kraft an der Zeitmarke ($k_v = 280$ für $x$, $y$)` }, live, liveTau),
          ui.callout("bericht", "Teil C, Task 3: Die größten Werte sind 116 Nm an Gelenk 1 (Grenze 156.4), und zwar direkt am Start, weil die Soll-Geschwindigkeit von 0 auf 0.25 m/s springt."),
          ui.row(
            ctx.code.show({ file: "control.cpp", from: "void proj2Control", mark: ["double beta = CIRCLE_ANGULAR_VELOCITY"], title: "proj2: β wächst ab t = 0 linear" }),
            ctx.code.show({ file: "control.cpp", from: "void operationalSpaceControl", mark: ["PrVector F ="], title: "Regelgesetz aus C2" })
          )
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "idee",
      title: "Die Idee: anfahren, fahren, bremsen",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const target = robot.addMarker({ at: kin.circleTarget(0).xd.slice(0, 2), color: C.desired, label: "x_d", frame: "sim" });
        ctx.data.loadRun("proj3").then((run) => ctx.active && robot.setJoints(run.qAt(0)), () => {});

        const state = { omega: OMEGA, acc: ACC };
        let player = null;
        const playerSlot = ui.h("div");

        const mk = (yLabel, id, label, color) =>
          plot.create({ height: 120, xLabel: "t [s]", yLabel, series: [{ id, label, color, x: [], y: [] }], cursor: true, onCursor: (t) => player && player.seek(t) });
        const pB = mk("β [rad]", "b", "β(t)", C.actual);
        const pV = mk("β̇ [rad/s]", "v", "β̇(t)", C.actual);
        const pA = mk("β̈ [rad/s²]", "a", "β̈(t)", C.actual);
        pV.addSeries({ id: "p2", label: "proj2: β̇ springt", color: C.warn, dash: [5, 4], x: [], y: [] });
        pV.setVisible("p2", false);
        const live = ui.tex("", { display: true });

        function update() {
          const { omega, acc } = state;
          const { tb, tf } = kin.blendTimes(omega, acc, TOTAL);
          const tEnd = tf + 2;
          const c = profileCurves(kin, omega, acc, tEnd);
          for (const p of [pB, pV, pA]) {
            p.setXRange([0, tEnd]);
            p.setVMarkers(blendMarkers(tb, tf));
          }
          pB.setData("b", c.t, c.b);
          pV.setData("v", c.t, c.v);
          pA.setData("a", c.t, c.a);
          pV.setData("p2", [0, 0, tf, tf], [0, omega, omega, 0]);
          live.set(R`t_b = \frac{\dot\beta}{\ddot\beta} = \frac{${ui.num(omega)}}{${ui.num(acc, 3)}} = ${ui.num(tb)}\ \text{s},\qquad t_f = \frac{\beta_f}{\dot\beta} + t_b = \frac{6\pi}{${ui.num(omega)}} + ${ui.num(tb)} = ${ui.num(tf)}\ \text{s}`);
          if (player) player.pause();
          player = ui.player({
            t0: 0, t1: tEnd, speeds: [1, 2, 4], speed: 2,
            onTime: (t) => {
              const p = kin.blendProfile(t, omega, acc, TOTAL);
              target.set({ at: kin.circleTarget(p.beta).xd.slice(0, 2) });
              [pB, pV, pA].forEach((pl) => pl.setCursor(t));
            },
          });
          playerSlot.replaceChildren(player);
        }

        const sOmega = ui.slider({ label: R`\dot\beta`, min: 0.6, max: 1.6, step: 0.01, value: OMEGA, unit: "rad/s", onInput: (v) => ((state.omega = v), update()) });
        const sAcc = ui.slider({ label: R`\ddot\beta`, min: 0.15, max: 1, step: 0.01, value: ACC, unit: "rad/s²", color: C.force, digits: 2, onInput: (v) => ((state.acc = v), update()) });
        const reset = ui.button("Werte des Blatts: 2π/5 und 2π/25", () => {
          state.omega = OMEGA;
          state.acc = ACC;
          sOmega.set(OMEGA);
          sAcc.set(ACC);
          update();
        }, { variant: "small" });
        const cmp = ui.toggle({ label: "proj2 zum Vergleich einblenden", onChange: (on) => pV.setVisible("p2", on) });

        ctx.text.append(
          ui.p(R`Die Lösung aus Tutorial 6: Man teilt die Bahn für $\beta$ in drei Teile. Erst ein <b>Blend</b> mit konstanter Beschleunigung, dann ein <b>linearer Teil</b> (linear segment) mit konstanter Geschwindigkeit, dann ein Blend, der bis 0 bremst. Im Blend ist $\beta$ eine Parabel, daher der Name <b>Parabolic Blends</b>.`),
          ui.p(R`Stell die Reisegeschwindigkeit $\dot\beta$ und die Beschleunigung $\ddot\beta$ ein. Beobachte $t_b$ und $t_f$. Der graue Punkt am Arm ist nur der Sollwert $x_d$.`),
          sOmega,
          sAcc,
          ui.buttons(reset),
          cmp,
          playerSlot,
          ui.quiz({
            question: R`Du verdoppelst $\ddot\beta$. Was passiert mit der Blendzeit (blend time) $t_b$?`,
            options: ["sie wird halb so lang", "sie wird doppelt so lang", "sie bleibt gleich"],
            correct: 0,
            hints: ["", R`Mit mehr Beschleunigung ist die Zielgeschwindigkeit schneller erreicht.`, R`Probier es mit dem Regler für $\ddot\beta$ aus.`],
            explain: R`$t_b = \dot\beta / \ddot\beta$. Der Rest der Bahn wird länger linear gefahren.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Blendzeit und Gesamtzeit, live" }, live),
          pB.el,
          pV.el,
          pA.el,
          ui.callout("bericht", R`Teil C, Task 4: „The trajectory has three parts“ – Blend mit $\ddot\beta = \frac{2\pi}{25}$, linearer Teil mit $\dot\beta = \frac{2\pi}{5}$, Blend bis 0. Das Blatt verlangt $|\ddot\beta| \le \frac{2\pi}{25}$ und drei volle Kreise.`),
          ctx.code.show({ file: "control.cpp", from: "// proj3: three full circles", lines: 4, mark: ["CIRCLE_ANGULAR_ACCELERATION =", "CIRCLE_TOTAL_ANGLE ="], title: "Konstanten für proj3" })
        );
        update();
        return () => player && player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "tb",
      title: "Herleitung 1: die Blendzeit t_b",
      mount(ctx) {
        const { ui, kin, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.data.loadRun("proj3").then((run) => ctx.active && ctx.robot.setJoints(run.qAt(0)), () => {});
        const tMax = 8;

        const pV = plot.create({
          height: 160, xLabel: "t [s]", yLabel: "β̇ [rad/s]", xRange: [0, tMax], yRange: [0, 2.1],
          series: [{ id: "v", label: "β̇(t) = β̈·t", color: C.actual, x: [0, tMax], y: [0, ACC * tMax] }],
          hLines: [{ y: OMEGA, label: "2π/5 = 1.26", color: C.desired }],
          points: [{ id: "now", x: 0, y: 0, color: C.actual }],
          legendValues: false,
        });
        const pA = plot.create({
          height: 130, xLabel: "t [s]", yLabel: "β̈ [rad/s²]", xRange: [0, tMax], yRange: [0, 0.35],
          series: [
            { id: "area", label: "Fläche = β̇(t)", color: "#f3d7ae", width: 3, x: [], y: [] },
            { id: "a", label: "β̈ = 2π/25", color: C.force, x: [0, tMax], y: [ACC, ACC] },
          ],
          legendValues: false,
        });
        const live = ui.tex("", { display: true });
        const status = ui.h("div", { class: "ui-callout-body" });

        function update(t) {
          const v = ACC * t;
          pV.setPoint("now", t, v, { color: v >= OMEGA - 1e-9 ? C.warn : C.actual, label: ui.fmt(v) + " rad/s" });
          pA.setData("area", stripes(() => ACC, 0, t).x, stripes(() => ACC, 0, t).y);
          live.set(R`\dot\beta(t) = \int_0^{t}\ddot\beta\,dt = \ddot\beta\,t = ${ui.num(ACC, 3)} \cdot ${ui.num(t)} = ${ui.num(v)}\ \tfrac{\text{rad}}{\text{s}}`);
          status.innerHTML = ui.rich(
            Math.abs(t - TB) < 0.006
              ? R`<b>Erreicht:</b> bei $t = t_b = 5$ s ist $\dot\beta = \frac{2\pi}{5} = 1.26$ rad/s.`
              : v < OMEGA
              ? R`Noch unter $\frac{2\pi}{5} = 1.26$ rad/s, der Blend läuft weiter.`
              : R`Zu weit: Ab $t_b$ beschleunigt <code>proj3Control</code> nicht mehr, dann gilt der lineare Teil.`
          );
        }
        const sT = ui.slider({ label: "t", min: 0, max: tMax, step: 0.01, value: 2, unit: "s", onInput: update });

        ctx.text.append(
          ui.p(R`Im ersten Blend ist $\ddot\beta$ konstant. Die Geschwindigkeit wächst also linear: $\dot\beta(t) = \ddot\beta\,t$. Der Blend endet, sobald sie den Wert des linearen Teils erreicht. Das ist der Hinweis im Blatt: $\dot\beta(t_b) = \int_0^{t_b}\ddot\beta\,dt = t_b\,\ddot\beta$.`),
          ui.predict({
            question: R`Nach wie vielen Sekunden erreicht $\dot\beta$ den Wert $\frac{2\pi}{5}$, wenn $\ddot\beta = \frac{2\pi}{25}$ ist?`,
            options: ["2.5 s", "5 s", "10 s"],
            correct: 1,
            answer: R`$t_b = \dfrac{\dot\beta}{\ddot\beta} = \dfrac{2\pi/5}{2\pi/25} = \dfrac{25}{5} = 5$ s. Der Regler steht jetzt auf $t = 5$ s.`,
            onReveal: () => {
              sT.set(TB);
              update(TB);
            },
          }),
          sT,
          status,
          ui.quiz({
            question: R`Wie groß wäre $t_b$, wenn die Grenze nur $\ddot\beta = \frac{2\pi}{50}$ wäre?`,
            options: ["2.5 s", "5 s", "10 s"],
            correct: 2,
            hints: [R`Weniger Beschleunigung heißt: länger beschleunigen.`, R`Rechne $\frac{2\pi/5}{2\pi/50}$.`],
            explain: R`$t_b = \frac{2\pi/5}{2\pi/50} = 10$ s. Halbe Beschleunigung, doppelte Blendzeit.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pV.el,
          pA.el,
          ui.card({ title: "Live: Geschwindigkeit im Blend" }, live),
          ui.card(
            { title: "Herleitung (Bericht, Teil C, Task 4)" },
            ui.tex(R`\dot\beta(t_b) = t_b\,\ddot\beta = \frac{2\pi}{5} \quad\Rightarrow\quad t_b = \frac{\dot\beta}{\ddot\beta} = \frac{2\pi/5}{2\pi/25} = 5\ \text{s}`, { display: true })
          ),
          ctx.code.show({ file: "control.cpp", from: "void proj3Control", to: "double tb = vel / acc;", mark: ["double tb = vel / acc;"], title: "t_b wird gerechnet" })
        );
        update(2);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "tf",
      title: "Herleitung 2: Winkel im Blend und Gesamtzeit",
      mount(ctx) {
        const { ui, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.data.loadRun("proj3").then((run) => ctx.active && ctx.robot.setJoints(run.qAt(0)), () => {});

        const pV = plot.create({
          height: 170, xLabel: "t [s]", yLabel: "β̇ [rad/s]", yRange: [0, 1.5],
          series: [
            { id: "b1", label: "Fläche Blend 1", color: "#f3d7ae", width: 3, x: [], y: [] },
            { id: "lin", label: "Fläche linearer Teil", color: "#cfe0f6", width: 3, x: [], y: [] },
            { id: "b2", label: "Fläche Blend 2", color: "#f3d7ae", width: 3, x: [], y: [] },
            { id: "v", label: "β̇(t)", color: C.actual, x: [], y: [] },
          ],
          legendValues: false,
        });
        const bars = ui.h("div");
        const live = ui.tex("", { display: true });
        const liveCode = ui.tex("", { display: true });

        const bar = (parts, unit) =>
          ui.h(
            "div",
            { style: { display: "flex", height: "28px", borderRadius: "6px", overflow: "hidden", border: "1px solid var(--line-strong)", margin: "4px 0 10px" } },
            parts
              .filter((p) => p.value > 1e-9)
              .map((p) =>
                ui.h(
                  "div",
                  { style: { flex: p.value + " 1 0", background: p.color, color: "#fff", fontSize: "12.5px", display: "flex", alignItems: "center", justifyContent: "center", whiteSpace: "nowrap", overflow: "hidden" } },
                  p.text + " " + unit
                )
              )
          );

        function update(n) {
          const total = n * 2 * Math.PI;
          const blendAngle = 0.5 * ACC * TB * TB;
          const linAngle = total - 2 * blendAngle;
          const linTime = linAngle / OMEGA;
          const tf = 2 * TB + linTime;
          const v = (t) => (t < TB ? ACC * t : t < tf - TB ? OMEGA : t < tf ? ACC * (tf - t) : 0);
          const xs = [], ys = [];
          for (let t = 0; t <= tf + 1; t += 0.02) xs.push(t), ys.push(v(t));
          pV.setXRange([0, Math.max(12, tf + 1)]);
          pV.setData("v", xs, ys);
          const s1 = stripes(v, 0, TB, 0.1), s2 = stripes(v, TB + 0.1, tf - TB - 0.1, 0.1), s3 = stripes(v, tf - TB, tf, 0.1);
          pV.setData("b1", s1.x, s1.y).setData("lin", s2.x, s2.y).setData("b2", s3.x, s3.y);
          pV.setVMarkers(blendMarkers(TB, tf));
          const piStr = (x) => ui.fmt(x / Math.PI, 0) + "π";
          bars.replaceChildren(
            ui.h("div", { style: { fontSize: "13px", color: "var(--muted)" } }, "Winkel (Fläche unter β̇)"),
            bar([{ value: blendAngle, color: BLEND_COLOR, text: "Blend π" }, { value: linAngle, color: LINEAR_COLOR, text: "linear " + piStr(linAngle) }, { value: blendAngle, color: BLEND_COLOR, text: "Blend π" }], "rad"),
            ui.h("div", { style: { fontSize: "13px", color: "var(--muted)" } }, "Zeit"),
            bar([{ value: TB, color: BLEND_COLOR, text: "5" }, { value: linTime, color: LINEAR_COLOR, text: ui.fmt(linTime) }, { value: TB, color: BLEND_COLOR, text: "5" }], "s")
          );
          live.set(
            R`\begin{aligned}
            \tfrac12\,\ddot\beta\,t_b^2 &= \tfrac12 \cdot ${ui.num(ACC, 3)} \cdot 5^2 = ${ui.num(blendAngle)} = \pi \\
            \beta_f &= ${n} \cdot 2\pi = ${ui.num(total)} \\
            \beta_f - 2\pi &= ${ui.num(linAngle)}\ \text{rad} \;\Rightarrow\; \tfrac{${ui.num(linAngle)}}{${ui.num(OMEGA)}} = ${ui.num(linTime)}\ \text{s} \\
            t_f &= 5 + ${ui.num(linTime)} + 5 = ${ui.num(tf)}\ \text{s}
            \end{aligned}`
          );
          liveCode.set(R`\texttt{tf} = \frac{\beta_f}{\dot\beta} + t_b = \frac{${ui.num(total)}}{${ui.num(OMEGA)}} + 5 = ${ui.num(total / OMEGA)} + 5 = ${ui.num(total / OMEGA + TB)}\ \text{s}`);
        }
        const sN = ui.slider({ label: "Anzahl Kreise", labelTex: false, min: 1, max: 5, step: 1, value: 3, digits: 0, onInput: update });

        ctx.text.append(
          ui.p(R`Wie weit kommt die Hand in einem Blend? Der Winkel ist die Fläche unter $\dot\beta$. Im Blend ist das ein Dreieck: $\frac12\,\ddot\beta\,t_b^2$.`),
          ui.p(R`Drei Kreise sind $\beta_f = 6\pi$. Die zwei Blends schaffen zusammen $2\pi$, für den linearen Teil bleiben $4\pi$. Das dauert $4\pi / \dot\beta = 10$ s, zusammen $t_f = 5 + 10 + 5 = 20$ s.`),
          ui.p("Ändere die Zahl der Kreise und vergleich die beiden Balken: Winkel und Zeit sind nicht gleich verteilt."),
          sN,
          ui.quiz({
            question: R`Im Code steht <code>tf = CIRCLE_TOTAL_ANGLE / vel + tb</code>, also $15 + 5$ s. Warum ist das dasselbe wie $5 + 10 + 5$?`,
            options: [
              R`In den Blends ist $\beta$ im Mittel nur halb so schnell. Beide Blends zusammen dauern deshalb $t_b$ länger als mit voller Geschwindigkeit.`,
              R`Das $+\,t_b$ ist eine Reserve für das Halten am Ende.`,
              "Das ist ein Zufall der gewählten Zahlen.",
            ],
            correct: 0,
            hints: ["", R`Nach $t_f$ hält der Code den Endpunkt ohne eigene Zeitreserve.`, R`Rechne allgemein: $2 \cdot \frac12\ddot\beta t_b^2 / \dot\beta = t_b$.`],
            explain: R`$2\,t_b + \frac{\beta_f - 2\pi}{\dot\beta} = \frac{\beta_f}{\dot\beta} + t_b$, weil $2 \cdot \frac12\ddot\beta t_b^2 / \dot\beta = t_b$ ist.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Winkel und Zeit" }, bars),
          pV.el,
          ui.card({ title: "Live gerechnet" }, live, liveCode),
          ui.callout("bericht", R`Teil C, Task 4, „Total time“: Winkel in einem Blend $\pi$, für den linearen Teil bleiben $4\pi$, das dauert 10 s, also $t_f = 20$ s.`),
          ctx.code.show({ file: "control.cpp", from: "// The blend time follows", to: "double tf =", mark: ["double tb = vel / acc;", "double tf ="], title: "Kommentar und Rechnung im Code" })
        );
        update(3);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "formel",
      title: "Die Formel Stück für Stück",
      mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const target = robot.addMarker({ at: kin.circleTarget(0).xd.slice(0, 2), color: C.desired, label: "x_d", frame: "sim" });
        let run = null;
        ctx.data.loadRun("proj3").then((r) => {
          if (!ctx.active) return;
          run = r;
          robot.setJoints(r.qAt(player.time));
        }, () => {});

        const table = ui.valueTable({
          head: ["Abschnitt", "Zeit", R`$\beta(t)$`, R`$\dot\beta(t)$`],
          rows: [
            ["Blend 1", R`$0 \le t < t_b$`, R`$\frac12\ddot\beta\,t^2$`, R`$\ddot\beta\,t$`],
            ["linear", R`$t_b \le t < t_f - t_b$`, R`$\frac12\ddot\beta\,t_b^2 + \dot\beta\,(t - t_b)$`, R`$\dot\beta$`],
            ["Blend 2", R`$t_f - t_b \le t < t_f$`, R`$\beta_f - \frac12\ddot\beta\,(t_f - t)^2$`, R`$\ddot\beta\,(t_f - t)$`],
            ["Halten", R`$t \ge t_f$`, R`$\beta_f$`, "0"],
          ],
        });
        const c = profileCurves(kin, OMEGA, ACC, 22);
        const pB = plot.create({ height: 130, xLabel: "t [s]", yLabel: "β [rad]", series: [{ id: "b", label: "β(t)", color: C.actual, x: c.t, y: c.b }], vMarkers: blendMarkers(), cursor: true, onCursor: (t) => player.seek(t) });
        const pV = plot.create({ height: 120, xLabel: "t [s]", yLabel: "β̇ [rad/s]", series: [{ id: "v", label: "β̇(t)", color: C.actual, x: c.t, y: c.v }], vMarkers: blendMarkers(), cursor: true, onCursor: (t) => player.seek(t) });
        const liveB = ui.tex("", { display: true });
        const liveV = ui.tex("", { display: true });
        const liveX = ui.tex("", { display: true });
        const phaseOut = ui.h("p");

        const a = ui.num(ACC, 3), w = ui.num(OMEGA);
        function show(t) {
          const p = kin.blendProfile(t);
          markRow(table, PHASES.indexOf(p.phase));
          const tt = ui.num(t);
          if (p.phase === "blend1") {
            liveB.set(R`\beta = \tfrac12 \cdot ${a} \cdot ${tt}^2 = ${ui.num(p.beta)}\ \text{rad}`);
            liveV.set(R`\dot\beta = ${a} \cdot ${tt} = ${ui.num(p.dbeta)}\ \text{rad/s}`);
          } else if (p.phase === "linear") {
            liveB.set(R`\beta = \tfrac12 \cdot ${a} \cdot 5^2 + ${w} \cdot (${tt} - 5) = ${ui.num(p.beta)}\ \text{rad}`);
            liveV.set(R`\dot\beta = ${w}\ \text{rad/s}`);
          } else if (p.phase === "blend2") {
            liveB.set(R`\beta = ${ui.num(TOTAL)} - \tfrac12 \cdot ${a} \cdot (20 - ${tt})^2 = ${ui.num(p.beta)}\ \text{rad}`);
            liveV.set(R`\dot\beta = ${a} \cdot (20 - ${tt}) = ${ui.num(p.dbeta)}\ \text{rad/s}`);
          } else {
            liveB.set(R`\beta = \beta_f = 6\pi = ${ui.num(TOTAL)}\ \text{rad}`);
            liveV.set(R`\dot\beta = 0`);
          }
          const xd = kin.circleTarget(p.beta, p.dbeta).xd;
          liveX.set(R`x_d = \begin{pmatrix} 0.6 + 0.2\cos\beta \\ 0.35 + 0.2\sin\beta \end{pmatrix} = \begin{pmatrix} ${ui.num(xd[0])} \\ ${ui.num(xd[1])} \end{pmatrix}\ \text{m}`);
          phaseOut.innerHTML = ui.rich(`$t = ${tt}$ s: <b>${PHASE_LABEL[p.phase]}</b>`);
          target.set({ at: xd.slice(0, 2) });
          pB.setCursor(t);
          pV.setCursor(t);
          if (run) robot.setJoints(run.qAt(t));
        }
        const player = ui.player({ t0: 0, t1: 22, speeds: [1, 2, 4], speed: 2, onTime: show });

        ctx.text.append(
          ui.p(R`Zusammengesetzt ergibt sich die Trajektorie aus dem Bericht ($t$ ab dem Start des Kreises). Spiel die Zeit ab. Der aktive Abschnitt ist in der Tabelle markiert, darunter stehen die eingesetzten Zahlen.`),
          ui.p(R`Der Arm zeigt die echte Aufnahme <code>proj3</code>, der graue Punkt den Sollwert $x_d$ aus der Formel.`),
          player,
          phaseOut,
          ui.quiz({
            question: R`In welchem Abschnitt liegt $t = 17$ s?`,
            options: ["Blend 1", "linearer Teil", "Blend 2", "Halten"],
            correct: 2,
            hints: [R`Blend 1 endet bei $t_b = 5$ s.`, R`Der lineare Teil endet bei $t_f - t_b = 15$ s.`, "", R`Gehalten wird erst ab $t_f = 20$ s.`],
            explain: R`$15 \le 17 < 20$. $\dot\beta = \frac{2\pi}{25}\cdot(20 - 17) = 0.75$ rad/s, die Hand bremst schon.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Trajektorie (Bericht, Teil C, Task 4)" }, table, liveB, liveV, liveX),
          pB.el,
          pV.el,
          ui.callout("bericht", R`$\beta$ und $\dot\beta$ gehen in die Kreisgleichungen aus Task 1 (<code>setCircleTarget</code>). Der Regler ist derselbe wie in Task 2.`),
          ctx.code.show({ file: "control.cpp", from: "double beta, dbeta;", to: "setCircleTarget(gv, beta, dbeta);", mark: ["setCircleTarget(gv, beta, dbeta);"], title: "die vier Fälle in proj3Control" })
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "stetig",
      title: "Keine Sprünge an den Übergängen",
      mount(ctx) {
        const { ui, kin, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.data.loadRun("proj3").then((run) => ctx.active && ctx.robot.setJoints(run.qAt(TB)), () => {});

        // the three pieces of the formula, each valid only in its own interval
        const piece = [
          (t) => ({ b: 0.5 * ACC * t * t, v: ACC * t, a: ACC }),
          (t) => ({ b: 0.5 * ACC * TB * TB + OMEGA * (t - TB), v: OMEGA, a: 0 }),
          (t) => ({ b: TOTAL - 0.5 * ACC * (TF - t) * (TF - t), v: ACC * (TF - t), a: -ACC }),
        ];
        const c = profileCurves(kin, OMEGA, ACC, 21);
        const mirrorT = [], mirrorB = [], mirrorV = [];
        for (let t = TF - TB; t <= TF + 1e-9; t += 0.05) {
          const p = piece[0](TF - t);
          mirrorT.push(t);
          mirrorB.push(TOTAL - p.b);
          mirrorV.push(p.v);
        }
        const pB = plot.create({
          height: 140, xLabel: "t [s]", yLabel: "β [rad]",
          series: [
            { id: "b", label: "β(t)", color: C.actual, x: c.t, y: c.b },
            { id: "m", label: "Blend 1, gespiegelt", color: C.force, dash: [6, 4], width: 2.5, x: mirrorT, y: mirrorB },
          ],
          vMarkers: blendMarkers(),
        });
        const pV = plot.create({
          height: 130, xLabel: "t [s]", yLabel: "β̇ [rad/s]",
          series: [
            { id: "v", label: "β̇(t)", color: C.actual, x: c.t, y: c.v },
            { id: "m", label: "Blend 1, gespiegelt", color: C.force, dash: [6, 4], width: 2.5, x: mirrorT, y: mirrorV },
          ],
          vMarkers: blendMarkers(),
        });
        [pB, pV].forEach((p) => p.setVisible("m", false));

        const table = ui.valueTable({ head: ["", "links", "rechts", ""], rows: [] });
        const title = ui.h("p");
        let where = "tb", zoom = false;
        function update() {
          const t = where === "tb" ? TB : TF - TB;
          const k = where === "tb" ? 0 : 1;
          const L = piece[k](t), Rr = piece[k + 1](t);
          const same = (x, y) => (Math.abs(x - y) < 1e-9 ? "gleich" : "<b style='color:#c0392b'>Sprung</b>");
          title.innerHTML = ui.rich(
            where === "tb"
              ? R`Bei $t_b = 5$ s: links gilt Blend 1, rechts der lineare Teil.`
              : R`Bei $t_f - t_b = 15$ s: links gilt der lineare Teil, rechts Blend 2.`
          );
          table.setRows([
            [R`$\beta$ [rad]`, L.b, Rr.b, same(L.b, Rr.b)],
            [R`$\dot\beta$ [rad/s]`, L.v, Rr.v, same(L.v, Rr.v)],
            [R`$\ddot\beta$ [rad/s²]`, L.a, Rr.a, same(L.a, Rr.a)],
          ]);
          const xr = zoom ? [t - 1.5, t + 1.5] : null;
          [pB, pV].forEach((p) => {
            p.setXRange(xr || [0, 21]);
            p.setVMarkers([{ x: t, label: where === "tb" ? "t_b" : "t_f − t_b", color: C.text }]);
          });
          pB.setYRange(zoom ? [piece[k](t).b - 2, piece[k](t).b + 2] : null);
          pV.setYRange(zoom ? [0, 1.5] : null);
        }
        const seg = ui.segmented({
          options: [{ value: "tb", label: R`bei $t_b$` }, { value: "tf", label: R`bei $t_f - t_b$` }],
          value: "tb",
          onChange: (v) => ((where = v), update()),
        });
        const zoomT = ui.toggle({ label: "Zoom auf den Übergang", onChange: (on) => ((zoom = on), update()) });
        const mirrorToggle = ui.toggle({ label: "Blend 1 gespiegelt einzeichnen", onChange: (on) => [pB, pV].forEach((p) => p.setVisible("m", on)) });

        ctx.text.append(
          ui.p(R`An den Übergängen stoßen zwei Formeln aneinander. Setz die Übergangszeit in beide ein: Passen Winkel und Geschwindigkeit zusammen (stetig, continuous)?`),
          seg,
          zoomT,
          ui.p(R`Der zweite Blend ist der erste, nur gespiegelt und rückwärts vom Ende gezählt: <code>t_left = tf - t</code>. Schalte die gespiegelte Kurve ein.`),
          mirrorToggle,
          ui.quiz({
            question: R`Was springt bei $t_b$?`,
            options: [R`der Winkel $\beta$`, R`die Geschwindigkeit $\dot\beta$`, R`die Beschleunigung $\ddot\beta$`, "nichts"],
            correct: 2,
            hints: [R`Schau in die Zeile $\beta$ der Tabelle.`, R`Genau das sollte der Blend verhindern. Schau in die Tabelle.`, "", R`Eine Zeile der Tabelle zeigt einen Sprung.`],
            explain: R`$\beta$ und $\dot\beta$ passen zusammen (Bericht). $\ddot\beta$ springt von $\frac{2\pi}{25}$ auf 0. Das ist erlaubt: Das Blatt begrenzt nur $|\ddot\beta|$, und das bleibt $\le \frac{2\pi}{25}$.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Beide Formeln am Übergang eingesetzt" }, title, table),
          pB.el,
          pV.el,
          ui.callout("bericht", R`Teil C, Task 4: „The second blend is the first one mirrored, counted backwards from the end. At $t_b$ and at $t_f - t_b$ the angle and the velocity fit together without a jump.“`),
          ctx.code.show({ file: "control.cpp", from: "} else if (t < tf) {", to: "dbeta = acc * t_left;", mark: ["double t_left = tf - t;"], title: "Blend 2 im Code" })
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "aufnahme",
      title: "Die echte Fahrt: proj3 gegen proj2",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.text.append(ui.p("Lade die Aufnahmen <code>proj3</code> und <code>proj2</code> …"));
        let run, run2;
        try {
          [run, run2] = await Promise.all([ctx.data.loadRun("proj3"), ctx.data.loadRun("proj2")]);
        } catch (err) {
          return loadError(ctx, err);
        }
        if (!ctx.active) return;
        ctx.text.textContent = "";

        const betaD = betaFromRun(run, kin, "xd");
        const beta = betaFromRun(run, kin, "x");
        const dbetaD = derivative(run.t, betaD, 1);
        const dbeta = smooth(derivative(run.t, beta, 2), 5);
        const max3 = run.maxTorque(0), max2 = run2.maxTorque(0);
        const err3 = run.errorStats(0);
        const OR = "#eb6834";

        robot.setJoints(run.qAt(run.tStart));
        robot.setTrace(true, { color: C.actual, max: 3000 });
        const target = robot.addMarker({ at: kin.circleTarget(0).xd.slice(0, 2), color: C.desired, label: "x_d", frame: "sim" });

        const mk = (o) => plot.create(Object.assign({ height: 135, xLabel: "t [s]", vMarkers: blendMarkers(), cursor: true, onCursor: (t) => player.seek(t) }, o));
        const pB = mk({ yLabel: "β [rad]", series: [{ id: "bd", label: "Soll β_d", color: C.desired, dash: [6, 4], x: run.t, y: betaD }, { id: "b", label: "Ist β (aus x)", color: C.actual, x: run.t, y: beta }] });
        const pV = mk({ yLabel: "β̇ [rad/s]", series: [{ id: "vd", label: "Soll β̇_d", color: C.desired, dash: [6, 4], x: run.t, y: dbetaD }, { id: "v", label: "Ist β̇ (aus x, geglättet)", color: C.actual, x: run.t, y: dbeta }] });
        const pT = mk({
          height: 160, yLabel: "τ₁ [Nm]",
          series: [{ id: "t3", label: "τ₁ proj3", color: C.joint[0], x: run.t, y: run.tau[0] }, { id: "t2", label: "τ₁ proj2", color: OR, width: 1.5, x: run2.t, y: run2.tau[0] }],
          hLines: [{ y: -kin.TAU_MAX[0], label: "−τmax,1 = −156.4", color: C.warn }],
        });
        const readout = ui.valueTable({
          head: ["", R`$\beta$ [rad]`, R`$\dot\beta$ [rad/s]`, R`$\tau_1$ [Nm]`],
          rows: [["Soll (proj3)", 0, 0, "–"], ["Ist (proj3)", 0, 0, 0], ["Ist (proj2)", "–", "–", 0]],
        });

        const player = ui.player({
          t0: run.tStart, t1: run.tEnd, speeds: [0.5, 1, 2, 4], speed: 2,
          onTime: (t) => {
            guardTrace(robot, t);
            const s = run.sample(t);
            const i = run.nearestIndex(t);
            robot.setJoints(s.q);
            if (!Number.isNaN(s.xd[0])) target.set({ at: [s.xd[0], s.xd[1]] });
            [pB, pV, pT].forEach((p) => p.setCursor(t));
            readout.setCell(0, 1, betaD[i]).setCell(0, 2, dbetaD[i]);
            readout.setCell(1, 1, beta[i]).setCell(1, 2, dbeta[i]).setCell(1, 3, run.tau[0][i]);
            readout.setCell(2, 3, t <= run2.tEnd ? run2.sample(t).tau[0] : NaN);
          },
        });

        ctx.text.append(
          ui.p(R`Jetzt die Aufnahme aus dem Simulator. Die Gains sind dieselben wie bei proj2: $k_p = ${run.kp}$, $k_v = ${run.kv}$. Den Ist-Winkel $\beta$ rechnen wir aus der aufgenommenen Position $x$ um den Mittelpunkt (0.6, 0.35) zurück.`),
          ui.predict({
            question: R`Wie groß wird bei proj3 die größte Spitze von $\tau_1$?`,
            options: ["wieder etwa 116 Nm", "deutlich kleiner", "größer als bei proj2"],
            correct: 1,
            answer: R`Aus den Aufnahmen: proj3 <b>${ui.fmt(max3, 1)} Nm</b>, proj2 <b>${ui.fmt(max2, 1)} Nm</b>. Der Bericht nennt 68 statt 116 Nm. Der Bahnfehler bleibt unter 11 mm (hier max. ${ui.fmt(err3.max * 1000, 1)} mm).`,
            onReveal: () => {
              player.seek(run.tStart);
              player.play();
            },
          }),
          player,
          readout,
          ui.quiz({
            question: "Warum fehlt die Spitze am Start?",
            options: [
              R`$\dot x_d$ wächst linear aus 0. Der D-Anteil sieht nie einen Sprung.`,
              "Die Gains sind kleiner als bei proj2.",
              R`Bei proj3 wird $G$ nicht kompensiert.`,
            ],
            correct: 0,
            hints: ["", "Die Gains sind genau dieselben (8000/8000/200 und 280/280/10).", R`Der Regler ist derselbe wie in C2: $\tau = J^T F + G$.`],
            explain: R`Gleicher Regler, gleiche Gains, nur die Sollbahn ist glatt. Die Spitze von proj3 liegt nicht mehr bei $t = 0$, sondern etwas später und ist viel kleiner.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pB.el,
          pV.el,
          pT.el,
          ui.callout("beobachtung", R`Ist-Werte selbst ausgewertet, wie im Plot-Skript des Berichts: $\beta = \operatorname{atan2}(y - 0.35,\ x - 0.6)$ ohne $2\pi$-Sprünge, $\dot\beta$ als Differenzenquotient über 0.04 s, geglättet über 0.05 s. Die Aufnahmen hier sind auf 100 Hz ausgedünnt.`),
          ui.callout("bericht", "Teil C, Task 4, Abb. proj3_blends: β und β̇ über die ganze Fahrt, unten τ₁ im Vergleich zu proj2. „The largest torque at joint 1 is now 68 Nm instead of 116 Nm with proj2.“")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "code",
      title: "proj3Control im Code",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.text.append(ui.p("Lade die Aufnahme <code>proj3</code> …"));
        let run;
        try {
          run = await ctx.data.loadRun("proj3");
        } catch (err) {
          return loadError(ctx, err);
        }
        if (!ctx.active) return;
        ctx.text.textContent = "";

        // line numbers of the four branches, found by anchors in the real file
        const file = "control.cpp";
        const fl = (text, after) => ctx.code.findLine(file, text, after);
        const start = await fl("void proj3Control");
        const lTb = await fl("double tb = vel / acc;", start);
        const lTf = await fl("double tf =", start);
        const l1 = await fl("if (t < tb) {", start);
        const l2 = await fl("} else if (t < tf - tb) {", l1);
        const l3 = await fl("} else if (t < tf) {", l2);
        const l4 = await fl("} else {", l3);
        const l5 = await fl("setCircleTarget(gv, beta, dbeta);", l4);
        if (!ctx.active) return;
        const branchLines = { blend1: range(l1, l2 - 1), linear: range(l2, l3 - 1), blend2: range(l3, l4 - 1), hold: range(l4, l5 - 2), before: [] };

        const view = ctx.code.show({ file, from: "void proj3Control", mark: [lTb, lTf], title: "Zweig an der Zeitmarke: blau" });
        let lines = null;
        view.ready.then(() => {
          if (!ctx.active) return;
          lines = codeLines(view);
          current = null;
          paint(player.time);
        });

        robot.setJoints(run.qAt(run.tStart));
        robot.setTrace(true, { color: C.actual, max: 3000 });
        const target = robot.addMarker({ at: kin.circleTarget(0).xd.slice(0, 2), color: C.desired, label: "x_d", frame: "sim" });
        const c = profileCurves(kin, OMEGA, ACC, run.tEnd);
        const pV = plot.create({
          height: 120, xLabel: "t [s]", yLabel: "β̇_d [rad/s]", xRange: [run.tStart, run.tEnd],
          series: [{ id: "v", label: "dbeta (Formel)", color: C.desired, x: c.t, y: c.v }],
          vMarkers: blendMarkers(), cursor: true, onCursor: (t) => player.seek(t),
        });
        const pE = plot.create({
          height: 120, xLabel: "t [s]", yLabel: "|x − x_d| [mm]", xRange: [run.tStart, run.tEnd],
          series: [{ id: "e", label: "Bahnfehler", color: C.actual, x: run.t, y: run.errorSeries().map((e) => e * 1000) }],
          vMarkers: blendMarkers(), cursor: true, onCursor: (t) => player.seek(t),
        });
        const vars = ui.valueTable({
          head: ["Variable im Code", "Wert"],
          rows: [["<code>t</code> [s]", 0], ["<code>tb</code> [s]", TB], ["<code>tf</code> [s]", TF], ["<code>beta</code> [rad]", 0], ["<code>dbeta</code> [rad/s]", 0], ["Zweig", "–"], ["gemessen: $|x - x_d|$ [mm]", 0], ["gemessen: $|\\dot x|$ [m/s]", 0]],
        });

        let current = null;
        function paint(t) {
          const phase = kin.blendProfile(t).phase;
          if (!lines || phase === current) return;
          if (current) paintLines(lines, branchLines[current], false);
          paintLines(lines, branchLines[phase], true);
          current = phase;
        }
        const player = ui.player({
          t0: run.tStart, t1: run.tEnd, speeds: [0.5, 1, 2, 4], speed: 2,
          onTime: (t) => {
            guardTrace(robot, t);
            const s = run.sample(t);
            const i = run.nearestIndex(t);
            const p = kin.blendProfile(t);
            robot.setJoints(s.q);
            if (!Number.isNaN(s.xd[0])) target.set({ at: [s.xd[0], s.xd[1]] });
            pV.setCursor(t);
            pE.setCursor(t);
            vars.setCell(0, 1, t).setCell(3, 1, p.beta).setCell(4, 1, p.dbeta).setCell(5, 1, PHASE_LABEL[p.phase]);
            vars.setCell(6, 1, run.error(i) * 1000).setCell(7, 1, Math.hypot(run.dx[0][i], run.dx[1][i]));
            paint(t);
          },
        });

        ctx.text.append(
          ui.p(R`So steht C4 in <code>proj3Control</code>. Spiel die Aufnahme ab: Der Zweig, der gerade läuft, ist <b>blau</b> markiert. Die gelben Zeilen ${lTb} und ${lTf} rechnen $t_b$ und $t_f$ aus den Konstanten. Die Zahlen 5 und 20 sind nirgends eingetippt.`),
          ui.predict({
            question: R`Was macht die Hand nach $t_f = 20$ s?`,
            options: [R`Sie fährt mit $\frac{2\pi}{5}$ weiter.`, R`Sie bleibt am Endpunkt stehen ($\beta = 6\pi$).`, R`Der Regler schaltet auf Float.`],
            correct: 1,
            answer: R`Der letzte <code>else</code>-Zweig setzt <code>beta = CIRCLE_TOTAL_ANGLE</code> und <code>dbeta = 0</code>. Nach drei Kreisen ist $x_d$ wieder der Startpunkt (0.80, 0.35), der Regler hält die Hand dort. Die Aufnahme springt auf 19 s.`,
            onReveal: () => {
              player.seek(19);
              player.play();
            },
          }),
          player,
          vars,
          ui.quiz({
            question: R`Wo steht im Code die Gesamtzeit von 20 s?`,
            options: [
              R`Nirgends direkt: <code>tf</code> wird aus <code>CIRCLE_TOTAL_ANGLE</code>, <code>vel</code> und <code>tb</code> gerechnet.`,
              "als eigene Konstante CIRCLE_TOTAL_TIME = 20",
              "in gains_1.txt",
            ],
            correct: 0,
            hints: ["", R`Such im Ausschnitt nach einer 20. Es gibt sie nicht.`, R`<code>gains_1.txt</code> enthält nur $k_p$ und $k_v$.`],
            explain: R`<code>tb = vel / acc</code> und <code>tf = CIRCLE_TOTAL_ANGLE / vel + tb</code>. Ändert man eine Konstante, passen sich $t_b$ und $t_f$ von selbst an.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          view,
          pV.el,
          pE.el,
          ui.callout("beobachtung", R`Nach $t_f$ steht die Hand still ($|\dot x| \approx 0$), bleibt in der Aufnahme aber etwa 3.6 mm neben $x_d$.`),
          ui.callout("bericht", R`Teil C, Task 4: „After $t_f$ the robot stays at the end point. The gains are the same as for proj2.“`)
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "fazit",
      title: "Zusammenfassung und Präsentation",
      mount(ctx) {
        const { ui, kin, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        ctx.data.loadRun("proj3").then((run) => ctx.active && ctx.robot.setJoints(run.qAt(0)), () => {});
        const c = profileCurves(kin, OMEGA, ACC, 22, 0.01);
        const pA = plot.create({
          height: 150, xLabel: "t [s]", yLabel: "β̈_d [rad/s²]",
          series: [{ id: "a", label: "β̈ (Formel)", color: C.actual, x: c.t, y: c.a }],
          hLines: [{ y: ACC, label: "+2π/25", color: C.warn }, { y: -ACC, label: "−2π/25", color: C.warn }],
          vMarkers: blendMarkers(),
        });
        const maxA = Math.max(...c.a.map(Math.abs));

        ctx.text.append(
          ui.callout("merke", R`<b>Kurz gesagt:</b> Statt sofort mit voller Geschwindigkeit loszufahren, beschleunigt $\beta$ 5 s lang gleichmäßig, fährt 10 s konstant und bremst 5 s. So springt die Soll-Geschwindigkeit nie, und die Drehmomentspitze am Start ist weg (68 statt 116 Nm).`),
          ui.p(R`Rechts siehst du $\ddot\beta$ aus der Formel. Größter Betrag: $${ui.num(maxA, 3)}$ rad/s², die Grenze ist $\frac{2\pi}{25} = ${ui.num(ACC, 3)}$ rad/s².`),
          ui.quiz({
            question: "Wird die Beschleunigungsgrenze (acceleration limit) eingehalten?",
            options: [
              R`Ja. In den Blends ist $|\ddot\beta| = \frac{2\pi}{25}$, genau an der Grenze, im linearen Teil 0.`,
              R`Nein, weil $\ddot\beta$ an den Übergängen springt.`,
              "Nur im ersten Blend.",
            ],
            correct: 0,
            hints: ["", R`Ein Sprung ist erlaubt. Das Blatt verlangt nur $|\ddot\beta| \le \frac{2\pi}{25}$.`, R`Der zweite Blend ist der erste gespiegelt, also gleich stark.`],
            explain: R`Die Grenze wird genau ausgenutzt. Deshalb ist $t_b = 5$ s die kürzeste mögliche Blendzeit.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pA.el,
          ui.card(
            { title: "Die ganze Herleitung" },
            ui.tex(R`t_b = \frac{\dot\beta}{\ddot\beta} = \frac{2\pi/5}{2\pi/25} = 5\ \text{s},\qquad \tfrac12\ddot\beta\,t_b^2 = \pi,\qquad \frac{6\pi - 2\pi}{2\pi/5} = 10\ \text{s},\qquad t_f = 20\ \text{s}`, { display: true })
          ),
          ui.presentation({
            items: [
              {
                q: { de: "Warum Parabolic Blends?", en: "Why parabolic blends?" },
                a: {
                  de: "In proj2 springt die Soll-Geschwindigkeit beim Start (und beim Stoppen). Mit begrenzter Beschleunigung steigt sie linear an. Es gibt keinen Sprung und keine Drehmomentspitze mehr.",
                  en: "In proj2 the desired velocity jumps at the start (and when stopping). With limited acceleration it rises linearly, there is no jump and no torque peak any more.",
                },
              },
              {
                q: { de: R`Wie kommt ihr auf $t_b$ und $t_f$?`, en: R`How do you get $t_b$ and $t_f$?` },
                a: {
                  de: R`$t_b$: Am Ende des Blends muss die Geschwindigkeit $\frac{2\pi}{5}$ sein, also $t_b \cdot \frac{2\pi}{25} = \frac{2\pi}{5}$, $t_b = 5$ s. $t_f$: Jeder Blend schafft $\pi$, für den linearen Teil bleiben $4\pi$, das sind 10 s, zusammen 20 s. Im Code: <code>tf = CIRCLE_TOTAL_ANGLE / vel + tb</code> $= 15 + 5$ s, dasselbe, weil $2 \cdot \frac12\ddot\beta t_b^2 / \dot\beta = t_b$.`,
                  en: R`$t_b$: at the end of the blend the velocity has to be $\frac{2\pi}{5}$, so $t_b \cdot \frac{2\pi}{25} = \frac{2\pi}{5}$, $t_b = 5$ s. $t_f$: each blend covers $\pi$, $4\pi$ are left for the linear part, that is 10 s, in total 20 s. In the code: <code>tf = CIRCLE_TOTAL_ANGLE / vel + tb</code> $= 15 + 5$ s, the same, because $2 \cdot \frac12\ddot\beta t_b^2 / \dot\beta = t_b$.`,
                },
              },
              {
                q: { de: "Wird die Beschleunigungsgrenze eingehalten?", en: "Is the acceleration limit kept?" },
                a: {
                  de: R`Ja. In den Blends ist $|\ddot\beta| = \frac{2\pi}{25}$, genau an der Grenze, im linearen Teil ist sie 0.`,
                  en: R`Yes. In the blends $|\ddot\beta| = \frac{2\pi}{25}$, exactly at the limit, in the linear part it is 0.`,
                },
              },
              {
                q: { de: "Was hat es gebracht?", en: "What did it change?" },
                a: {
                  de: "Gleiche Gains wie proj2. Der Fehler ist wieder unter 11 mm, aber es gibt keine Spitze am Start mehr: max. 68 Nm an Gelenk 1 statt 116 Nm bei proj2.",
                  en: "Same gains as proj2. The error is again below 11 mm, but there is no peak at the start any more: max. 68 Nm at joint 1 instead of 116 Nm with proj2.",
                },
              },
              {
                q: { de: R`Was passiert nach $t_f$?`, en: R`What happens after $t_f$?` },
                a: {
                  de: R`Nach 20 s ist $\beta = 6\pi$ und $\dot\beta = 0$ (letzter <code>else</code>-Zweig). Die Hand hält den Endpunkt, das ist wieder der Startpunkt (0.8, 0.35).`,
                  en: R`After 20 s, $\beta = 6\pi$ and $\dot\beta = 0$ (last <code>else</code> branch). The end effector holds the end point, which is the start point (0.8, 0.35) again.`,
                },
              },
            ],
          })
        );
      },
    },
  ],
};
