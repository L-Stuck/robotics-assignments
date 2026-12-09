// Demo of all building blocks (reachable at #/demo, not in the sidebar).
// Chapter authors copy from here. Every feature of RobotView, ui, plot, data and code is used once.
export default {
  id: "demo",
  title: "Baukasten-Demo",
  kurz: "Alle Bausteine auf einer Seite",
  aufgabe: "–",
  steps: [
    // -----------------------------------------------------------------------
    // 1) RobotView: model, joints, frames, arrows, paths, markers, ghost, arc, trace, highlight, camera, drag
    {
      id: "robotview",
      title: "RobotView: alles, was der Arm kann",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.setJoints([0.3, 0.6, -0.8]);

        // joint sliders, bound to the robot (dragging the arm moves them too)
        const sliders = ui.jointSliders(robot, {
          presets: [
            { label: "Null", q: [0, 0, 0] },
            { label: "A5 ii", q: [-Math.PI / 2, Math.PI / 2, 0.1] },
            { label: "proj1-Ziel", q: kin.PROJ1_GOAL },
          ],
          onChange: (q) => updateBoard(q),
        });

        // model switch
        const model = ui.segmented({
          options: [
            { value: "sheet", label: "Modell Fig. 1" },
            { value: "sim", label: "Modell Simulator" },
          ],
          value: "sheet",
          onChange: (v) => {
            model.value = v;
            robot.setModel(v);
          },
        });

        // frames: world + DH frames, each switchable
        const frameToggles = ["world", "0", "1", "2", "3", "E"].map((name) =>
          ui.toggle({ label: name === "world" ? "Welt-Frame" : "Frame " + name, value: name === "world", onChange: (on) => robot.showFrame(name, on) })
        );
        robot.showFrame("world");

        // Jacobian columns as arrows at the end effector (functions -> follow the joints)
        const jac = [0, 1, 2].map((j) =>
          robot.addArrow({ from: "ee", vec: (q) => kin.column(kin.J(q), j).slice(0, 2), color: C.joint[j], label: `J_${j + 1}`, scale: 0.5 })
        );
        jac.forEach((a) => a.setVisible(false));
        const jacToggle = ui.toggle({ label: "Spalten von $J$ als Pfeile (×0.5)", onChange: (on) => jac.forEach((a) => a.setVisible(on)) });

        // a force arrow with fixed direction
        const force = robot.addArrow({ from: "ee", vec: [0.15, -0.1], color: C.force, label: "F" });
        force.setVisible(false);
        const forceToggle = ui.toggle({ label: "Kraft $F$ am Endeffektor", onChange: (on) => force.setVisible(on) });

        // ghost arm, arc, trace
        const ghostToggle = ui.toggle({ label: "Geist-Arm bei $q = (0, 0, 0)$", onChange: (on) => robot.setGhost(on ? [0, 0, 0] : null) });
        let arc = null;
        const arcSelect = ui.select({
          label: "Kreis um Gelenk",
          options: [{ value: "0", label: "keiner" }, "1", "2", "3"],
          value: "0",
          onChange: (v) => {
            if (arc) arc.remove();
            arc = v === "0" ? null : robot.addArc({ joint: Number(v), label: "nur Gelenk " + v });
          },
        });
        const traceToggle = ui.toggle({ label: "Spur der Hand", onChange: (on) => robot.setTrace(on) });

        // highlight
        const hl = ui.select({
          label: "Hervorheben",
          options: [
            { value: "", label: "nichts" },
            { value: "j1", label: "Gelenk 1" },
            { value: "j2", label: "Gelenk 2" },
            { value: "l3", label: "Glied 3" },
          ],
          value: "",
          onChange: (v) => robot.highlight(v ? (v[0] === "j" ? { joint: Number(v[1]) } : { link: Number(v[1]) }) : null),
        });

        // path + markers in the frame of Fig. 1 (fixed in space)
        robot.addPath({ points: [[0.3, -0.6], [0.6, -0.6], [0.6, -0.3]], color: C.desired, dashed: true, width: 2.5 });
        robot.addMarker({ at: [0.6, -0.6], label: "P_1", color: C.desired });
        robot.addMarker({ at: "ee", label: "Hand", color: C.ee, size: 0.8 });

        robot.enableDrag(true);

        ctx.text.append(
          ui.p("Diese Seite ist das lebende Beispiel für alle Bausteine. Der Quelltext steht in <code>js/chapters/_demo.js</code>."),
          sliders,
          model,
          ui.h("div", { class: "ui-row" }, ui.h("div", {}, frameToggles), ui.h("div", {}, jacToggle, forceToggle, ghostToggle, traceToggle)),
          ui.h("div", { class: "ui-row" }, arcSelect, hl),
          ui.buttons(
            ui.button("Ansicht vorne", () => robot.setCamera("front")),
            ui.button("Ansicht schräg", () => robot.setCamera("iso")),
            ui.button("Zoom auf den Kreis", () => {
              robot.setModel("sim");
              model.value = "sim";
              robot.fitView([0.3, 0.05], [0.9, 0.65]);
            }),
            ui.button("Ansicht zurück", () => robot.fitView()),
            ui.button("Animiert nach q = (0.5, 0.2, 0.4)", () => robot.setJoints([0.5, 0.2, 0.4], { animate: true }), { variant: "primary" })
          )
        );

        // board: live matrix and code
        const J = ui.matrix({
          name: "J(q)",
          values: kin.J([0, 0, 0]),
          rowLabels: ["$x$", "$y$", "$\\alpha$"],
          colLabels: ["$q_1$", "$q_2$", "$q_3$"],
          colColors: C.joint,
        });
        const det = ui.tex("");
        function updateBoard(q) {
          J.set(kin.J(q));
          det.set(`\\det J = -L_1 L_2 c_2 = ${ui.num(kin.detJ(q), 3)}`);
        }
        ctx.board.append(
          ui.card({ title: "Live-Matrix (Modell Fig. 1)" }, J, ui.h("div", {}, det)),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::computeJ()", mark: ["J[0][0] =", "J[1][0] ="] })
        );
        J.highlight({ col: 0 }, "var(--accent-soft)").label(1, 1, "$=0$ bei $q=0$");
        updateBoard(robot.getJoints());
        ctx.done();
      },
    },

    // -----------------------------------------------------------------------
    // 2) ui building blocks
    {
      id: "ui",
      title: "ui: Bausteine für Text und Fragen",
      mount(ctx) {
        const { ui } = ctx;
        const out = ui.h("span", {}, "–");
        const s = ui.slider({ label: "k_p", min: 0, max: 12000, step: 100, value: 8000, unit: "", digits: 0, color: ui.COLORS.force, onInput: (v) => (out.textContent = ui.fmt(8000 / v, 2)) });
        ctx.text.append(
          ui.p("Fließtext mit Formel: der Fehler sinkt ungefähr wie $e \\approx F / k_p$. Abgesetzt:"),
          ui.tex("\\tau = J^T(q)\\, F + G(q)", { display: true }),
          s,
          ui.p("Verhältnis 8000 / $k_p$:"),
          out,
          ui.toggle({ label: "Ein Schalter", value: true }),
          ui.select({ label: "Auswahl", options: ["proj2", "proj3"], value: "proj3" }),
          ui.buttons(ui.button("Primär", () => {}, { variant: "primary" }), ui.button("Sekundär", () => {}), ui.button("Klein", () => {}, { variant: "small" })),
          ui.quiz({
            question: "Welche Zeile von $J$ ist immer $(1, 1, 1)$?",
            options: ["die $x$-Zeile", "die $y$-Zeile", "die $\\alpha$-Zeile"],
            correct: 2,
            hints: ["$x$ hängt von Sinus und Kosinus ab.", "$y$ hängt von Sinus und Kosinus ab."],
            explain: "$\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$, jede Ableitung ist 1.",
            onSolved: ctx.done,
          }),
          ui.quiz({
            title: "Kontrollfrage (mehrere richtig)",
            question: "Welche Größen braucht <code>operationalSpaceControl</code>?",
            options: ["<code>gv.x</code> und <code>gv.xd</code>", "<code>gv.Jtranspose</code>", "<code>gv.qd</code>"],
            correct: [0, 1],
            hints: ["", "", "<code>gv.qd</code> gehört zum Gelenkraum (Teil B)."],
            explain: "F kommt aus dem Fehler im Arbeitsraum, $J^T$ macht daraus Drehmomente.",
          }),
          ui.predict({
            question: "Was passiert mit dem Fehler, wenn $k_p$ doppelt so groß wird?",
            options: ["etwa halb so groß", "gleich", "doppelt so groß"],
            correct: 0,
            answer: "Etwa halb so groß (Bericht C3: 47, 26, 14, 7 mm für $k_p$ = 1000 … 8000).",
          }),
          ui.predict({ question: "Freie Vermutung ohne Optionen: Wo ist $\\det J = 0$?", answer: "Bei $c_2 = 0$, also $q_2 = \\pm\\frac{\\pi}{2}$." })
        );
        const m = ui.matrix({ name: "{}^0_E T", values: [["$s_{123}$", "$c_{123}$", 0, 0.41], ["$-c_{123}$", "$s_{123}$", 0, -0.49], [0, 0, 1, 0], [0, 0, 0, 1]], digits: 2 });
        m.highlight([[0, 3], [1, 3]]).label(0, 3, "$x$").label(1, 3, "$y$");
        ctx.board.append(
          ui.heading("Callouts"),
          ui.callout("merke", "Merke: positive Winkel drehen im Uhrzeigersinn."),
          ui.callout("beobachtung", "Beobachtung: eigene Messung, nicht aus der Vorlesung."),
          ui.callout("achtung", "Achtung: $y_0$ zeigt in Fig. 1 nach unten."),
          ui.callout("code", "Im Code: <code>operationalSpaceControl()</code> in <code>control.cpp</code>."),
          ui.callout("bericht", "Im Bericht: Teil C, Task 2."),
          ui.card({ title: "Matrix mit Text, Markierung und Notizen" }, m),
          ui.card(
            { title: "Wertetabelle" },
            ui.valueTable({
              head: ["Lauf", "max. Fehler [mm]", "RMS [mm]", "max. $|\\tau_1|$ [Nm]"],
              rows: [["Kreis", 11, 7, 116], ["Linie", 22, 9, 99], ["Quadrat", 50, 19, 138]],
              digits: 0,
            })
          ),
          ui.presentation({
            items: [
              {
                q: { de: "Warum braucht der Regler keine inverse Kinematik?", en: "Why does the controller not need inverse kinematics?" },
                a: { de: "Der Fehler wird direkt in $x$, $y$, $\\alpha$ berechnet, $J^T$ macht aus der Kraft Drehmomente.", en: "The error is computed directly in $x$, $y$, $\\alpha$; $J^T$ maps the force to joint torques." },
              },
            ],
          })
        );
      },
    },

    // -----------------------------------------------------------------------
    // 3) data + plot + player + code: replay proj2 with linked cursors
    {
      id: "replay",
      title: "Aufnahme abspielen: proj2",
      async mount(ctx) {
        const { ui, kin, robot, plot } = ctx;
        const C = ui.COLORS;
        robot.setModel("sim");                          // recordings: always the simulator model
        robot.fitView([-0.1, -0.15], [1.0, 0.85]);      // zoom on arm and circle (simulator frame)
        ctx.text.append(ui.p("Lade <code>data/proj2.json</code> …"));

        const run = await ctx.data.loadRun("proj2");
        if (!ctx.active) return;                        // the learner may have left meanwhile
        ctx.text.textContent = "";

        // desired and actual path in the 3D view (simulator frame), only where xd is set (t > 0)
        const xd = [], x = [];
        for (let i = 0; i < run.n; i++) {
          if (Number.isNaN(run.error(i))) continue;
          xd.push([run.xd[0][i], run.xd[1][i]]);
          x.push([run.x[0][i], run.x[1][i]]);
        }
        robot.addPath({ points: xd, color: C.desired, dashed: true, width: 2 });
        robot.addPath({ points: x, color: C.actual, width: 2, opacity: 0.6 });
        const target = robot.addMarker({ at: xd[0], color: C.desired, label: "x_d" });
        robot.setJoints(run.qAt(run.tStart)); // first pose before the trace starts, else it draws a line from q = 0
        robot.setTrace(true, { color: C.actual });

        // plots: error with cursor, torques with limits, x-y plane with moving points
        const errPlot = plot.create({
          height: 170,
          xLabel: "t [s]",
          yLabel: "|x − x_d| [mm]",
          series: [{ id: "e", label: "Positionsfehler", color: C.actual, x: run.t, y: run.errorSeries().map((e) => e * 1000) }],
          vMarkers: [{ x: 0, label: "Start" }, { x: 5, label: "1 Kreis" }],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const tauPlot = plot.create({
          height: 190,
          xLabel: "t [s]",
          yLabel: "τ [Nm]",
          series: [0, 1, 2].map((j) => ({ id: "tau" + j, label: "τ" + (j + 1), color: C.joint[j], x: run.t, y: run.tau[j] })),
          hLines: [
            { y: kin.TAU_MAX[0], label: "τmax,1 = 156.4", color: C.warn },
            { y: -kin.TAU_MAX[0], color: C.warn },
          ],
          cursor: true,
          onCursor: (t) => player.seek(t),
        });
        const xyPlot = plot.create({
          height: 230,
          xLabel: "x [m]",
          yLabel: "y [m]",
          equalAspect: true,
          legendValues: false,
          series: [
            { id: "xd", label: "x_d", color: C.desired, dash: [6, 4], x: xd.map((p) => p[0]), y: xd.map((p) => p[1]) },
            { id: "x", label: "x", color: C.actual, x: x.map((p) => p[0]), y: x.map((p) => p[1]) },
          ],
        });

        const readout = ui.valueTable({ head: ["", "$x$", "$y$", "$\\alpha$"], rows: [["Ist $x$", 0, 0, 0], ["Soll $x_d$", 0, 0, 0]], digits: 3 });

        // the player drives everything
        const player = ui.player({
          t0: run.tStart,
          t1: run.tEnd,
          loop: false,
          onTime: (t) => {
            const s = run.sample(t);
            robot.setJoints(s.q);
            errPlot.setCursor(t);
            tauPlot.setCursor(t);
            xyPlot.setPoint("x", s.x[0], s.x[1], { color: C.actual });
            if (!Number.isNaN(s.xd[0])) {
              xyPlot.setPoint("xd", s.xd[0], s.xd[1], { color: C.desired });
              target.set({ at: [s.xd[0], s.xd[1]] });
            }
            readout.setCell(0, 1, s.x[0]).setCell(0, 2, s.x[1]).setCell(0, 3, s.x[2]);
            readout.setCell(1, 1, s.xd[0]).setCell(1, 2, s.xd[1]).setCell(1, 3, s.xd[2]);
          },
        });
        const stats = run.errorStats(0, 5);

        ctx.text.append(
          ui.p(`Aufnahme <b>${run.title}</b>, Gains $k_p$ = ${run.kp}, $k_v$ = ${run.kv}. Abspielen, oder in einem Plot ziehen.`),
          player,
          readout,
          ui.callout("beobachtung", `Im ersten Kreis: RMS-Fehler ${ui.fmt(stats.rms * 1000, 1)} mm, maximal ${ui.fmt(stats.max * 1000, 1)} mm.`),
          ui.button("Spur löschen", () => robot.clearTrace())
        );
        ctx.board.append(
          errPlot.el,
          tauPlot.el,
          ui.row(xyPlot.el, ctx.code.show({ file: "control.cpp", from: "void operationalSpaceControl", mark: ["gv.tau = gv.Jtranspose"] }))
        );
        ctx.done();
        return () => player.pause();
      },
    },
    {
      id: "vision",
      title: "Assignment 3: eigene Bühne, Kamerabild, Aufnahme",
      async mount(ctx) {
        const { ui, vision: V } = ctx;
        const C = ui.COLORS;

        // 1) own stage instead of the 3D arm: a canvas with the camera image of the simulator
        const stage = ctx.stage.custom();
        const state = { x: V.WALL_POSE.slice(), plane: V.PLANE_DEFAULT.slice() };
        const view = ui.canvas({
          fill: true,
          draw(g, w, h) {
            // fit the 320 x 240 image into the box
            const s = Math.min(w / V.CAM.width, h / V.CAM.height);
            g.save();
            g.translate((w - V.CAM.width * s) / 2, (h - V.CAM.height * s) / 2);
            g.scale(s, s);
            const obs = V.observeCircle(state.x, V.WALL_QUAT, state.plane);
            V.drawCameraView(g, {
              eePos: state.x, plane: state.plane, detected: obs.visible ? obs : null,
              text: obs.visible ? [`u=${obs.u.toFixed(0)} v=${obs.v.toFixed(0)} d=${obs.d.toFixed(0)}`] : [{ text: "no circle", color: "#e00000" }],
            });
            g.restore();
          },
        });
        stage.append(view);
        ctx.onLeave(() => view.destroy());

        // 2) one pass through controlRobot with live numbers
        const J = ui.matrix({ name: "J_I", values: V.imageJacobian(0, 0, 0.6), digits: 1, colLabels: ["$v_x$", "$v_y$", "$v_z$"], rowLabels: ["$\\dot u$", "$\\dot v$", "$\\dot d$"] });
        const table = ui.valueTable({ head: ["", "$x$", "$y$", "$z$"], rows: [["Position", 0, 0, 0], ["Ziel (goto)", 0, 0, 0]], digits: 3 });
        const info = ui.tex("", { display: true });
        const update = () => {
          const obs = V.observeCircle(state.x, V.WALL_QUAT, state.plane);
          if (obs.visible) {
            const r = V.controlStep({ circle: obs, x: state.x });
            J.set(r.J);
            table.setRows([["Position", ...state.x], ["Ziel (goto)", ...r.target]]);
            info.set(`z = ${ui.num(r.z)}\\,\\text{m},\\quad e = (${ui.num(r.error[0], 0)},\\ ${ui.num(r.error[1], 0)},\\ ${ui.num(r.error[2], 0)})\\,\\text{px}` + (r.limited ? ",\\quad\\text{Grenze aktiv}" : ""));
          } else info.set("\\text{kein Kreis im Bild}");
          view.redraw();
        };
        const sx = ui.slider({ label: "x", min: -0.5, max: 0.5, step: 0.005, value: state.x[0], unit: "m", onInput: (v) => { state.x[0] = v; update(); } });
        const sy = ui.slider({ label: "y", min: -0.85, max: -0.2, step: 0.005, value: state.x[1], unit: "m", color: C.joint[1], onInput: (v) => { state.x[1] = v; update(); } });
        const sz = ui.slider({ label: "z", min: -0.4, max: 0.4, step: 0.005, value: state.x[2], unit: "m", color: C.joint[2], onInput: (v) => { state.x[2] = v; update(); } });
        const ideal = V.idealPosition(state.plane);
        ctx.text.append(
          ui.p("Kapitel zu Assignment 3 ersetzen den 3D-Arm durch eine eigene Bühne: <code>ctx.stage.custom()</code>. Hier zeichnet <code>vision.drawCameraView</code> das Kamerabild des Simulators. Die Regler verschieben den Endeffektor (Blick zur Wand)."),
          sx, sy, sz,
          ui.buttons(ui.button("Idealposition", () => { state.x = ideal.slice(); sx.set(ideal[0], { silent: true }); sy.set(ideal[1], { silent: true }); sz.set(ideal[2], { silent: true }); update(); })),
          info,
        );

        // 3) the recording of the simulator
        const run = await V.loadServoRun();
        if (!ctx.active) return;
        const p = ctx.plot.create({
          height: 190, title: "Aufnahme a3_servo: Merkmalsfehler", xLabel: "t [s]", yLabel: "Fehler [px]", yRange: [-70, 70],
          series: [
            { id: "u", label: "u − u_d", color: C.joint[0], x: run.t, y: run.u.map((u) => (u === null ? NaN : u - 160)) },
            { id: "v", label: "v − v_d", color: C.joint[1], x: run.t, y: run.v.map((v) => (v === null ? NaN : v - 120)) },
            { id: "d", label: "d − d_d", color: C.desired, x: run.t, y: run.d.map((d) => (d === null ? NaN : d - 55)) },
          ],
          vMarkers: run.events.map((e) => ({ x: e.t, label: e.de, color: C.muted })),
          cursor: true,
          onCursor: (t) => {
            const s = run.sample(t);
            state.x = s.x; state.plane = s.plane;
            update();
          },
        });
        ctx.board.append(ui.row(J, table), p.el, ctx.code.show({ file: "cv_control.cpp", from: "void controlRobot", mark: ["if (distance_to_base > WORKSPACE_RADIUS)"], maxHeight: 220 }));
        update();
        ctx.done();
      },
    },
  ],
};
