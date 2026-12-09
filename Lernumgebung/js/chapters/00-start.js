// Chapter 0: start page, learning path, warm-up with the arm, progress.
// Order, groups, numbers and titles of the chapters come from js/chapters/index.js.
import { chapters as META } from "./index.js";

// one line per chapter for the learning path; mine: the learner's cross in the contribution table (A2: C1 to C5)
const DESC = {
  k1: { desc: "Was ein Frame ist und wie eine 4×4-Matrix Drehung und Verschiebung zusammenfasst." },
  k2: { desc: "Die vier DH-Parameter nach Craig, die Tabelle aus Fig. 1 und warum in Zeile 2 ein $-\\frac{\\pi}{2}$ steht (computeDH)." },
  k3: { desc: "Die vier Transformationen, ${}^0_ET$ als Produkt und $F(q) = (x, y, \\alpha)$ mit $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$." },
  k4: { desc: "$J = \\partial F / \\partial q$, die Spalten als Geschwindigkeitspfeile, $\\det J = -L_1 L_2 c_2$ und die drei Stellungen aus A5." },
  k5: { desc: "Vier Bedingungen für vier Parameter, die Heuristik für den Via-Punkt und die Koeffizienten aus B1." },
  k6: { desc: "computeTf, computeSpline und followSpline, der PD-Regler mit $G$ und proj1 mit $t_f = 2.47$ s." },
  k7: { desc: "Der Kreis $x_d(\\beta)$, $F = -k_p(x - x_d) - k_v(\\dot x - \\dot x_d)$, $\\tau = J^T F + G$ und die Wahl der Gains (proj2).", mine: true },
  k8: { desc: "$t_b = 5$ s, $t_f = 20$ s und warum die Drehmomentspitze am Start verschwindet (proj3).", mine: true },
  k9: { desc: "Linie, Quadrat, Drehmomentrauschen und 80 % von $G$ – und warum $|\\det J|$ dabei eine Rolle spielt.", mine: true },
  k11: { desc: "Kamera an der Hand, der Kreis $s = (u, v, d)$ als Merkmal, eine Runde der Bildschleife, die Abgabe und die Bedienung des Simulators." },
  k12: { desc: "$16\\ddot x + 16\\dot x + 4x = f$: Eigenfrequenz $\\omega_n = 0.5$ rad/s, Dämpfung $\\zeta = 1$, also kritisch gedämpft." },
  k13: { desc: "PD-Regler mit $k_p = 12$, $k_v = 16$, Partitionierung $f = \\alpha f' + \\beta$ bei Coulomb-Reibung und der bleibende Fehler $e = 0.5$." },
  k14: { desc: "Ein Punkt, drei Punkte, vier Punkte: Größe von $J_I$ und ob $\\dot s = J_I \\dot p_c$ unter-, wohl- oder überbestimmt ist." },
  k15: { desc: "findCircleFeature: Hough-Transformation, Prüfung in 72 Richtungen, Tiefpass, dazu der Schritt vom OpenCV- in den Feature-Frame." },
  k16: { desc: "$z = fD/d$ aus ähnlichen Dreiecken und wie man die Brennweite $f$ misst." },
  k17: { desc: "$J_I$ in drei Schritten (Projektion, Ableitung, Bewegung der Kamera) und was jedes Element bedeutet." },
  k18: { desc: "Feste Drehung Kamera → Hand aus Fig. 2 und das Quaternion als Rotationsmatrix für Hand → Basis." },
  k19: { desc: "controlRobot im Ganzen, die Kugel mit 0.85 m und die Aufnahme aus dem Simulator." },
  k10: { desc: "Fragen wie in der Präsentation zu beiden Assignments, mit Antworten auf Deutsch und Englisch." },
};

