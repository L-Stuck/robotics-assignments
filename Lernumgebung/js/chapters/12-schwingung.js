// Chapter 12: spring, mass, damper (Assignment 3, Part A, task (a)). Own stage: Fig. 1 of the sheet.
import { SHEET, COL, makeModel, simulate, settleTime, overshoot, downCrossings } from "./12-schwingung-sim.js";
import { createLab } from "./12-labor.js";

const BERICHT_A = "Bericht A3, Teil A, Task 1 (a)";

// arrows of spring and damper force above the mass
const ownForces = (model, fmt) => (sim) => ({
  forcesOn: [
    { value: -model.k * sim.x, color: COL.spring, label: "−kx = " + fmt(-model.k * sim.x) },
    { value: -model.b * sim.v, color: COL.damper, label: "−bẋ = " + fmt(-model.b * sim.v) },
  ],
  forceScale: 40,
});

const zetaOf = (m, b, k) => b / (2 * Math.sqrt(k * m));
const caseOf = (z) =>
  Math.abs(z - 1) < 1e-9 ? "kritisch gedämpft (critically damped)" : z < 1 ? "schwingend (under-damped)" : "überdämpft (over-damped)";

export default {
  id: "k12",
  title: "Feder, Masse, Dämpfer",
  kurz: "Eigenfrequenz, Dämpfung und drei Arten zu schwingen",
  aufgabe: "A (a)",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "system",
      title: "Das System aus Fig. 1",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel();
        const lab = createLab(ctx, { model, x0: 1, autoRelease: false, view: ownForces(model, ui.fmt) });
        ctx.text.append(
          ui.p("Teil A dreht sich um ein einfaches System: Ein Klotz mit der Masse $m$ hängt an einer Feder ($k$, spring) an der Wand und reibt auf dem Boden ($b$, Dämpfer, damper). Von links kann eine Kraft $f$ auf ihn wirken."),
          ui.p("Die Zahlen des Blatts: $m = 16$, $b = 16$, $k = 4$. Hier ist $f = 0$. Die Masse steht bei $x = 1$, die Feder ist also gedrückt."),
          ui.predict({
            question: "Was macht die Masse, wenn du sie loslässt?",
            options: ["Sie schwingt ein paar Mal um $x = 0$ hin und her", "Sie läuft zurück nach $x = 0$, ohne darüber hinauszuschießen", "Sie bleibt stehen"],
            correct: 1,
            answer: "Sie kriecht zurück zu $x = 0$ und schießt nicht darüber. Warum genau so, rechnest du in diesem Kapitel aus. Zieh die Masse danach selbst an andere Stellen.",
            onReveal: () => lab.release(1),
          }),
          ui.quiz({
            question: "Welche Kraft zieht die Masse zurück zu $x = 0$?",
            options: ["die Feder ($-kx$)", "die Reibung ($-b\\dot x$)", "die Kraft $f$"],
            correct: 0,
            hints: ["", "Die Reibung wirkt nur, solange sich die Masse bewegt, und dann gegen die Bewegung. Sie bremst, sie zieht nicht.", "Hier ist $f = 0$."],
            explain: "Die Feder zieht immer Richtung $x = 0$ (orange Pfeil). Die Reibung (grün) bremst nur.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${BERICHT_A}, erster Satz von Teil A: „The system is $16\\ddot x + 16\\dot x + 4x = f$, so $m = 16$, $b = 16$ and $k = 4$.“ Teil A ist reine Rechnung, dazu gibt es keinen Code in <code>cv_control.cpp</code>.`),
          ui.callout("beobachtung", "Die Bühne ist eine Simulation der Lernumgebung (Schritt 2 ms), keine Aufnahme aus dem Simulator. Die Zeit läuft wählbar schneller (Tempo), denn das System ist langsam.")
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "gleichung",
      title: "Die Bewegungsgleichung",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel();
        const live = ui.tex("", { display: true });
        const table = ui.valueTable({
          head: ["Kraft auf die Masse", "Wert"],
          rows: [["Feder $-kx$", 0], ["Reibung $-b\\dot x$", 0], ["Summe $= m\\ddot x$", 0]],
          rowColors: [COL.spring, COL.damper, null],
        });
        const lab = createLab(ctx, {
          model,
          x0: 1,
          view: ownForces(model, ui.fmt),
          onFrame: (sim) => {
            const sp = -model.k * sim.x, dm = -model.b * sim.v;
            table.setCell(0, 1, sp).setCell(1, 1, dm).setCell(2, 1, sp + dm);
            live.set(`16\\,\\ddot x = -4 \\cdot (${ui.num(sim.x)}) - 16 \\cdot (${ui.num(sim.v)}) = ${ui.num(sp + dm)}`);
          },
        });
        ctx.text.append(
          ui.p("Auf die Masse wirken drei Kräfte: Die Feder zieht mit $-kx$ zurück, der Dämpfer bremst mit $-b\\dot x$, und von links schiebt $f$. Newton sagt: Masse mal Beschleunigung ist die Summe der Kräfte."),
          ui.tex("m\\ddot x = -kx - b\\dot x + f \\quad\\Leftrightarrow\\quad m\\ddot x + b\\dot x + kx = f", { display: true }),
          ui.p("Zieh die Masse und lass los. Die Pfeile über der Masse zeigen beide Kräfte live, die Tabelle ihre Werte ($f = 0$)."),
          table,
          live,
          ui.quiz({
            question: "Die Masse ist bei $x = 0.5$ und bewegt sich mit $\\dot x = -0.2$ nach links. Wie groß ist $m\\ddot x$ (mit $f = 0$)?",
            options: ["$1.2$", "$-5.2$", "$-2$"],
            correct: 0,
            hints: ["", "Achte auf das Vorzeichen der Reibung: Sie wirkt gegen die Bewegung, also nach rechts ($+3.2$).", "Das ist nur die Feder. Die Reibung kommt dazu."],
            explain: "$-4 \\cdot 0.5 - 16 \\cdot (-0.2) = -2 + 3.2 = 1.2$. Die Reibung bremst die Bewegung nach links stärker, als die Feder zieht.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${BERICHT_A}: Die Gleichung $16\\ddot x + 16\\dot x + 4x = f$ steht so im Blatt. Das Tutorial schreibt das System ohne Kraft als $m\\ddot x + b\\dot x + kx = 0$ (Folie „2nd-Order Linear Systems“).`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "eigenfrequenz",
      title: "Ohne Reibung: die Eigenfrequenz",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel({ b: 0 });
        const live = ui.tex("", { display: true });
        const measured = ui.p("");
        const show = () => {
          const w = Math.sqrt(model.k / model.m);
          live.set(`\\omega_n = \\sqrt{\\frac{k}{m}} = \\sqrt{\\frac{${ui.num(model.k, 0)}}{${ui.num(model.m, 0)}}} = ${ui.num(w)}\\,\\text{rad/s}, \\qquad T = \\frac{2\\pi}{\\omega_n} = ${ui.num((2 * Math.PI) / w)}\\,\\text{s}`);
        };
        const lab = createLab(ctx, {
          model,
          x0: 1,
          T: 40,
          speed: 4,
          view: ownForces(model, ui.fmt),
          onFrame: () => {
            const c = downCrossings(lab.trace.t, lab.trace.y);
            measured.innerHTML = ui.rich(
              c.length >= 2
                ? `Gemessen auf dem Plot (zwei Nulldurchgänge nach unten): Periode $T = ${ui.num(c[1] - c[0])}$ s.`
                : "Gemessen auf dem Plot: noch keine volle Schwingung …"
            );
          },
        });
        const kS = ui.slider({ label: "k", min: 1, max: 16, step: 1, value: model.k, digits: 0, color: COL.spring, onInput: (v) => { lab.setModel({ k: v }, true); show(); } });
        const mS = ui.slider({ label: "m", min: 4, max: 32, step: 1, value: model.m, digits: 0, color: COL.actual, onInput: (v) => { lab.setModel({ m: v }, true); show(); } });
        show();
        ctx.text.append(
          ui.p("Stell dir vor, es gibt keine Reibung: $b = 0$. Dann schwingt die Masse ewig hin und her. Wie schnell, sagt die Eigenfrequenz (natural frequency) $\\omega_n$."),
          ui.predict({
            question: "Du machst die Feder viermal so steif ($k$ von 4 auf 16). Wie lange dauert dann eine Schwingung (Periode)?",
            options: ["halb so lang", "viermal so lang", "ein Viertel so lang"],
            correct: 0,
            answer: "Halb so lang. $\\omega_n = \\sqrt{k/m}$ wächst nur mit der Wurzel: $\\sqrt 4 = 2$. Die Periode $2\\pi/\\omega_n$ wird also halb so lang. Der Regler $k$ steht jetzt auf 16.",
            onReveal: () => {
              kS.set(16);
              lab.setModel({ k: 16 }, true);
              show();
            },
          }),
          kS,
          mS,
          live,
          measured,
          ui.quiz({
            question: "Du verdoppelst die Masse. Was passiert mit $\\omega_n$?",
            options: ["Sie wird um den Faktor $\\sqrt 2$ kleiner", "Sie halbiert sich", "Sie verdoppelt sich"],
            correct: 0,
            hints: ["", "$m$ steht unter der Wurzel.", "Eine schwerere Masse ist träger, sie schwingt langsamer."],
            explain: "$\\omega_n = \\sqrt{k/(2m)} = \\sqrt{k/m}/\\sqrt 2$. Probier es mit dem Regler $m$ aus.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${BERICHT_A}: $\\omega_n = \\sqrt{k/m}$ ist die erste der zwei Formeln aus dem Tutorial. Die Periode $2\\pi/\\omega_n$ ist hier nur zum Nachmessen da, im Bericht steht sie nicht.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "daempfung",
      title: "Dämpfungsmaß ζ: drei Fälle",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel({ b: 4 });
        const live = ui.tex("", { display: true });
        const kind = ui.p("");
        const show = () => {
          const z = zetaOf(model.m, model.b, model.k);
          live.set(`\\zeta = \\frac{b}{2\\sqrt{km}} = \\frac{${ui.num(model.b, 0)}}{2\\sqrt{4 \\cdot 16}} = \\frac{${ui.num(model.b, 0)}}{16} = ${ui.num(z)}`);
          kind.innerHTML = ui.rich(`Fall: <b>${caseOf(z)}</b>`);
        };
        const lab = createLab(ctx, { model, x0: 1, T: 40, speed: 4, view: ownForces(model, ui.fmt), plot: { label: "x (dein b)" } });
        const refs = [
          { b: 4, color: "#eb6834", text: "b = 4 (ζ = 0.25)" },
          { b: 16, color: "#1f9d55", text: "b = 16 (ζ = 1)" },
          { b: 48, color: "#8e44ad", text: "b = 48 (ζ = 3)" },
        ];
        refs.forEach((r) => {
          const run = simulate(makeModel({ b: r.b }), { x0: 1, T: 40 });
          lab.plot.addSeries({ id: "ref" + r.b, label: r.text, color: r.color, dash: [5, 4], width: 1.4, x: run.t, y: run.x });
        });
        const bS = ui.slider({ label: "b", min: 0, max: 64, step: 1, value: model.b, digits: 0, color: COL.damper, onInput: (v) => { lab.setModel({ b: v }, true); show(); } });
        show();
        ctx.text.append(
          ui.p("Jetzt kommt die Reibung zurück. Wie stark sie im Vergleich zu Feder und Masse ist, sagt das Dämpfungsmaß (damping ratio) $\\zeta$. Es gibt drei Fälle:"),
          ui.h("ul", {}, ui.h("li", { html: ui.rich("$\\zeta < 1$: schwingt und klingt ab (under-damped)") }), ui.h("li", { html: ui.rich("$\\zeta > 1$: kriecht langsam zurück (over-damped)") }), ui.h("li", { html: ui.rich("$\\zeta = 1$: kritisch gedämpft (critically damped)") })),
          ui.p("Verschieb $b$ und vergleich deine blaue Kurve mit den drei gestrichelten ($m = 16$, $k = 4$ bleiben)."),
          bS,
          live,
          kind,
          ui.quiz({
            question: "Bei $b = 48$ ist $\\zeta = 3$. Wie verhält sich die Masse?",
            options: ["Sie kriecht langsam zurück, ohne zu schwingen", "Sie schwingt und klingt ab", "Sie schwingt ewig"],
            correct: 0,
            hints: ["", "Das passiert bei $\\zeta < 1$.", "Das passiert nur bei $b = 0$."],
            explain: "Überdämpft: Die Reibung ist so stark, dass die Feder die Masse nur langsam zurückziehen kann (violette Kurve).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${BERICHT_A}: $\\zeta_n = \\frac{b}{2\\sqrt{km}}$ ist die zweite Formel aus dem Tutorial. Die drei Fälle stehen so auf der Tutorial-Folie „2nd-Order Linear Systems“: $b < 2\\sqrt{mk}$, $b > 2\\sqrt{mk}$, $b = 2\\sqrt{mk}$.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "kritisch",
      title: "Kritisch gedämpft: schnell und ohne Überschwingen",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel({ b: 30 });
        const BAND = 0.02;
        const stats = (b) => {
          const run = simulate(makeModel({ b }), { x0: 1, T: 80, every: 0.01 });
          return { os: overshoot(run.x) * 100, ts: settleTime(run.t, run.x, BAND) };
        };
        const table = ui.valueTable({
          head: ["", "Wert"],
          rows: [["$b$", 0], ["$\\zeta$", 0], ["Überschwingen (overshoot) [%]", 0], [`Zeit bis $|x| < ${BAND}$ [s]`, 0]],
        });
        const lab = createLab(ctx, { model, x0: 1, T: 40, speed: 4, view: ownForces(model, ui.fmt) });
        const show = () => {
          const s = stats(model.b);
          table.setCell(0, 1, model.b).setCell(1, 1, zetaOf(model.m, model.b, model.k)).setCell(2, 1, s.os).setCell(3, 1, s.ts);
        };
        const bS = ui.slider({ label: "b", min: 4, max: 48, step: 1, value: model.b, digits: 0, color: COL.damper, onInput: (v) => { lab.setModel({ b: v }, true); show(); } });
        show();
        const s14 = stats(14), s16 = stats(16);
        ctx.text.append(
          ui.p("Für einen Roboter wünscht man sich meist: so schnell wie möglich am Ziel, aber nie darüber hinausschießen (kein Überschwingen, overshoot)."),
          ui.p("<b>Deine Aufgabe:</b> Finde das kleinste $b$, bei dem das Überschwingen noch 0.00 % ist. Schau dabei auch auf die Zeit."),
          bS,
          table,
          ui.p("Die Grenze ist genau der kritisch gedämpfte Fall $\\zeta = 1$:"),
          ui.tex("b = 2\\sqrt{mk} = 2\\sqrt{16 \\cdot 4} = 16", { display: true }),
          ui.quiz({
            question: "Warum ist $b = 2\\sqrt{mk}$ die beste Wahl, wenn kein Überschwingen erlaubt ist?",
            options: ["Mit kleinerem $b$ schießt die Masse über, mit größerem kommt sie langsamer an", "Weil dann keine Reibung mehr wirkt", "Weil die Masse dann am schnellsten schwingt"],
            correct: 0,
            hints: ["", "Die Reibung ist mit $b = 16$ ja da.", "Bei $\\zeta = 1$ schwingt sie gar nicht."],
            explain: "Kritisch gedämpft heißt: so schnell wie möglich zurück, ohne zu schwingen. So steht es auch im Bericht.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", `${BERICHT_A}: „The damping ratio is exactly 1 (in other words $b = 2\\sqrt{mk}$). The system is critically damped: it goes back to $x = 0$ as fast as possible without oscillating.“`),
          ui.callout("beobachtung", `Überschwingen und Zeiten misst die Simulation der Lernumgebung (Start bei $x = 1$ aus der Ruhe). Mit $b = 14$ ist die Masse sogar etwas früher im Band $|x| < ${BAND}$ (${ui.fmt(s14.ts)} s statt ${ui.fmt(s16.ts)} s), schießt dafür aber ${ui.fmt(s14.os)} % über.`)
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "aufgabe-a",
      title: "Aufgabe (a) mit den Zahlen des Blatts",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel();
        const live = ui.tex("", { display: true });
        const kind = ui.p("");
        const lab = createLab(ctx, { model, x0: 1, speed: 4, view: ownForces(model, ui.fmt) });
        const show = () => {
          const { m, b, k } = model;
          const z = zetaOf(m, b, k);
          live.set(
            `\\omega_n = \\sqrt{\\frac{${ui.num(k, 0)}}{${ui.num(m, 0)}}} = ${ui.num(Math.sqrt(k / m))}\\,\\text{rad/s}, \\qquad \\zeta_n = \\frac{${ui.num(b, 0)}}{2\\sqrt{${ui.num(k, 0)} \\cdot ${ui.num(m, 0)}}} = ${ui.num(z)}`
          );
          kind.innerHTML = ui.rich(`Fall: <b>${caseOf(z)}</b>`);
        };
        const mk = (key, label, min, max, color) =>
          ui.slider({ label, min, max, step: 1, value: model[key], digits: 0, color, onInput: (v) => { lab.setModel({ [key]: v }, true); show(); } });
        const sliders = [mk("m", "m", 4, 32, COL.actual), mk("b", "b", 0, 48, COL.damper), mk("k", "k", 1, 16, COL.spring)];
        const reset = ui.button("Werte des Blatts (16, 16, 4)", () => {
          sliders[0].set(SHEET.m);
          sliders[1].set(SHEET.b);
          sliders[2].set(SHEET.k);
          lab.setModel({ m: SHEET.m, b: SHEET.b, k: SHEET.k }, true);
          show();
        });
        show();
        const solved = new Set();
        const solve = (i) => {
          solved.add(i);
          if (solved.size === 2) ctx.done();
        };
        ctx.text.append(
          ui.p("Aufgabe (a): Finde $\\omega_n$ und $\\zeta_n$ des natürlichen Systems (natural system), also mit $f = 0$, und sag, was für ein System das ist. Rechne zuerst selbst, die Regler zeigen danach die Zahlen."),
          ui.quiz({
            question: "Wie groß ist $\\omega_n$ für $16\\ddot x + 16\\dot x + 4x = 0$?",
            options: ["$0.5$ rad/s", "$2$ rad/s", "$0.25$ rad/s"],
            correct: 0,
            hints: ["", "Das wäre $\\sqrt{m/k}$, also verkehrt herum.", "Das ist $k/m$ ohne Wurzel."],
            explain: "$\\omega_n = \\sqrt{4/16} = 0.5$ rad/s.",
            onSolved: () => solve(0),
          }),
          ui.quiz({
            question: "Und was für ein System ist das?",
            options: ["kritisch gedämpft ($\\zeta_n = 1$)", "schwingend ($\\zeta_n < 1$)", "überdämpft ($\\zeta_n > 1$)"],
            correct: 0,
            hints: ["", "Rechne $\\zeta_n = 16 / (2\\sqrt{4 \\cdot 16})$.", "Rechne $\\zeta_n = 16 / (2\\sqrt{4 \\cdot 16})$."],
            explain: "$\\zeta_n = \\frac{16}{2\\sqrt{64}} = \\frac{16}{16} = 1$, also $b = 2\\sqrt{mk}$ genau.",
            onSolved: () => solve(1),
          }),
          ...sliders,
          ui.buttons(reset),
          live,
          kind
        );
        ctx.board.append(
          lab.plot.el,
          ui.callout("bericht", [
            `${BERICHT_A}, Natural system:`,
            "$$\\omega_n = \\sqrt{\\frac{k}{m}} = \\sqrt{\\frac{4}{16}} = 0.5\\ \\mathrm{rad/s}, \\qquad \\zeta_n = \\frac{b}{2\\sqrt{km}} = \\frac{16}{2\\sqrt{4 \\cdot 16}} = \\frac{16}{16} = 1$$",
            "Ergebnis: <b>critically damped</b>.",
          ])
        );
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "praesentation",
      title: "Für die Präsentation",
      mount(ctx) {
        const { ui } = ctx;
        const model = makeModel();
        const lab = createLab(ctx, { model, x0: 1, speed: 4, view: ownForces(model, ui.fmt) });
        ctx.text.append(
          ui.p("Das Wichtigste aus Aufgabe (a) in drei Zeilen:"),
          ui.tex("m\\ddot x + b\\dot x + kx = f, \\qquad \\omega_n = \\sqrt{\\frac{k}{m}} = 0.5\\ \\text{rad/s}, \\qquad \\zeta_n = \\frac{b}{2\\sqrt{km}} = 1", { display: true }),
          ui.p("$\\zeta_n = 1$ heißt kritisch gedämpft: zurück nach $x = 0$ so schnell wie möglich, ohne zu schwingen. Rechts läuft das System des Blatts."),
          ui.presentation({
            items: [
              {
                q: { de: "Wie groß sind $\\omega_n$ und $\\zeta_n$, und was für ein System ist das?", en: "What are $\\omega_n$ and $\\zeta_n$, and what kind of system is it?" },
                a: {
                  de: "$\\omega_n = \\sqrt{k/m} = \\sqrt{4/16} = 0.5$ rad/s und $\\zeta_n = b/(2\\sqrt{km}) = 16/16 = 1$. Das System ist kritisch gedämpft.",
                  en: "$\\omega_n = \\sqrt{k/m} = \\sqrt{4/16} = 0.5$ rad/s and $\\zeta_n = b/(2\\sqrt{km}) = 16/16 = 1$. The system is critically damped.",
                },
              },
              {
                q: { de: "Was bedeutet kritisch gedämpft?", en: "What does critically damped mean?" },
                a: {
                  de: "Die Masse geht so schnell wie möglich zurück nach $x = 0$, ohne zu schwingen und ohne Überschwingen. Das ist genau der Fall $b = 2\\sqrt{mk}$, also $\\zeta = 1$.",
                  en: "The mass goes back to $x = 0$ as fast as possible without oscillating and without overshoot. This is exactly the case $b = 2\\sqrt{mk}$, so $\\zeta = 1$.",
                },
              },
              {
                q: { de: "Was passiert, wenn $b$ kleiner oder größer ist?", en: "What happens if $b$ is smaller or larger?" },
                a: {
                  de: "Mit $b < 2\\sqrt{mk}$ ($\\zeta < 1$) schwingt das System und klingt ab (under-damped). Mit $b > 2\\sqrt{mk}$ ($\\zeta > 1$) kriecht es langsam zurück (over-damped).",
                  en: "With $b < 2\\sqrt{mk}$ ($\\zeta < 1$) the system oscillates and decays (under-damped). With $b > 2\\sqrt{mk}$ ($\\zeta > 1$) it creeps back slowly (over-damped).",
                },
              },
              {
                q: { de: "Was sagt die Eigenfrequenz $\\omega_n$?", en: "What does the natural frequency $\\omega_n$ tell you?" },
                a: {
                  de: "Wie schnell das System ohne Reibung schwingen würde. Eine steifere Feder macht es schneller, eine größere Masse langsamer: $\\omega_n = \\sqrt{k/m}$.",
                  en: "How fast the system would oscillate without friction. A stiffer spring makes it faster, a bigger mass slower: $\\omega_n = \\sqrt{k/m}$.",
                },
              },
              {
                q: { de: "Warum rechnet man in (a) mit $f = 0$?", en: "Why do you use $f = 0$ in (a)?" },
                a: {
                  de: "Gefragt ist das natürliche System (natural system), also ohne Antrieb. Dann hängt das Verhalten nur von $m$, $b$ und $k$ ab.",
                  en: "The task asks for the natural system, so without the actuator. Then the behaviour only depends on $m$, $b$ and $k$.",
                },
              },
            ],
          })
        );
        ctx.board.append(lab.plot.el, ui.callout("bericht", `${BERICHT_A} (Natural system). Weiter geht es in Kapitel 13 mit dem Regler aus Aufgabe (b).`));
        ctx.done();
      },
    },
  ],
};
