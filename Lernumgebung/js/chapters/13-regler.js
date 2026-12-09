// Chapter 13: PD controller, control-law partitioning and disturbance (Assignment 3, Part A, (b)-(d)).
import { SHEET, COL, makeModel, simulate, criticalCurve, sgn, sgnCancel } from "./12-schwingung-sim.js";
import { createLab } from "./12-labor.js";

const B = (t) => `Bericht A3, Teil A, Task 1 ${t}`;
const FS = 5; // force arrows: pixels per force unit

// PD controller of task (b): f = -kp x - kv x'
const pd = (g) => (t, x, v) => -g.kp * x - g.kv * v;

// task (c): f = alpha f' + beta, f' = xdd_d - kv'(x' - xd') - kp'(x - x_d)
// g: { kpp, kvp, beta: bool, xd: (t) -> [x_d, xd', xdd'] }
function servoParts(g, t, x, v) {
  const [p, dp, ddp] = g.xd ? g.xd(t) : [0, 0, 0];
  const fp = ddp - g.kvp * (v - dp) - g.kpp * (x - p);
  const beta = g.beta ? SHEET.fc * sgnCancel(v) + SHEET.k * x : 0;
  return { fp, beta, f: SHEET.m * fp + beta };
}
const partitioned = (g) => (t, x, v) => servoParts(g, t, x, v).f;

// arrows: f (and f_dist) from the left, spring and friction on the mass
function arrows(model, fmt, { fdistLabel = "f_dist", frictionLabel } = {}) {
  return (sim) => {
    const F = sim.forces();
    const fr = model.fc > 0 ? F.coulomb : F.damper;
    return {
      forcesLeft: [
        { value: F.f, color: COL.force, label: "f = " + fmt(F.f) },
        { value: F.fd, color: COL.dist, label: fdistLabel + " = " + fmt(F.fd) },
      ],
      forcesOn: [
        { value: F.spring, color: COL.spring, label: "−kx = " + fmt(F.spring) },
        { value: fr, color: COL.damper, label: (model.fc > 0 ? "Reibung = " : "−bẋ = ") + fmt(fr) },
      ],
      frictionLabel: frictionLabel || (model.fc > 0 ? "30 sign(ẋ)" : "b"),
      forceScale: FS,
      warnText: model.fc > 0 && sim.stuck && Math.abs(sim.x) > 0.005 ? "Haftreibung hält die Masse" : "",
    };
  };
}

const zeta = (m, b, k) => b / (2 * Math.sqrt(m * k));

