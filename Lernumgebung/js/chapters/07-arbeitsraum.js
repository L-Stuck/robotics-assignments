// Chapter 7: operational space control on the circle (proj2), tasks C1, C2, C3.
// Sources: report.tex part C (tasks 1-3), lab-assignment2.pdf part C, control.cpp, tutorial T5,
// cheat sheets A2_Spickzettel.tex / A2_CheatSheet_EN.tex. Behaviour over time only from the recordings.
import {
  FORCE_P,
  FORCE_D,
  SWEEP,
  circlePoints,
  gainsOf,
  desiredVelocity,
  forceParts,
  runStats,
  timeOfMaxError,
  actualPath,
  loadRuns,
  torqueBars,
  flowRows,
  viewFromBehind,
  presentationItems,
} from "./07-arbeitsraum-teile.js";

const S_F = 0.0015; // arrow length per newton (m/N)
const S_V = 0.6; // arrow length per m/s
const VIEW_ARM = [[-0.12, -0.12], [1.0, 0.78]]; // arm and circle (simulator frame)
const OTHER = "#b7791f"; // second path / second model (not a joint colour)

// --------------------------------------------------------------------------- small helpers

// simulator model, dashed circle and its center
function circleScene(ctx, box = VIEW_ARM, { center = true } = {}) {
  const { robot, kin, ui } = ctx;
  robot.setModel("sim");
  robot.fitView(box[0], box[1]);
  robot.addPath({ points: circlePoints(kin), color: ui.COLORS.desired, dashed: true, closed: true, width: 2, frame: "sim" });
  if (center) robot.addMarker({ at: kin.CIRCLE.center, label: "x_{center}", color: ui.COLORS.desired, size: 0.7, frame: "sim" });
}

// re-evaluate overlays whose coordinates are functions of chapter state
function refresh(...handles) {
  handles.forEach((h) => h && h.set({}));
}

// xd of a recording with NaN before the start (not set yet)
function xdSeries(run, r) {
  return run.t.map((_, i) => (Number.isNaN(run.error(i)) ? NaN : run.xd[r][i]));
}

// part of an array between two times
function windowOf(run, from, to) {
  const i0 = run.indexAt(from), i1 = run.indexAt(to);
  return (arr) => Array.prototype.slice.call(arr, i0, i1 + 1);
}

const hypot2 = (v) => Math.hypot(v[0], v[1]);

