// Chapter 9: bonus (task C5) – other paths (line, square) and disturbed torques (noise, 80 % of G).
const R = String.raw;
const OMEGA = (2 * Math.PI) / 5; // CIRCLE_ANGULAR_VELOCITY
const SPEED = 0.2 * OMEGA; // PATH_SPEED = r * omega = 0.25 m/s
const LINE_LENGTH = 0.4;
const SQUARE_SIDE = 0.2;
const VIEW = [[-0.1, -0.15], [1.0, 0.85]];
const C_NOISE = "#2a78d6";
const C_GRAV = "#eb6834";
const C_NORMAL = "#7a7a7a";

// ---------------------------------------------------------------------------
// desired trajectories, written like setLineTarget / setSquareTarget / setCircleTarget in control.cpp
// ---------------------------------------------------------------------------

function lineTarget(t) {
  const startX = 0.8;
  const s = (SPEED * t) % (2 * LINE_LENGTH);
  if (s < LINE_LENGTH) return { xd: [startX - s, 0.35], dxd: [-SPEED, 0] };
  return { xd: [startX - (2 * LINE_LENGTH - s), 0.35], dxd: [SPEED, 0] };
}

const CORNER_X = [0.8, 0.8, 0.6, 0.6];
const CORNER_Y = [0.35, 0.55, 0.55, 0.35];
function squareTarget(t) {
  const s = (SPEED * t) % (4 * SQUARE_SIDE);
  const side = Math.min(3, Math.floor(s / SQUARE_SIDE));
  const next = (side + 1) % 4;
  const along = s - side * SQUARE_SIDE;
  const dx = (CORNER_X[next] - CORNER_X[side]) / SQUARE_SIDE;
  const dy = (CORNER_Y[next] - CORNER_Y[side]) / SQUARE_SIDE;
  return { xd: [CORNER_X[side] + along * dx, CORNER_Y[side] + along * dy], dxd: [SPEED * dx, SPEED * dy] };
}

function makePaths(kin) {
  const circle = [];
  for (let k = 0; k < 120; k++) circle.push(kin.circleTarget((2 * Math.PI * k) / 120).xd.slice(0, 2));
  const times = (step, until) => {
    const out = [];
    for (let t = step; t <= until + 0.05; t += step) out.push(t);
    return out;
  };
  return {
    circle: {
      key: "circle", run: "proj2", label: "Kreis", color: "#2a78d6", dur: 5,
      target: (t) => {
        const c = kin.circleTarget(OMEGA * t, OMEGA);
        return { xd: c.xd.slice(0, 2), dxd: c.dxd.slice(0, 2) };
      },
      points: circle, closed: true, events: [], eventName: "",
      code: { from: "void proj2Control" },
    },
    line: {
      key: "line", run: "bonus_line", label: "Linie", color: "#c9971c", dur: 6.4,
      target: lineTarget, points: [[0.8, 0.35], [0.4, 0.35]], closed: false,
      events: times(LINE_LENGTH / SPEED, 6.4), eventName: "Wende",
      code: { from: "void setLineTarget" },
    },
    square: {
      key: "square", run: "bonus_square", label: "Quadrat", color: "#16a2a2", dur: 6.4,
      target: squareTarget, points: CORNER_X.map((x, i) => [x, CORNER_Y[i]]), closed: true,
      events: times(SQUARE_SIDE / SPEED, 6.4), eventName: "Ecke",
      code: { from: "void setSquareTarget" },
    },
  };
}

// ---------------------------------------------------------------------------
// local helpers

// the hand trace would draw a straight line across a jump in time (seeking), so clear it then
let lastTraceT = null;
function guardTrace(robot, t) {
  if (lastTraceT !== null && Math.abs(t - lastTraceT) > 0.25) robot.clearTrace();
  lastTraceT = t;
}
// ---------------------------------------------------------------------------

function setupStage(ctx) {
  ctx.robot.setModel("sim");
  ctx.robot.fitView(VIEW[0], VIEW[1]);
}

function drawPath(ctx, path) {
  return ctx.robot.addPath({ points: path.points, color: ctx.ui.COLORS.desired, dashed: true, closed: path.closed, width: 2, frame: "sim" });
}

function loadError(ctx, err) {
  if (!ctx.active) return;
  ctx.text.append(ctx.ui.callout("achtung", "Die Aufnahme konnte nicht geladen werden: " + err.message));
}

async function loadAll(ctx, names) {
  ctx.text.append(ctx.ui.p("Lade die Aufnahmen …"));
  try {
    const runs = await Promise.all(names.map((n) => ctx.data.loadRun(n)));
    if (!ctx.active) return null;
    ctx.text.textContent = "";
    const out = {};
    names.forEach((n, i) => (out[n] = runs[i]));
    return out;
  } catch (err) {
    ctx.text.textContent = "";
    loadError(ctx, err);
    return null;
  }
}

// RMS / max of |x - xd| in [0, dur] (m)
function stats(run, dur) {
  return run.errorStats(0, dur + 1e-9);
}

// fractional sample index at which t = 0 (the motion starts)
function zeroIndex(run) {
  const i = run.t.findIndex((v) => v >= 0);
  if (i <= 0 || run.t[i] === 0) return Math.max(0, i);
  return i - run.t[i] / (run.t[i] - run.t[i - 1]);
}

function xAtIndex(run, f) {
  const i = Math.floor(f), w = f - i;
  const j = Math.min(i + 1, run.n - 1);
  return [run.x[0][i] * (1 - w) + run.x[0][j] * w, run.x[1][i] * (1 - w) + run.x[1][j] * w];
}