export default {
  id: "k13",
  title: "PD-Regler und Partitionierung",
  kurz: "Steifigkeit wählen, Reibung ausgleichen, Störung",
  aufgabe: "A (b)–(d)",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "pd",
      title: "Ein Regler ist eine zweite Feder und ein zweiter Dämpfer",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kp: 0, kv: 0 };
        const model = makeModel({ control: pd(g) });
        const live = ui.tex("", { display: true });
        const lab = createLab(ctx, {
          model,
          x0: 1,
          speed: 4,
          view: arrows(model, ui.fmt),
          onFrame: (sim) => {
            const z = zeta(SHEET.m, SHEET.b + g.kv, SHEET.k + g.kp);
            live.set(
              `\\begin{gathered} k' = 4 + ${ui.num(g.kp, 0)} = ${ui.num(4 + g.kp, 0)}, \\quad b' = 16 + ${ui.num(g.kv, 0)} = ${ui.num(16 + g.kv, 0)}, \\quad \\zeta' = ${ui.num(z)}` +
                ` \\\\ f = -${ui.num(g.kp, 0)} \\cdot (${ui.num(sim.x)}) - ${ui.num(g.kv, 0)} \\cdot (${ui.num(sim.v)}) = ${ui.num(-g.kp * sim.x - g.kv * sim.v)} \\end{gathered}`
            );
          },
        });
        const kpS = ui.slider({ label: "k_p", min: 0, max: 40, step: 1, value: 0, digits: 0, color: COL.spring, onInput: (v) => { g.kp = v; lab.restart(); } });
        const kvS = ui.slider({ label: "k_v", min: 0, max: 48, step: 1, value: 0, digits: 0, color: COL.damper, onInput: (v) => { g.kv = v; lab.restart(); } });
        ctx.text.append(
          ui.p("Jetzt darf die Kraft $f$ arbeiten. Ein PD-Regler (PD controller) rechnet sie aus Lage und Geschwindigkeit, mit Soll $x_d = 0$:"),
          ui.tex("f = -k_p x - k_v \\dot x", { display: true }),
          ui.p("Eingesetzt in die Bewegungsgleichung (Tutorial, „Control of 2nd-Order System“):"),
          ui.tex("m\\ddot x = -kx - b\\dot x + [-k_p x - k_v\\dot x] = -\\underbrace{(b + k_v)}_{b'}\\dot x - \\underbrace{(k + k_p)}_{k'} x", { display: true }),
          ui.p("Der Regler wirkt also wie eine zweite Feder $k_p$ und ein zweiter Dämpfer $k_v$. Probier beide Regler aus, der violette Pfeil ist $f$."),
          kpS,
          kvS,
          live,
          ui.quiz({
            question: "Du stellst $k_p = 12$ und $k_v = 0$ ein. Wie verhält sich die Masse?",
            options: ["Sie schwingt ein wenig ($\\zeta' = 0.5$)", "Sie bleibt kritisch gedämpft", "Sie kriecht langsamer zurück als ohne Regler"],
            correct: 0,
            hints: ["", "Die Feder wird steifer, die Reibung bleibt gleich. Rechne $\\zeta' = b'/(2\\sqrt{m k'})$.", "Eine steifere Feder zieht stärker, nicht schwächer."],
            explain: "$\\zeta' = \\frac{16}{2\\sqrt{16 \\cdot 16}} = 0.5$. Mehr Steifigkeit braucht auch mehr Dämpfung. Probier es mit den Reglern aus.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${B("(b)")}: genau diese Umformung, „Inserted into the equation of motion“, mit $b' = b + k_v$ und $k' = k + k_p$. Teil A ist reine Rechnung, in <code>cv_control.cpp</code> gibt es dazu keinen Code.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "steifigkeit",
      title: "Steifigkeit im geschlossenen Kreis",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kp: 0, kv: 0 };
        const tune = () => (g.kv = Math.max(0, 2 * Math.sqrt(SHEET.m * (SHEET.k + g.kp)) - SHEET.b));
        tune();
        const model = makeModel({ control: pd(g), fdist: 4 });
        const table = ui.valueTable({ head: ["", "Wert"], rows: [["$k' = k + k_p$", 0], ["Formel $F / k'$", 0], ["Masse jetzt bei $x$", 0]] });
        const lab = createLab(ctx, {
          model,
          x0: 0,
          range: 2.2,
          speed: 4,
          restartLabel: "Neu starten bei x = 0",
          view: arrows(model, ui.fmt, { fdistLabel: "F" }),
          plot: { yRange: [-0.2, 2.2], label: "x (Simulation)" },
          onFrame: (sim) => {
            const kk = SHEET.k + g.kp;
            table.setCell(0, 1, kk).setCell(1, 1, model.fdist / kk).setCell(2, 1, sim.x);
            lab.plot.setHLines([{ y: model.fdist / kk, label: "F / k'", color: COL.desired, dash: [5, 4] }]);
          },
        });
        const fS = ui.slider({ label: "F", min: 0, max: 8, step: 1, value: 4, digits: 0, color: COL.dist, onInput: (v) => lab.setModel({ fdist: v }, true) });
        const kpS = ui.slider({ label: "k_p", min: 0, max: 28, step: 1, value: 0, digits: 0, color: COL.spring, onInput: (v) => { g.kp = v; tune(); lab.restart(); } });
        ctx.text.append(
          ui.p("Was heißt Steifigkeit im geschlossenen Kreis (closed-loop stiffness) $k_{CLS}$? Drück mit einer festen Kraft $F$ von links und schau, wie weit die Masse nachgibt."),
          ui.p("Mit Regler ziehen Feder und $k_p$ gemeinsam zurück. Wenn die Masse ruht, gilt $k' x = F$, also $x = F / k'$."),
          ui.predict({
            question: "Mit $k_p = 12$ ist $k' = 16$. Du drückst mit $F = 8$. Wie weit gibt die Masse nach?",
            options: ["$0.5$", "$8$", "$2$"],
            correct: 0,
            answer: "$x = F / k' = 8 / 16 = 0.5$. Die Regler stehen jetzt auf diesen Werten. Merk dir das Ergebnis, es kommt in Aufgabe (d) wieder.",
            onReveal: () => {
              g.kp = 12;
              tune();
              kpS.set(12);
              fS.set(8);
              lab.setModel({ fdist: 8 }, true);
            },
          }),
          fS,
          kpS,
          table,
          ui.quiz({
            question: "Was bedeutet eine große Steifigkeit $k'$?",
            options: ["Die Masse gibt bei einer Kraft wenig nach", "Die Masse schwingt schneller aus", "Die Masse ist schwerer"],
            correct: 0,
            hints: ["", "Wie schnell sie zur Ruhe kommt, hängt an der Dämpfung.", "Die Masse bleibt 16."],
            explain: "$x = F / k'$: doppelte Steifigkeit, halbe Auslenkung. Darum gibt das Blatt die Steifigkeit $k_{CLS} = 16$ vor.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${B("(b)")}: „The closed-loop stiffness is $k' = k + k_p$. It has to be 16.“`),
          ui.callout("beobachtung", "Damit die Masse schnell zur Ruhe kommt, stellt die Lernumgebung hier $k_v$ selbst auf kritische Dämpfung ein ($k_v = 2\\sqrt{m k'} - b$). Die Kraft $F$ (grau) drückt ab dem Start.")
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "aufgabe-b",
      title: "Aufgabe (b): kₚ und kᵥ finden",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kp: 0, kv: 0 };
        const model = makeModel({ control: pd(g) });
        const lab = createLab(ctx, { model, x0: 1, speed: 4, view: arrows(model, ui.fmt), plot: { label: "x (deine Gains)" } });
        const goal = criticalCurve(1, 1, 30);
        lab.plot.addSeries({ id: "goal", label: "Ziel: k' = 16, ζ' = 1", color: COL.desired, dash: [6, 4], width: 1.6, x: goal.t, y: goal.x });
        const check1 = ui.p(""), check2 = ui.p("");
        const mark = (ok) => `<b style="color: var(${ok ? "--ok" : "--no"})">${ok ? "✓" : "✗"}</b>`;
        let solved = false;
        const show = () => {
          const kk = SHEET.k + g.kp, bb = SHEET.b + g.kv, crit = 2 * Math.sqrt(SHEET.m * kk), z = zeta(SHEET.m, bb, kk);
          check1.innerHTML = ui.rich(`${mark(kk === 16)} Steifigkeit: $k' = 4 + ${g.kp} = ${kk}$ (Ziel 16)`);
          check2.innerHTML = ui.rich(`${mark(Math.abs(z - 1) < 1e-9)} Dämpfung: $b' = 16 + ${g.kv} = ${bb}$, nötig $2\\sqrt{m k'} = ${ui.num(crit)}$, also $\\zeta' = ${ui.num(z)}$`);
          if (kk === 16 && Math.abs(z - 1) < 1e-9 && !solved) {
            solved = true;
            ctx.done();
          }
        };
        const kpS = ui.slider({ label: "k_p", min: 0, max: 30, step: 1, value: 0, digits: 0, color: COL.spring, onInput: (v) => { g.kp = v; show(); lab.restart(); } });
        const kvS = ui.slider({ label: "k_v", min: 0, max: 40, step: 1, value: 0, digits: 0, color: COL.damper, onInput: (v) => { g.kv = v; show(); lab.restart(); } });
        show();
        ctx.text.append(
          ui.p("Aufgabe (b): Entwirf einen PD-Regler, der kritisch gedämpft ist und die Steifigkeit $k_{CLS} = 16$ hat ($x_d = 0$)."),
          ui.p("Stell $k_p$ und $k_v$ so ein, dass beide Haken grün sind. Die gestrichelte Kurve zeigt, wie das Ergebnis aussehen soll."),
          kpS,
          kvS,
          check1,
          check2,
          ui.predict({
            question: "Fertig? Dann vergleich deinen Weg mit dem Bericht.",
            answer: [
              "Steifigkeit: $k' = k + k_p = 16 \\Rightarrow k_p = 16 - 4 = 12$.",
              "Kritisch: $b' = 2\\sqrt{m k'} = 2\\sqrt{16 \\cdot 16} = 32 \\Rightarrow k_v = 32 - 16 = 16$.",
              "$$f = -12\\,x - 16\\,\\dot x$$",
              "Probe: $16\\ddot x + 32\\dot x + 16x = 0$, also $\\zeta = \\frac{32}{2\\sqrt{16 \\cdot 16}} = 1$.",
            ],
            title: "Lösung",
          }),
          ui.quiz({
            question: "Wie lautet die Gleichung des geschlossenen Kreises mit $k_p = 12$, $k_v = 16$?",
            options: ["$16\\ddot x + 32\\dot x + 16x = 0$", "$16\\ddot x + 16\\dot x + 16x = 0$", "$16\\ddot x + 28\\dot x + 16x = 0$"],
            correct: 0,
            hints: ["", "Der Regler-Dämpfer $k_v$ kommt zur Reibung $b$ dazu.", "Rechne $b' = b + k_v$ noch einmal."],
            explain: "$b' = 16 + 16 = 32$ und $k' = 4 + 12 = 16$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(lab.plot.el, ui.callout("bericht", `${B("(b)")}: $k_p = k_{CLS} - k = 12$, $b' = 2\\sqrt{16 \\cdot 16} = 32$, $k_v = b' - b = 16$, Regler $f = -12\\,x - 16\\,\\dot x$, Probe $\\zeta = 1$.`));
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "coulomb",
      title: "Coulomb-Reibung",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kp: 12, kv: 16 };
        const model = makeModel({ control: pd(g), b: 0, fc: SHEET.fc });
        const lab = createLab(ctx, { model, x0: 2.5, range: 3, speed: 4, view: arrows(model, ui.fmt) });
        const friction = (kind) => (kind === "lin" ? { b: SHEET.b, fc: 0 } : { b: 0, fc: SHEET.fc });
        const sel = ui.segmented({
          options: [{ value: "lin", label: "linear: 16ẋ" }, { value: "coul", label: "Coulomb: 30 sign(ẋ)" }],
          value: "coul",
          onChange: (v) => lab.setModel(friction(v), true),
        });
        const vs = [], lin = [], coul = [];
        for (let i = -100; i <= 100; i++) {
          const v = i / 50;
          vs.push(v);
          lin.push(SHEET.b * v);
          coul.push(SHEET.fc * sgn(v));
        }
        const fplot = ctx.plot.create({
          height: 150,
          title: "Reibkraft über der Geschwindigkeit",
          xLabel: "ẋ",
          yLabel: "Reibkraft",
          series: [
            { id: "lin", label: "16 ẋ (linear)", color: COL.damper, x: vs, y: lin },
            { id: "coul", label: "30 sign(ẋ) (Coulomb)", color: COL.force, x: vs, y: coul },
          ],
          legendValues: false,
        });
        const stop = simulate(makeModel({ control: pd(g), b: 0, fc: SHEET.fc }), { x0: 2.5, T: 30 }).x.at(-1);
        ctx.text.append(
          ui.p("In (c) ändert sich die Reibung: statt $16\\dot x$ wirkt Coulomb-Reibung (Coulomb friction) $30\\,\\mathrm{sign}(\\dot x)$. Ihr Betrag ist immer 30, nur die Richtung hängt von der Bewegung ab. Sie ist <b>nicht linear</b>: doppelt so schnell heißt nicht doppelt so viel Reibung."),
          ui.tex("16\\ddot x + 30\\,\\mathrm{sign}(\\dot x) + 4x = f", { display: true }),
          ui.p("Der Regler aus (b) bleibt: $f = -12x - 16\\dot x$. Wechsle die Reibung und zieh die Masse an verschiedene Stellen."),
          sel,
          ui.predict({
            question: "Coulomb-Reibung, Regler aus (b): Du lässt die Masse bei $x = 1$ los. Was passiert?",
            options: ["Sie läuft zurück zu $x = 0$", "Sie bleibt stehen", "Sie schwingt um $x = 0$"],
            correct: 1,
            answer: "Sie bleibt stehen. Feder und Regler ziehen zusammen mit $16 \\cdot 1 = 16$, die Reibung hält aber bis 30 (siehe Beobachtung).",
            onReveal: () => {
              sel.value = "coul";
              lab.setModel(friction("coul"));
              lab.release(1);
            },
          }),
          ui.quiz({
            question: "Warum kann man die Coulomb-Reibung nicht einfach in $b' = b + k_v$ stecken?",
            options: ["Sie ist nicht proportional zu $\\dot x$, ihr Betrag ist immer 30", "Weil sie zu klein ist", "Weil sie nur bei $\\dot x = 0$ wirkt"],
            correct: 0,
            hints: ["", "30 ist größer als die Federkraft bei $x = 1$.", "Sie wirkt, sobald sich die Masse bewegt."],
            explain: "$b'$ gehört zu einer Kraft $b'\\dot x$. Die Coulomb-Reibung springt bei $\\dot x = 0$ von $-30$ auf $+30$ (Plot). Deshalb braucht (c) einen anderen Regler.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          fplot.el,
          ui.callout("bericht", `${B("(c)")}: „With Coulomb friction the system is $16\\ddot x + 30\\,\\mathrm{sign}(\\dot x) + 4x = f$.“`),
          ui.callout("beobachtung", `In der Simulation hält die Reibung eine stehende Masse fest, solange alle anderen Kräfte zusammen höchstens 30 sind (Haftreibung). Mit dem Regler aus (b) bleibt die Masse also überall mit $16|x| \\le 30$ stehen, das heißt bei $|x| \\le 1.88$. Von $x = 2.5$ aus bleibt sie bei $x = ${ui.num(stop)}$ stehen, nicht bei 0.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "partitionierung",
      title: "Control-law partitioning: f = αf′ + β",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kpp: 1, kvp: 2, beta: true };
        const model = makeModel({ control: partitioned(g), b: 0, fc: SHEET.fc, fcCancel: true });
        const live = ui.tex("", { display: true });
        const lab = createLab(ctx, {
          model,
          x0: 1,
          speed: 4,
          view: arrows(model, ui.fmt),
          plot: { label: "x (Simulation)" },
          onFrame: (sim) => {
            const P = servoParts(g, sim.t, sim.x, sim.v);
            live.set(`f = 16 \\cdot f' + \\beta = 16 \\cdot (${ui.num(P.fp)}) + (${ui.num(P.beta)}) = ${ui.num(P.f)}`);
          },
        });
        const goal = criticalCurve(1, 1, 30);
        lab.plot.addSeries({ id: "goal", label: "ẍ = f′ (kritisch, ω = 1)", color: COL.desired, dash: [6, 4], width: 1.6, x: goal.t, y: goal.x });
        const tog = ui.toggle({
          label: "$\\beta = 30\\,\\mathrm{sign}(\\dot x) + 4x$ eingeschaltet",
          value: true,
          onChange: (on) => {
            g.beta = on;
            lab.setModel({ fcCancel: on }, true);
          },
        });
        ctx.text.append(
          ui.p("Idee (control-law partitioning): Teil den Regler in zwei Teile, $f = \\alpha f' + \\beta$. Der modellbasierte Teil (model-based) kennt das System und hebt alles auf, was nicht $m\\ddot x$ ist:"),
          ui.tex("\\alpha = m = 16, \\qquad \\beta = 30\\,\\mathrm{sign}(\\dot x) + 4x", { display: true }),
          ui.p("Eingesetzt bleibt eine Einheitsmasse (unit mass):"),
          ui.tex("16\\ddot x + 30\\,\\mathrm{sign}(\\dot x) + 4x = 16 f' + 30\\,\\mathrm{sign}(\\dot x) + 4x \\;\\Rightarrow\\; \\ddot x = f'", { display: true }),
          ui.p("Der Servo-Teil ist hier $f' = -x - 2\\dot x$ (nächster Schritt). Schalte $\\beta$ aus und ein, die Masse startet jeweils bei $x = 1$."),
          tog,
          live,
          ui.quiz({
            question: "Was bleibt übrig, wenn $\\alpha$ und $\\beta$ eingesetzt sind?",
            options: ["$\\ddot x = f'$", "$16\\ddot x = f'$", "$\\ddot x + 4x = f'$"],
            correct: 0,
            hints: ["", "$\\alpha = 16$ steht vor $f'$, die 16 kürzt sich.", "Die Feder $4x$ hebt $\\beta$ auf."],
            explain: "Reibung und Feder sind weg, die Masse ist durch $\\alpha$ gekürzt. Das System verhält sich wie eine Masse 1 ohne Feder und Reibung, egal wo sie gerade ist.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${B("(c)")}: „The model-based part cancels everything that is not $m\\ddot x$, so that a unit mass is left“, mit $\\alpha = m = 16$ und $\\beta = 30\\,\\mathrm{sign}(\\dot x) + 4x$.`),
          ui.callout("beobachtung", "Ohne $\\beta$ bleibt die Masse bei $x = 1$ einfach stehen: $16 f' = -16$ und die Feder $-4$ ergeben zusammen nur 20, die Haftreibung hält bis 30. Mit $\\beta$ hebt die Simulation die Reibung in jedem Moment genau auf, auch im Stillstand, so wie es die Rechnung im Bericht annimmt.")
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "servo",
      title: "Servo-Teil: einer Soll-Bahn folgen",
      mount(ctx) {
        const { ui } = ctx;
        const paths = {
          step: (t) => [t < 2 ? 0 : 1, 0, 0],
          sine: (t) => [0.8 * Math.sin(0.5 * t), 0.4 * Math.cos(0.5 * t), -0.2 * Math.sin(0.5 * t)],
        };
        const g = { kpp: 1, kvp: 2, beta: true, xd: paths.step };
        const model = makeModel({ control: partitioned(g), b: 0, fc: SHEET.fc, fcCancel: true });
        const live = ui.tex("", { display: true });
        const show = () =>
          live.set(`k' = m\\,k'_p = 16 \\cdot ${ui.num(g.kpp)} = ${ui.num(16 * g.kpp)}, \\qquad \\zeta = \\frac{k'_v}{2\\sqrt{k'_p}} = ${ui.num(g.kvp / (2 * Math.sqrt(g.kpp)))}`);
        const lab = createLab(ctx, { model, x0: 0, speed: 4, xd: (t) => g.xd(t)[0], view: arrows(model, ui.fmt), restartLabel: "Neu starten" });
        const sel = ui.segmented({
          options: [{ value: "step", label: "Sprung auf 1 bei t = 2 s" }, { value: "sine", label: "Sinus" }],
          value: "step",
          onChange: (v) => { g.xd = paths[v]; lab.restart(); },
        });
        const kpS = ui.slider({ label: "k'_p", min: 0.25, max: 4, step: 0.25, value: 1, color: COL.spring, onInput: (v) => { g.kpp = v; show(); lab.restart(); } });
        const kvS = ui.slider({ label: "k'_v", min: 0, max: 6, step: 0.1, value: 2, color: COL.damper, onInput: (v) => { g.kvp = v; show(); lab.restart(); } });
        const crit = ui.button("kritisch: k′v = 2√k′p", () => { g.kvp = 2 * Math.sqrt(g.kpp); kvS.set(g.kvp); show(); lab.restart(); });
        show();
        ctx.text.append(
          ui.p("Der Servo-Teil (servo) $f'$ regelt die Einheitsmasse. Im Blatt, mit dem Fehler $e = x - x_d$:"),
          ui.tex("f' = \\ddot x_d - k'_v(\\dot x - \\dot x_d) - k'_p(x - x_d) \\;\\Rightarrow\\; \\ddot e + k'_v\\dot e + k'_p e = 0", { display: true }),
          ui.p("Warum $k'_p = 1$? $f'$ regelt eine Einheitsmasse, die echte Kraft ist $m$-mal größer. Die Steifigkeit ist deshalb $k' = m\\,k'_p$. Für 16 brauchst du $k'_p = 1$. Kritisch gedämpft für die Einheitsmasse heißt $k'_v = 2\\sqrt{k'_p} = 2$."),
          sel,
          kpS,
          kvS,
          ui.buttons(crit),
          live,
          ui.quiz({
            question: "Welche Gains erfüllen $k_{CLS} = 16$ und kritische Dämpfung?",
            options: ["$k'_p = 1$, $k'_v = 2$", "$k'_p = 16$, $k'_v = 8$", "$k'_p = 12$, $k'_v = 16$"],
            correct: 0,
            hints: ["", "Das gäbe die Steifigkeit $16 \\cdot 16 = 256$. $f'$ ist eine Einheitsmasse-Regelung.", "Das sind die Gains aus (b), dort ohne Partitionierung."],
            explain: "$k'_p = k_{CLS}/m = 16/16 = 1$ und $k'_v = 2\\sqrt{1} = 2$. Das System ist damit immer kritisch gedämpft, weil $\\beta$ Reibung und Feder aufhebt.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("achtung", "Vorzeichen: Das Blatt nimmt $e = x - x_d$, das Tutorial $e = x_d - x$. Deshalb steht im Tutorial $f' = \\ddot x_d + k_v\\dot e + k_p e$ mit Pluszeichen. Es ist dieselbe Regel.", { title: "Achtung: zwei Definitionen von e" }),
          ui.callout("bericht", `${B("(c)")}: Servo-Teil, Fehlergleichung, $k' = m k'_p$ (Tutorial, Folie „Closed-loop stiffness“) $\\Rightarrow k'_p = 1$, $k'_v = 2\\sqrt{k'_p} = 2$. Gesamter Regler: $f = 16\\,[\\ddot x_d - 2(\\dot x - \\dot x_d) - (x - x_d)] + 30\\,\\mathrm{sign}(\\dot x) + 4x$.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "stoerung",
      title: "Störkraft: der bleibende Fehler",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kpp: 1, kvp: 2, beta: true };
        const model = makeModel({ control: partitioned(g), b: 0, fc: SHEET.fc, fcCancel: true, fdist: SHEET.fdist });
        const table = ui.valueTable({ head: ["", "Wert"], rows: [["Formel $f_{dist} / (m\\,k'_p)$", 0], ["Simulation: $e$ jetzt", 0]] });
        const live = ui.tex("", { display: true });
        const eSS = () => model.fdist / (SHEET.m * g.kpp);
        // the result stays hidden until the learner has made a guess
        let revealed = false;
        const result = ui.h("div", { style: { display: "none" } });
        const show = () => {
          live.set(`e = \\frac{f_{dist}}{m\\,k'_p} = \\frac{${ui.num(model.fdist, 0)}}{16 \\cdot ${ui.num(g.kpp)}} = ${ui.num(eSS())}`);
          if (revealed) lab.plot.setHLines([{ y: eSS(), label: "f_dist / (m k′p)", color: COL.desired, dash: [5, 4] }]);
        };
        const lab = createLab(ctx, {
          model,
          x0: 0,
          range: 2.2,
          speed: 4,
          signal: "e",
          xd: () => 0,
          restartLabel: "Neu starten bei x = 0",
          view: arrows(model, ui.fmt),
          plot: { yRange: [-0.3, 2.2] },
          onFrame: (sim) => table.setCell(0, 1, eSS()).setCell(1, 1, sim.x),
        });
        const fS = ui.slider({ label: "f_{dist}", min: 0, max: 16, step: 1, value: SHEET.fdist, digits: 0, color: COL.dist, onInput: (v) => { lab.setModel({ fdist: v }, true); show(); } });
        const kpS = ui.slider({ label: "k'_p", min: 0.5, max: 4, step: 0.25, value: 1, color: COL.spring, onInput: (v) => { g.kpp = v; g.kvp = 2 * Math.sqrt(v); show(); lab.restart(); } });
        result.append(fS, kpS, live, table);
        show();
        ctx.text.append(
          ui.p("Aufgabe (d): Eine konstante Störkraft $f_{dist} = 8$ schiebt die Masse in Richtung von $f$ (Fig. 1). Der Regler aus (c) kennt sie nicht. Bleibt ein Fehler $e = x - x_d$?"),
          ui.predict({
            question: "Wie groß ist der Fehler, wenn alles zur Ruhe gekommen ist ($k'_p = 1$)?",
            options: ["$e = 0.5$", "$e = 8$", "$e = 0$"],
            correct: 0,
            answer: [
              "Mit $\\beta$ bleibt $16\\ddot x = 16 f' + f_{dist}$, also $\\ddot e + k'_v\\dot e + k'_p e = f_{dist}/m$. In Ruhe ist $\\ddot e = \\dot e = 0$:",
              "$$e = \\frac{f_{dist}}{m\\,k'_p} = \\frac{8}{16 \\cdot 1} = 0.5$$",
            ],
            onReveal: () => {
              revealed = true;
              result.style.display = "";
              show();
              lab.restart();
            },
          }),
          result,
          ui.quiz({
            question: "Du verdoppelst $k'_p$ (und dämpfst wieder kritisch). Was passiert mit dem bleibenden Fehler?",
            options: ["Er halbiert sich", "Er verdoppelt sich", "Er bleibt gleich"],
            correct: 0,
            hints: ["", "$k'_p$ steht im Nenner.", "Probier es mit dem Regler $k'_p$ aus."],
            explain: "$e = f_{dist}/(m k'_p)$. Eine steifere Regelung gibt weniger nach, genau wie die Feder im Schritt „Steifigkeit“: $m k'_p = k_{CLS} = 16$ und $8/16 = 0.5$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("achtung", "Im Tutorial steht $e = f_{dist}/k_p$, weil die Störung dort als $m f_{dist}$ in der Bewegungsgleichung steht und sich die Masse kürzt. Im Blatt ist $f_{dist}$ eine Kraft, die Masse bleibt in der Formel. Das Ergebnis ist also <b>0.5, nicht 8</b>.", { title: "Stolperfalle Tutorial" }),
          ui.callout("bericht", `${B("(d)")}: „The mass stays 0.5 away from the desired position, pushed in the direction of the disturbance.“ Mit $e = x - x_d$ ist der Fehler positiv, die Masse steht rechts vom Ziel.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "praesentation",
      title: "Für die Präsentation",
      mount(ctx) {
        const { ui } = ctx;
        const g = { kpp: 1, kvp: 2, beta: true };
        const model = makeModel({ control: partitioned(g), b: 0, fc: SHEET.fc, fcCancel: true, fdist: SHEET.fdist });
        const lab = createLab(ctx, { model, x0: -1, speed: 4, view: arrows(model, ui.fmt), xd: () => 0 });
        lab.plot.setHLines([{ y: 0.5, label: "e = 0.5", color: COL.desired, dash: [5, 4] }]);
        ctx.text.append(
          ui.p("Die Ergebnisse von (b) bis (d) auf einen Blick. Rechts: Regler aus (c) mit Coulomb-Reibung und Störung $f_{dist} = 8$."),
          ui.tex("\\text{(b)}\\ f = -12x - 16\\dot x \\qquad \\text{(c)}\\ \\alpha = 16,\\ \\beta = 30\\,\\mathrm{sign}(\\dot x) + 4x,\\ k'_p = 1,\\ k'_v = 2 \\qquad \\text{(d)}\\ e = 0.5", { display: true }),
          ui.presentation({
            items: [
              {
                q: { de: "Wie habt ihr den PD-Regler in (b) bestimmt?", en: "How did you design the PD controller in (b)?" },
                a: {
                  de: "$f = -k_p x - k_v\\dot x$ eingesetzt ergibt $k' = k + k_p$ und $b' = b + k_v$. Aus $k' = 16$ folgt $k_p = 12$, aus kritischer Dämpfung $b' = 2\\sqrt{m k'} = 32$ folgt $k_v = 16$. Also $f = -12x - 16\\dot x$.",
                  en: "Inserting $f = -k_p x - k_v\\dot x$ gives $k' = k + k_p$ and $b' = b + k_v$. From $k' = 16$ we get $k_p = 12$, from critical damping $b' = 2\\sqrt{m k'} = 32$ we get $k_v = 16$. So $f = -12x - 16\\dot x$.",
                },
              },
              {
                q: { de: "Was ist die Steifigkeit im geschlossenen Kreis?", en: "What is the closed-loop stiffness?" },
                a: {
                  de: "Die Steifigkeit $k'$ des Systems mit Regler. Sie sagt, wie weit die Masse bei einer konstanten Kraft nachgibt: $x = F / k'$.",
                  en: "The stiffness $k'$ of the system with the controller. It tells how far the mass gives way under a constant force: $x = F / k'$.",
                },
              },
              {
                q: { de: "Wozu braucht ihr in (c) $\\alpha$ und $\\beta$?", en: "Why do you need $\\alpha$ and $\\beta$ in (c)?" },
                a: {
                  de: "Die Coulomb-Reibung ist nicht linear, ein PD-Regler allein kann sie nicht als $b'$ aufnehmen. $\\beta = 30\\,\\mathrm{sign}(\\dot x) + 4x$ hebt Reibung und Feder auf, $\\alpha = m$ macht daraus die Einheitsmasse $\\ddot x = f'$. Dann ist das System immer kritisch gedämpft.",
                  en: "Coulomb friction is non-linear, a PD controller alone cannot treat it as $b'$. $\\beta = 30\\,\\mathrm{sign}(\\dot x) + 4x$ cancels friction and spring, $\\alpha = m$ leaves the unit mass $\\ddot x = f'$. Then the system is critically damped at all times.",
                },
              },
              {
                q: { de: "Warum ist $k'_p = 1$ und nicht 16?", en: "Why is $k'_p = 1$ and not 16?" },
                a: {
                  de: "$f'$ regelt eine Einheitsmasse, die echte Kraft ist $m$-mal größer. Die Steifigkeit ist $k' = m k'_p = 16$, also $k'_p = 1$. Kritisch gedämpft: $k'_v = 2\\sqrt{k'_p} = 2$.",
                  en: "$f'$ is a unit-mass control, the real force is $m$ times bigger. The stiffness is $k' = m k'_p = 16$, so $k'_p = 1$. Critically damped: $k'_v = 2\\sqrt{k'_p} = 2$.",
                },
              },
              {
                q: { de: "Wie groß ist der bleibende Fehler in (d), und warum nicht 8?", en: "What is the steady-state error in (d), and why not 8?" },
                a: {
                  de: "$\\ddot e + k'_v\\dot e + k'_p e = f_{dist}/m$, in Ruhe $e = f_{dist}/(m k'_p) = 8/16 = 0.5$. Das Tutorial schreibt die Störung als $m f_{dist}$ und erhält $f_{dist}/k_p$. Im Blatt ist $f_{dist}$ eine Kraft, die Masse bleibt in der Formel.",
                  en: "$\\ddot e + k'_v\\dot e + k'_p e = f_{dist}/m$, at rest $e = f_{dist}/(m k'_p) = 8/16 = 0.5$. The tutorial writes the disturbance as $m f_{dist}$ and gets $f_{dist}/k_p$. In the sheet $f_{dist}$ is a force, so the mass stays in the formula.",
                },
              },
              {
                q: { de: "Welches Vorzeichen hat der Fehler?", en: "What is the sign of the error?" },
                a: {
                  de: "Das Blatt definiert $e = x - x_d$ (das Tutorial $x_d - x$). Die Störung schiebt die Masse in Richtung von $f$, also ist $e = +0.5$.",
                  en: "The sheet defines $e = x - x_d$ (the tutorial uses $x_d - x$). The disturbance pushes the mass in the direction of $f$, so $e = +0.5$.",
                },
              },
            ],
          })
        );
        ctx.board.append(lab.plot.el, ui.callout("bericht", "Bericht A3, Teil A, Task 1 (b) bis (d). Die Rechnung steht dort Schritt für Schritt, in derselben Reihenfolge wie in diesem Kapitel."));
        ctx.done();
      },
    },
  ],
};