// ===========================================================================
export default {
  id: "k7",
  title: "Regelung im Arbeitsraum (Kreis)",
  kurz: "Kreisbahn, τ = Jᵀ F + G und die Gains (proj2)",
  aufgabe: "C1, C2, C3",
  steps: [
    // -----------------------------------------------------------------------
    // 1) joint space vs operational space
    {
      id: "raeume",
      title: "Gelenkraum oder Arbeitsraum?",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, [[-0.15, -0.15], [1.0, 0.8]], { center: false });
        ctx.text.append(
          ui.p("In Teil B hast du <b>Gelenkwinkel</b> vorgegeben: Für jedes Gelenk einen Spline $q_d(t)$. Das ist eine Trajektorie im Gelenkraum (joint space)."),
          ui.p("In Teil C gibst du vor, <b>wo die Hand sein soll</b>: $x_d(t) = (x, y, \\alpha)$. Das ist Regelung im Arbeitsraum (operational space control). Rechts siehst du beide Fahrten aus dem Simulator.")
        );
        const runs = await loadRuns(ctx, ["proj1", "proj2"]);
        if (!ctx.active || !runs) return;
        const [p1, p2] = runs;
        let run = p1;

        const path1 = robot.addPath({ points: actualPath(p1, 0, 5), color: OTHER, width: 2.5, frame: "sim" });
        const path2 = robot.addPath({ points: actualPath(p2, 0, 5), color: C.actual, width: 2.5, frame: "sim", opacity: 0.35 });

        // what is prescribed: proj1 -> qd(t) per joint, proj2 -> xd(t)
        const qPlot = plot.create({
          height: 190,
          xLabel: "t [s]",
          yLabel: "q [rad]",
          series: [0, 1, 2].flatMap((j) => [
            { id: "qd" + j, label: `q${j + 1},d (vorgegeben)`, color: C.joint[j], dash: [6, 4], x: p1.t, y: p1.qd[j] },
            { id: "q" + j, label: `q${j + 1}`, color: C.joint[j], width: 1.5, x: p1.t, y: p1.q[j] },
          ]),
          vMarkers: [{ x: 0, label: "Start" }, { x: kin.computeTf([0, 0, 0], kin.PROJ1_GOAL), label: "tf" }],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const xPlot = plot.create({
          height: 190,
          xLabel: "t [s]",
          yLabel: "x, y [m]",
          series: [
            { id: "xd", label: "x_d (vorgegeben)", color: C.axisX, dash: [6, 4], x: p2.t, y: xdSeries(p2, 0) },
            { id: "x", label: "x", color: C.axisX, width: 1.5, x: p2.t, y: p2.x[0] },
            { id: "yd", label: "y_d (vorgegeben)", color: C.axisY, dash: [6, 4], x: p2.t, y: xdSeries(p2, 1) },
            { id: "y", label: "y", color: C.axisY, width: 1.5, x: p2.t, y: p2.x[1] },
          ],
          vMarkers: [{ x: 0, label: "Start" }],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const qCard = ui.card({ title: "proj1: vorgegeben ist $q_d(t)$ für jedes Gelenk" }, qPlot.el);
        const xCard = ui.card({ title: "proj2: vorgegeben ist $x_d(t)$ für die Hand" }, xPlot.el);

        const player = ui.player({
          t0: -0.5,
          t1: 5,
          onTime: (t) => {
            robot.setJoints(run.qAt(t));
            qPlot.setCursor(t);
            xPlot.setCursor(t);
          },
        });

        function choose(name) {
          run = name === "proj1" ? p1 : p2;
          sw.value = name;
          path1.set({ opacity: name === "proj1" ? 1 : 0.35 });
          path2.set({ opacity: name === "proj2" ? 1 : 0.35 });
          qCard.style.display = name === "proj1" ? "" : "none";
          xCard.style.display = name === "proj2" ? "" : "none";
          robot.setTrace(false);
          robot.setJoints(run.qAt(player.time));
          robot.setTrace(true, { color: name === "proj1" ? OTHER : C.actual });
        }
        const sw = ui.segmented({
          options: [
            { value: "proj1", label: "proj1 (Teil B, Gelenkraum)" },
            { value: "proj2", label: "proj2 (Teil C, Arbeitsraum)" },
          ],
          value: "proj1",
          onChange: (v) => {
            choose(v);
            player.seek(-0.5);
            player.play();
          },
        });

        ctx.text.append(
          ui.predict({
            question: "proj1 fährt jedes Gelenk auf einem glatten Spline zum Ziel. Welche Bahn fährt dabei die <b>Hand</b>?",
            options: ["Eine Gerade zum Ziel", "Eine Kurve, die sich aus den drei Gelenken ergibt – vorgegeben ist sie nicht", "Einen Kreisbogen um Gelenk 1"],
            correct: 1,
            answer: "Vorgegeben ist nur, wie sich jedes Gelenk dreht. Welche Form die Hand dabei zeichnet, ergibt sich aus der Kinematik: eine gebogene Kurve (braun). Willst du eine bestimmte Form wie den Kreis, musst du die Hand direkt vorgeben (blau).",
            onReveal: () => {
              choose("proj1");
              player.seek(-0.5);
              player.play();
            },
          }),
          sw,
          player,
          ui.quiz({
            question: "Welchen Nachteil hat eine Bahn im Arbeitsraum laut Tutorial T5?",
            options: ["Man kann keine Formen wie einen Kreis fahren", "Nahe Singularitäten kann es Probleme geben", "Die Sollwerte gehen direkt an die Gelenke"],
            correct: 1,
            hints: ["Genau das kann der Arbeitsraum, der Gelenkraum nicht.", "", "Das ist der Gelenkraum (Teil B): $q_d$ geht direkt an den Regler jedes Gelenks."],
            explain: "Im Arbeitsraum kann eine kleine Bewegung der Hand nahe einer Singularität eine sehr große Bewegung der Gelenke verlangen. Dafür kann man Formen nachfahren.",
            onSolved: ctx.done,
          })
        );

        ctx.board.append(
          qCard,
          xCard,
          ui.card(
            { title: "Gelenkraum oder Arbeitsraum (Tutorial T5)" },
            ui.valueTable({
              head: ["", "Gelenkraum (Teil B)", "Arbeitsraum (Teil C)"],
              rows: [
                ["Singularitäten", "keine Probleme", "Probleme möglich"],
                ["Formen nachfahren", "nicht möglich", "möglich (Kreis)"],
                ["Rechenaufwand", "gering, $q_d$ direkt an die Gelenke", "höher, muss in Gelenkgrößen umgerechnet werden"],
              ],
            })
          ),
          ui.callout("bericht", "Teil C beginnt mit: alles im Simulatorframe ($x$ rechts, $y$ oben), <code>gv.x</code> enthält $(x, y, \\alpha)$ der Hand, $\\alpha = 0$ heißt aufrecht. Die Frage „Gelenkraum oder Arbeitsraum“ steht bei den allgemeinen Fragen des Spickzettels."),
          ui.row(
            ctx.code.show({ file: "control.cpp", from: "void proj1Control", title: "Teil B: Spline im Gelenkraum" }),
            ctx.code.show({ file: "control.cpp", from: "void proj2Control", mark: ["setCircleTarget(gv, beta"], title: "Teil C: Kreis im Arbeitsraum" })
          )
        );
        choose("proj1");
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    // 2) the circle as a function of beta
    {
      id: "kreis",
      title: "Ein Winkel β beschreibt den ganzen Kreis",
      async mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const w = kin.CIRCLE.omega;
        circleScene(ctx);
        ctx.text.append(
          ui.p("Du willst nicht jeden Punkt des Kreises einzeln speichern. Stattdessen beschreibst du jeden Punkt mit <b>einem</b> Winkel $\\beta$, gemessen am Mittelpunkt (center) ab dem Startpunkt. Der Sollpunkt (desired position) heißt $x_d$.")
        );
        const runs = await loadRuns(ctx, ["proj2"]);
        if (!ctx.active || !runs) return;
        const run = runs[0];

        let beta = 0;
        const xdNow = () => kin.circleTarget(beta).xd.slice(0, 2);
        const radius = robot.addPath({ points: () => [kin.CIRCLE.center, xdNow()], color: C.desired, width: 1.5, frame: "sim" });
        const xdM = robot.addMarker({ at: () => xdNow(), label: "x_d", color: C.desired, size: 1.3, frame: "sim" });

        const formula = ui.tex("", { display: true });
        const timeTex = ui.tex("", { display: true });
        const betaS = ui.slider({ label: "\\beta", min: 0, max: 2 * Math.PI, step: 0.01, value: 0, unit: "rad", color: C.desired, onInput: (v) => update(v) });
        const tS = ui.slider({ label: "t", min: 0, max: 5, step: 0.01, value: 0, unit: "s", color: C.muted, onInput: (t) => update(w * t) });

        function update(b) {
          beta = b;
          const t = beta / w;
          betaS.set(beta);
          tS.set(t);
          const [x, y] = xdNow();
          formula.set(
            String.raw`\begin{aligned} x_d &= 0.6 + r\cos\beta = 0.6 + 0.2\cdot ${ui.num(Math.cos(beta))} = ${ui.num(x)}\ \text{m} \\ y_d &= 0.35 + r\sin\beta = 0.35 + 0.2\cdot ${ui.num(Math.sin(beta))} = ${ui.num(y)}\ \text{m} \\ \alpha_d &= 0 \end{aligned}`
          );
          timeTex.set(String.raw`\beta(t) = \dot\beta\,(t - t_{start}) = 1.26 \cdot ${ui.num(t)} = ${ui.num(beta)}\ \text{rad}`);
          robot.setJoints(run.qAt(t));
          refresh(radius, xdM);
        }

        ctx.text.append(
          ui.predict({
            question: "Wo liegt $x_d$ bei $\\beta = 0$?",
            options: ["$(0.8,\\ 0.35)$ m", "$(0.6,\\ 0.55)$ m", "$(0.6,\\ 0.35)$ m"],
            correct: 0,
            answer: "Mittelpunkt plus $r\\,(\\cos 0, \\sin 0) = (0.6 + 0.2,\\ 0.35 + 0)$. Das ist genau der Startpunkt aus dem Blatt. Zieh jetzt $\\beta$ oder $t$.",
          }),
          betaS,
          tS,
          formula,
          ui.p("$\\beta$ wächst gleichmäßig mit der Zeit, mit $\\dot\\beta = \\frac{2\\pi}{5} = 1.26$ rad/s:"),
          timeTex,
          ui.quiz({
            question: "Wie lange dauert eine Runde?",
            options: ["$2\\pi$ s", "5 s", "1.26 s"],
            correct: 1,
            hints: ["$2\\pi$ ist der Winkel einer Runde, keine Zeit.", "", "1.26 rad/s ist die Winkelgeschwindigkeit $\\dot\\beta$."],
            explain: "$t = 2\\pi / \\dot\\beta = 2\\pi / \\frac{2\\pi}{5} = 5$ s. Probier es: $t = 5$ s gibt $\\beta = 6.28$ rad.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.callout("bericht", "Teil C, Task 1: „We describe the position on the circle with the angle $\\beta$.“ Danach $x_d = (0.6 + r\\cos\\beta,\\ 0.35 + r\\sin\\beta,\\ 0)$ mit $r = 0.2$ m und $\\beta(t) = \\dot\\beta\\,(t - t_{start})$. Die Orientierung soll 0 bleiben (aufrecht)."),
          ctx.code.show({ file: "control.cpp", from: "void setCircleTarget", mark: ["gv.xd[0] =", "gv.xd[1] =", "gv.xd[2] ="], title: "x_d aus β (setCircleTarget)" }),
          ctx.code.show({ file: "control.cpp", from: "void proj2Control", mark: ["double beta ="], title: "β wächst linear mit der Zeit (proj2Control)" }),
          ui.callout("beobachtung", "Der Arm zeigt die echte Stellung aus der Aufnahme proj2 zur Zeit $t$. Seine Hand liegt deshalb ein paar Millimeter neben $x_d$ – das ist der Folgefehler, den du später misst.")
        );
        update(0);
      },
    },

    // -----------------------------------------------------------------------
    // 3) desired velocity
    {
      id: "geschwindigkeit",
      title: "Die Soll-Geschwindigkeit ẋ_d",
      async mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const w = kin.CIRCLE.omega;
        circleScene(ctx);
        ctx.text.append(
          ui.p("Der Regler braucht nicht nur, <b>wo</b> der Sollpunkt ist, sondern auch, <b>wie schnell</b> er sich bewegt: die Soll-Geschwindigkeit $\\dot x_d$. Du bekommst sie, wenn du $x_d(\\beta(t))$ nach der Zeit ableitest. Das ist die Kettenregel (chain rule): $\\frac{d}{dt}\\cos\\beta = -\\dot\\beta\\sin\\beta$.")
        );
        const runs = await loadRuns(ctx, ["proj2"]);
        if (!ctx.active || !runs) return;
        const run = runs[0];

        let beta = 0.6;
        let showParts = false, showActual = true;
        const target = () => kin.circleTarget(beta, w);
        const xdNow = () => target().xd.slice(0, 2);
        const dxdNow = () => target().dxd;
        const dxRec = () => {
          const s = run.sample(beta / w);
          return [s.dx[0], s.dx[1]];
        };
        const xdM = robot.addMarker({ at: () => xdNow(), label: "x_d", color: C.desired, size: 1.2, frame: "sim" });
        const vArrow = robot.addArrow({ from: () => xdNow(), vec: () => dxdNow().slice(0, 2), scale: S_V, color: C.desired, label: "ẋ_d", width: 1.2, frame: "sim" });
        const vx = robot.addArrow({ from: () => xdNow(), vec: () => (showParts ? [dxdNow()[0], 0] : [0, 0]), scale: S_V, color: C.axisX, label: "ẋ_d,x", width: 0.7, frame: "sim" });
        const vy = robot.addArrow({ from: () => xdNow(), vec: () => (showParts ? [0, dxdNow()[1]] : [0, 0]), scale: S_V, color: C.axisY, label: "ẋ_d,y", width: 0.7, frame: "sim" });
        const vAct = robot.addArrow({ from: "ee", vec: () => (showActual ? dxRec() : [0, 0]), scale: S_V, color: C.actual, label: "ẋ", width: 0.9, frame: "sim" });

        const formula = ui.tex("", { display: true });
        const table = ui.valueTable({
          head: ["", "$\\dot x$ [m/s]", "$\\dot y$ [m/s]", "Betrag [m/s]"],
          rows: [
            ["Soll $\\dot x_d$ (Formel)", 0, 0, 0],
            ["Ist $\\dot x$ (Aufnahme, <code>gv.dx</code>)", 0, 0, 0],
          ],
        });
        const betaS = ui.slider({ label: "\\beta", min: 0, max: 2 * Math.PI, step: 0.01, value: beta, unit: "rad", color: C.desired, onInput: (v) => update(v) });

        function update(b) {
          beta = b;
          const d = dxdNow();
          const a = dxRec();
          formula.set(
            String.raw`\begin{aligned} \dot x_d &= r\dot\beta\,(-\sin\beta,\ \cos\beta,\ 0)^T \\ &= 0.2\cdot 1.26\,(${ui.num(-Math.sin(beta))},\ ${ui.num(Math.cos(beta))},\ 0)^T \\ &= (${ui.num(d[0])},\ ${ui.num(d[1])},\ 0)^T\ \text{m/s} \end{aligned}`
          );
          table.setCell(0, 1, d[0]).setCell(0, 2, d[1]).setCell(0, 3, hypot2(d));
          table.setCell(1, 1, a[0]).setCell(1, 2, a[1]).setCell(1, 3, hypot2(a));
          robot.setJoints(run.qAt(beta / w));
          refresh(xdM, vArrow, vx, vy, vAct);
        }

        ctx.text.append(
          betaS,
          formula,
          ui.h(
            "div",
            {},
            ui.toggle({ label: "Komponenten von $\\dot x_d$ zeigen", value: false, onChange: (on) => ((showParts = on), update(beta)) }),
            ui.toggle({ label: "Ist-Geschwindigkeit $\\dot x$ aus proj2 zeigen", value: true, onChange: (on) => ((showActual = on), update(beta)) })
          ),
          ui.predict({
            question: "Was würde passieren, wenn du nur $x_d$ vorgibst und $\\dot x_d = 0$ lässt?",
            options: ["Nichts, der Positionsteil reicht genauso", "Der Regler bremst die Hand, weil er Geschwindigkeit 0 verlangt", "Die Hand fährt schneller"],
            correct: 1,
            answer: "Der Regler hat einen D-Teil auf $\\dot x - \\dot x_d$ (nächste Schritte). Mit $\\dot x_d = 0$ würde er jede Bewegung bremsen – auch die gewollte entlang des Kreises.",
          }),
          ui.quiz({
            question: "Wie lang ist $\\dot x_d$ auf dem ganzen Kreis von proj2?",
            options: ["immer $r\\dot\\beta = 0.25$ m/s", "am Start 0, danach wachsend", "immer 0.2 m/s"],
            correct: 0,
            hints: ["", "So ist es erst in proj3 (Parabolic Blends, Kapitel 8). In proj2 ist $\\dot\\beta$ von Anfang an konstant.", "0.2 m ist der Radius, keine Geschwindigkeit."],
            explain: "$|\\dot x_d| = r\\dot\\beta\\sqrt{\\sin^2\\beta + \\cos^2\\beta} = 0.2 \\cdot 1.26 = 0.25$ m/s. Nur die Richtung dreht sich mit: Der Pfeil steht immer tangential zum Kreis.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Soll und Ist an dieser Stelle (Pfeile: 1 m/s ↔ 0.6 m)" }, table),
          ui.callout("bericht", "Teil C, Task 1: „The controller also needs the desired velocity. We get it by taking the derivative of $x_d$ with respect to time (chain rule).“ Bahngeschwindigkeit $r\\dot\\beta = 0.25$ m/s (Spickzettel C1)."),
          ctx.code.show({ file: "control.cpp", from: "void setCircleTarget", mark: ["gv.dxd[0] =", "gv.dxd[1] =", "gv.dxd[2] ="], title: "ẋ_d aus β und β̇ (setCircleTarget)" }),
          ui.callout("beobachtung", "Der blaue Pfeil ist die gemessene Geschwindigkeit <code>gv.dx</code> aus der Aufnahme proj2. Er ist fast so lang und so gerichtet wie $\\dot x_d$. Nur ganz am Anfang ($\\beta$ nahe 0) ist er deutlich kürzer – dazu mehr im Schritt „Die Drehmomentspitze am Start“.")
        );
        update(beta);
      },
    },

    // -----------------------------------------------------------------------
    // 4) direction of the circle
    {
      id: "richtung",
      title: "Welche Richtung? Der Blick auf die z-Achse",
      async mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        const w = kin.CIRCLE.omega;
        circleScene(ctx, [[-0.15, -0.15], [1.0, 0.8]]);
        robot.showFrame("sim", true, { length: 0.25 });
        ctx.text.append(
          ui.p("Das Blatt sagt, $\\dot\\beta$ ist positiv, „right-screw/clockwise when viewing into the positive z direction“. Rechts siehst du die Achsen des Simulatorframes: $x$ rechts, $y$ oben, und $z$ zeigt <b>aus dem Bildschirm heraus</b> zu dir.")
        );
        const runs = await loadRuns(ctx, ["proj2"]);
        if (!ctx.active || !runs) return;
        const run = runs[0];

        let t = 0;
        const xdNow = () => kin.circleTarget(w * t).xd.slice(0, 2);
        const xdM = robot.addMarker({ at: () => xdNow(), label: "x_d", color: C.desired, size: 1.3, frame: "sim" });
        const vArrow = robot.addArrow({ from: () => xdNow(), vec: () => kin.circleTarget(w * t, w).dxd.slice(0, 2), scale: S_V, color: C.desired, label: "ẋ_d", width: 1.1, frame: "sim" });
        const readout = ui.tex("", { display: true });

        robot.setJoints(run.qAt(0));
        robot.setTrace(true, { color: C.actual });
        const player = ui.player({
          t0: 0,
          t1: 5,
          loop: true,
          speeds: [0.5, 1, 2],
          onTime: (tt) => {
            if (tt < t) robot.clearTrace();
            t = tt;
            robot.setJoints(run.qAt(t));
            refresh(xdM, vArrow);
            const [x, y] = xdNow();
            readout.set(String.raw`t = ${ui.num(t)}\ \text{s},\quad \beta = ${ui.num(w * t)}\ \text{rad},\quad x_d = (${ui.num(x)},\ ${ui.num(y)})\ \text{m}`);
          },
        });

        ctx.text.append(
          ui.predict({
            question: "$\\beta$ wächst. In welche Richtung läuft $x_d$ auf dem Bildschirm, also von vorn gesehen?",
            options: ["Im Uhrzeigersinn (clockwise)", "Gegen den Uhrzeigersinn (counter-clockwise)"],
            correct: 1,
            answer: [
              ui.p("<b>Gegen den Uhrzeigersinn</b>: vom Startpunkt rechts erst nach oben, wie der Pfeil in Fig. 3. Rechte-Hand-Regel (right-hand rule): Daumen in $+z$, also zu dir, dann krümmen sich die Finger gegen den Uhrzeigersinn."),
              ui.p("Schaust du <b>in</b> die $+z$-Richtung, also von hinten durch den Bildschirm, ist dieselbe Drehung im Uhrzeigersinn. So steht es im Blatt. Probier den Knopf „Von hinten“."),
            ],
            onReveal: () => player.play(),
          }),
          player,
          readout,
          ui.buttons(
            ui.button("Von vorn (Bildschirm)", () => robot.setCamera("front")),
            ui.button("Schräg", () => robot.setCamera("iso")),
            ui.button("Von hinten (in +z schauen)", () => viewFromBehind(robot), { variant: "primary" })
          ),
          ui.quiz({
            question: "Wo ist $x_d$ bei $\\beta = \\frac{\\pi}{2}$, also nach 1.25 s?",
            options: ["$(0.6,\\ 0.55)$ m, oben", "$(0.6,\\ 0.15)$ m, unten", "$(0.4,\\ 0.35)$ m, links"],
            correct: 0,
            hints: ["", "Das wäre $\\beta = -\\frac{\\pi}{2}$: Dann liefe der Kreis im Uhrzeigersinn über dem Bildschirm.", "Links ist $\\beta = \\pi$, nach 2.5 s."],
            explain: "$\\sin\\frac{\\pi}{2} = 1$, also $y_d = 0.35 + 0.2 = 0.55$ m. $y$ zeigt im Simulator nach oben, der Kreis läuft vom Start aus erst nach oben.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.callout("bericht", "Teil C, Task 1: „a positive $\\beta$ is a rotation about the $z$ axis of the simulator frame. $z$ points out of the screen. On the screen the end effector moves counter-clockwise, like the arrow in Fig. 3 of the sheet. If you look into the positive $z$ direction, this is clockwise.“"),
          ctx.code.show({ file: "control.cpp", from: "// Sets the desired end effector position", to: "void setCircleTarget", mark: ["beta turns around the z axis"], title: "Kommentar über setCircleTarget" }),
          ui.callout("achtung", "Nicht mit Fig. 1 verwechseln: Dort zeigt $y_0$ nach unten und $z_0$ in die Seite hinein, deshalb drehen positive Gelenkwinkel dort von vorn gesehen im Uhrzeigersinn. Im Simulatorframe zeigt $z$ heraus."),
          ui.callout("beobachtung", "Die Ansicht „Von hinten“ dreht nur die Kamera. Der Kreis läuft dann im Uhrzeigersinn, und $x$ zeigt nach links. Mit der Maus kannst du die Ansicht auch selbst drehen.")
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    // 5) control law: spring and damper
    {
      id: "feder",
      title: "Das Regelgesetz: Feder und Dämpfer",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, [[0.6, 0.2], [1.0, 0.52]], { center: false });
        robot.setJoints(kin.PROJ1_GOAL);
        const x = kin.simF(kin.PROJ1_GOAL);
        const kpA = 200; // orientation gain of the report (k_v for alpha is 10)

        const st = { ex: 25, ey: -15, dex: 0, dey: 0, ea: 0, kp: 8000, kv: 280 };
        const parts = () => {
          const e = [st.ex / 1000, st.ey / 1000];
          const de = [st.dex, st.dey];
          const FP = [-st.kp * e[0], -st.kp * e[1]];
          const FD = [-st.kv * de[0], -st.kv * de[1]];
          return { e, de, FP, FD, F: [FP[0] + FD[0], FP[1] + FD[1]], Fa: -kpA * st.ea };
        };
        const xdPos = () => [x[0] - st.ex / 1000, x[1] - st.ey / 1000];

        robot.addMarker({ at: "ee", label: "x", color: C.actual, size: 0.8, frame: "sim" });
        const xdM = robot.addMarker({ at: () => xdPos(), label: "x_d", color: C.desired, size: 1.1, frame: "sim" });
        const spring = robot.addPath({ points: () => [xdPos(), x.slice(0, 2)], color: C.desired, dashed: true, width: 1.5, frame: "sim" });
        const aP = robot.addArrow({ from: "ee", vec: () => parts().FP, scale: S_F, color: FORCE_P, label: "F_P", width: 0.8, frame: "sim" });
        const aD = robot.addArrow({ from: "ee", vec: () => parts().FD, scale: S_F, color: FORCE_D, label: "F_D", width: 0.8, frame: "sim" });
        const aF = robot.addArrow({ from: "ee", vec: () => parts().F, scale: S_F, color: C.force, label: "F", width: 1.4, frame: "sim" });

        const fP = ui.tex("", { display: true });
        const fD = ui.tex("", { display: true });
        const fSum = ui.tex("", { display: true });
        const fA = ui.tex("", { display: true });
        const s = {};
        const mk = (key, label, min, max, step, unit, color, digits = 2) =>
          (s[key] = ui.slider({ label, min, max, step, value: st[key], unit, color, digits, onInput: (v) => ((st[key] = v), update()) }));

        function update() {
          const p = parts();
          const n = ui.num;
          fP.set(String.raw`F_P = -k_p\,(x - x_d) = -${n(st.kp, 0)}\begin{pmatrix} ${n(p.e[0], 3)} \\ ${n(p.e[1], 3)} \end{pmatrix} = \begin{pmatrix} ${n(p.FP[0])} \\ ${n(p.FP[1])} \end{pmatrix}\text{N}`);
          fD.set(String.raw`F_D = -k_v\,(\dot x - \dot x_d) = -${n(st.kv, 0)}\begin{pmatrix} ${n(p.de[0])} \\ ${n(p.de[1])} \end{pmatrix} = \begin{pmatrix} ${n(p.FD[0])} \\ ${n(p.FD[1])} \end{pmatrix}\text{N}`);
          fSum.set(String.raw`F = F_P + F_D = \begin{pmatrix} ${n(p.F[0])} \\ ${n(p.F[1])} \end{pmatrix}\text{N},\qquad |F| = ${n(hypot2(p.F))}\ \text{N}`);
          fA.set(String.raw`F_\alpha = -k_{p,\alpha}\,(\alpha - \alpha_d) = -200 \cdot ${n(st.ea)} = ${n(p.Fa)}\ \text{Nm}`);
          refresh(xdM, spring, aP, aD, aF);
        }

        ctx.text.append(
          ui.p("Jetzt der Regler (controller). Er rechnet zuerst eine <b>Kraft</b> $F$ an der Hand aus – wie eine Feder (spring) und ein Dämpfer (damper) zwischen Istwert $x$ (actual) und Sollwert $x_d$:"),
          ui.tex("F = -k_p\\,(x - x_d) - k_v\\,(\\dot x - \\dot x_d)", { display: true }),
          ui.p("Der erste Teil zieht die Hand zum Sollpunkt (P-Teil), der zweite gleicht die Geschwindigkeiten an (D-Teil). Stell den Fehler $e = x - x_d$ und den Geschwindigkeitsfehler $\\dot e = \\dot x - \\dot x_d$ ein:"),
          mk("ex", "e_x", -40, 40, 0.5, "mm", C.axisX, 1),
          mk("ey", "e_y", -40, 40, 0.5, "mm", C.axisY, 1),
          mk("dex", "\\dot e_x", -0.3, 0.3, 0.01, "m/s", C.axisX),
          mk("dey", "\\dot e_y", -0.3, 0.3, 0.01, "m/s", C.axisY),
          ui.predict({
            question: "Die Hand steht genau auf $x_d$ und steht still. $x_d$ läuft aber mit 0.25 m/s nach oben. Wohin zeigt $F$?",
            options: ["$F = 0$, es gibt ja keinen Positionsfehler", "Nach oben: der D-Teil zieht die Hand mit", "Nach unten"],
            correct: 1,
            answer: "$\\dot x - \\dot x_d = (0,\\ -0.25)$ m/s, also $F_D = -280 \\cdot (0,\\ -0.25) = (0,\\ 70)$ N nach oben. Genau diese Lage gibt es beim Start von proj2 – merk dir die 70 N.",
            onReveal: () => {
              Object.assign(st, { ex: 0, ey: 0, dex: 0, dey: -0.25 });
              ["ex", "ey", "dex", "dey"].forEach((k) => s[k].set(st[k]));
              update();
            },
          }),
          ui.quiz({
            question: "$k_p = 8000$ N/m, die Hand ist 10 mm neben $x_d$, beide stehen still. Wie groß ist $|F|$?",
            options: ["8 N", "80 N", "800 N"],
            correct: 1,
            hints: ["Rechne in Metern: 10 mm = 0.01 m.", "", "Rechne in Metern: 10 mm = 0.01 m."],
            explain: "$|F| = k_p \\cdot |x - x_d| = 8000\\ \\text{N/m} \\cdot 0.01\\ \\text{m} = 80$ N. Eine steife Feder.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Kraft live (Pfeile: 100 N ↔ 0.15 m)" },
            fP,
            fD,
            fSum,
            ui.row(mk("kp", "k_p", 0, 12000, 100, "N/m", C.force, 0), mk("kv", "k_v", 0, 500, 5, "Ns/m", C.force, 0))
          ),
          ui.card(
            { title: "Die dritte Komponente: ein Moment für die Orientierung" },
            mk("ea", "e_\\alpha", -0.05, 0.05, 0.001, "rad", C.muted, 3),
            fA,
            ui.p("$x$ hat drei Einträge $(x, y, \\alpha)$, also auch $F$. Der dritte ist ein Moment (torque) in Nm, das die Hand aufrecht hält ($\\alpha_d = 0$). Eure Gains dafür: $k_p = 200$, $k_v = 10$ (hier ohne Winkelgeschwindigkeit).")
          ),
          ui.callout("bericht", "Teil C, Task 2: „The third entry of $F$ is a torque for the orientation.“ und „You can think of $F$ as a spring and a damper that pull the end effector to the desired point.“ Gains: $k_p = [8000,\\ 8000,\\ 200]^T$, $k_v = [280,\\ 280,\\ 10]^T$."),
          ctx.code.show({ file: "control.cpp", from: "void operationalSpaceControl", mark: ["PrVector F ="], title: "Die Kraft in einer Zeile" })
        );
        update();
      },
    },

    // -----------------------------------------------------------------------
    // 6) J^T maps the force to joint torques
    {
      id: "jacobi-t",
      title: "Jᵀ verteilt die Kraft auf die Gelenke",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setModel("sim");
        robot.fitView([-0.15, -0.2], [1.1, 0.8]);
        robot.setJoints(kin.PROJ1_GOAL);
        robot.enableDrag(true);

        const st = { phi: Math.PI / 2, mag: 70, Fa: 0, joint: 0, showJ: true };
        const force = () => [st.mag * Math.cos(st.phi), st.mag * Math.sin(st.phi), st.Fa];
        const JT = (q) => kin.transpose(kin.simJ(q));

        const aF = robot.addArrow({ from: "ee", vec: () => force().slice(0, 2), scale: S_F, color: C.force, label: "F", width: 1.4, frame: "sim" });
        const jArrows = [0, 1, 2].map((j) =>
          robot.addArrow({
            from: "ee",
            vec: (q) => (st.showJ ? kin.column(kin.simJ(q), j).slice(0, 2) : [0, 0]),
            scale: 0.3,
            color: C.joint[j],
            label: `J_${j + 1}`,
            width: j === st.joint ? 1.2 : 0.6,
            frame: "sim",
          })
        );

        const M = ui.matrix({
          name: "J^T(q)",
          values: JT(robot.getJoints()),
          rowLabels: ["Gelenk 1", "Gelenk 2", "Gelenk 3"],
          colLabels: ["$F_x$", "$F_y$", "$F_\\alpha$"],
        });
        const bars = torqueBars(ui, { limits: kin.TAU_MAX, colors: C.joint, title: "$J^T F$ im Vergleich zu $\\tau_{\\max}$ = 156.4 / 89.4 / 20.1 Nm (ohne $G$)" });
        const rowTex = ui.tex("", { display: true });
        const tauTex = ui.tex("", { display: true });

        function update(q = robot.getJoints()) {
          const J = kin.simJ(q);
          const F = force();
          const tau = kin.matVec(kin.transpose(J), F);
          M.set(kin.transpose(J));
          M.clearHighlight().highlight({ row: st.joint }, "var(--hl)");
          bars.set(tau);
          const j = st.joint, n = ui.num;
          const pn = (v) => (v < 0 ? `(${n(v)})` : n(v));
          rowTex.set(
            String.raw`\begin{aligned} \tau_${j + 1} &= J_{x,${j + 1}}\,F_x + J_{y,${j + 1}}\,F_y + 1\cdot F_\alpha \\ &= ${pn(J[0][j])}\cdot ${pn(F[0])} + ${pn(J[1][j])}\cdot ${pn(F[1])} + ${pn(F[2])} = ${n(tau[j])}\ \text{Nm} \end{aligned}`
          );
          tauTex.set(String.raw`J^T F = (${n(tau[0])},\ ${n(tau[1])},\ ${n(tau[2])})\ \text{Nm}`);
          jArrows.forEach((a, k) => a.set({ width: k === st.joint ? 1.25 : 0.6 }));
          refresh(aF);
        }

        const phiS = ui.slider({ label: "\\varphi", min: -Math.PI, max: Math.PI, step: 0.01, value: st.phi, unit: "rad", color: C.force, onInput: (v) => ((st.phi = v), update()) });
        const magS = ui.slider({ label: "|F|", min: 0, max: 150, step: 1, value: st.mag, unit: "N", color: C.force, digits: 0, onInput: (v) => ((st.mag = v), update()) });
        const faS = ui.slider({ label: "F_\\alpha", min: -5, max: 5, step: 0.1, value: st.Fa, unit: "Nm", color: C.muted, digits: 1, onInput: (v) => ((st.Fa = v), update()) });
        const jointSel = ui.segmented({
          options: [
            { value: 0, label: "Gelenk 1" },
            { value: 1, label: "Gelenk 2" },
            { value: 2, label: "Gelenk 3" },
          ],
          value: 0,
          onChange: (v) => ((st.joint = v), update()),
        });
        const sliders = ui.jointSliders(robot, {
          presets: [
            { label: "Kreisstart (proj1-Ziel)", q: kin.PROJ1_GOAL },
            { label: "q = 0", q: [0, 0, 0] },
            { label: "gestreckt (q₂ = π/2)", q: [0, Math.PI / 2, 0] },
          ],
          onChange: (q) => update(q),
        });

        ctx.text.append(
          ui.p("Die Gelenke können keine Kraft an der Hand erzeugen, nur Drehmomente (torques). Die transponierte Jacobi-Matrix (transposed Jacobian) rechnet um, dazu kommt die Schwerkraftkompensation (gravity compensation):"),
          ui.tex("\\tau = J^T(q)\\,F + G(q)", { display: true }),
          ui.p("Zeile $j$ von $J^T$ ist Spalte $j$ von $J$, also der Pfeil $J_j$: die Richtung, in die Gelenk $j$ die Hand bewegt. Dreh die Kraft $F$ (Winkel $\\varphi$) und schau, welches Gelenk arbeiten muss."),
          phiS,
          magS,
          faS,
          ui.buttons(
            ui.button("F senkrecht zu J₂ stellen", () => {
              const c = kin.column(kin.simJ(robot.getJoints()), 1);
              st.phi = kin.wrapAngle(Math.atan2(c[1], c[0]) + Math.PI / 2);
              phiS.set(st.phi);
              st.joint = 1;
              jointSel.value = 1;
              update();
            }, { variant: "small" }),
            ui.toggle({ label: "Spalten von $J$ als Pfeile (×0.3)", value: true, onChange: (on) => ((st.showJ = on), refresh(...jArrows)) })
          ),
          sliders,
          ui.quiz({
            question: "$F$ steht senkrecht auf dem Pfeil $J_2$, und $F_\\alpha = 0$. Wie groß ist der Anteil von $F$ an $\\tau_2$?",
            options: ["0", "$|F|$ mal Länge von $J_2$", "Das hängt von $G$ ab"],
            correct: 0,
            hints: ["", "Das gilt, wenn $F$ genau in Richtung $J_2$ zeigt.", "$G$ kommt dazu, aber getrennt von $F$: $\\tau = J^T F + G$."],
            explain: "$\\tau_2 = J_2 \\cdot F$ ist ein Skalarprodukt. Steht $F$ senkrecht auf $J_2$, kann Gelenk 2 die Hand nicht in Richtung $F$ bewegen – es muss also auch nichts dazu beitragen. Probier es mit dem Knopf.",
            onSolved: ctx.done,
          })
        );

        const gInfo = ui.h("div", {}, ui.p("Lade $G$ am Kreisstart aus der Aufnahme …"));
        ctx.board.append(
          ui.card({ title: "Welches Gelenk? Zeile in $J^T$ markieren" }, ui.h("div", { style: { marginBottom: "8px" } }, jointSel), M, rowTex, tauTex),
          ui.card({}, bars),
          ui.callout("beobachtung", [
            "Gerechnet mit der Jacobi-Matrix unseres Simulatormodells (Ableitung von <code>gv.x</code>, siehe letzter Schritt). Die Zeile für $\\alpha$ ist $(1, 1, 1)$: Ein Moment $F_\\alpha$ geht gleich in alle drei Gelenke.",
            gInfo,
          ]),
          ui.callout("bericht", "Teil C, Task 2: „Then we turn this force into joint torques with the transposed Jacobian and add the gravity compensation (lecture): $\\tau = J^T(q)\\,F + G(q)$.“"),
          ctx.code.show({ file: "control.cpp", from: "void operationalSpaceControl", mark: ["gv.tau = gv.Jtranspose * F + gv.G;"], title: "J^T F + G im Code" })
        );
        update();
        ctx.data.loadRun("proj2").then(
          (run) => {
            if (!ctx.active) return;
            const G = run.at(run.indexAt(-0.1)).tau;
            gInfo.textContent = "";
            gInfo.append(
              ui.p(`Am Kreisstart hält Float den Arm mit $\\tau = G = (${ui.num(G[0])},\\ ${ui.num(G[1])},\\ ${ui.num(G[2])})$ Nm (proj2 kurz vor dem Start, <code>floatControl</code> setzt $\\tau = G$). Zeigt $J^T F$ an Gelenk 1 in dieselbe Richtung wie $G_1$ (so ist es beim Start von proj2), bleibt dafür nur etwa $156.4 - ${ui.num(Math.abs(G[0]), 1)} = ${ui.num(kin.TAU_MAX[0] - Math.abs(G[0]), 1)}$ Nm Luft.`)
            );
          },
          () => ctx.active && (gInfo.textContent = "")
        );
      },
    },

    // -----------------------------------------------------------------------
    // 7) no inverse kinematics
    {
      id: "keine-ik",
      title: "Warum keine inverse Kinematik nötig ist",
      async mount(ctx) {
        const { ui, robot, plot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, VIEW_ARM, { center: false });
        ctx.text.append(
          ui.p("Für Teil B brauchtest du Soll-Gelenkwinkel $q_d$. Um $q_d$ aus dem Kreis zu bekommen, müsstest du die inverse Kinematik (inverse kinematics) lösen: zu jedem $x_d$ die passenden Winkel finden. Das Blatt sagt zu Beginn von Teil C: Das ist schwierig – deshalb umgeht man es mit einem Regler und der Jacobi-Matrix.")
        );
        const flows = flowRows(ui, [
          { id: "B", label: "Teil B (proj1): Sollwerte im Gelenkraum", boxes: ["Spline $q_d(t)$", "$\\tau = -k_p(q - q_d) - k_v(\\dot q - \\dot q_d) + G$", "Roboter"] },
          { id: "IK", label: "Umweg, den ihr <b>nicht</b> gegangen seid", boxes: ["Kreis $x_d(t)$", "inverse Kinematik", "$q_d(t)$", "Gelenk-PD wie Teil B"], crossed: true },
          { id: "C", label: "Teil C (proj2): Fehler direkt im Arbeitsraum", boxes: ["Kreis $x_d, \\dot x_d$", "$x - x_d,\\ \\dot x - \\dot x_d$", "$F$", "$\\tau = J^T F + G$", "Roboter"] },
        ]);
        const flowSel = ui.segmented({
          options: [
            { value: "B", label: "Teil B" },
            { value: "IK", label: "Umweg über IK" },
            { value: "C", label: "Teil C" },
          ],
          value: "C",
          onChange: (v) => flows.select(v),
        });
        flows.select("C");

        const runs = await loadRuns(ctx, ["proj2"]);
        if (!ctx.active || !runs) return;
        const run = runs[0];
        const qd0 = run.at(run.indexAt(1)).qd;
        robot.setGhost(qd0, { opacity: 0.25 });
        robot.addMarker({ at: ctx.kin.simF(qd0).slice(0, 2), label: "Hand bei gv.qd", color: C.desired, size: 0.7, frame: "sim" });

        const qPlot = plot.create({
          height: 200,
          xLabel: "t [s]",
          yLabel: "q [rad]",
          series: [0, 1, 2].flatMap((j) => [
            { id: "q" + j, label: `q${j + 1}`, color: C.joint[j], x: run.t, y: run.q[j] },
            { id: "qd" + j, label: `gv.qd[${j}]`, color: C.joint[j], dash: [6, 4], width: 1.5, x: run.t, y: run.qd[j] },
          ]),
          vMarkers: [{ x: 0, label: "Start proj2" }],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const player = ui.player({
          t0: -0.5,
          t1: 5,
          onTime: (t) => {
            robot.setJoints(run.qAt(t));
            qPlot.setCursor(t);
          },
        });
        const range = [0, 1, 2].map((j) => {
          let lo = Infinity, hi = -Infinity;
          for (let i = 0; i < run.n; i++) if (run.t[i] >= 0 && run.t[i] <= 5) (lo = Math.min(lo, run.q[j][i])), (hi = Math.max(hi, run.q[j][i]));
          return hi - lo;
        });

        ctx.text.append(
          flowSel,
          player,
          ui.quiz({
            title: "Kontrollfrage (mehrere richtig)",
            question: "Welche Variablen liest <code>operationalSpaceControl</code>?",
            options: ["<code>gv.x</code>, <code>gv.dx</code>", "<code>gv.xd</code>, <code>gv.dxd</code>", "<code>gv.kp</code>, <code>gv.kv</code>", "<code>gv.Jtranspose</code>, <code>gv.G</code>", "<code>gv.qd</code>, <code>gv.dqd</code>"],
            correct: [0, 1, 2, 3],
            hints: ["", "", "", "", "$q_d$ gehört zu Teil B. Genau die braucht der Regler im Arbeitsraum nicht – sonst bräuchtest du die inverse Kinematik."],
            explain: "Alles im Arbeitsraum plus $J^T$ und $G$ vom Simulator. Kein $q_d$, also keine inverse Kinematik.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Zwei Wege zum Drehmoment" }, flows),
          ui.card({ title: "proj2: die Gelenke drehen sich, gv.qd bleibt stehen" }, qPlot.el),
          ui.callout("beobachtung", `In der Aufnahme bleibt <code>gv.qd</code> während proj2 auf dem Ziel von proj1 stehen: $(${ui.num(qd0[0])},\\ ${ui.num(qd0[1])},\\ ${ui.num(qd0[2])})$ rad (grauer Geist-Arm). proj2 schreibt $q_d$ nie. Trotzdem drehen sich die Gelenke in einer Runde um bis zu $${ui.num(range[0])}$, $${ui.num(range[1])}$ und $${ui.num(range[2])}$ rad.`),
          ui.callout("bericht", "Teil C, Task 2: „We do not need inverse kinematics, because we compute the error directly in $x$, $y$ and $\\alpha$.“"),
          ctx.code.show({ file: "control.cpp", from: "void operationalSpaceControl", mark: ["PrVector F =", "gv.tau = gv.Jtranspose"], title: "Kein q_d im Regler" })
        );
        robot.setJoints(run.qAt(-0.5));
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    // 8) replay of proj2
    {
      id: "aufnahme",
      title: "Die echte Fahrt: proj2 abspielen",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, VIEW_ARM, { center: false });
        ctx.text.append(
          ui.p("Das ist die Aufnahme aus dem Simulator mit euren Gains $k_p = 8000/8000/200$ und $k_v = 280/280/10$. Vorher hat proj1 den Arm zum Kreisstart gefahren, erst dann lief die Aufnahme. Spiel ab oder zieh die Zeitmarke in einem Plot.")
        );
        const runs = await loadRuns(ctx, ["proj2"]);
        if (!ctx.active || !runs) return;
        const run = runs[0];
        const gains = gainsOf(run);
        const stats = runStats(run, 0, 5);
        const tMax = timeOfMaxError(run, 0, 5);
        let showF = false;
        let iNow = 0;

        robot.addPath({ points: actualPath(run, 0, 5), color: C.actual, width: 2, opacity: 0.5, frame: "sim" });
        const target = robot.addMarker({ at: [0.8, 0.35], color: C.desired, label: "x_d", frame: "sim" });
        const fArrow = robot.addArrow({
          from: "ee",
          vec: () => {
            if (!showF) return [0, 0];
            const F = forceParts(kin, run, iNow, gains).F;
            return Number.isNaN(F[0]) ? [0, 0] : F.slice(0, 2);
          },
          scale: S_F,
          color: C.force,
          label: "F",
          width: 1.2,
          frame: "sim",
        });

        const seek = (t) => player.seek(t);
        const posPlot = plot.create({
          height: 170,
          xLabel: "t [s]",
          yLabel: "x, y [m]",
          series: [
            { id: "xd", label: "x_d", color: C.axisX, dash: [6, 4], x: run.t, y: xdSeries(run, 0) },
            { id: "x", label: "x", color: C.axisX, width: 1.5, x: run.t, y: run.x[0] },
            { id: "yd", label: "y_d", color: C.axisY, dash: [6, 4], x: run.t, y: xdSeries(run, 1) },
            { id: "y", label: "y", color: C.axisY, width: 1.5, x: run.t, y: run.x[1] },
          ],
          vMarkers: [{ x: 0, label: "Start" }, { x: 5, label: "1 Runde" }],
          cursor: true,
          onCursor: seek,
        });
        const alphaPlot = plot.create({
          height: 130,
          xLabel: "t [s]",
          yLabel: "α [rad]",
          series: [
            { id: "ad", label: "α_d = 0", color: C.desired, dash: [6, 4], x: run.t, y: xdSeries(run, 2) },
            { id: "a", label: "α", color: C.actual, width: 1.5, x: run.t, y: run.x[2] },
          ],
          vMarkers: [{ x: 0, label: "Start" }, { x: 5, label: "1 Runde" }],
          cursor: true,
          onCursor: seek,
        });
        const errPlot = plot.create({
          height: 150,
          xLabel: "t [s]",
          yLabel: "|x − x_d| [mm]",
          series: [{ id: "e", label: "Positionsfehler", color: C.actual, x: run.t, y: run.errorSeries().map((e) => e * 1000) }],
          hLines: [{ y: 11, label: "11 mm", color: C.muted }],
          vMarkers: [{ x: 0, label: "Start" }, { x: tMax, label: "max", color: C.warn }, { x: 5, label: "1 Runde" }],
          cursor: true,
          onCursor: seek,
        });
        const tauPlot = plot.create({
          height: 210,
          xLabel: "t [s]",
          yLabel: "τ [Nm]",
          series: [0, 1, 2].map((j) => ({ id: "t" + j, label: "τ" + (j + 1), color: C.joint[j], x: run.t, y: run.tau[j] })),
          hLines: [
            { y: -kin.TAU_MAX[0], label: "−τmax,1 = −156.4", color: C.warn },
            { y: -kin.TAU_MAX[1], label: "−τmax,2 = −89.4", color: C.warn, dash: [2, 4] },
            { y: kin.TAU_MAX[1], label: "τmax,2 = 89.4", color: C.warn, dash: [2, 4] },
          ],
          vMarkers: [{ x: 0, label: "Start" }, { x: 5, label: "1 Runde" }],
          cursor: true,
          onCursor: seek,
        });
        const xd = [], xa = [];
        for (let i = 0; i < run.n; i++) {
          if (run.t[i] < 0 || run.t[i] > 5 || Number.isNaN(run.error(i))) continue;
          xd.push([run.xd[0][i], run.xd[1][i]]);
          xa.push([run.x[0][i], run.x[1][i]]);
        }
        const xyPlot = plot.create({
          height: 260,
          xLabel: "x [m]",
          yLabel: "y [m]",
          equalAspect: true,
          legendValues: false,
          series: [
            { id: "xd", label: "x_d", color: C.desired, dash: [6, 4], x: xd.map((p) => p[0]), y: xd.map((p) => p[1]) },
            { id: "x", label: "x", color: C.actual, x: xa.map((p) => p[0]), y: xa.map((p) => p[1]) },
          ],
        });
        const readout = ui.valueTable({
          head: ["", "$x$ [m]", "$y$ [m]", "$\\alpha$ [rad]"],
          rows: [
            ["Ist $x$", 0, 0, 0],
            ["Soll $x_d$", 0, 0, 0],
            ["Fehler [mm]", 0, 0, ""],
          ],
        });

        const player = ui.player({
          t0: run.tStart,
          t1: run.tEnd,
          onTime: (t) => {
            const s = run.sample(t);
            iNow = run.nearestIndex(t);
            robot.setJoints(s.q);
            [posPlot, alphaPlot, errPlot, tauPlot].forEach((p) => p.setCursor(t));
            xyPlot.setPoint("x", s.x[0], s.x[1], { color: C.actual });
            readout.setCell(0, 1, s.x[0]).setCell(0, 2, s.x[1]).setCell(0, 3, s.x[2]);
            if (!Number.isNaN(s.xd[0])) {
              xyPlot.setPoint("xd", s.xd[0], s.xd[1], { color: C.desired });
              target.set({ at: [s.xd[0], s.xd[1]] });
            }
            readout.setCell(1, 1, s.xd[0]).setCell(1, 2, s.xd[1]).setCell(1, 3, s.xd[2]);
            readout.setCell(2, 1, (s.x[0] - s.xd[0]) * 1000).setCell(2, 2, (s.x[1] - s.xd[1]) * 1000);
            refresh(fArrow);
          },
        });

        const statTable = ui.valueTable({
          head: ["eine Runde, 0 … 5 s", "aus der Aufnahme", "Bericht"],
          rows: [
            ["RMS-Fehler [mm]", ui.fmt(stats.rms * 1000, 2), "7"],
            ["max. Fehler [mm]", ui.fmt(stats.max * 1000, 2), "unter 11"],
            ["max. $|\\alpha|$ [rad]", ui.fmt(stats.alphaMax, 3), "unter 0.03"],
            ["max. $|\\tau_1|$ / $|\\tau_2|$ / $|\\tau_3|$ [Nm]", stats.tauMax.map((v) => ui.fmt(v, 1)).join(" / "), "116 / 38 / 1"],
            ["Grenzen $\\tau_{\\max}$ [Nm]", "156.4 / 89.4 / 20.1", ""],
          ],
        });

        ctx.text.append(
          player,
          readout,
          ui.toggle({ label: "Kraft $F$ aus der Aufnahme an der Hand zeigen", value: false, onChange: (on) => ((showF = on), refresh(fArrow)) }),
          ui.buttons(ui.button("Zum größten Fehler springen", () => player.seek(tMax), { variant: "small" }), ui.button("Spur löschen", () => robot.clearTrace(), { variant: "small" })),
          ui.card({ title: "Zahlen der Runde" }, statTable),
          ui.quiz({
            question: "Welches Gelenk kommt seiner Drehmomentgrenze am nächsten?",
            options: ["Gelenk 1", "Gelenk 2", "Gelenk 3"],
            correct: 0,
            hints: ["", "38 von 89.4 Nm sind etwa 42 %. Schau dir Gelenk 1 an.", "Gelenk 3 braucht nur etwa 1 von 20.1 Nm."],
            explain: `${ui.fmt(stats.tauMax[0], 1)} von 156.4 Nm, also etwa ${ui.fmt((100 * stats.tauMax[0]) / kin.TAU_MAX[0], 0)} %. Gelenk 1 trägt den ganzen Arm, deshalb begrenzt es später auch $k_p$.`,
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          posPlot.el,
          alphaPlot.el,
          errPlot.el,
          tauPlot.el,
          ui.row(xyPlot.el, ui.h("div", {}, ui.callout("bericht", "Teil C, Task 3, Fig. 4 und 5: „the position error is always below 11 mm (0.01 m) and the orientation error is below 0.03 rad. The torques stay inside the limits. The largest values are 116 Nm at joint 1 (limit 156.4), 38 Nm at joint 2 (limit 89.4) and 1 Nm at joint 3 (limit 20.1).“"), ctx.code.show({ file: "control.cpp", from: "void proj2Control", title: "Läuft in jedem Regeltakt" }))),
          ui.callout("beobachtung", `Der größte Fehler tritt nicht am Start auf, sondern bei $t = ${ui.num(tMax)}$ s. Vor dem Start ist $x_d$ in der Aufnahme noch 0 (nicht gesetzt), deshalb fehlen dort die gestrichelten Linien.`)
        );
        robot.setJoints(run.qAt(run.tStart));
        robot.setTrace(true, { color: C.actual });
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    // 9) torque peak at the start
    {
      id: "spitze",
      title: "Die Drehmomentspitze am Start",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, [[0.52, 0.18], [0.98, 0.56]], { center: false });
        ctx.text.append(ui.p("Im Plot von $\\tau_1$ fällt eine Spitze (peak) auf. Bevor du sie suchst: Rate, wo sie liegt."));
        const runs = await loadRuns(ctx, ["proj2"]);
        if (!ctx.active || !runs) return;
        const run = runs[0];
        const gains = gainsOf(run);
        const T0 = -0.3, T1 = 1.5;
        const win = windowOf(run, T0, T1);
        const tt = win(run.t);
        const idx = win(run.t.map((_, i) => i));
        const parts = idx.map((i) => forceParts(kin, run, i, gains));
        const vDes = idx.map((i) => (run.t[i] < 0 ? 0 : hypot2(desiredVelocity(kin, run, i))));
        const vAct = idx.map((i) => Math.hypot(run.dx[0][i], run.dx[1][i]));
        const G = run.at(run.indexAt(-0.1)).tau;
        const iPeak = idx.reduce((b, i) => (Math.abs(run.tau[0][i]) > Math.abs(run.tau[0][b]) ? i : b), idx[0]);
        let iNow = idx[0];

        const xdM = robot.addMarker({ at: () => (Number.isNaN(run.error(iNow)) ? [0.8, 0.35] : [run.xd[0][iNow], run.xd[1][iNow]]), color: C.desired, label: "x_d", frame: "sim" });
        robot.addPath({ points: actualPath(run, 0, T1), color: C.actual, width: 2, opacity: 0.6, frame: "sim" });
        const nz = (v) => (Number.isNaN(v[0]) ? [0, 0] : v.slice(0, 2));
        const pNow = () => forceParts(kin, run, iNow, gains);
        const aP = robot.addArrow({ from: "ee", vec: () => nz(pNow().FP), scale: S_F * 0.5, color: FORCE_P, label: "F_P", width: 0.8, frame: "sim" });
        const aD = robot.addArrow({ from: "ee", vec: () => nz(pNow().FD), scale: S_F * 0.5, color: FORCE_D, label: "F_D", width: 1.1, frame: "sim" });
        const aV = robot.addArrow({ from: () => [run.xd[0][iNow] || 0.8, run.xd[1][iNow] || 0.35], vec: () => nz(pNow().dxd), scale: 0.3, color: C.desired, label: "ẋ_d", width: 0.8, frame: "sim" });

        const seek = (t) => player.seek(t);
        const vPlot = plot.create({
          height: 150,
          xLabel: "t [s]",
          yLabel: "Geschw. [m/s]",
          series: [
            { id: "vd", label: "|ẋ_d|", color: C.desired, dash: [6, 4], x: tt, y: vDes },
            { id: "v", label: "|ẋ| (gv.dx)", color: C.actual, x: tt, y: vAct },
          ],
          vMarkers: [{ x: 0, label: "Start" }],
          cursor: true,
          onCursor: seek,
        });
        const fPlot = plot.create({
          height: 150,
          xLabel: "t [s]",
          yLabel: "|F| [N]",
          series: [
            { id: "fp", label: "|F_P| (Feder)", color: FORCE_P, x: tt, y: parts.map((p) => hypot2(p.FP)) },
            { id: "fd", label: "|F_D| (Dämpfer)", color: FORCE_D, x: tt, y: parts.map((p) => hypot2(p.FD)) },
          ],
          vMarkers: [{ x: 0, label: "Start" }],
          cursor: true,
          onCursor: seek,
        });
        const tPlot = plot.create({
          height: 170,
          xLabel: "t [s]",
          yLabel: "τ₁ [Nm]",
          series: [{ id: "t1", label: "τ1", color: C.joint[0], x: tt, y: win(run.tau[0]) }],
          hLines: [
            { y: -kin.TAU_MAX[0], label: "−τmax,1 = −156.4", color: C.warn },
            { y: G[0], label: "G₁ (Float vor dem Start)", color: C.muted, dash: [2, 3] },
          ],
          vMarkers: [{ x: 0, label: "Start" }],
          cursor: true,
          onCursor: seek,
        });
        const zx = [], zy = [], zdx = [], zdy = [];
        for (const i of idx) {
          if (run.t[i] < 0 || Number.isNaN(run.error(i))) continue;
          zx.push(run.x[0][i]), zy.push(run.x[1][i]), zdx.push(run.xd[0][i]), zdy.push(run.xd[1][i]);
        }
        const xyPlot = plot.create({
          height: 240,
          xLabel: "x [m]",
          yLabel: "y [m]",
          equalAspect: true,
          legendValues: false,
          series: [
            { id: "xd", label: "x_d", color: C.desired, dash: [6, 4], x: zdx, y: zdy },
            { id: "x", label: "x", color: C.actual, x: zx, y: zy },
          ],
        });
        const live = ui.tex("", { display: true });
        const live2 = ui.tex("", { display: true });

        const player = ui.player({
          t0: T0,
          t1: T1,
          speed: 0.25,
          speeds: [0.1, 0.25, 0.5, 1],
          onTime: (t) => {
            iNow = run.nearestIndex(t);
            robot.setJoints(run.qAt(t));
            [vPlot, fPlot, tPlot].forEach((p) => p.setCursor(t));
            xyPlot.setPoint("x", run.x[0][iNow], run.x[1][iNow], { color: C.actual });
            refresh(xdM, aP, aD, aV);
            const p = pNow(), n = ui.num;
            if (Number.isNaN(p.F[0])) {
              live.set(String.raw`t = ${n(run.t[iNow])}\ \text{s: Float, } \tau = G`);
              live2.set(String.raw`\tau_1 = G_1 = ${n(run.tau[0][iNow])}\ \text{Nm}`);
            } else {
              const dv = [run.dx[0][iNow] - p.dxd[0], run.dx[1][iNow] - p.dxd[1]];
              live.set(String.raw`F_D = -280\begin{pmatrix} ${n(dv[0])} \\ ${n(dv[1])} \end{pmatrix} = \begin{pmatrix} ${n(p.FD[0])} \\ ${n(p.FD[1])} \end{pmatrix}\text{N}`);
              live2.set(String.raw`t = ${n(run.t[iNow], 3)}\ \text{s}:\ |F_P| = ${n(hypot2(p.FP))}\ \text{N},\ \tau_1 = ${n(run.tau[0][iNow])}\ \text{Nm}`);
            }
          },
        });

        ctx.text.append(
          ui.predict({
            question: "Wann ist $|\\tau_1|$ in proj2 am größten?",
            options: ["Direkt beim Start, $t = 0$", "Oben auf dem Kreis, $t \\approx 1.25$ s", "Gleichmäßig, es gibt keine Spitze"],
            correct: 0,
            answer: [
              ui.p("Direkt beim Start. Der Arm steht still, aber $\\dot x_d$ springt von 0 auf $r\\dot\\beta = 0.25$ m/s. Der D-Teil sieht sofort einen großen Fehler $\\dot x - \\dot x_d$ und verlangt eine große Kraft – rund 70 N, wie im Schritt „Feder und Dämpfer“."),
              ui.p("Schau in den Plots: $|F_D|$ (dunkel) springt bei $t = 0$ hoch und fällt wieder, sobald die Hand Fahrt aufgenommen hat. Im $x$-$y$-Bild verlässt die Hand kurz nach dem Start den Kreis ein Stück."),
            ],
            onReveal: () => player.seek(run.t[iPeak]),
          }),
          player,
          live,
          live2,
          ui.buttons(ui.button("Zur Spitze springen", () => player.seek(run.t[iPeak]), { variant: "small" })),
          ui.quiz({
            question: "Was beseitigt diese Spitze?",
            options: ["ein größeres $k_v$", "$\\dot x_d$ sanft hochfahren statt springen lassen (Parabolic Blends, C4)", "ein kleineres $k_p$"],
            correct: 1,
            hints: ["Umgekehrt: Der D-Teil ist ja die Ursache. Mit $k_v = 500$ wurden es 168 Nm (Bericht).", "", "$|F_P|$ ist am Start klein, der Positionsfehler ist dort gar nicht das Problem."],
            explain: "Ohne Sprung in $\\dot x_d$ gibt es keinen plötzlichen Geschwindigkeitsfehler. Genau das macht proj3 (Kapitel 8): Dort liegt die Spitze von $\\tau_1$ bei 68 Nm statt 116 Nm.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          vPlot.el,
          fPlot.el,
          tPlot.el,
          ui.row(
            ui.card({ title: "Die ersten 1.5 s in der x-y-Ebene" }, xyPlot.el),
            ui.h(
              "div",
              {},
              ui.callout("bericht", "Teil C, Task 3: „The largest torque is right at the start. The robot stands still, but the desired velocity jumps from 0 to $r\\dot\\beta = 0.25$ m/s. Because of the D-term the controller suddenly wants a large force.“ Und: „with $k_v = 500$ the velocity jump at the start gives 168 Nm at joint 1.“"),
              ui.callout("beobachtung", `Bei $t = 0$ steht der Arm noch in der Startstellung, $G$ ist also noch dasselbe wie vorher im Float: $G_1 = ${ui.num(G[0])}$ Nm. Den Rest der Spitze, $${ui.num(run.tau[0][iPeak])} - (${ui.num(G[0])}) = ${ui.num(run.tau[0][iPeak] - G[0])}$ Nm, verlangt der Regler über $J^T F$. $\\dot x_d$ ist hier aus dem Kreiswinkel von <code>gv.xd</code> mit der Formel aus <code>setCircleTarget</code> berechnet, weil die Aufnahme $\\dot x_d$ nicht enthält.`)
            )
          ),
          ctx.code.show({ file: "control.cpp", from: "void proj2Control", mark: ["setCircleTarget(gv, beta, CIRCLE_ANGULAR_VELOCITY);"], title: "β̇ ist ab dem ersten Takt voll da" })
        );
        return () => player.pause();
      },
    },

    // -----------------------------------------------------------------------
    // 10) gain tuning with the sweep
    {
      id: "gains",
      title: "Gain-Tuning: k_p aus dem Sweep",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, [[0.33, 0.08], [0.88, 0.62]], { center: true });
        ctx.text.append(
          ui.p("Ihr habt proj2 mit fünf Gain-Sätzen aufgenommen. $k_p$ (für $x$ und $y$) wurde schrittweise von 1000 bis 12000 erhöht, $k_v$ mit, damit nichts schwingt. Die Gains für $\\alpha$ blieben 200 / 10.")
        );
        const runs = await loadRuns(ctx, SWEEP.map((s) => s.name));
        if (!ctx.active || !runs) return;
        const list = SWEEP.map((s, k) => {
          const run = runs[k];
          return Object.assign({}, s, { run, gains: gainsOf(run), stats: runStats(run, 0, 5) });
        });
        const on = Object.fromEntries(list.map((s) => [s.name, true]));

        const paths = list.map((s) => robot.addPath({ points: actualPath(s.run, 0, 5), color: s.color, width: 2, frame: "sim" }));
        robot.setJoints(list[3].run.qAt(0));

        const errPlot = plot.create({
          height: 200,
          xLabel: "t [s]",
          yLabel: "|x − x_d| [mm]",
          xRange: [-0.2, 5.2],
          series: list.map((s) => ({ id: s.name, label: "kp " + s.kp, color: s.color, x: s.run.t, y: s.run.errorSeries().map((e) => e * 1000) })),
          vMarkers: [{ x: 5, label: "1 Runde" }],
          cursor: true,
        });
        const tauPlot = plot.create({
          height: 190,
          xLabel: "t [s]",
          yLabel: "τ₁ [Nm]",
          xRange: [-0.2, 5.2],
          series: list.map((s) => ({ id: s.name, label: "kp " + s.kp, color: s.color, width: 1.5, x: s.run.t, y: s.run.tau[0] })),
          hLines: [{ y: -kin.TAU_MAX[0], label: "−τmax,1 = −156.4", color: C.warn }],
          cursor: true,
        });
        const table = ui.valueTable({
          head: ["$k_p$", "$k_v$", "RMS [mm]", "max [mm]", "max $|\\tau_1|$ [Nm]", "RMS · $k_p$ [N]"],
          rows: list.map((s) => [
            String(s.kp),
            String(s.gains.kv[0]),
            ui.fmt(s.stats.rms * 1000, 2),
            ui.fmt(s.stats.max * 1000, 2),
            ui.fmt(s.stats.tauMax[0], 1),
            ui.fmt(s.stats.rms * s.kp, 1),
          ]),
          rowColors: list.map((s) => s.color),
        });

        const toggles = list.map((s) =>
          ui.toggle({
            label: `<span style="color:${s.color};font-weight:600">$k_p$ = ${s.kp}</span>`,
            value: true,
            onChange: (v) => {
              on[s.name] = v;
              errPlot.setVisible(s.name, v);
              tauPlot.setVisible(s.name, v);
              paths[list.indexOf(s)].setVisible(v);
            },
          })
        );

        ctx.text.append(
          ui.predict({
            question: "Was passiert mit dem Positionsfehler, wenn $k_p$ doppelt so groß wird?",
            options: ["Etwa halb so groß", "Etwa ein Viertel", "Gleich groß, $k_p$ ändert nur die Drehmomente"],
            correct: 0,
            answer: "Etwa halb so groß: RMS 47 → 26 → 14 → 7 mm (Bericht). Die Form der Kurve bleibt gleich, sie wird nur kleiner. Schalte die Kurven einzeln an und aus.",
          }),
          ui.h("div", {}, toggles),
          ui.callout("merke", "<b>Unsere Erklärung</b> (Bericht C3): Der Regler wirkt wie eine Feder zwischen $x$ und $x_d$. Für die Fahrt auf dem Kreis braucht der Arm eine bestimmte Kraft $F$. Eine Feder mit Steifigkeit (stiffness) $k_p$ muss dafür um $e = F/k_p$ gedehnt werden. Doppelte Steifigkeit, halber Fehler."),
          ui.quiz({
            question: "Warum habt ihr nicht $k_p = 12000$ genommen, obwohl der Fehler kleiner wäre?",
            options: ["Weil der Fehler dann wieder größer wird", "Weil $|\\tau_1|$ dann bis 146 Nm geht, zu nah an der Grenze 156.4 Nm", "Weil der Simulator nur $k_p \\le 10000$ erlaubt"],
            correct: 1,
            hints: ["Schau in die Tabelle: Der Fehler sinkt weiter.", "", "Davon steht nichts im Blatt. Schau auf die Drehmomentspalte."],
            explain: "Die Grenze ist das Drehmoment an Gelenk 1. Deshalb $k_p = 8000$: 7 mm RMS bei 116 Nm Spitze.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Aus den Aufnahmen gerechnet (eine Runde, 0 … 5 s)" }, table),
          errPlot.el,
          tauPlot.el,
          ui.callout("bericht", "Teil C, Task 3: „If we double $k_p$, the error is about half as large (RMS error: 47 mm for $k_p = 1000$, 26 mm for 2000, 14 mm for 4000, 7 mm for 8000).“ – „With $k_p = 12000$ the error is smaller (5 mm), but the torque at joint 1 goes up to 146 Nm, which is very close to the limit.“"),
          ui.callout("achtung", "Was $k_v$ begrenzt: Ein viel größeres $k_v$ geht auch nicht. Mit $k_v = 500$ gibt der Geschwindigkeitssprung am Start 168 Nm an Gelenk 1 – über der Grenze. Diese Zahl steht im Bericht; eine Aufnahme davon gibt es hier nicht. Zu kleines $k_v$ lässt die Hand schwingen (Spickzettel C3)."),
          ui.callout("beobachtung", [
            `Die letzte Spalte RMS · $k_p$ bleibt ungefähr gleich (${ui.fmt(list[0].stats.rms * list[0].kp, 0)} bis ${ui.fmt(list[4].stats.rms * list[4].kp, 0)} N). Das passt zur Feder-Erklärung: Der Arm braucht ungefähr dieselbe Kraft, egal wie steif die Feder ist.`,
            `<br>Die Sweep-Aufnahme mit $k_p = 8000$ hat dieselben Gains wie proj2, ihre Spitze ist aber ${ui.fmt(list[3].stats.tauMax[0], 0)} Nm statt 116 Nm. Die Spitze am Start hängt also etwas vom genauen Anfangszustand ab.`,
          ]),
          ui.callout("code", "Die Gains stehen nie im Code. <code>operationalSpaceControl</code> liest <code>gv.kp</code> und <code>gv.kv</code>; ihr habt sie in der Konsole gesetzt (z. B. <code>kp 22 8000 8000 200</code>, 22 = PROJ2) und mit „Store gains“ in <code>gains_1.txt</code> gespeichert.")
        );
        return () => {};
      },
    },

    // -----------------------------------------------------------------------
    // 11) guided code walk
    {
      id: "code",
      title: "Der Code, Station für Station",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        circleScene(ctx, VIEW_ARM);
        robot.setJoints(kin.PROJ1_GOAL);
        robot.addMarker({ at: [0.8, 0.35], label: "Start, β = 0", color: ui.COLORS.desired, size: 1, frame: "sim" });

        const STATIONS = [
          {
            id: "proj1",
            label: "1 Start",
            text: [
              "Bevor proj2 läuft, fährt <code>proj1 0 0 0</code> den Arm auf einem Spline (Teil B) in 2.47 s zum Kreisstart. Die Zielwinkel stehen fest im Code: <code>toRad(5.5)</code>, <code>toRad(55.4)</code>, <code>toRad(-60.8)</code>.",
              "Das Blatt sagt: Aufnahme erst starten, wenn der Arm nahe am Startpunkt ist. Danach ist $x \\approx (0.80,\\ 0.35,\\ 0)$.",
            ],
            code: [{ from: "void initProj1Control", mark: ["gv.qd[0] = toRad(5.5);", "gv.qd[1] = toRad(55.4);", "gv.qd[2] = toRad(-60.8);", "computeSpline(gv);"] }],
          },
          {
            id: "init",
            label: "2 initProj2Control",
            text: [
              "Läuft <b>einmal</b>, wenn der Regler proj2 startet. Merkt sich die Simulatorzeit <code>gv.curTime</code> in <code>circle_start_time</code>. Damit ist $\\beta = 0$ genau beim Start.",
              "<code>circle_start_time</code> ist eine globale Variable: statischer Speicher, wie es die Coding-Regeln verlangen (C++98, kein <code>new</code>).",
            ],
            code: [{ from: "void initProj2Control", mark: ["circle_start_time = gv.curTime;"] }],
          },
          {
            id: "proj2",
            label: "3 proj2Control",
            text: [
              "Läuft in <b>jedem Regeltakt</b> (servo loop). Rechnet $\\beta = \\dot\\beta\\,(t - t_{start})$ und gibt $\\beta$ und das konstante $\\dot\\beta$ = <code>CIRCLE_ANGULAR_VELOCITY</code> weiter.",
              "Dann zwei Aufrufe: erst den Sollwert setzen, dann regeln. Diese Trennung nutzen proj3 und der Bonus: gleicher Kreis, gleicher Regler, nur ein anderes $\\beta(t)$.",
            ],
            code: [{ from: "void proj2Control", mark: ["double beta =", "setCircleTarget(gv, beta", "operationalSpaceControl(gv);"] }],
          },
          {
            id: "target",
            label: "4 setCircleTarget",
            text: [
              "Schreibt die Formeln aus C1 in <code>gv.xd</code> und <code>gv.dxd</code>: Position und Geschwindigkeit auf dem Kreis. Der dritte Eintrag ist jeweils 0: Die Hand soll aufrecht bleiben und sich nicht drehen.",
              "<code>cos</code> und <code>sin</code> kommen aus <code>&lt;math.h&gt;</code>, das in der Vorlage schon eingebunden ist.",
            ],
            code: [{ from: "void setCircleTarget", mark: ["gv.xd[0] =", "gv.xd[1] =", "gv.xd[2] =", "gv.dxd[0] =", "gv.dxd[1] =", "gv.dxd[2] ="] }],
          },
          {
            id: "osc",
            label: "5 operationalSpaceControl",
            text: [
              "<code>gv.kp * (gv.x - gv.xd)</code>: Zwischen zwei <code>PrVector</code>n wird <b>Komponente für Komponente</b> multipliziert. So bekommt jede Richtung ihren eigenen Gain: 8000 für $x$ und $y$, 200 für $\\alpha$.",
              "<code>gv.Jtranspose * F</code> ist dagegen Matrix mal Vektor ($3 \\times 3$ mal 3). Achtung: Im Blatt heißt die Variable <code>gv.Jtransposed</code>, im Header <code>gv.Jtranspose</code>.",
              "<code>gv.G</code> kommt vom Simulator. Alles ist im Simulatorframe, also keine Umrechnung.",
            ],
            code: [{ from: "void operationalSpaceControl", mark: ["PrVector F =", "gv.tau = gv.Jtranspose"] }],
          },
          {
            id: "const",
            label: "6 Konstanten, G, Gains",
            text: [
              "Oben stehen die Konstanten des Kreises und die Startzeit. <code>PreprocessControl</code> überschreibt <code>gv.G</code> nicht mehr, so benutzt ihr das $G$ des Simulators, wie das Blatt verlangt.",
              "Gains stehen nirgends im Code, nur <code>gv.kp</code>/<code>gv.kv</code>. Gespeichert in <code>gains_1.txt</code> (Block für PROJ2 = 22).",
            ],
            code: [
              { from: "const double PI", to: "double circle_start_time = 0.0;", mark: ["CIRCLE_CENTER_X", "CIRCLE_CENTER_Y", "CIRCLE_RADIUS = 0.2", "CIRCLE_ANGULAR_VELOCITY ="] },
              { from: "void PreprocessControl", mark: ["Assignment 2 uses the gravity vector"] },
            ],
          },
        ];

        const info = ui.h("div");
        const codeBox = ui.h("div");
        const btns = STATIONS.map((s) => ui.button(s.label, () => show(s.id), { variant: "small" }));
        const sel = ui.buttons(...btns);
        function show(id) {
          STATIONS.forEach((s, k) => (btns[k].className = "ui-btn " + (s.id === id ? "ui-btn-primary ui-btn-small" : "ui-btn-small")));
          const s = STATIONS.find((x) => x.id === id);
          info.textContent = "";
          s.text.forEach((t) => info.append(ui.p(t)));
          codeBox.textContent = "";
          s.code.forEach((c) => codeBox.append(ctx.code.show(Object.assign({ file: "control.cpp", title: s.label.replace(/^\d /, "") }, c))));
        }

        ctx.text.append(
          ui.p("Hier gehst du durch den Code von C1 und C2 in der Reihenfolge, in der er läuft. Wähle eine Station:"),
          sel,
          info,
          ui.quiz({
            question: "Was rechnet <code>gv.kp * (gv.x - gv.xd)</code> mit $k_p = (8000, 8000, 200)$?",
            options: ["Ein Skalarprodukt, also eine einzige Zahl", "Komponente für Komponente: $(8000\\,e_x,\\ 8000\\,e_y,\\ 200\\,e_\\alpha)$", "Eine $3 \\times 3$-Matrix mal einen Vektor"],
            correct: 1,
            hints: ["Dann hätte $F$ keine drei Einträge mehr.", "", "Matrix mal Vektor ist <code>gv.Jtranspose * F</code> in der nächsten Zeile."],
            explain: "Jede Richtung hat ihre eigene Feder. Darum könnt ihr für $\\alpha$ einen viel kleineren Gain nehmen als für $x$ und $y$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(codeBox, ui.callout("bericht", "Teil C, Task 1: „<code>initProj2Control()</code> saves the start time $t_{start}$. <code>proj2Control()</code> computes $\\beta$ and writes $x_d$ and $\\dot x_d$ into <code>gv.xd</code> and <code>gv.dxd</code>.“ Task 2: „we use <code>gv.x</code>, <code>gv.dx</code>, <code>gv.xd</code>, <code>gv.dxd</code>, <code>gv.Jtranspose</code> and <code>gv.G</code> from the simulator.“"));
        show(STATIONS[0].id);
      },
    },

    // -----------------------------------------------------------------------
    // 12) observation: the two arm models
    {
      id: "modelle",
      title: "Beobachtung: Der Simulator hat einen anderen Arm",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setModel("sim");
        robot.fitView([-0.3, -0.35], [1.1, 0.9]);
        robot.showFrame("sim", true, { length: 0.15 });
        let showSheet = true;
        // drawn a little in front of the arm (z = -0.1 in the sheet frame is towards the viewer), else the arm hides it
        const front = (p) => [p[0], p[1], -0.1];
        const sheetArm = robot.addPath({ points: (q) => (showSheet ? kin.jointPoints(q).map(front) : []), color: OTHER, width: 3, dashed: true, frame: "sheet" });
        const sheetHand = robot.addMarker({ at: (q) => (showSheet ? front(kin.F(q)) : [99, 99]), label: "Hand Fig. 1", color: OTHER, size: 0.9, frame: "sheet" });
        robot.addMarker({ at: "ee", label: "gv.x", color: C.ee, size: 0.9, frame: "sim" });

        const table = ui.valueTable({
          head: ["im Simulatorframe", "$x$ [m]", "$y$ [m]", "$\\alpha$ [rad]"],
          rows: [
            ["Modell des Blatts ($L_3 = 0.055$)", 0, 0, 0],
            ["Simulator (<code>gv.x</code>)", 0, 0, 0],
            ["Unterschied", 0, 0, 0],
          ],
          rowColors: [OTHER, C.ee, C.muted],
        });
        const formula = ui.tex("", { display: true });
        function update(q) {
          const a = kin.sheetToSim(kin.F(q));
          const b = kin.simF(q);
          table.setCell(0, 1, a[0]).setCell(0, 2, a[1]).setCell(0, 3, kin.wrapAngle(a[2]));
          table.setCell(1, 1, b[0]).setCell(1, 2, b[1]).setCell(1, 3, kin.wrapAngle(b[2]));
          table.setCell(2, 1, b[0] - a[0]).setCell(2, 2, b[1] - a[1]).setCell(2, 3, kin.wrapAngle(b[2] - a[2]));
          const n = ui.num;
          formula.set(
            String.raw`\begin{aligned} x_{sim} &= 0.4318\,c_1 - 0.0203\,c_{12} + 0.4331\,s_{12} + 0.16\,s_{123} = ${n(b[0], 3)} \\ y_{sim} &= -0.4318\,s_1 + 0.0203\,s_{12} + 0.4331\,c_{12} + 0.16\,c_{123} = ${n(b[1], 3)} \\ \alpha_{sim} &= q_1 + q_2 + q_3 = ${n(b[2])} \end{aligned}`
          );
          refresh(sheetArm, sheetHand);
        }
        const sliders = ui.jointSliders(robot, {
          presets: [
            { label: "q = 0", q: [0, 0, 0] },
            { label: "Kreisstart (proj1-Ziel)", q: kin.PROJ1_GOAL },
          ],
          onChange: (q) => update(q),
        });
        robot.enableDrag(true);

        ctx.text.append(
          ui.callout("beobachtung", "Dieser Schritt stammt aus unseren eigenen Auswertungen der Aufnahmen. Er steht <b>nicht</b> im Bericht. Gut zu wissen, falls jemand fragt."),
          ui.p("Bei $q = 0$ meldet der Simulator <code>gv.x</code> $= (0.41,\\ 0.59,\\ 0)$. Mit dem Modell aus Teil A, umgerechnet in den Simulatorframe, wäre die Hand bei $(0.41,\\ 0.49)$."),
          ui.predict({
            question: "Woher kommen die 10 cm in $y$?",
            options: ["Der Punkt in <code>gv.x</code> liegt weiter vorn, 0.16 m hinter dem Handgelenk statt 0.055 m", "Der Simulator hat einen Rechenfehler", "$y$ zeigt im Simulator nach unten"],
            correct: 0,
            answer: "Der Simulator rechnet mit den Maßen des echten Puma: Oberarm 0.4318 m, ein kleiner Versatz von 0.0203 m am Ellbogen, und der gemeldete Punkt liegt 0.16 m hinter dem Handgelenk. $0.16 - 0.055 = 0.105$ m, das sind die 10 cm. In $x$ passt es bei $q = 0$, weil $L_1 = 0.4318 - 0.0203$ im Header den Versatz schon enthält.",
          }),
          sliders,
          ui.toggle({ label: "Arm des Blatts (Fig. 1) gestrichelt zeigen", value: true, onChange: (v) => ((showSheet = v), refresh(sheetArm, sheetHand)) }),
          ui.quiz({
            question: "Warum stört dieser Unterschied euren Regler in Teil C nicht?",
            options: ["Weil <code>gv.x</code>, <code>gv.Jtranspose</code> und <code>gv.G</code> alle aus demselben Simulatormodell kommen", "Weil 10 cm zu wenig sind, um etwas zu ändern", "Weil Teil A falsch ist und nicht benutzt wird"],
            correct: 0,
            hints: ["", "10 cm sind viel mehr als euer Fehler von 7 mm.", "Teil A ist richtig – für das Modell aus Fig. 1."],
            explain: "Im Regler wird nichts aus Teil A benutzt. Alle Größen passen zueinander, weil sie alle vom Simulator kommen. Darum steht im Spickzettel: $F$ aus Teil A und <code>gv.x</code> nie direkt vergleichen.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Die Hand in beiden Modellen, gleiche Gelenkwinkel" }, table),
          ui.card({ title: "Modell des Simulators (aus den Aufnahmen bestimmt, Abweichung unter 0.02 mm)" }, formula),
          ui.callout("achtung", "Die Frames unterscheiden sich außerdem: In Fig. 1 zeigt $y_0$ nach unten und aufrecht ist $\\alpha = -\\frac{\\pi}{2}$; im Simulator zeigt $y$ nach oben und aufrecht ist $\\alpha = 0$. Die Tabelle rechnet das Modell des Blatts schon in den Simulatorframe um."),
          ui.callout("code", "<code>operationalSpaceControl</code> nimmt <code>gv.x</code> direkt vom Simulator. Die eigene Vorwärtskinematik aus <code>forwardkinematics.cpp</code> wird in <code>control.cpp</code> nicht benutzt – abgegeben werden darf ohnehin nur <code>control.cpp</code>.")
        );
      },
    },

    // -----------------------------------------------------------------------
    // 13) presentation
    {
      id: "praesentation",
      title: "Für die Präsentation: dein Teil C1–C3",
      mount(ctx) {
        const { ui, robot } = ctx;
        const C = ui.COLORS;
        circleScene(ctx, VIEW_ARM, { center: true });
        let stopped = false, raf = 0;
        ctx.data.loadRun("proj2").then(
          (run) => {
            if (!ctx.active || stopped) return;
            robot.setJoints(run.qAt(0));
            robot.setTrace(true, { color: C.actual });
            const t0 = performance.now();
            const tick = (now) => {
              if (stopped) return;
              const t = ((now - t0) / 1000) % 5;
              if (t < 0.05) robot.clearTrace();
              robot.setJoints(run.qAt(t));
              raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
          },
          () => {}
        );

        ctx.text.append(
          ui.p("Das ist dein Teil, hier kommen die implementierungsnahen Fragen. Geh jede Frage laut durch: erst selbst antworten, dann die Antwort aufklappen, danach auf Englisch (Knopf <b>EN</b>)."),
          ui.card(
            { title: "Drei Kernsätze" },
            ui.p("<b>C1:</b> Wir beschreiben den Kreis über einen Winkel $\\beta$, der linear mit der Zeit wächst. Daraus folgen Soll-Position und, durch Ableiten, Soll-Geschwindigkeit."),
            ui.p("<b>C2:</b> Wir rechnen den Fehler direkt in $x$, $y$, $\\alpha$, machen daraus eine Federkraft an der Hand und verteilen sie mit $J^T$ auf die Gelenke. So brauchen wir nie die Gelenkwinkel zum Kreis, also keine inverse Kinematik."),
            ui.p("<b>C3:</b> Je steifer die Feder $k_p$, desto kleiner der Fehler, ungefähr $\\propto 1/k_p$. Die Grenze ist das Drehmoment an Gelenk 1.")
          ),
          ui.quiz({
            question: "Welche Aussage passt zu eurem proj2-Lauf?",
            options: [
              "Fehler unter 11 mm, Spitze 116 Nm an Gelenk 1 direkt am Start",
              "Fehler 47 mm, Spitze 146 Nm an Gelenk 2",
              "Fehler 0, weil $x_d$ exakt vorgegeben ist",
            ],
            correct: 0,
            hints: ["", "47 mm gehört zu $k_p = 1000$, 146 Nm zu $k_p = 12000$ – und beides zu Gelenk 1.", "Ein Regler braucht einen Fehler, um eine Kraft zu erzeugen ($e = F/k_p$)."],
            explain: "$k_p = 8000/8000/200$, $k_v = 280/280/10$: max. 10.7 mm, RMS 7 mm, $\\alpha$ unter 0.03 rad, Spitzen 116 / 38 / 1 Nm.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.presentation({ title: "Für die Präsentation – C1, C2, C3 und allgemeine Fragen", items: presentationItems() }),
          ui.callout("bericht", "Quellen der Antworten: Spickzettel (Deutsch) und Cheat Sheet (Englisch), Abschnitte C1–C3 und „Allgemeine Fragen“, sowie Teil C des Berichts. Die letzte Frage ist eine eigene Beobachtung und steht nicht im Bericht.")
        );
        return () => {
          stopped = true;
          cancelAnimationFrame(raf);
        };
      },
    },
  ],
};