// distance between a disturbed run and the normal run, compared sample by sample from the start
// (same servo cycle since the start, like the evaluation script of the report). Returns t and d in mm.
function distanceToNormal(run, ref, tMax = 5) {
  const zd = zeroIndex(run), zr = zeroIndex(ref);
  const t = [], d = [];
  for (let k = 0; ; k++) {
    const i = zd + k, f = zr + k;
    if (i > run.n - 1 || f > ref.n - 1) break;
    const ti = run.t[Math.round(i)];
    if (ti > tMax + 1e-9) break;
    const a = xAtIndex(run, i), b = xAtIndex(ref, f);
    t.push(ti);
    d.push(1000 * Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  return { t, d };
}

function mean(a) {
  return a.reduce((s, v) => s + v, 0) / a.length;
}

// randomUnit() from control.cpp: linear congruential generator, start value 12345 (initNxtrackControl)
function noiseValues(count) {
  let state = 12345;
  const out = new Float64Array(count);
  for (let k = 0; k < count; k++) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    out[k] = ((state >>> 16) & 0x7fff) / 16383.5 - 1.0;
  }
  return out;
}

function errorMm(run) {
  return run.errorSeries().map((e) => e * 1000);
}

// ---------------------------------------------------------------------------
// chapter
// ---------------------------------------------------------------------------

export default {
  id: "k9",
  title: "Bonus: Bahnen und Störungen",
  kurz: "Linie, Quadrat, Rauschen, 80 % von G",
  aufgabe: "C5",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "bahnen",
      title: "Drei Bahnen, eine Geschwindigkeit",
      async mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const PATHS = makePaths(kin);
        const runs = await loadAll(ctx, ["proj2", "bonus_line", "bonus_square"]);
        if (!runs) return;

        let path = PATHS.line, run = runs[path.run], pathHandle = null, player = null;
        const target = robot.addMarker({ at: [0.8, 0.35], color: C.desired, label: "x_d", frame: "sim" });
        const live = ui.tex("", { display: true });
        const playerSlot = ui.h("div");
        const codeSlot = ui.h("div");
        const info = ui.h("p");
        const INFO = {
          circle: R`Kreis aus proj2: Mittelpunkt (0.6, 0.35), $r = 0.2$ m, $\dot\beta = \frac{2\pi}{5}$.`,
          line: R`<code>lineControl</code>: von (0.8, 0.35) nach (0.4, 0.35) m und zurück, immer wieder.`,
          square: R`<code>xtrackControl</code>: Quadrat mit 0.2 m Seite, gegen den Uhrzeigersinn wie der Kreis: hoch, links, runter, rechts.`,
        };

        function select(key) {
          path = PATHS[key];
          run = runs[path.run];
          if (pathHandle) pathHandle.remove();
          pathHandle = drawPath(ctx, path);
          info.innerHTML = ui.rich(INFO[key]);
          robot.setTrace(false);
          robot.setJoints(run.qAt(0));
          robot.setTrace(true, { color: C.actual });
          if (player) player.pause();
          player = ui.player({
            t0: 0, t1: path.dur, speeds: [0.5, 1, 2], speed: 1,
            onTime: (t) => {
              guardTrace(robot, t);
              robot.setJoints(run.qAt(t));
              const d = path.target(t);
              target.set({ at: d.xd });
              live.set(R`\begin{aligned} t &= ${ui.num(t)}\ \text{s}:\quad x_d = (${ui.num(d.xd[0])},\ ${ui.num(d.xd[1])})\ \text{m} \\ \dot x_d &= (${ui.num(d.dxd[0])},\ ${ui.num(d.dxd[1])})\ \text{m/s},\quad |\dot x_d| = ${ui.num(Math.hypot(d.dxd[0], d.dxd[1]))}\ \text{m/s} \end{aligned}`);
            },
          });
          playerSlot.replaceChildren(player);
          codeSlot.replaceChildren(ctx.code.show({ file: "control.cpp", from: path.code.from, title: "Sollbahn im Code" }));
        }
        const seg = ui.segmented({
          options: [{ value: "circle", label: "Kreis" }, { value: "line", label: "Linie" }, { value: "square", label: "Quadrat" }],
          value: "line",
          onChange: select,
        });

        ctx.text.append(
          ui.p(R`Für den Bonus (a) fährt derselbe Regler aus C2 mit denselben Gains ($k_p = 8000/8000/200$, $k_v = 280/280/10$) zwei weitere Bahnen ab. Dafür sind Regler der Vorlage benutzt, die sonst frei waren.`),
          ui.p(R`Alle Bahnen starten am Kreisstart (0.80, 0.35) und haben dieselbe Bahngeschwindigkeit (path speed) $r\dot\beta = 0.2 \cdot \frac{2\pi}{5} = ${ui.num(SPEED)}$ m/s. Nur so lassen sich die Ergebnisse vergleichen.`),
          seg,
          info,
          playerSlot,
          ui.quiz({
            question: "Wie lange braucht die Hand für eine Seite des Quadrats?",
            options: ["0.8 s", "1.6 s", "3.2 s"],
            correct: 0,
            hints: ["", R`1.6 s braucht die Linie für eine Richtung (0.4 m).`, "3.2 s dauert eine ganze Runde (0.8 m)."],
            explain: R`$0.2\ \text{m} / 0.25\ \text{m/s} = 0.8$ s. Alle 0.8 s kommt also eine Ecke, bei der Linie alle 1.6 s ein Wendepunkt.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Sollwert an der Zeitmarke" }, live),
          ui.callout("bericht", "Teil C, Task 5 (a): lineControl (Linie hin und zurück) und xtrackControl (Quadrat mit den Ecken (0.8, 0.35), (0.8, 0.55), (0.6, 0.55), (0.6, 0.35) m). Alle mit dem Regler aus Task 2, den Gains von proj2 und 0.25 m/s."),
          ctx.code.show({ file: "control.cpp", from: "const double PATH_SPEED", lines: 3, mark: ["const double PATH_SPEED"], title: "gleiche Geschwindigkeit wie der Kreis" }),
          codeSlot
        );
        select("line");
        return () => player && player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "spitzen",
      title: "Wo wird es schwer?",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const PATHS = makePaths(kin);
        const runs = await loadAll(ctx, ["proj2", "bonus_line", "bonus_square"]);
        if (!runs) return;

        let path = PATHS.line, run = runs[path.run], pathHandle = null, player = null;
        const target = robot.addMarker({ at: [0.8, 0.35], color: C.desired, label: "x_d", frame: "sim" });
        const plotSlot = ui.h("div");
        const playerSlot = ui.h("div");
        const readout = ui.h("p");
        let ePlot = null, tPlot = null;

        function build(key) {
          path = PATHS[key];
          run = runs[path.run];
          if (pathHandle) pathHandle.remove();
          pathHandle = drawPath(ctx, path);
          robot.setTrace(false);
          robot.setJoints(run.qAt(0));
          robot.setTrace(true, { color: C.actual });
          const vm = [{ x: 0, label: "Start" }].concat(path.events.map((x) => ({ x, label: path.eventName, color: C.warn })));
          const xr = [-0.2, path.dur];
          ePlot = plot.create({
            height: 150, xLabel: "t [s]", yLabel: "|x − x_d| [mm]", xRange: xr, yRange: [0, 55],
            series: [{ id: "e", label: "Bahnfehler " + path.label, color: C.actual, x: run.t, y: errorMm(run) }],
            vMarkers: vm, cursor: true, onCursor: (t) => player.seek(t),
          });
          tPlot = plot.create({
            height: 150, xLabel: "t [s]", yLabel: "τ₁ [Nm]", xRange: xr,
            series: [{ id: "tau", label: "τ₁", color: C.joint[0], x: run.t, y: run.tau[0] }],
            hLines: [{ y: -kin.TAU_MAX[0], label: "−τmax,1", color: C.warn }],
            vMarkers: vm, cursor: true, onCursor: (t) => player.seek(t),
          });
          plotSlot.replaceChildren(ePlot.el, tPlot.el);
          if (player) player.pause();
          player = ui.player({
            t0: 0, t1: path.dur, speeds: [0.25, 0.5, 1], speed: 0.5,
            onTime: (t) => {
              guardTrace(robot, t);
              const i = run.nearestIndex(t);
              robot.setJoints(run.qAt(t));
              target.set({ at: path.target(t).xd });
              ePlot.setCursor(t);
              tPlot.setCursor(t);
              const last = [0].concat(path.events).filter((x) => x <= t + 1e-9).pop();
              const name = last === 0 ? "dem Start" : path.eventName === "Ecke" ? "der letzten Ecke" : "dem letzten Wendepunkt";
              readout.innerHTML = ui.rich(`$t = ${ui.num(t)}$ s: Bahnfehler <b>${ui.fmt(run.error(i) * 1000, 1)} mm</b>, $\\tau_1 = ${ui.num(run.tau[0][i], 0)}$ Nm, ${ui.fmt(t - last)} s nach ${name}.`);
            },
          });
          playerSlot.replaceChildren(player);
        }
        function jumpToMax() {
          let best = 0, bi = 0;
          for (let i = 0; i < run.n; i++) {
            if (run.t[i] < 0 || run.t[i] > path.dur) continue;
            const e = run.error(i);
            if (e > best) (best = e), (bi = i);
          }
          player.pause();
          player.seek(run.t[bi]);
        }
        const seg = ui.segmented({
          options: [{ value: "line", label: "Linie" }, { value: "square", label: "Quadrat" }, { value: "circle", label: "Kreis" }],
          value: "line",
          onChange: (k) => {
            build(k);
            maxBtn.textContent = "Zur größten Spitze";
          },
        });
        const maxBtn = ui.button("Zur größten Spitze", jumpToMax, { variant: "small" });
        const interactive = ui.h("div", { hidden: true }, seg, playerSlot, ui.buttons(maxBtn), readout);

        ctx.text.append(
          ui.predict({
            question: R`Wo erwartest du bei Linie und Quadrat den größten Bahnfehler (tracking error) $|x - x_d|$?`,
            options: ["mitten auf den geraden Stücken", "in der Nähe der Wendepunkte und Ecken", "überall gleich, wie beim Kreis"],
            correct: 1,
            answer: R`Rechts siehst du jetzt den Bahnfehler und $\tau_1$. Die roten Linien markieren Wendepunkte bzw. Ecken. Zieh die Zeitmarke auf die Spitzen oder spiel langsam ab.`,
            onReveal: () => {
              interactive.hidden = false;
              ctx.board.append(plotSlot, ...notes);
            },
          }),
          interactive,
          ui.quiz({
            question: "Wo liegen die großen Spitzen des Bahnfehlers?",
            options: ["kurz nach einer Ecke bzw. einem Wendepunkt (auch nach dem Start)", "genau in der Mitte einer Seite", "ganz am Ende der Fahrt"],
            correct: 0,
            hints: ["", "Zieh die Zeitmarke auf die höchste Spitze und lies ab, wie lange die letzte Ecke her ist.", "Schau die ganze Kurve an, nicht nur das Ende."],
            explain: R`Die Spitze von $\tau_1$ liegt genau an der Ecke, die Spitze des Fehlers kommt kurz danach: Der Arm schießt über (overshoot).`,
            onSolved: ctx.done,
          })
        );
        // shown only after the guess, so they do not give the answer away
        const notes = [
          ui.callout("beobachtung", R`Nicht jede Ecke ist gleich schlimm. Nach der Ecke oben rechts ($t = 0.8$ s) schießt der Arm bis etwa 50 mm über, am linken Wendepunkt der Linie ($x = 0.4$ m) gibt es kaum eine Spitze. Auch der Start ist ein Sprung der Soll-Geschwindigkeit (von 0 auf 0.25 m/s) wie bei proj2.`),
          ui.callout("bericht", "Teil C, Task 5 (a): „On the straight parts the line and the square work as well as the circle. The problem is at the turning points of the line and at the corners of the square.“"),
          ui.row(
            ctx.code.show({ file: "control.cpp", from: "void lineControl", mark: ["operationalSpaceControl(gv);"], title: "Linie" }),
            ctx.code.show({ file: "control.cpp", from: "void xtrackControl", mark: ["operationalSpaceControl(gv);"], title: "Quadrat" })
          ),
        ];
        build("line");
        ctx.onLeave(() => player && player.pause());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "warum",
      title: "Warum: die Soll-Geschwindigkeit springt",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const PATHS = makePaths(kin);
        const runs = await loadAll(ctx, ["bonus_line", "bonus_square"]);
        if (!runs) return;
        const kv = 280;

        let path = PATHS.line, run = runs[path.run], pathHandle = null, player = null;
        const target = robot.addMarker({ at: [0.8, 0.35], color: C.desired, label: "x_d", frame: "sim" });
        const plotSlot = ui.h("div");
        const playerSlot = ui.h("div");
        const liveJump = ui.tex("", { display: true });
        const liveD = ui.tex("", { display: true });
        let dtChange = 0.05;

        function jumpSize() {
          // velocity change at a turning point / corner
          const tEv = path.events[0];
          const a = path.target(tEv - 1e-3).dxd, b = path.target(tEv + 1e-3).dxd;
          return Math.hypot(b[0] - a[0], b[1] - a[1]);
        }
        function updateJump() {
          const dv = jumpSize();
          liveJump.set(R`|\Delta \dot x_d| = ${ui.num(dv)}\ \tfrac{\text{m}}{\text{s}},\qquad a = \frac{|\Delta \dot x_d|}{\Delta t} = \frac{${ui.num(dv)}}{${ui.num(dtChange, 3)}} = ${ui.num(dv / dtChange, 1)}\ \tfrac{\text{m}}{\text{s}^2}`);
        }
        function build(key) {
          path = PATHS[key];
          run = runs[path.run];
          if (pathHandle) pathHandle.remove();
          pathHandle = drawPath(ctx, path);
          robot.setTrace(false);
          robot.setJoints(run.qAt(0));
          robot.setTrace(true, { color: C.actual });
          const dxd = run.t.map((t) => (t >= 0 ? path.target(t).dxd : [0, 0]));
          const fD = run.t.map((_, i) => kv * Math.hypot(run.dx[0][i] - dxd[i][0], run.dx[1][i] - dxd[i][1]));
          const vm = path.events.map((x) => ({ x, label: path.eventName, color: C.warn }));
          const xr = [0, path.dur];
          const comp = key === "line" ? [0] : [0, 1];
          const series = [];
          comp.forEach((r) => {
            const n = r === 0 ? "x" : "y";
            series.push({ id: "d" + r, label: "Soll ẋ_d," + n, color: r === 0 ? C.desired : "#b0b0b0", dash: [6, 4], x: run.t, y: dxd.map((v) => v[r]) });
            series.push({ id: "a" + r, label: "Ist ẋ_" + n, color: r === 0 ? C.actual : "#7fb0e8", x: run.t, y: run.dx[r] });
          });
          const pV = plot.create({ height: 140, xLabel: "t [s]", yLabel: "ẋ [m/s]", xRange: xr, series, vMarkers: vm, cursor: true, onCursor: (t) => player.seek(t) });
          const pF = plot.create({
            height: 140, xLabel: "t [s]", yLabel: "[N] bzw. [Nm]", xRange: xr,
            series: [
              { id: "f", label: "|F_D| = kv·|ẋ − ẋ_d|", color: C.force, x: run.t, y: fD },
              { id: "tau", label: "|τ₁|", color: C.joint[0], x: run.t, y: run.tau[0].map(Math.abs) },
            ],
            vMarkers: vm, cursor: true, onCursor: (t) => player.seek(t),
          });
          plotSlot.replaceChildren(pV.el, pF.el);
          if (player) player.pause();
          player = ui.player({
            t0: 0, t1: path.dur, speeds: [0.1, 0.25, 0.5, 1], speed: 0.25,
            onTime: (t) => {
              guardTrace(robot, t);
              const i = run.nearestIndex(t);
              robot.setJoints(run.qAt(t));
              target.set({ at: path.target(t).xd });
              pV.setCursor(t);
              pF.setCursor(t);
              const e = [run.dx[0][i] - dxd[i][0], run.dx[1][i] - dxd[i][1]];
              liveD.set(R`|F_D| = k_v\,|\dot x - \dot x_d| = 280 \cdot ${ui.num(Math.hypot(e[0], e[1]), 3)} = ${ui.num(fD[i], 0)}\ \text{N},\qquad |\tau_1| = ${ui.num(Math.abs(run.tau[0][i]), 0)}\ \text{Nm}`);
            },
          });
          playerSlot.replaceChildren(player);
          updateJump();
        }
        const seg = ui.segmented({
          options: [{ value: "line", label: "Linie" }, { value: "square", label: "Quadrat" }],
          value: "line",
          onChange: build,
        });
        const sDt = ui.slider({ label: R`\Delta t`, min: 0.002, max: 0.5, step: 0.002, value: dtChange, unit: "s", digits: 3, onInput: (v) => ((dtChange = v), updateJump()) });

        ctx.text.append(
          ui.p(R`Am Wendepunkt springt $\dot x_d$ der Linie von $-0.25$ auf $+0.25$ m/s. An einer Ecke dreht sich $\dot x_d$ schlagartig um eine Vierteldrehung. Für so einen Sprung bräuchte der Arm eine unendliche Beschleunigung.`),
          ui.p(R`Stell ein, in welcher Zeit $\Delta t$ der Wechsel passieren soll. Je kürzer, desto größer die nötige Beschleunigung. Bei einem echten Sprung ist $\Delta t = 0$.`),
          seg,
          sDt,
          playerSlot,
          ui.quiz({
            question: R`Was passiert im Regler direkt an einer Ecke?`,
            options: [
              R`$\dot x$ hat noch die alte Richtung, $\dot x_d$ schon die neue. Der D-Anteil erzeugt eine große Kraft, $\tau$ zeigt eine Spitze.`,
              R`Der P-Anteil springt, weil $x_d$ an der Ecke springt.`,
              "Nichts, die Ecke merkt der Regler erst später.",
            ],
            correct: 0,
            hints: ["", R`$x_d$ selbst springt nicht, die Ecke ist ein Punkt der Bahn. Nur $\dot x_d$ springt.`, R`Schau auf $|F_D|$ genau an der roten Linie.`],
            explain: R`Der Arm kann nicht sofort umlenken. Er schießt über, und der D-Anteil gibt eine Drehmomentspitze (Bericht).`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Beschleunigung für den Wechsel" }, liveJump),
          plotSlot,
          ui.card({ title: "D-Anteil an der Zeitmarke" }, liveD),
          ui.callout("bericht", "Teil C, Task 5 (a): „For a jump in velocity the robot would need an infinite acceleration, which is not possible. So it overshoots, and the D-term gives a torque peak.“"),
          ctx.code.show({ file: "control.cpp", from: "void setLineTarget", mark: ["gv.dxd[0] = -PATH_SPEED;", "gv.dxd[0] = PATH_SPEED;"], title: "Sprung von −0.25 auf +0.25 m/s" })
        );
        build("line");
        return () => player && player.pause();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "tabelle",
      title: "Ergebnis: glatt ist leicht, Sprünge sind schwer",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const PATHS = makePaths(kin);
        const runs = await loadAll(ctx, ["proj2", "bonus_line", "bonus_square", "proj3"]);
        if (!runs) return;

        Object.values(PATHS).forEach((p) => ctx.robot.addPath({ points: p.points, color: p.color, dashed: true, closed: p.closed, width: 2, frame: "sim" }));
        robot.setJoints(runs.proj2.qAt(0));

        const REPORT = { circle: [11, 7, 116], line: [22, 9, 99], square: [50, 19, 138] };
        const rows = Object.values(PATHS).map((p) => {
          const r = runs[p.run];
          const s = stats(r, p.dur);
          return [
            `<span style="color:${p.color}">■</span> ${p.label} (${ui.fmt(p.dur, 1)} s)`,
            `${REPORT[p.key][0]} | ${ui.fmt(s.max * 1000, 1)}`,
            `${REPORT[p.key][1]} | ${ui.fmt(s.rms * 1000, 1)}`,
            `${REPORT[p.key][2]} | ${ui.fmt(r.maxTorque(0, 0, p.dur), 0)}`,
          ];
        });
        const table = ui.valueTable({ head: ["Bahn", "max. Fehler [mm]", "RMS [mm]", "max. $|\\tau_1|$ [Nm]"], rows });

        const tPlot = plot.create({
          height: 190, xLabel: "t [s]", yLabel: "τ₁ [Nm]", xRange: [-0.2, 6.4],
          series: Object.values(PATHS).map((p) => ({ id: p.key, label: p.label, color: p.color, x: runs[p.run].t, y: runs[p.run].tau[0] }))
            .concat([{ id: "proj3", label: "proj3 (Blends)", color: C.force, dash: [6, 4], width: 1.8, x: runs.proj3.t, y: runs.proj3.tau[0] }]),
          hLines: [{ y: -kin.TAU_MAX[0], label: "−τmax,1 = −156.4", color: C.warn }],
          legendValues: false,
        });
        tPlot.setVisible("proj3", false);
        const toggles = Object.values(PATHS).map((p) => ui.toggle({ label: p.label, value: true, onChange: (on) => tPlot.setVisible(p.key, on) }));
        const t3 = ui.toggle({ label: "proj3 (Parabolic Blends) dazu", onChange: (on) => tPlot.setVisible("proj3", on) });

        ctx.text.append(
          ui.p(R`Der Bericht fasst (a) in einer Tabelle zusammen. Jede Zelle zeigt <b>Bericht | live aus den Aufnahmen</b>, mit denselben Zeitfenstern wie im Auswerteskript: Kreis 5 s, Linie und Quadrat 6.4 s.`),
          ui.p(R`Der Kreis ist am leichtesten: Seine Geschwindigkeit ändert die Richtung langsam und ständig, nie mit einem Sprung. Schalte im Plot die Bahnen um und nimm proj3 dazu.`),
          ui.h("div", {}, toggles, t3),
          ui.quiz({
            question: "Welcher Vergleich aus C4 zeigt denselben Effekt?",
            options: ["proj3 gegen proj2: ohne Geschwindigkeitssprung keine Spitze", "kp = 1000 gegen kp = 8000", "Linie gegen Kreis bei anderen Gains"],
            correct: 0,
            hints: ["", "Beim Gain-Sweep ändert sich der Regler, nicht die Bahn.", "Die Gains sind bei allen Bahnen gleich."],
            explain: "Glatte Bahnen sind leicht zu verfolgen, Bahnen mit Sprüngen in der Geschwindigkeit sind schwer.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Ergebnisse (a): Bericht | live" }, table),
          tPlot.el,
          ui.callout("beobachtung", R`Die Aufnahmen hier sind auf 100 Hz ausgedünnt (jeder 5. Takt). Kurze Spitzen erscheinen deshalb etwas kleiner: Beim Quadrat findet die Lernumgebung ${ui.fmt(runs.bonus_square.maxTorque(0, 0, 6.4), 0)} Nm, der Bericht (500 Hz) 138 Nm.`),
          ui.callout("bericht", "Teil C, Task 5 (a), Tabelle und Abb. c5_trajectories. „It is the same effect as in Task 4, where proj3 needs less torque than proj2. So smooth paths are easy to follow and paths with jumps in the velocity are hard.“")
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "stoerungen",
      title: "(b) Störungen im Drehmoment",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        const PATHS = makePaths(kin);
        drawPath(ctx, PATHS.circle);
        ctx.data.loadRun("bonus_noise").then((r) => ctx.active && robot.setJoints(r.qAt(0)), () => {});

        const cycles = 1000; // 2 s at 500 Hz
        const values = noiseValues(3 * cycles);
        const t = Array.from({ length: cycles }, (_, k) => k * 0.002);
        let joint = 0;
        const pN = plot.create({
          height: 170, xLabel: "t [s] (500 Hz)", yLabel: "Rauschen [Nm]",
          series: [{ id: "n", label: "Zusatzmoment", color: C.joint[0], width: 1, x: t, y: [] }],
          hLines: [],
          legendValues: false,
        });
        const live = ui.tex("", { display: true });
        function update() {
          const y = t.map((_, k) => 0.1 * kin.TAU_MAX[joint] * values[3 * k + joint]);
          pN.removeSeries("n");
          pN.addSeries({ id: "n", label: "Zusatzmoment Gelenk " + (joint + 1), color: C.joint[joint], width: 1, x: t, y });
          const lim = 0.1 * kin.TAU_MAX[joint];
          pN.setHLines([{ y: lim, label: "+10 % τmax", color: C.warn }, { y: -lim, label: "−10 % τmax", color: C.warn }]);
          const maxAbs = Math.max(...y.map(Math.abs));
          live.set(R`\begin{gathered}0.1 \cdot \tau_{\max,${joint + 1}} = 0.1 \cdot ${ui.num(kin.TAU_MAX[joint], 1)} = ${ui.num(lim)}\ \text{Nm} \\ \max|\text{Rauschen}| = ${ui.num(maxAbs)}\ \text{Nm},\qquad \text{Mittel} = ${ui.num(mean(y))}\ \text{Nm}\end{gathered}`);
        }
        const seg = ui.segmented({
          options: [{ value: 0, label: "Gelenk 1" }, { value: 1, label: "Gelenk 2" }, { value: 2, label: "Gelenk 3" }],
          value: 0,
          onChange: (v) => ((joint = Number(v)), update()),
        });

        ctx.text.append(
          ui.p(R`Für (b) fährt der Arm wieder den Kreis von proj2 (<code>bonusCircle</code>). Erst <b>nachdem</b> der Regler $\tau$ ausgerechnet hat, wird es verändert:`),
          ui.p(R`<code>nxtrackControl</code> addiert in jedem Takt auf jedes Gelenk ein zufälliges Moment zwischen $-10\,\%$ und $+10\,\%$ von $\tau_{\max}$ (Rauschen, noise). <code>ntrackControl</code> zieht $0.2\,G$ ab, kompensiert also nur $80\,\%$ der Schwerkraft (Modellfehler).`),
          ui.p("Rechts siehst du das Rauschen der ersten 2 s, mit demselben Startwert wie im Code berechnet."),
          seg,
          ui.quiz({
            question: R`Welche Gleichung rechnet <code>ntrackControl</code>?`,
            options: [R`$\tau = J^T F + 0.8\,G$`, R`$\tau = 0.8\,(J^T F + G)$`, R`$\tau = J^T F - 0.8\,G$`],
            correct: 0,
            hints: ["", R`Nur $G$ wird verändert, $J^T F$ bleibt.`, R`Die Zeile ist <code>gv.tau - gv.G * (1.0 - 0.8)</code>, es wird also $0.2\,G$ abgezogen.`],
            explain: R`$\tau = J^T F + G - 0.2\,G = J^T F + 0.8\,G$.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pN.el,
          ui.card({ title: "Live" }, live),
          ui.row(
            ctx.code.show({ file: "control.cpp", from: "void nxtrackControl", mark: ["gv.tau[i] += NOISE_RATIO"], title: "Rauschen" }),
            ctx.code.show({ file: "control.cpp", from: "void ntrackControl", mark: ["gv.tau = gv.tau - gv.G"], title: "nur 80 % von G" })
          ),
          ctx.code.show({ file: "control.cpp", from: "const double NOISE_RATIO", to: "void bonusCircle", mark: ["noise_state = noise_state *"], title: "eigener Zufallsgenerator, fester Startwert" }),
          ui.callout("beobachtung", "Die Rauschwerte rechts sind mit einer Kopie von randomUnit() in dieser Seite gerechnet (Startwert 12345 wie in initNxtrackControl, pro Takt drei Zahlen, eine je Gelenk)."),
          ui.callout("bericht", "Teil C, Task 5 (b): „we add a random value between −10 % and +10 % of τmax to every joint torque“ und „we only compensate 80 % of the gravity vector G“.")
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "zwei-masse",
      title: "Zwei Maße, nicht verwechseln",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        drawPath(ctx, makePaths(kin).circle);
        const runs = await loadAll(ctx, ["proj2", "bonus_noise", "bonus_gravity80"]);
        if (!runs) return;
        const ref = runs.proj2, noise = runs.bonus_noise, grav = runs.bonus_gravity80;
        robot.setJoints(grav.qAt(0));

        const dN = distanceToNormal(noise, ref), dG = distanceToNormal(grav, ref);
        const sR = stats(ref, 5), sN = stats(noise, 5), sG = stats(grav, 5);
        const table = ui.valueTable({
          head: ["Fahrt", "RMS $|x - x_d|$", "max. $|x - x_d|$", "Abstand zur normalen Fahrt, Mittel"],
          rows: [
            [`<span style="color:${C_NORMAL}">■</span> normal (proj2)`, sR.rms * 1000, sR.max * 1000, "–"],
            [`<span style="color:${C_NOISE}">■</span> Rauschen`, sN.rms * 1000, sN.max * 1000, mean(dN.d)],
            [`<span style="color:${C_GRAV}">■</span> 80 % von G`, sG.rms * 1000, sG.max * 1000, mean(dG.d)],
          ],
        });

        const tableCard = ui.card({ title: "Beide Maße, live aus den Aufnahmen (ein Kreis, 5 s, in mm)" }, table);
        tableCard.style.display = "none"; // shown after the guess
        const slot = ui.h("div");
        let measure = "track", pl = null;
        function build() {
          const track = measure === "track";
          const cut = (run) => {
            const xs = [], ys = [];
            run.t.forEach((t, i) => {
              if (t < 0 || t > 5) return;
              xs.push(t);
              ys.push(run.error(i) * 1000);
            });
            return { x: xs, y: ys };
          };
          const series = track
            ? [
                Object.assign({ id: "r", label: "normal (proj2)", color: C_NORMAL, width: 2.5 }, cut(ref)),
                Object.assign({ id: "n", label: "Rauschen", color: C_NOISE, width: 1.5 }, cut(noise)),
                Object.assign({ id: "g", label: "80 % von G", color: C_GRAV, width: 1.5 }, cut(grav)),
              ]
            : [
                { id: "n", label: "Rauschen", color: C_NOISE, width: 1.6, x: dN.t, y: dN.d },
                { id: "g", label: "80 % von G", color: C_GRAV, width: 1.6, x: dG.t, y: dG.d },
              ];
          pl = plot.create({
            height: 220, xLabel: "t [s] (ein Kreis)",
            yLabel: track ? "|x − x_d| [mm]" : "|x − x_proj2| [mm]",
            title: track ? "Bahnfehler: Abstand zum Sollwert" : "Abstand zur normalen Fahrt zur gleichen Zeit",
            yRange: track ? [0, 13] : [0, 5],
            series, cursor: true,
            onCursor: (t) => {
              robot.setJoints(grav.qAt(t));
              pl.setCursor(t);
            },
          });
          slot.replaceChildren(pl.el);
        }
        const seg = ui.segmented({
          options: [{ value: "track", label: "Bahnfehler $|x - x_d|$" }, { value: "dist", label: "Abstand zur normalen Fahrt" }],
          value: "track",
          onChange: (v) => ((measure = v), build()),
        });

        ctx.text.append(
          ui.p(R`Wie misst man, was eine Störung bewirkt? Es gibt zwei Maße:`),
          ui.p(R`1. den <b>Bahnfehler</b> (tracking error) $|x - x_d|$, den Abstand zum Sollwert;<br>2. den <b>Abstand zur normalen Fahrt</b> $|x_{\text{gestört}}(t) - x_{\text{proj2}}(t)|$ zur gleichen Zeit.`),
          ui.predict({
            question: R`Mit nur 80 % von $G$: Wie stark ändert sich der RMS-Bahnfehler gegenüber proj2?`,
            options: ["kaum", "etwa verdoppelt", "etwa verzehnfacht"],
            correct: 0,
            answer: R`Kaum: ${ui.fmt(sG.rms * 1000, 1)} statt ${ui.fmt(sR.rms * 1000, 1)} mm (Bericht: 7.3 statt 7.2 mm). Der Bahnfehler ist in allen drei Fahrten fast gleich. Was die Störung ändert, zeigt erst der Abstand zur normalen Fahrt. Schalte um.`,
            onReveal: () => (tableCard.style.display = ""),
          }),
          seg,
          ui.quiz({
            question: R`Was zeigt die Abbildung c5_disturbances im Bericht?`,
            options: ["den Abstand zur normalen Fahrt zur gleichen Zeit", R`den Bahnfehler $|x - x_d|$`, "die Differenz der Drehmomente"],
            correct: 0,
            hints: ["", R`Genau das zeigt sie <b>nicht</b>. Der Bericht sagt das ausdrücklich.`, "Die Abbildung zeigt Abstände in mm."],
            explain: R`„Fig. c5b does not show the tracking error $|x - x_d|$. It shows how far the disturbed run is away from the normal run of proj2 at the same time.“`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          slot,
          tableCard,
          ui.callout("beobachtung", "Verglichen wird Takt für Takt ab dem Start, wie im Auswerteskript des Berichts. Der Arm in 3D zeigt die Fahrt mit 80 % von G an der Zeitmarke."),
          ui.callout("bericht", "Teil C, Task 5 (b): RMS 7.1 mm mit Rauschen, 7.3 mm mit dem G-Fehler, 7.2 mm für den normalen Kreis (max. 10.5, 12.0 und 10.7 mm). Abstand zur normalen Fahrt: im Mittel 0.7 mm (Rauschen) und 2.6 mm (G-Fehler).")
        );
        build();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "startversatz",
      title: "Warum die Kurven nicht bei 0 starten",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        drawPath(ctx, makePaths(kin).circle);
        const runs = await loadAll(ctx, ["proj2", "bonus_noise", "bonus_gravity80"]);
        if (!runs) return;
        const ref = runs.proj2, noise = runs.bonus_noise, grav = runs.bonus_gravity80;
        robot.setJoints(ref.qAt(0));
        robot.addMarker({ at: [0.8, 0.35], label: "Kreisstart", color: C.desired, frame: "sim" });

        const start = (run) => xAtIndex(run, zeroIndex(run));
        const pR = start(ref), pN = start(noise), pG = start(grav);
        const off = (p) => 1000 * Math.hypot(p[0] - pR[0], p[1] - pR[1]);
        const mm = (p) => [(p[0] - 0.8) * 1000, (p[1] - 0.35) * 1000];
        const dN = distanceToNormal(noise, ref, 1.5), dG = distanceToNormal(grav, ref, 1.5);

        const pXY = plot.create({
          height: 230, xLabel: "x − 0.8 [mm]", yLabel: "y − 0.35 [mm]", equalAspect: true, xRange: [-4, 1], yRange: [-4, 1],
          series: [], legend: false,
          points: [
            { id: "s", x: 0, y: 0, color: C.desired, label: "Kreisstart" },
            { id: "r", x: mm(pR)[0], y: mm(pR)[1], color: C_NORMAL, label: "proj2" },
            { id: "n", x: mm(pN)[0], y: mm(pN)[1], color: C_NOISE, label: "Rauschen" },
            { id: "g", x: mm(pG)[0], y: mm(pG)[1], color: C_GRAV, label: "80 % G" },
          ],
        });
        const pD = plot.create({
          height: 160, xLabel: "t [s]", yLabel: "|x − x_proj2| [mm]", yRange: [0, 4.5],
          series: [
            { id: "n", label: "Rauschen", color: C_NOISE, x: dN.t, y: dN.d },
            { id: "g", label: "80 % von G", color: C_GRAV, x: dG.t, y: dG.d },
          ],
          cursor: true,
          onCursor: (t) => {
            pD.setCursor(t);
            robot.setJoints(grav.qAt(t));
          },
        });
        const table = ui.valueTable({
          head: ["Startpunkt bei $t = 0$", "$x$ [m]", "$y$ [m]", "Abstand zu proj2 [mm]"],
          rows: [
            ["normal (proj2)", pR[0], pR[1], "–"],
            ["Rauschen", pN[0], pN[1], off(pN)],
            ["80 % von G", pG[0], pG[1], off(pG)],
          ],
          digits: 4,
        });
        table.setCell(1, 3, ui.fmt(off(pN), 2)).setCell(2, 3, ui.fmt(off(pG), 2));
        const startRow = ui.row(pXY.el, ui.card({ title: "Startpunkte (live aus den Aufnahmen)" }, table));
        startRow.style.display = "none"; // shown after the guess

        ctx.text.append(
          ui.predict({
            question: R`Die Kurve „Rauschen“ beginnt schon bei $t = 0$ mit ${ui.fmt(dN.d[0], 1)} mm Abstand zur normalen Fahrt. Woher kommt das?`,
            options: ["Das Rauschen wirkt schon im ersten Takt voll.", "Die Aufnahmen starten nicht genau am selben Punkt.", "Das ist ein Rundungsfehler der Aufnahme."],
            correct: 1,
            answer: R`Vor jeder Aufnahme fährt <code>proj1</code> den Arm zum Kreisstart. Er bleibt jedes Mal 1 bis 2 mm woanders stehen. Der erste Wert (${ui.fmt(off(pN), 1)} mm bzw. ${ui.fmt(off(pG), 1)} mm) ist dieser <b>Startversatz</b>, kein Effekt der Störung. Rechts oben siehst du die drei Startpunkte, stark vergrößert.`,
            onReveal: () => (startRow.style.display = ""),
          }),
          ui.p(R`Unten siehst du die erste Sekunde: Beim Rauschen fällt der Abstand schnell ab, der Versatz wird ausgeregelt.`),
          ui.quiz({
            question: R`Welchen Wert darfst du deshalb nicht als Wirkung der Störung lesen?`,
            options: [R`den ersten Wert bei $t = 0$`, "den Mittelwert über den Kreis", "den Verlauf entlang des Kreises"],
            correct: 0,
            hints: ["", "Der Mittelwert über 5 s wird vom Startwert kaum beeinflusst.", "Der Verlauf ist gerade das, was die Störung zeigt."],
            explain: R`Deshalb nennt der Bericht beim Rauschen das Maximum <b>nach dem Start</b> (1.6 mm) und beim G-Fehler den Verlauf ab dem Startversatz von 1.3 mm.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          startRow,
          pD.el,
          ui.callout("bericht", "Teil C, Task 5 (b): „The curves do not start at 0. The recordings do not start at exactly the same point, because the arm stops 1 to 2 mm apart after proj1. So the first value (1.9 mm for the noise, 1.3 mm for the gravity error) is this start offset.“"),
          ctx.code.show({ file: "control.cpp", from: "void initProj1Control", mark: ["computeSpline(gv);"], title: "proj1 fährt vorher zum Kreisstart" })
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "mittelwert",
      title: "Rauschen mittelt sich weg, ein konstanter Fehler nicht",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        drawPath(ctx, makePaths(kin).circle);
        const runs = await loadAll(ctx, ["proj2", "bonus_noise", "bonus_gravity80"]);
        if (!runs) return;
        const ref = runs.proj2;
        robot.setJoints(ref.qAt(0));
        const dN = distanceToNormal(runs.bonus_noise, ref), dG = distanceToNormal(runs.bonus_gravity80, ref);
        const mN = mean(dN.d), mG = mean(dG.d);
        const maxNAfter = Math.max(...dN.d.filter((_, i) => dN.t[i] > 0.3));
        const maxG = Math.max(...dG.d);

        const cycles = 500;
        const vals = noiseValues(3 * cycles);
        const t = Array.from({ length: cycles }, (_, k) => k * 0.002);
        const raw = t.map((_, k) => 0.1 * kin.TAU_MAX[0] * vals[3 * k]);
        const pN = plot.create({
          height: 160, xLabel: "t [s] (500 Hz)", yLabel: "Rauschen τ₁ [Nm]", yRange: [-17, 17],
          series: [
            { id: "raw", label: "pro Takt", color: "#a9c6ea", width: 1, x: t, y: raw },
            { id: "avg", label: "gleitender Mittelwert", color: C.joint[0], width: 2.5, x: t, y: [] },
          ],
          legendValues: false,
        });
        const live = ui.tex("", { display: true });
        function update(N) {
          const avg = raw.map((_, k) => {
            const a = Math.max(0, k - N + 1);
            let s = 0;
            for (let j = a; j <= k; j++) s += raw[j];
            return s / (k - a + 1);
          });
          pN.setData("avg", t, avg);
          const maxAvg = Math.max(...avg.slice(N - 1).map(Math.abs));
          live.set(R`\begin{gathered}\text{Mittel über } ${N}\ \text{Takte} = ${ui.num(N * 0.002, 3)}\ \text{s}: \\ \max|\bar\tau| = ${ui.num(maxAvg)}\ \text{Nm}\quad (\text{einzeln bis } ${ui.num(0.1 * kin.TAU_MAX[0])}\ \text{Nm})\end{gathered}`);
        }
        const sN = ui.slider({ label: "Fenster", unit: "Takte", labelTex: false, min: 1, max: 250, step: 1, value: 50, digits: 0, onInput: update });

        const pD = plot.create({
          height: 150, xLabel: "t [s]", yLabel: "|x − x_proj2| [mm]", yRange: [0, 4.5],
          series: [
            { id: "n", label: "Rauschen", color: C_NOISE, x: dN.t, y: dN.d },
            { id: "g", label: "80 % von G", color: C_GRAV, x: dG.t, y: dG.d },
          ],
          hLines: [
            { y: mN, label: "Mittel " + ui.fmt(mN, 1) + " mm", color: C_NOISE, dash: [3, 3] },
            { y: mG, label: "Mittel " + ui.fmt(mG, 1) + " mm", color: C_GRAV, dash: [3, 3] },
          ],
          legendValues: false,
        });

        ctx.text.append(
          ui.p(R`Das Rauschen ist groß, bis ${ui.fmt(0.1 * kin.TAU_MAX[0], 1)} Nm an Gelenk 1. Trotzdem ist die Hand im Mittel nur <b>${ui.fmt(mN, 1)} mm</b> von der normalen Fahrt entfernt (nach dem Start höchstens ${ui.fmt(maxNAfter, 1)} mm). Mit 80 % von $G$ sind es <b>${ui.fmt(mG, 1)} mm</b> (max. ${ui.fmt(maxG, 1)} mm).`),
          ui.p("Vergrößere das Fenster: So „sieht“ ein träger Körper das Rauschen. Der Mittelwert geht gegen null."),
          sN,
          ui.quiz({
            question: "Warum stört das Rauschen weniger als der Fehler in G?",
            options: [
              "Es ist im Mittel null und wechselt jeden Takt. Der schwere Arm folgt so schnellen Änderungen nicht, den Rest korrigiert der Regler.",
              "Es ist kleiner als der Fehler in G.",
              "Der Regler erkennt das Rauschen und rechnet es heraus.",
            ],
            correct: 0,
            hints: ["", "Mit bis zu 15.6 Nm ist das Rauschen nicht klein.", "Der Regler kennt das Rauschen nicht, er sieht nur die Folgen in x und ẋ."],
            explain: R`Das fehlende Moment $0.2\,G$ ist dagegen immer da und wirkt immer in dieselbe Richtung. Der P-Anteil muss es ersetzen, und dafür braucht er einen Fehler.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pN.el,
          ui.card({ title: "Live" }, live),
          pD.el,
          ui.callout("beobachtung", R`Grobe Abschätzung mit $e = F / k_p$ aus C3: Für ${ui.fmt(mG, 1)} mm braucht die Feder $k_p = 8000$ N/m eine Kraft von etwa $8000 \cdot ${ui.num(mG / 1000, 4)} = ${ui.num(8000 * mG / 1000, 0)}$ N. In dieser Größenordnung liegt das, was der P-Anteil für das fehlende Moment aufbringt.`),
          ui.callout("bericht", "Teil C, Task 5 (b): „The noise is different in every cycle and is zero on average. The arm is heavy and cannot follow such fast changes, and the controller corrects the rest.“ Beim G-Fehler: „The missing torque is always there and always acts in the same direction. The P-term has to replace it, and for that it needs an error.“")
        );
        update(50);
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "arbeitsraum",
      title: "Überall gleich? |det J| entlang des Kreises",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        setupStage(ctx);
        drawPath(ctx, makePaths(kin).circle);
        const runs = await loadAll(ctx, ["proj2", "bonus_noise", "bonus_gravity80"]);
        if (!runs) return;
        const ref = runs.proj2, grav = runs.bonus_gravity80;
        const dG = distanceToNormal(grav, ref), dN = distanceToNormal(runs.bonus_noise, ref);
        const betaG = dG.t.map((t) => OMEGA * t), betaN = dN.t.map((t) => OMEGA * t);
        // |det J| with the Jacobian of part A and the recorded joint angles of the normal circle
        const detT = [], detB = [], detV = [];
        ref.t.forEach((t, i) => {
          if (t < 0 || t > 5) return;
          detT.push(t);
          detB.push(OMEGA * t);
          detV.push(Math.abs(kin.detJ([ref.q[0][i], ref.q[1][i], ref.q[2][i]])));
        });
        const vm = [{ x: Math.PI / 2, label: "oben" }, { x: Math.PI, label: "links" }, { x: 1.5 * Math.PI, label: "unten" }];

        robot.setJoints(grav.qAt(0));
        robot.setTrace(true, { color: C_GRAV });
        const marker = robot.addMarker({ at: [0.8, 0.35], color: C.desired, label: "x_d", frame: "sim" });

        const pD = plot.create({
          height: 160, xLabel: "β [rad] (0 = Start rechts)", yLabel: "|x − x_proj2| [mm]", xRange: [0, 2 * Math.PI], yRange: [0, 4.5],
          series: [
            { id: "g", label: "80 % von G", color: C_GRAV, x: betaG, y: dG.d },
            { id: "n", label: "Rauschen", color: C_NOISE, width: 1.2, x: betaN, y: dN.d },
          ],
          vMarkers: vm, cursor: true, onCursor: (b) => player.seek(b / OMEGA),
        });
        pD.setVisible("n", false);
        const pJ = plot.create({
          height: 140, xLabel: "β [rad]", yLabel: "|det J(q)|", xRange: [0, 2 * Math.PI], yRange: [0, 0.2],
          series: [{ id: "d", label: "|det J| (Jacobi-Matrix aus Teil A)", color: C_NORMAL, x: detB, y: detV }],
          vMarkers: vm, cursor: true, onCursor: (b) => player.seek(b / OMEGA),
        });
        const live = ui.tex("", { display: true });
        const player = ui.player({
          t0: 0, t1: 5, speeds: [0.5, 1, 2], speed: 1,
          onTime: (t) => {
            guardTrace(robot, t);
            const b = OMEGA * t;
            const q = grav.qAt(t);
            robot.setJoints(q);
            marker.set({ at: kin.circleTarget(b).xd.slice(0, 2) });
            pD.setCursor(b);
            pJ.setCursor(b);
            const qr = ref.qAt(t);
            const k = Math.min(dG.d.length - 1, Math.round(t / 0.01));
            live.set(R`\begin{gathered}\beta = ${ui.num(b)}\ \text{rad}:\quad \text{Abstand} = ${ui.num(dG.d[k])}\ \text{mm} \\ |\det J| = L_1 L_2\,|c_2| = 0.41 \cdot 0.43 \cdot |\cos(${ui.num(qr[1])})| = ${ui.num(Math.abs(kin.detJ(qr)), 3)}\end{gathered}`);
          },
        });
        const noiseT = ui.toggle({ label: "Rauschen zum Vergleich", onChange: (on) => pD.setVisible("n", on) });
        // shown after the guess, together with the distance curve
        pD.setVisible("g", false);
        const explanation = ui.callout("bericht", R`<b>Erklärung der Gruppe</b> (Bericht, nicht aus der Vorlesung): Der Regler muss den Momentenfehler über $\tau = J^T F$ mit einer Kraft $F$ an der Hand ausgleichen. Nahe einer Singularität braucht er für dasselbe Moment eine größere Kraft, und größere Kraft heißt größerer Fehler. Außerdem hängt das fehlende Moment selbst von der Stellung ab.`, { title: "Unsere Erklärung (Bericht)" });
        explanation.style.display = "none";

        ctx.text.append(
          ui.predict({
            question: R`Mit dem $G$-Fehler: Ist der Abstand zur normalen Fahrt entlang des Kreises überall gleich?`,
            options: ["ja, überall etwa 2.6 mm", "nein, er hängt von der Stellung des Arms ab"],
            correct: 1,
            answer: R`Nein. Nach dem Startversatz von 1.3 mm steigt er im ersten Viertel auf 3.9 mm, fällt in der Mitte auf 1.7 mm und steigt am Ende wieder auf 3.8 mm. Wo $|\det J|$ klein ist (0.10 bis 0.12), ist der Abstand groß, wo $|\det J|$ groß ist (0.16 bis 0.18), ist er klein.`,
            onReveal: () => {
              pD.setVisible("g", true);
              explanation.style.display = "";
              player.play();
            },
          }),
          player,
          noiseT,
          explanation,
          ui.quiz({
            question: R`Wo ist der Abstand mit dem $G$-Fehler groß?`,
            options: [R`wo $|\det J|$ klein ist, am Anfang und am Ende des Kreises`, R`wo $|\det J|$ groß ist, in der Mitte des Kreises`, R`unabhängig von $|\det J|$`],
            correct: 0,
            hints: ["", "Vergleich die beiden Plots: In der Mitte (links) ist der Abstand am kleinsten.", "Leg die Zeitmarke auf die Maxima und lies |det J| ab."],
            explain: R`Kleines $|\det J| = L_1 L_2 |c_2|$ heißt: näher an einer Singularität ($q_2 = \pm\frac{\pi}{2}$).`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          pD.el,
          pJ.el,
          ui.card({ title: "Live an der Zeitmarke" }, live),
          ui.callout("bericht", "Teil C, Task 5 (b), Abb. c5_disturbances: oben der Abstand entlang des Kreises, unten |det J(q)|, „computed with our Jacobian from part A“."),
          ui.presentation({
            items: [
              {
                q: { de: "Welche Bahnen sind leicht, welche schwer, und warum?", en: "Which paths are easy, which are hard, and why?" },
                a: {
                  de: R`Leicht: glatte Bahnen wie der Kreis, die Geschwindigkeit ändert ihre Richtung langsam. Schwer: Sprünge in der Geschwindigkeit, also die Wendepunkte der Linie ($-0.25 \to +0.25$ m/s) und die Ecken des Quadrats (Vierteldrehung). Dafür bräuchte man unendliche Beschleunigung, der Arm schießt über, und der D-Term gibt eine Spitze. Auf den geraden Stücken sind Linie und Quadrat so gut wie der Kreis. Derselbe Effekt wie proj2 gegen proj3.`,
                  en: R`Easy: smooth paths like the circle, the velocity changes its direction slowly. Hard: jumps in the velocity, so the turning points of the line ($-0.25 \to +0.25$ m/s) and the corners of the square (quarter turn). These would need infinite acceleration, the arm overshoots, and the D term gives a peak. On the straight parts line and square are as good as the circle. Same effect as proj2 vs. proj3.`,
                },
              },
              {
                q: { de: "Was zeigt euer Plot in (b)?", en: "What does your plot in (b) show?" },
                a: {
                  de: R`Den Abstand zur normalen Fahrt zur gleichen Zeit, nicht den Bahnfehler $|x - x_d|$. Der Bahnfehler ändert sich kaum: RMS 7.1 (Rauschen) und 7.3 ($G$) statt 7.2 mm.`,
                  en: R`The distance to the normal run at the same time, not the tracking error $|x - x_d|$. The tracking error hardly changes: RMS 7.1 (noise) and 7.3 ($G$) instead of 7.2 mm.`,
                },
              },
              {
                q: { de: "Warum starten die Kurven nicht bei 0?", en: "Why do the curves not start at 0?" },
                a: {
                  de: "Die Aufnahmen starten nicht genau am selben Punkt, weil der Arm nach proj1 jedes Mal 1 bis 2 mm woanders stehen bleibt. Der erste Wert (1.9 mm beim Rauschen, 1.3 mm beim G-Fehler) ist dieser Startversatz, kein Effekt der Störung.",
                  en: "The recordings do not start at exactly the same point, because the arm stops 1 to 2 mm apart after proj1. The first value (1.9 mm for the noise, 1.3 mm for the gravity error) is this start offset and not an effect of the disturbance.",
                },
              },
              {
                q: { de: "Warum stört Rauschen weniger als ein konstanter Fehler?", en: "Why does noise disturb less than a constant error?" },
                a: {
                  de: R`Rauschen ist im Mittel null und wechselt jeden Takt, der Arm mittelt es weg (im Mittel 0.7 mm). Ein konstanter Fehler in $G$ zieht immer in dieselbe Richtung, das muss der P-Term mit einem bleibenden Fehler ausgleichen (im Mittel 2.6 mm).`,
                  en: R`Noise is zero on average and changes every cycle, the arm averages it out (0.7 mm on average). A constant error in $G$ always pulls in the same direction, and the P term has to make up for it with a steady error (2.6 mm on average).`,
                },
              },
              {
                q: { de: "Ist das Verhalten im ganzen Arbeitsraum gleich?", en: "Is the behaviour the same in the whole workspace?" },
                a: {
                  de: R`Nein. Die Abweichung hängt von der Stellung ab: größer, wo $|\det J|$ klein ist, also näher an einer Singularität (zwischen 1.7 und 3.9 mm entlang des Kreises).`,
                  en: R`No. The deviation depends on the pose: larger where $|\det J|$ is small, so closer to a singularity (between 1.7 and 3.9 mm along the circle).`,
                },
              },
            ],
          })
        );
        return () => player.pause();
      },
    },
  ],
};