// chapters of the learning path (without chapter 0), split into the groups of the sidebar
function pathGroups() {
  const groups = [];
  for (const m of META) {
    if (m.id === "k0") continue;
    const name = m.gruppe || "";
    if (!groups.length || groups[groups.length - 1].name !== name) groups.push({ name, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  return groups;
}
const plainTitle = (m) => m.title.replace(/­/g, "");

// small heading inside a card (own style: the sidebar class .chapter-group hides its text when the sidebar is collapsed)
function groupHeading(ui, text) {
  return ui.h("div", { style: { fontSize: "12px", fontWeight: "700", letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--muted)", margin: "10px 0 2px" } }, text);
}

export default {
  id: "k0",
  title: "Start und Lernpfad",
  kurz: "Wie die Lernumgebung funktioniert",
  aufgabe: "–",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "willkommen",
      title: "Willkommen",
      mount(ctx) {
        const { ui, robot } = ctx;
        ctx.text.append(
          ui.p("Hier lernst du den Stoff von <b>Assignment 2</b> (Kinematik, Trajektorien, Regelung im Arbeitsraum) und <b>Assignment 3</b> (Regelungstheorie und Visual Servoing) so, dass du ihn in der Präsentation frei erklären kannst. Grundlage sind die Aufgabenblätter, eure Berichte und euer abgegebener Code."),
          ui.p("Die Seite hat drei Spalten: links die <b>Kapitel</b> mit deinem Fortschritt, in der Mitte die <b>Erklärung</b>, rechts die <b>Bühne</b>. Oben auf der Bühne steht in Assignment 2 der Arm in 3D, in Assignment 3 eine eigene Zeichnung (Kamerabild, Skizzen). Darunter liegt die <b>Tafel</b> mit Plots, Matrizen und Quelltext."),
          ui.p("Jeder Schritt läuft gleich ab: erst ausprobieren, dann beobachten, dann kommt die Formel, am Ende eine kurze Kontrollfrage. Eine richtige Antwort hakt den Schritt ab."),
          ui.callout("merke", [
            "Mit <span class='kbd'>←</span> und <span class='kbd'>→</span> wechselst du den Schritt. Die Adresse (z. B. <code>#/k3/2</code>) merkt sich, wo du bist.",
            "<br>Den Arm drehst du mit gedrückter Maustaste, das Mausrad zoomt. Die Knöpfe <b>Vorne</b> und <b>Schräg</b> oben rechts stellen die Ansicht zurück.",
            "<br>Die Trennlinien zwischen den Spalten kannst du ziehen (Doppelklick stellt sie zurück). Der Knopf <b>«</b> klappt die Leiste ein. Oben rechts in der Erklärung wählst du unter <b>Design</b> das Aussehen (Skript, Blaupause, Tafel, Labor oder Klassisch) und schaltest dort die Animationen an oder aus. Daneben stellst du Hell, Dunkel oder Wie System ein.",
          ])
        );
        ctx.board.append(
          ui.card(
            { title: "Farben, die überall gleich sind" },
            ui.h(
              "div",
              { class: "legend-chips" },
              chip(ui, "var(--j1)", "Gelenk 1, $q_1$, $J_1$"),
              chip(ui, "var(--j2)", "Gelenk 2, $q_2$, $J_2$"),
              chip(ui, "var(--j3)", "Gelenk 3, $q_3$, $J_3$"),
              chip(ui, "var(--desired)", "Sollwert (desired)", true),
              chip(ui, "var(--actual)", "Istwert (actual)"),
              chip(ui, "var(--force)", "Kraft $F$ am Endeffektor"),
              chip(ui, "var(--warn)", "Grenze, Warnung")
            ),
            ui.h(
              "div",
              { class: "legend-chips", style: { marginTop: "8px" } },
              chip(ui, "var(--axis-x)", "$x$-Achse"),
              chip(ui, "var(--axis-y)", "$y$-Achse"),
              chip(ui, "var(--axis-z)", "$z$-Achse")
            ),
            ui.p("<b>Dazu in Assignment 3:</b>"),
            ui.h(
              "div",
              { class: "legend-chips" },
              chip(ui, "#1414f0", "Kreis auf der Ebene (Textur)"),
              chip(ui, "#00c000", "erkannter Kreis im Kamerabild"),
              chip(ui, "var(--desired)", "Soll: Bildmitte, 55 px", true)
            )
          ),
          ui.callout("bericht", "Zahlen und Formulierungen stammen aus euren Berichten (<code>report.tex</code> von Assignment 2 und 3), der Quelltext aus <code>forwardkinematics.cpp</code> und <code>control.cpp</code> (A2) sowie <code>cv_control.cpp</code> (A3), immer mit den echten Zeilennummern. Eigene Beobachtungen, die nicht aus Vorlesung, Blatt oder Bericht stammen, sind als <b>Beobachtung</b> markiert.")
        );
        robot.showFrame("0");
        robot.setJoints([0.35, 0.45, -0.5], { animate: true, duration: 900 });
        ctx.done();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "lernpfad",
      title: "Der Lernpfad",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        ctx.text.append(
          ui.p("Die Kapitel sind wie in der Leiste in Gruppen geordnet und folgen jeweils dem Aufgabenblatt."),
          ui.p("<b>Assignment 2</b> (Kapitel 1–9): Teil A Vorwärtskinematik, Teil B Trajektorien im Gelenkraum, Teil C Regelung im Arbeitsraum. Dort hast du das Kreuz bei <b>C1 bis C5</b>, diese Kapitel sind auf der Tafel blau hinterlegt."),
          ui.p("<b>Assignment 3</b> (Kapitel 11–19): Teil A Regelungstheorie, Teil B Visual Servoing. Wer welche Aufgabe implementiert, steht dort noch nicht fest. Fang mit dem Überblick in Kapitel 11 an."),
          ui.callout("merke", "In beiden Präsentationen kommen zu <b>allen</b> Aufgaben allgemeine Fragen. Geh die Kapitel am besten der Reihe nach durch. Der Präsentationstrainer (T) steht in der Leiste ganz unten."),
          ui.p("Rechts siehst du das Ziel von Teil C aus Assignment 2: Der Arm fährt im Simulator einen Kreis mit 0.2 m Radius."),
          ui.buttons(ui.button("Zum Überblick über Assignment 3", () => ctx.app.go("k11", 0), { variant: "small" }))
        );
        const list = ui.h("div", { class: "path-list" });
        for (const grp of pathGroups()) {
          if (grp.name) list.appendChild(groupHeading(ui, grp.name));
          for (const m of grp.items) {
            const d = DESC[m.id] || { desc: m.kurz || "" };
            list.appendChild(
              ui.h(
                "a",
                { class: "path-item" + (d.mine ? " mine" : ""), href: `#/${m.id}/0` },
                ui.h("span", { class: "path-nr" }, m.label || String(m.nr)),
                ui.h("span", { class: "path-title" }, plainTitle(m), d.mine ? ui.h("span", { class: "path-task" }, "  · dein Teil") : null),
                ui.h("span", { class: "path-task" }, m.aufgabe),
                ui.h("span", { class: "path-desc", html: ui.rich(d.desc) })
              )
            );
          }
        }
        ctx.board.append(ui.card({ title: "Kapitel und Aufgaben" }, list));

        // teaser: circle of part C in the simulator frame
        robot.setModel("sim");
        const circle = [];
        for (let k = 0; k < 96; k++) circle.push(kin.circleTarget((2 * Math.PI * k) / 96).xd);
        robot.addPath({ points: circle, color: ctx.ui.COLORS.desired, dashed: true, closed: true, width: 2 });
        robot.addMarker({ at: kin.CIRCLE.center, label: "x_{center}", color: ctx.ui.COLORS.desired });
        let stopped = false;
        let raf = 0;
        // follow the circle with the joint angles from the recording, if it can be loaded
        ctx.data.loadRun("proj2").then((run) => {
          if (!ctx.active) return;
          robot.setJoints(run.qAt(0));
          robot.setTrace(true);
          const t0 = performance.now();
          const tick = (now) => {
            if (stopped) return;
            const t = ((now - t0) / 1000) % 5;
            robot.setJoints(run.qAt(t));
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
        });
        ctx.done();
        return () => {
          stopped = true;
          cancelAnimationFrame(raf);
        };
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "aufwaermen",
      title: "Aufwärmen: drei Gelenke",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.showFrame("0");
        robot.enableDrag(true);

        let arc = null;
        const guess = ui.predict({
          question: "Du drehst nur $q_1$ ein Stück ins Positive. Wohin bewegt sich die Hand, von vorn gesehen?",
          options: ["Im Uhrzeigersinn um Gelenk 1", "Gegen den Uhrzeigersinn um Gelenk 1", "Gar nicht, $q_1$ dreht nur das erste Glied"],
          correct: 0,
          answer: [
            ui.p("Positive Winkel drehen <b>im Uhrzeigersinn</b>. In Fig. 1 zeigt $x_0$ nach rechts und $y_0$ nach unten, also zeigt $z_0$ in die Bildebene hinein. Gedreht wird um $z_0$."),
            ui.p("$q_1$ dreht den ganzen Arm dahinter mit. Die Hand läuft deshalb auf einem Kreis um Gelenk 1 (gestrichelt)."),
          ],
          onReveal: () => {
            robot.setJoints([0, 0, 0]);
            arc = robot.addArc({ joint: 1, label: "Kreis um Gelenk 1" });
            robot.setTrace(true, { color: C.joint[0] });
            robot.setJoints([0.9, 0, 0], { animate: true, duration: 1400 });
          },
        });

        const sliders = ui.jointSliders(robot, {
          presets: [
            { label: "Nullstellung", q: [0, 0, 0] },
            { label: "A5 i", q: [0, 0, -Math.PI / 2] },
            { label: "A5 iii", q: [-Math.PI / 2, Math.PI / 2, 0] },
            { label: "proj1-Ziel", q: kin.PROJ1_GOAL },
          ],
          onChange: (q) => update(q),
        });
        const values = ui.valueTable({
          head: ["", "$x$ [m]", "$y$ [m]", "$\\alpha$ [rad]"],
          rows: [["Hand im Frame von Fig. 1", 0, 0, 0]],
        });
        const traceToggle = ui.toggle({
          label: "Spur der Hand zeichnen",
          value: false,
          onChange: (on) => robot.setTrace(on, { color: C.actual }),
        });
        function update(q) {
          const f = kin.F(q);
          values.setCell(0, 1, f[0]).setCell(0, 2, f[1]).setCell(0, 3, f[2]);
        }

        const quiz = ui.quiz({
          question: "In der Nullstellung $q = (0, 0, 0)$: welche Glieder zeigen nach oben?",
          options: ["Nur Glied 1", "Glied 2 und Glied 3", "Alle drei Glieder"],
          correct: 1,
          hints: ["Stell die Nullstellung ein und schau, wohin Glied 1 (blau) zeigt.", "", "Glied 1 zeigt in der Nullstellung nicht nach oben."],
          explain: "Glied 1 zeigt nach rechts, Glied 2 und 3 senkrecht nach oben. Darum steht in Zeile 2 der DH-Tabelle ein $-\\frac{\\pi}{2}$ (Kapitel 2).",
          onSolved: ctx.done,
        });

        ctx.text.append(
          ui.p("Der Arm aus Assignment 2 hat drei Drehgelenke (revolute joints). Im 3-DOF-Modus sind das die Gelenke 2, 3 und 5 des Puma 560. Alle drei Achsen sind parallel, deshalb bewegt sich der Arm nur in einer Ebene (planar)."),
          guess,
          ui.p("Jetzt probier selbst. Du kannst die Regler benutzen oder die Glieder direkt mit der Maus ziehen."),
          sliders,
          traceToggle,
          quiz
        );
        ctx.board.append(
          ui.card({ title: "Wo ist die Hand gerade?" }, values),
          ui.callout("beobachtung", "Dreh nur $q_3$: Die Hand bewegt sich kaum, sie dreht sich vor allem. Glied 3 ist mit $L_3 = 0.055$ m sehr kurz.")
        );
        update(robot.getJoints());
        return () => {
          if (arc) arc.remove();
        };
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "zwei-frames",
      title: "Zwei Frames: Fig. 1 und Simulator",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        robot.setJoints([0.3, 0.6, -0.7]);
        robot.enableDrag(true);
        let frame = "fig1";
        const frameSwitch = ui.segmented({
          options: [
            { value: "fig1", label: "Frame von Fig. 1" },
            { value: "sim", label: "Simulatorframe" },
          ],
          value: frame,
          onChange: (v) => {
            frame = v;
            frameSwitch.value = v;
            showFrame();
            update(robot.getJoints());
          },
        });
        const modelToggle = ui.toggle({
          label: "Arm mit den Maßen des Simulators zeichnen",
          value: false,
          onChange: (on) => {
            robot.setModel(on ? "sim" : "sheet");
            showFrame();
            update(robot.getJoints());
          },
        });
        function showFrame() {
          robot.hideFrames();
          robot.showFrame(frame === "fig1" ? "0" : "sim", true, { length: 0.22 });
        }
        const formula = ui.tex("", { display: true });
        const table = ui.valueTable({
          head: ["", "$x$ [m]", "$y$ [m]", "$\\alpha$ [rad]"],
          rows: [
            ["Frame von Fig. 1", 0, 0, 0],
            ["Simulatorframe", 0, 0, 0],
          ],
        });
        const sliders = ui.jointSliders(robot, { onChange: (q) => update(q) });
        robot.addMarker({ at: "ee", color: ui.COLORS.ee, label: "Hand" });

        function update(q) {
          // hand of the drawn model, written in both frames
          const pose = robot.model === "sim" ? kin.simToSheet(kin.simF(q)) : kin.F(q);
          const sim = kin.sheetToSim(pose);
          table.setCell(0, 1, pose[0]).setCell(0, 2, pose[1]).setCell(0, 3, pose[2]);
          table.setCell(1, 1, sim[0]).setCell(1, 2, sim[1]).setCell(1, 3, sim[2]);
          const n = ui.num;
          formula.set(`y_{sim} = -y_0 = ${n(sim[1])}\\,\\text{m}, \\qquad \\alpha_{sim} = \\alpha_0 + \\tfrac{\\pi}{2} = ${n(sim[2])}`);
        }

        const quiz = ui.quiz({
          question: "Die Hand steht 0.49 m senkrecht über Gelenk 1. Welche $y$-Koordinate hat sie im Frame von Fig. 1?",
          options: ["$+0.49$ m", "$-0.49$ m", "$0$ m"],
          correct: 1,
          hints: ["Das wäre die Koordinate im Simulatorframe. In Fig. 1 zeigt $y_0$ nach unten.", "", "Die Hand ist doch über Gelenk 1, nicht daneben."],
          explain: "$y_0$ zeigt nach unten, „oben“ ist also negativ. Darum steht im Bericht $F(0, 0, 0) = (0.41, -0.49, -1.57)$. Im Simulatorframe wäre es $+0.49$ m.",
          onSolved: ctx.done,
        });

        ctx.text.append(
          ui.p("Im Aufgabenblatt von Assignment 2 (Teil A) zeigt $y_0$ nach <b>unten</b>. Der Simulator (Teil C, <code>gv.x</code>) rechnet mit $y$ nach <b>oben</b>. Beide Frames haben ihren Ursprung in Gelenk 1, $x$ zeigt in beiden nach rechts."),
          ui.p("Schalte zwischen den Frames um und beweg den Arm. Achte auf das Vorzeichen von $y$."),
          frameSwitch,
          sliders,
          ui.p("Auch $\\alpha$ wird anders gezählt: Im Simulator heißt $\\alpha = 0$ „aufrecht“. Im Frame von Fig. 1 hat die aufrechte Hand $\\alpha = -\\frac{\\pi}{2}$."),
          quiz
        );
        ctx.board.append(
          ui.card({ title: "Die Hand in beiden Frames" }, table, formula),
          ui.callout("bericht", "Teil C beginnt mit: „In this part everything is in the simulator frame ($x$ to the right, $y$ up).“ Das Blatt weist in C3 ebenfalls darauf hin, dass die $y$-Achse im Simulator andersherum zeigt als in Fig. 1."),
          ui.callout("beobachtung", [
            "Der Simulator rechnet mit den Maßen des echten Puma: Oberarm 0.4318 m, dazu ein kleiner Versatz von 0.0203 m am Ellbogen, und der Punkt in <code>gv.x</code> liegt 0.16 m hinter dem Handgelenk. Das haben wir aus den Aufnahmen bestimmt (Abweichung unter 0.02 mm).",
            ui.h("div", { style: { marginTop: "8px" } }, modelToggle),
          ])
        );
        showFrame();
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "fortschritt",
      title: "Dein Fortschritt",
      mount(ctx) {
        const { ui } = ctx;
        ctx.robot.setJoints([0.2, 0.5, -0.4], { animate: true });
        const prog = ctx.app.progress();
        const pct = prog.total ? Math.round((100 * prog.done) / prog.total) : 0;
        const firstOpen = prog.chapters.find((c) => c.done < c.steps && !c.error);
        ctx.text.append(
          ui.p(`Du hast <b>${prog.done} von ${prog.total}</b> Schritten erledigt (${pct} %). Ein Schritt gilt als erledigt, wenn du seine Kontrollfrage richtig beantwortet hast.`),
          ui.h("div", { class: "progress-bar" }, ui.h("span", { style: { width: pct + "%" } })),
          ui.p("Der Fortschritt wird automatisch in diesem Browser gespeichert (auch nach Neuladen und Neustart des Servers). Die Leiste links zeigt ihn pro Kapitel. Für einen anderen Browser oder Rechner sicherst du ihn als Datei und lädst ihn dort wieder."),
          backupRow(ctx),
          ui.buttons(
            firstOpen ? ui.button(`Weiter mit Kapitel ${firstOpen.nr}`, () => ctx.app.go(firstOpen.id, 0), { variant: "primary" }) : null,
            ui.button("Fortschritt zurücksetzen", () => {
              if (window.confirm("Fortschritt wirklich zurücksetzen? Alle Haken verschwinden.")) {
                ctx.app.resetProgress();
                ctx.goStep(ctx.step.index);
              }
            })
          )
        );
        // one table per group of the sidebar (Start, Assignment 2, Assignment 3, Üben)
        const byId = new Map(prog.chapters.map((c) => [c.id, c]));
        const tables = [];
        for (const grp of [{ name: "Start", items: META.filter((m) => m.id === "k0") }, ...pathGroups()]) {
          const rows = grp.items.filter((m) => byId.has(m.id)).map((m) => {
            const c = byId.get(m.id);
            return [
              `${m.label || c.nr} · ${c.title.replace(/­/g, "")}`,
              c.aufgabe,
              `${c.done} / ${c.steps}`,
              ui.h("div", { class: "progress-bar", style: { width: "90px" } }, ui.h("span", { style: { width: (c.steps ? (100 * c.done) / c.steps : 0) + "%" } })),
            ];
          });
          const sum = grp.items.reduce((a, m) => a + (byId.has(m.id) ? byId.get(m.id).done : 0), 0);
          const all = grp.items.reduce((a, m) => a + (byId.has(m.id) ? byId.get(m.id).steps : 0), 0);
          tables.push(groupHeading(ui, `${grp.name} · ${sum} von ${all} Schritten`), ui.valueTable({ head: ["Kapitel", "Aufgabe", "Schritte", ""], rows }));
        }
        ctx.board.append(
          ui.card({ title: "Fortschritt pro Kapitel" }, ...tables),
          ui.presentation({
            items: [
              {
                q: { de: "In welche Richtung drehen positive Gelenkwinkel in Fig. 1, und warum?", en: "In which direction do positive joint angles turn in Fig. 1, and why?" },
                a: {
                  de: "Im Uhrzeigersinn. $x_0$ zeigt nach rechts und $y_0$ nach unten, also zeigt $z_0$ in die Bildebene hinein. Eine positive Drehung um $z_0$ ist von vorn gesehen im Uhrzeigersinn.",
                  en: "Clockwise. $x_0$ points right and $y_0$ points down, so $z_0$ points into the page. A positive rotation about $z_0$ is clockwise when seen from the front.",
                },
              },
              {
                q: { de: "Wie hängen der Frame von Fig. 1 und der Simulatorframe zusammen?", en: "How are the frame of Fig. 1 and the simulator frame related?" },
                a: {
                  de: "Beide haben den Ursprung in Gelenk 1, und $x$ zeigt nach rechts. $y$ zeigt in Fig. 1 nach unten und im Simulator nach oben, also $y_{sim} = -y_0$. Im Simulator heißt $\\alpha = 0$ aufrecht, in Fig. 1 ist aufrecht $\\alpha = -\\frac{\\pi}{2}$.",
                  en: "Both have their origin in joint 1 and $x$ points to the right. $y$ points down in Fig. 1 and up in the simulator, so $y_{sim} = -y_0$. In the simulator $\\alpha = 0$ means upright, in Fig. 1 upright is $\\alpha = -\\frac{\\pi}{2}$.",
                },
              },
              {
                q: { de: "Assignment 3: Welche Frames kommen im Visual Servoing vor?", en: "Assignment 3: Which frames appear in the visual servoing?" },
                a: {
                  de: "Der OpenCV-Frame (Ursprung oben links im Bild) und der Feature-Frame (Ursprung in der Bildmitte) für die Merkmale. Dann der Kamera-Frame, der Endeffektor-Frame und der Basis-Frame für die Geschwindigkeit: Kamera → Hand ist fest (Fig. 2), Hand → Basis kommt aus dem Quaternion.",
                  en: "The OpenCV frame (origin in the upper left corner of the image) and the feature frame (origin in the image centre) for the features. Then the camera frame, the end-effector frame and the base frame for the velocity: camera to end effector is fixed (Fig. 2), end effector to base comes from the quaternion.",
                },
              },
              {
                q: { de: "Welche Gelenke des Puma 560 bewegt der 3-DOF-Modus?", en: "Which joints of the Puma 560 does the 3-DOF mode move?" },
                a: {
                  de: "Die Gelenke 2, 3 und 5. Ihre Achsen sind parallel, deshalb bewegt sich der Arm in einer Ebene (planar).",
                  en: "Joints 2, 3 and 5. Their axes are parallel, so the arm moves in a plane (planar).",
                },
              },
            ],
          })
        );
        ctx.done();
      },
    },
  ],
};

// buttons "Fortschritt sichern" / "Fortschritt laden" with a status line (same functions as the sidebar footer)
function backupRow(ctx) {
  const { ui } = ctx;
  const msg = ui.h("div", { class: "save-msg", role: "status", "aria-live": "polite" });
  const show = (res) => {
    if (!res || !res.message) return;
    msg.textContent = res.message;
    msg.classList.toggle("err", !res.ok);
  };
  return ui.h("div", {},
    ui.buttons(
      ui.button("Fortschritt sichern", () => show(ctx.app.exportProgress()), { title: "Lädt eine Datei mit allen Haken, dem Trainer und deinen Einstellungen herunter" }),
      ui.button("Fortschritt laden", async () => show(await ctx.app.importProgress()), { title: "Liest eine gesicherte Datei ein (fragt vorher nach)" })),
    msg);
}

// coloured chip for the legend; label may contain $TeX$
function chip(ui, color, label, dashed = false) {
  const i = ui.h("i", { class: dashed ? "dash" : "" });
  i.style.setProperty("--c", color);
  return ui.h("span", { class: "chip" }, i, ui.h("span", { html: ui.rich(label) }));
}
