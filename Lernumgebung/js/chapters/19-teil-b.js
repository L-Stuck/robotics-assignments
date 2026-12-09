// Chapter 19, steps 5-7: behaviour at the limit, no circle -> no command, the recording.
import { scene3d, drawBase, drawSphere, drawPlane, drawCamera, vecText } from "./18-szene.js";
import { drawCamBox, sphereFit } from "./19-teil-a.js";

const CODE = "cv_control.cpp";
const nanOf = (a) => (a === null || a === undefined || !Number.isFinite(a) ? NaN : a);

// ---------------------------------------------------------------------------
const NEAR = [0.2, -1, 0.2]; // plane position of the recording before it was moved away
const SCENARIOS = [
  { value: "far14", label: "Ebene 0.4 m weiter weg", plane: () => [0.2, -1.4, 0.2] },
  { value: "far20", label: "Ebene 1.0 m weiter weg", plane: () => [0.2, -2.0, 0.2] },
  { value: "back", label: "weit weg, ab 5 s zurück", plane: (t) => (t < 5 ? [0.2, -2.0, 0.2] : NEAR) },
];

export const stepAnDerGrenze = {
  id: "an-der-grenze",
  title: "Verhalten an der Grenze",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const R = V.WORKSPACE_RADIUS;
    const DUR = 10;
    const st = { sc: SCENARIOS[1], sim: null, t: 0 };
    const run = () => (st.sim = V.simulate({ x0: V.idealPosition(NEAR), plane: st.sc.plane, duration: DUR }));
    run();
    const idx = (t) => Math.max(0, Math.min(st.sim.t.length - 1, Math.floor(t / V.CAM.dt + 1e-9))) // the player may report a tiny negative time;

    const view = scene3d({
      ui,
      fit: sphereFit(R).concat([[0.2, -2.0, 0.2]]),
      draw(S) {
        const i = idx(st.t);
        const s = st.sim;
        const plane = st.sc.plane(st.t);
        drawSphere(S, R);
        drawBase(S, 0.15);
        drawPlane(S, V, plane);
        const ideal = V.idealPosition(plane);
        S.line([0, 0, 0], ideal, "#7a7a7a", { width: 1, dash: [4, 4] });
        S.point(ideal, "#7a7a7a", "Wunschposition", 4);
        for (let k = 1; k <= i; k++) S.line(s.x[k - 1], s.x[k], "#2a78d6", { width: 2 });
        drawCamera(S, V, s.x[i], V.WALL_QUAT, { cone: 0.15 });
        if (s.limited[i]) S.label(s.x[i], "workspace limit", "#c0392b", { dx: 10, dy: 14, size: 11 });
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const err = (k, ref) => st.sim[k].map((a, i) => (st.sim.found[i] ? a - ref : NaN));
    const pErr = ctx.plot.create({
      height: 170, xLabel: "t [s]", yLabel: "Fehler [px]",
      series: [
        { id: "u", label: "u − 160", color: C.joint[0], x: st.sim.t, y: err("u", 160) },
        { id: "v", label: "v − 120", color: C.joint[1], x: st.sim.t, y: err("v", 120) },
        { id: "d", label: "d − 55", color: C.desired, x: st.sim.t, y: err("d", 55) },
      ],
      cursor: true, onCursor: (t) => player.seek(t),
    });
    const pDist = ctx.plot.create({
      height: 150, xLabel: "t [s]", yLabel: "Abstand [m]", yRange: [0.5, 0.9],
      series: [{ id: "dist", label: "‖x‖", color: C.actual, x: st.sim.t, y: st.sim.distance }],
      hLines: [{ y: R, label: "0.85 m", color: C.warn, dash: [5, 4] }],
      cursor: true, onCursor: (t) => player.seek(t),
    });
    const table = ui.valueTable({ head: ["am Ende (t = 10 s)", "Wert"], rows: [] });
    const refresh = () => {
      ["u", "v", "d"].forEach((k, j) => pErr.setData(k, st.sim.t, err(k, [160, 120, 55][j])));
      pDist.setData("dist", st.sim.t, st.sim.distance);
      const n = st.sim.t.length - 1;
      const plane = st.sc.plane(DUR);
      const ideal = V.idealPosition(plane);
      const nearest = V.limitToSphere(ideal, R).p;
      table.setRows([
        ["Bildfehler $(u - 160,\\ v - 120,\\ d - 55)$ [px]", vecText(ui, [st.sim.u[n] - 160, st.sim.v[n] - 120, st.sim.d[n] - 55], 1)],
        ["Abstand zur Basis [m]", ui.fmt(st.sim.distance[n], 3)],
        ["Wunschposition liegt bei [m]", ui.fmt(V.norm(ideal), 3)],
        ["Abstand Endposition – nächster Kugelpunkt [mm]", ui.fmt(V.norm(V.sub(nearest, st.sim.x[n])) * 1000, 1)],
      ]);
      view.redraw();
    };
    const player = ui.player({ t0: 0, t1: DUR, onTime: (t) => { st.t = t; pErr.setCursor(t); pDist.setCursor(t); view.redraw(); } });
    ctx.onLeave(() => player.pause());
    const sel = ui.segmented({
      options: SCENARIOS.map((s) => ({ value: s.value, label: s.label })),
      value: st.sc.value,
      onChange: (v) => { st.sc = SCENARIOS.find((s) => s.value === v); run(); refresh(); player.seek(0); },
    });

    ctx.text.append(
      ui.p("Was macht der ganze Regelkreis, wenn die Ebene so weit weg ist, dass die <b>Wunschposition</b> (Kreis mittig, 55 px) außerhalb der Kugel liegt? Wähl einen Fall und spiel ihn ab."),
      sel,
      player,
      ui.quiz({
        question: "Warum geht der Bildfehler an der Grenze nicht auf null?",
        options: ["Die Position, an der der Kreis mittig und 55 px groß wäre, liegt außerhalb der Kugel", "Weil die Kamera den Kreis dort nicht mehr findet", "Weil $t_0$ an der Grenze größer wird"],
        correct: 0,
        hints: ["", "Der Kreis wird weiter erkannt, auch mit $d = 26$ px (Bericht).", "$t_0$ ist fest 0.3 s."],
        explain: "Der Roboter fährt so weit er darf und bleibt an dem Kugelpunkt stehen, der der Wunschposition am nächsten liegt. Kommt die Ebene zurück, verlässt er die Grenze, und der Fehler geht wieder auf null.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      pErr.el,
      pDist.el,
      table,
      ui.callout("beobachtung", "Modell mit idealem Roboter (<code>vision.simulate</code>). In der echten Aufnahme bleibt der Kreis an der Grenze bis etwa 20 px neben der Mitte, der Abstand wird nie größer als 0.85 m."),
      ui.callout("bericht", "Bericht A3, Test in the simulator: „the robot follows until the end effector is 0.85 m away from the base and stops there“; die Fehler gehen dann nicht auf null.")
    );
    refresh();
  },
};

// ---------------------------------------------------------------------------
export const stepKeinKreis = {
  id: "kein-kreis",
  title: "Kein Kreis, kein Befehl",
  async mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const DUR = 5;
    const pl0 = V.PLANE_DEFAULT;
    // the plane jumps out of the view for 2 s and comes back 0.1 m beside its old place
    const plane = (t) => (t < 1 ? pl0 : t < 3 ? [pl0[0] - 0.5, pl0[1], pl0[2]] : [pl0[0] + 0.1, pl0[1], pl0[2] + 0.05]);
    const sim = V.simulate({ x0: V.idealPosition(pl0), plane, duration: DUR });
    const st = { t: 0 };
    const idx = (t) => Math.max(0, Math.min(sim.t.length - 1, Math.floor(t / V.CAM.dt + 1e-9))) // the player may report a tiny negative time;

    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const i = idx(st.t);
        drawCamBox(V, g, w, h, {
          eePos: sim.x[i],
          plane: plane(sim.t[i]),
          desired: true,
          detected: sim.found[i] ? { u: sim.u[i], v: sim.v[i], d: sim.d[i] } : null,
          text: sim.found[i] ? [`u=${sim.u[i].toFixed(0)} v=${sim.v[i].toFixed(0)} d=${sim.d[i].toFixed(0)}`] : [{ text: "no circle", color: "#e00000" }],
        });
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const x0 = sim.x[0];
    const pFound = ctx.plot.create({
      height: 110, xLabel: "t [s]", yLabel: "gefunden", yRange: [-0.2, 1.2],
      series: [{ id: "f", label: "Kreis gefunden (1) / nicht (0)", color: C.joint[2], x: sim.t, y: sim.found.map((f) => (f ? 1 : 0)) }],
      cursor: true, onCursor: (t) => player.seek(t),
    });
    const pPos = ctx.plot.create({
      height: 150, xLabel: "t [s]", yLabel: "Weg [mm]",
      series: [
        { id: "x", label: "x − x(0)", color: C.axisX, x: sim.t, y: sim.x.map((p) => (p[0] - x0[0]) * 1000) },
        { id: "z", label: "z − z(0)", color: C.axisZ, x: sim.t, y: sim.x.map((p) => (p[2] - x0[2]) * 1000) },
      ],
      cursor: true, onCursor: (t) => player.seek(t),
    });
    const player = ui.player({ t0: 0, t1: DUR, onTime: (t) => { st.t = t; pFound.setCursor(t); pPos.setCursor(t); view.redraw(); } });
    ctx.onLeave(() => player.pause());

    ctx.text.append(
      ui.p("Was passiert, wenn der Kreis aus dem Bild verschwindet? Im Modell springt die Ebene bei 1 s zur Seite und kommt bei 3 s ein Stück versetzt zurück."),
      ui.predict({
        question: "Der Kreis ist nicht mehr im Bild. Was macht der Roboter?",
        options: ["er bleibt stehen", "er fährt zurück zur Startpose", "er fährt mit der letzten Geschwindigkeit weiter"],
        correct: 0,
        answer: "Er bleibt stehen. <code>findCircleFeature</code> gibt <code>false</code> zurück, dann ruft <code>cv_main</code> <code>controlRobot</code> gar nicht auf, und es gibt keinen neuen <code>goto</code>-Befehl. Der Roboter hält das letzte Ziel.",
        onReveal: () => player.play(),
      }),
      player,
      ui.quiz({
        question: "Wo fällt die Entscheidung, keinen Befehl zu schicken?",
        options: ["<code>findCircleFeature</code> gibt <code>false</code> zurück, also wird <code>controlRobot</code> nicht aufgerufen", "<code>controlRobot</code> schickt <code>goto 0 0 0</code>", "der Roboter merkt es selbst am Bild"],
        correct: 0,
        hints: ["", "Das würde den Arm zur Basis schicken, gefährlich.", "Der Roboter sieht das Bild nicht, nur die Befehle."],
        explain: "In <code>cv_main.cpp</code> steht <code>if (findCircleFeature(...)) { … controlRobot(...) … }</code>. Ohne gültigen Kreis also kein neuer Befehl.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      pFound.el,
      pPos.el,
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a) und Code: Ohne gültigen Kreis gibt <code>findCircleFeature</code> <code>false</code> zurück, der Roboter bekommt keinen neuen Befehl. Nach mehr als 5 Bildern ohne Kreis in Folge startet der Tiefpass neu."),
      ctx.code.show({ file: CODE, from: "bool findCircleFeature", lines: 30, mark: ["if (!found) {", "return false;"], maxHeight: 220 }),
      ctx.code.show({ file: CODE, from: "void controlRobot", lines: 6, mark: ["if (crcl.radius == 0) {"], title: "Schutz aus der Vorlage: Radius 0 → float" })
    );

    const run = await V.loadServoRun();
    if (!ctx.active) return;
    const missing = [];
    for (let i = 0; i < run.n; i++) if (!run.found[i]) missing.push(run.t[i]);
    ctx.board.insertBefore(
      ui.callout("beobachtung", `In der Aufnahme <code>a3_servo</code> fehlt der Kreis in ${missing.length} von ${run.n} Bildern, bei t = ${missing.map((t) => ui.fmt(t, 2)).join(" s und ")} s, direkt nach einem Sprung der Ebene. In diesen Bildern gibt es keinen <code>goto</code>-Befehl.`),
      ctx.board.children[2]
    );
  },
};

// ---------------------------------------------------------------------------
// camera image of the recording at time t (scene rebuilt from position, quaternion and plane)
export function recordingView(ui, V, run, getT, extraText = null) {
  return ui.canvas({
    fill: true,
    draw(g, w, h) {
      const s = run.sample(getT());
      const text = s.found ? [`u=${s.u.toFixed(0)} v=${s.v.toFixed(0)} d=${s.d.toFixed(0)}`] : [{ text: "no circle", color: "#e00000" }];
      if (s.limited) text.push({ text: "workspace limit", color: "#e00000" });
      if (extraText) text.push(...extraText(s));
      drawCamBox(V, g, w, h, { eePos: s.x, quat: s.quat, plane: s.plane, detected: s.found ? { u: s.u, v: s.v, d: s.d } : null, text });
      const T = ui.themeColors();
      g.font = "11px sans-serif";
      g.fillStyle = T.muted;
      g.textAlign = "right";
      g.fillText("Kamerabild nachgebaut aus der Aufnahme, t = " + ui.fmt(s.t, 1) + " s", w - 6, h - 6);
      g.textAlign = "left";
    },
  });
}

export const stepAufnahme = {
  id: "aufnahme",
  title: "Die Aufnahme aus dem Simulator",
  async mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const stage = ctx.stage.custom();
    const run = await V.loadServoRun();
    if (!ctx.active) return;
    const st = { t: 0 };
    const view = recordingView(ui, V, run, () => st.t);
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    const marks = run.events.map((e, k) => ({ x: e.t, label: String(k + 1), color: C.muted }));
    const pErr = ctx.plot.create({
      height: 180, xLabel: "t [s]", yLabel: "Fehler [px]", yRange: [-70, 70],
      series: [
        { id: "u", label: "u − 160", color: C.joint[0], x: run.t, y: run.u.map((u) => nanOf(u) - 160) },
        { id: "v", label: "v − 120", color: C.joint[1], x: run.t, y: run.v.map((v) => nanOf(v) - 120) },
        { id: "d", label: "d − 55", color: C.desired, x: run.t, y: run.d.map((d) => nanOf(d) - 55) },
      ],
      vMarkers: marks, cursor: true, onCursor: (t) => player.seek(t),
    });
    const pDist = ctx.plot.create({
      height: 150, xLabel: "t [s]", yLabel: "Abstand [m]", yRange: [0.5, 0.9],
      series: [{ id: "dist", label: "Abstand zur Basis", color: C.actual, x: run.t, y: run.distance }],
      hLines: [{ y: run.workspaceRadius, label: "0.85 m", color: C.warn, dash: [5, 4] }],
      vMarkers: marks, cursor: true, onCursor: (t) => player.seek(t),
    });
    const player = ui.player({ t0: run.tStart, t1: run.tEnd, speeds: [0.5, 1, 2, 4], speed: 2, onTime: (t) => { st.t = t; pErr.setCursor(t); pDist.setCursor(t); view.redraw(); } });
    ctx.onLeave(() => player.pause());

    // numbers counted from the data
    let found = 0, maxDist = 0, minD = Infinity, nLim = 0;
    for (let i = 0; i < run.n; i++) {
      if (run.found[i]) { found++; minD = Math.min(minD, run.d[i]); }
      maxDist = Math.max(maxDist, run.distance[i]);
      if (run.limited[i]) nLim++;
    }
    const events = ui.valueTable({ head: ["", "t [s]", "Ereignis"], rows: run.events.map((e, k) => [String(k + 1), ui.fmt(e.t, 1), e.de.replace(/(\d),(\d)/g, "$1.$2")]) });

    ctx.text.append(
      ui.p("Zum Schluss der echte Test im Simulator: Kreis gewählt, dann haben wir die Ebene mehrmals verschoben. Spiel die Aufnahme ab oder klick in einen Plot. Die Bühne zeigt das nachgebaute Kamerabild mit dem erkannten Kreis."),
      player,
      events,
      ui.quiz({
        question: "Wie lange dauert es nach der Farbwahl ungefähr, bis der Kreis mittig ist?",
        options: ["etwa 0.3 s", "etwa 2 s", "etwa 10 s"],
        correct: 1,
        hints: ["0.3 s ist $t_0$; pro Runde wird nur ein Drittel abgebaut, und der Roboter braucht Zeit.", "", "Schau auf den Plot zwischen 0 und 5 s."],
        explain: "Nach etwa 2 s sind die Fehler nahe null, am Ende innerhalb von 3 px (Bericht).",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      pErr.el,
      pDist.el,
      ui.valueTable({
        head: ["aus den Daten gezählt", "Wert"],
        rows: [
          ["Kreis gefunden", `${found} von ${run.n} Bildern`],
          ["größter Abstand zur Basis", ui.fmt(maxDist, 4) + " m"],
          ["Bilder mit aktiver Grenze", String(nLim)],
          ["kleinster erkannter Durchmesser", ui.fmt(minD, 1) + " px"],
        ],
      }),
      ui.callout("bericht", "Bericht A3, Test in the simulator: Fehler nach etwa 2 s auf null, am Ende innerhalb 3 px; der Abstand wird nie größer als 0.85 m; Kreis auch bei $d = 26$ px erkannt; gefunden in 564 von 566 Bildern.")
    );
  },
};
