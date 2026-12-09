// Chapter 11, steps 7 to 9: operating the simulator, the recording, the real robot.
import { splitBoxes, drawCamera, drawTopView, imgToCanvas, canvasToImg, caption, label, arrow, jumpButton } from "./11-a3-szene.js";
import { themeColors } from "../core/colors.js";

const MIN_AREA = 200; // selection must be larger than about 200 image pixels (observation)

const STEP_SIMULATOR = {
  id: "simulator",
  title: "So bedienst du den Simulator",
  mount(ctx) {
    const { ui } = ctx;
    const V = ctx.vision;
    const stage = ctx.stage.custom();
    const st = { plane: true, cv: true, sel: null, dragFrom: null };
    const x = V.WALL_POSE.slice();
    const obs = V.observeCircle(x);
    let fit = null;
    const status = () => {
      if (!st.plane) return { ok: false, msg: "Keine Ebene: „Textured Plane“ ankreuzen" };
      if (!st.cv) return { ok: false, msg: "CV aus: Die Bildschleife läuft nicht" };
      if (!st.sel) return { ok: false, msg: "Noch keine Farbe gewählt: Rechteck im Kreis ziehen" };
      const s = st.sel;
      const area = Math.abs(s.w * s.h);
      const corners = [[s.x, s.y], [s.x + s.w, s.y], [s.x, s.y + s.h], [s.x + s.w, s.y + s.h]];
      const inside = corners.every(([u, v]) => Math.hypot(u - obs.u, v - obs.v) < obs.d / 2);
      if (!inside) return { ok: false, msg: "Rechteck ragt aus dem Kreis: ganz in den Kreis legen", area };
      if (area <= MIN_AREA) return { ok: false, msg: `Rechteck zu klein (${area.toFixed(0)} px²): Maske bleibt schwarz`, area };
      return { ok: true, msg: `Farbe gewählt (${area.toFixed(0)} px²)`, area };
    };
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = themeColors();
        const [a, b] = splitBoxes(w, h);
        const res = status();
        if (st.plane) fit = drawCamera(g, a, { eePos: x, text: [] }, "Kamerabild: Rechteck ziehen");
        else {
          fit = drawCamera(g, a, { eePos: x, plane: [0, 5, 0], cross: true, text: [] }, "Kamerabild: Rechteck ziehen");
        }
        if (st.sel) {
          const p = imgToCanvas(fit, st.sel.x, st.sel.y);
          g.strokeStyle = res.ok ? "#00c000" : "#e00000";
          g.lineWidth = 2;
          g.strokeRect(p[0], p[1], st.sel.w * fit.s, st.sel.h * fit.s);
        }
        // mask preview
        const f2 = drawCamera(g, b, { eePos: x, mode: "mask", plane: res.ok ? V.PLANE_DEFAULT : [0, 5, 0] }, "Rückprojektion (backproject)");
        g.fillStyle = res.ok ? "#00c000" : T.warn;
        g.font = "12px system-ui, sans-serif";
        g.textBaseline = "top";
        const lines = res.msg.split(": ");
        lines.forEach((l, i) => {
          g.fillStyle = res.ok ? "#7ee07e" : "#ff8a80";
          g.fillText(l, f2.ox + 6, f2.oy + 6 + i * 15);
        });
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    const toImg = (ev) => (fit ? canvasToImg(fit, ...view.toLocal(ev)) : [0, 0]);
    view.canvas.style.cursor = "crosshair";
    view.canvas.addEventListener("pointerdown", (ev) => {
      const [u, v] = toImg(ev);
      if (u < 0 || v < 0 || u > 320 || v > 240) return;
      st.dragFrom = [u, v];
      st.sel = { x: u, y: v, w: 0, h: 0 };
      view.canvas.setPointerCapture(ev.pointerId);
      view.redraw();
    });
    view.canvas.addEventListener("pointermove", (ev) => {
      if (!st.dragFrom) return;
      const [u, v] = toImg(ev);
      const [u0, v0] = st.dragFrom;
      const cu = Math.min(320, Math.max(0, u)), cv = Math.min(240, Math.max(0, v));
      st.sel = { x: Math.min(u0, cu), y: Math.min(v0, cv), w: Math.abs(cu - u0), h: Math.abs(cv - v0) };
      view.redraw();
    });
    const end = () => {
      st.dragFrom = null;
      if (st.sel && st.sel.w * st.sel.h < 1) st.sel = null;
      view.redraw();
    };
    view.canvas.addEventListener("pointerup", end);
    view.canvas.addEventListener("pointercancel", end);
    const onKey = (ev) => {
      const tag = (ev.target && ev.target.tagName) || "";
      if (ev.key === "c" && !/INPUT|SELECT|TEXTAREA/.test(tag)) {
        st.sel = null;
        view.redraw();
      }
    };
    document.addEventListener("keydown", onKey);
    ctx.onLeave(() => document.removeEventListener("keydown", onKey));

    ctx.text.append(
      ui.p("So startest du das Visual Servoing im Simulator. Probier es rechts an der Nachbildung aus:"),
      ui.toggle({ label: "1. „Textured Plane“ ankreuzen (Ebene bei $y = -1$ m)", value: true, onChange: (on) => { st.plane = on; view.redraw(); } }),
      ui.toggle({ label: "2. CV-Knopf drücken (Bildschleife an)", value: true, onChange: (on) => { st.cv = on; view.redraw(); } }),
      ui.p("3. Im Kamerabild mit der Maus ein <b>Rechteck ganz im Kreis</b> aufziehen. Es muss mindestens etwa 15 × 15 Pixel groß sein. Taste <span class='kbd'>c</span> löscht die Auswahl."),
      ui.buttons(ui.button("Auswahl löschen (wie Taste c)", () => { st.sel = null; view.redraw(); }, { variant: "small" })),
      ui.quiz({
        question: "Du hast ein kleines Rechteck in den Kreis gezogen, aber die Rückprojektion bleibt schwarz. Was ist am wahrscheinlichsten?",
        options: ["Das Rechteck ist zu klein", "Der Kreis ist zu weit weg", "$t_0$ ist zu groß"],
        correct: 0,
        hints: ["", "Auch kleine Kreise (26 px) werden noch gefunden. Die Rückprojektion hängt nur von der gewählten Farbe ab.", "$t_0$ wirkt erst im Regler, nicht in der Bildverarbeitung."],
        explain: "Aus dem Rechteck entsteht das Farb-Histogramm. Bei weniger als etwa 200 Pixeln bleibt die Rückprojektion schwarz, weil die Vorlage das Histogramm nicht normiert. Also: größeres Rechteck, dann <span class='kbd'>c</span> und neu wählen.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.callout("beobachtung", [
        "Aus unseren Tests im Simulator:",
        "<ul><li><code>texture.png</code> muss im Startordner (<code>build/</code>) liegen, sonst hat die Ebene keine Textur.</li>" +
          "<li>Solange keine Farbe gewählt ist (oder nach <span class='kbd'>c</span>), schickt <code>cv_main.cpp</code> den Roboter in die Startpose <code>jgoto 90 -135 0 0 45 0</code>: Blick zur Wand.</li>" +
          "<li>Die Ebene lässt sich mit den Reglern der GUI verschieben (Mitte voreingestellt bei $(-0.10, -1.0, 0)$ m).</li>" +
          "<li>Neben dem Kreis haben Dreieck und Balken dieselbe Farbe. Im Kamerabild ist die Textur gespiegelt.</li></ul>",
      ]),
      ui.callout("merke", "Die Rückprojektion zeigt rechts nur grob, was die Vorlage macht: hell, wo die gewählte Farbe ist. Die echte ist zusätzlich geglättet (Closing 9×9, Gauß 13×13). Kreis, Dreieck und Balken sind alle hell, darum muss <code>findCircleFeature</code> den Kreis herausfinden (Kapitel 15)."),
      ui.buttons(jumpButton(ctx, "k15"))
    );
  },
};

const nanIfNull = (a, off) => a.map((v) => (v === null ? NaN : v - off));

const STEP_AUFNAHME = {
  id: "aufnahme",
  title: "Was im Simulator herauskam",
  async mount(ctx) {
    const { ui, plot } = ctx;
    const V = ctx.vision;
    const C = ui.COLORS;
    const stage = ctx.stage.custom();
    let s = null;
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        if (!s) return;
        const [a, b] = splitBoxes(w, h);
        const det = s.found ? { u: s.u, v: s.v, d: s.d } : null;
        const text = s.found ? [`u=${s.u.toFixed(0)} v=${s.v.toFixed(0)} d=${s.d.toFixed(0)}`] : [{ text: "no circle", color: "#e00000" }];
        if (s.limited) text.push({ text: "workspace limit", color: "#e00000" });
        drawCamera(g, a, { eePos: s.x, quat: s.quat, plane: s.plane, detected: det, text }, `Kamerabild bei t = ${s.t.toFixed(1)} s`);
        drawTopView(g, b, { x: s.x, quat: s.quat, plane: s.plane, target: s.target, limited: s.limited, region: { x0: -0.95, x1: 0.95, y0: -2.15, y1: 0.15 } });
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());
    const loading = ui.p("Lade die Aufnahme <code>data/a3_servo.json</code> …");
    ctx.text.append(loading);
    const run = await V.loadServoRun();
    if (!ctx.active) return;
    loading.remove();

    const errPlot = plot.create({
      height: 190, xLabel: "t [s]", yLabel: "Fehler [px]", yRange: [-70, 70],
      series: [
        { id: "u", label: "u − 160", color: C.joint[0], x: run.t, y: nanIfNull(run.u, 160) },
        { id: "v", label: "v − 120", color: C.joint[1], x: run.t, y: nanIfNull(run.v, 120) },
        { id: "d", label: "d − 55", color: C.desired, x: run.t, y: nanIfNull(run.d, 55) },
      ],
      vMarkers: run.events.slice(1).map((e, i) => ({ x: e.t, label: String(i + 1), color: C.muted })),
      cursor: true,
      onCursor: (t) => player.seek(t),
    });
    const distPlot = plot.create({
      height: 150, xLabel: "t [s]", yLabel: "Abstand [m]",
      series: [{ id: "dist", label: "Abstand Hand – Basis", color: C.actual, x: run.t, y: run.distance }],
      hLines: [{ y: V.WORKSPACE_RADIUS, label: "0.85 m", color: C.warn, dash: [5, 4] }],
      cursor: true,
      onCursor: (t) => player.seek(t),
    });
    const eventInfo = ui.p("");
    const player = ui.player({
      t0: run.tStart, t1: run.tEnd, speeds: [1, 2, 4], speed: 2,
      onTime: (t) => {
        s = run.sample(t);
        errPlot.setCursor(t);
        distPlot.setCursor(t);
        let ev = run.events[0];
        run.events.forEach((e) => { if (e.t <= t) ev = e; });
        eventInfo.innerHTML = ui.rich(`Zuletzt: <b>${ev.de}</b> (t = ${ev.t.toFixed(1)} s)` + (s.limited ? " · <b style='color:var(--warn)'>Grenze aktiv</b>" : ""));
        view.redraw();
      },
    });
    ctx.onLeave(() => player.pause());

    // key numbers, computed from the recording
    const found = run.found.reduce((a, b) => a + b, 0);
    const limited = run.limited.reduce((a, b) => a + b, 0);
    const maxDist = Math.max(...run.distance);
    let minD = Infinity;
    run.d.forEach((d) => { if (d !== null) minD = Math.min(minD, d); });
    const settle = [];
    for (let i = 0; i < run.n; i++) if (run.t[i] > 12 && run.t[i] < 18.4 && run.found[i]) settle.push(Math.max(Math.abs(run.u[i] - 160), Math.abs(run.v[i] - 120)));
    const table = ui.valueTable({
      head: ["", "Bericht", "aus der Aufnahme"],
      rows: [
        ["Fehler weg nach der Farbwahl", "etwa 2 s", "siehe Plot"],
        ["Rest $|u - 160|$, $|v - 120|$ (12–18 s)", "≤ 3 px", ui.fmt(Math.max(...settle), 1) + " px"],
        ["Kreis gefunden", "564 von 566", `${found} von ${run.n}`],
        ["größter Abstand zur Basis", "≤ 0.85 m", ui.fmt(maxDist, 3) + " m"],
        ["Bilder mit aktiver Grenze", "–", String(limited)],
        ["kleinster Durchmesser", "26 px", ui.fmt(minD, 0) + " px"],
      ],
    });

    ctx.text.append(
      ui.p("Das ist ein echter Lauf im Simulator. Nach der Farbwahl haben wir die Ebene fünfmal verschoben (Marken 1 bis 5 im Plot): zur Seite, nach oben, zweimal weiter weg, dann zurück. Spiel ihn ab oder klick in einen Plot."),
      player,
      eventInfo,
      ui.quiz({
        question: "Warum geht der Fehler zwischen etwa 31 s und 44 s nicht auf null?",
        options: ["Die Hand steht an der Grenze von 0.85 m und kann nicht näher an die Ebene", "Der Kreis wird nicht mehr gefunden", "$t_0$ ist zu groß"],
        correct: 0,
        hints: ["", "Der Kreis wird fast immer gefunden, auch bei $d = 26$ px.", "Mit $t_0$ dauert es nur länger, der Fehler ginge trotzdem auf null."],
        explain: "Die Ebene ist so weit weg, dass die Wunschposition außerhalb der Kugel liegt. <code>controlRobot</code> schneidet sie auf 0.85 m ab, also bleibt $d$ zu klein. Kommt die Ebene zurück, geht der Fehler wieder auf null.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      errPlot.el,
      distPlot.el,
      ui.card({ title: "Kernzahlen" }, table),
      ui.callout("bericht", "Bericht A3, Abschnitt „Test in the simulator“, Fig. 2 und 3. Die ausführliche Auswertung macht Kapitel 19."),
      ui.callout("beobachtung", "Das Kamerabild links zeichnet die Lernumgebung mit ihrem Szenenmodell nach (trifft die Aufnahme auf etwa 2 px). Der grüne Kreis und die Zahlen sind die echten Messwerte aus dem Log."),
      ui.buttons(jumpButton(ctx, "k19"))
    );
    player.seek(2);
  },
};

const PRESENTATION = [
  {
    q: { de: "Worum geht es in Teil B, und wie ist der Aufbau?", en: "What is part B about, and what is the setup?" },
    a: {
      de: "Eine Webcam sitzt an der Hand des Puma (eye-in-hand). Wir regeln bildbasiert und endpoint open-loop: Die Kamera sieht nur das Ziel. Merkmal ist ein Kreis $s = (u, v, d)$. Der Roboter hält ihn mittig und mit festem Durchmesser (55 px im Simulator). Geregelt wird nur die Position, die Orientierung bleibt fest.",
      en: "A webcam is mounted on the end effector of the Puma (eye-in-hand). We use image-based, endpoint open-loop visual servoing: the camera only sees the target. The feature is a circle $s = (u, v, d)$. The robot keeps it centred with a fixed diameter (55 px in the simulator). Only the position is controlled, the orientation stays fixed.",
    },
  },
  {
    q: { de: "Was passiert in einer Runde der Bildschleife?", en: "What happens in one iteration of the vision loop?" },
    a: {
      de: "Kreis im vorverarbeiteten Bild finden (Hough), in den Feature-Frame verschieben, Fehler $e = s_d - s$, Tiefe $z = fD/d$, $\\dot p_c = J_I^{-1} e / t_0$, von der Kamera über die Hand in die Basis drehen, Schritt $\\dot p\\,\\Delta t$ zur aktuellen Position addieren, auf die 0.85-m-Kugel begrenzen und als <code>goto</code> schicken. Das passiert alle 0.1 s.",
      en: "Find the circle in the preprocessed image (Hough), shift it to the feature frame, error $e = s_d - s$, depth $z = fD/d$, $\\dot p_c = J_I^{-1} e / t_0$, rotate from the camera via the end effector to the base, add the step $\\dot p\\,\\Delta t$ to the current position, limit it to the 0.85 m sphere and send it as <code>goto</code>. This runs every 0.1 s.",
    },
  },
  {
    q: { de: "Warum braucht ihr die Tiefe $z$, und woher kommt sie?", en: "Why do you need the depth $z$, and where does it come from?" },
    a: {
      de: "$z$ steht in jedem Element der Bild-Jacobi-Matrix. Wir schätzen sie aus dem Durchmesser: Bei einem Kreis parallel zur Bildebene gilt nach den ähnlichen Dreiecken der Lochkamera $d = fD/z$, also $z = fD/d$.",
      en: "$z$ appears in every element of the image Jacobian. We estimate it from the diameter: for a circle parallel to the image plane the similar triangles of the pinhole camera give $d = fD/z$, so $z = fD/d$.",
    },
  },
  {
    q: { de: "Warum müsst ihr die Geschwindigkeit transformieren, und warum nur drehen?", en: "Why do you have to transform the velocity, and why only rotate it?" },
    a: {
      de: "$J_I^{-1}$ liefert die Geschwindigkeit im Kamera-Frame, der Roboter nimmt aber Positionen im Basis-Frame. Kamera → Hand ist eine feste Drehung (Fig. 2), Hand → Basis kommt aus dem Quaternion in <code>x_current_bf</code>. Eine Geschwindigkeit ist ein freier Vektor, der Abstand der Ursprünge spielt keine Rolle.",
      en: "$J_I^{-1}$ gives the velocity in the camera frame, but the robot takes positions in the base frame. Camera to end effector is a fixed rotation (Fig. 2), end effector to base comes from the quaternion in <code>x_current_bf</code>. A velocity is a free vector, so the offset between the origins does not matter.",
    },
  },
  {
    q: { de: "Was macht euer Code, wenn kein Kreis gefunden wird?", en: "What does your code do if no circle is found?" },
    a: {
      de: "<code>findCircleFeature</code> gibt <code>false</code> zurück. Dann wird kein neuer Befehl geschickt, und der Roboter bleibt stehen. Nach mehr als 5 Bildern ohne Kreis in Folge fängt der Tiefpass neu an.",
      en: "<code>findCircleFeature</code> returns <code>false</code>. Then no new command is sent and the robot stays where it is. After more than 5 images in a row without a circle the low-pass filter starts again.",
    },
  },
  {
    q: { de: "Wozu die Grenze von 0.85 m, und wie funktioniert sie?", en: "What is the 0.85 m limit for, and how does it work?" },
    a: {
      de: "Sie hält den Arm von singulären Stellungen fern (gestreckter Arm). Liegt das Ziel $p$ weiter als 0.85 m von der Basis weg, schicken wir $p \\cdot 0.85 / \\lVert p\\rVert$: zurück auf die Kugel, die Richtung zur Basis bleibt.",
      en: "It keeps the arm away from singular configurations (stretched arm). If the target $p$ is further than 0.85 m from the base, we send $p \\cdot 0.85 / \\lVert p\\rVert$: back onto the sphere, the direction from the base stays the same.",
    },
  },
];

const STEP_ECHT = {
  id: "echt",
  title: "Am echten Roboter",
  mount(ctx) {
    const { ui } = ctx;
    const V = ctx.vision;
    const stage = ctx.stage.custom();
    const st = { real: true, d: V.REAL_CAM.dDesired };
    const cam = () => (st.real ? V.REAL_CAM : V.CAM);
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = themeColors();
        const c = cam();
        const z = V.depthFromDiameter(st.d, c);
        caption(g, { x: 0, y: 0, w, h }, `Lochkamera (Skizze, Kreis 4-fach vergrößert), ${st.real ? "echte Kamera" : "Simulator"}`);
        const cy = 18 + (h - 18) / 2;
        const fLen = Math.min(70, w * 0.14);
        const pin = 20 + fLen;
        const scaleM = (w - pin - 40) / 2.8;          // metres -> px, 2.8 m fit
        const zx = pin + z * scaleM;
        const halfD = Math.min((h - 60) / 2, (c.D / 2) * scaleM * 4);
        const halfImg = (halfD * fLen) / Math.max(1, z * scaleM);
        // optical axis
        g.strokeStyle = T.grid;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(10, cy); g.lineTo(w - 10, cy); g.stroke();
        // rays through the pinhole
        g.strokeStyle = T.desired;
        g.setLineDash([4, 3]);
        g.beginPath();
        g.moveTo(zx, cy - halfD); g.lineTo(pin - fLen, cy + halfImg);
        g.moveTo(zx, cy + halfD); g.lineTo(pin - fLen, cy - halfImg);
        g.stroke();
        g.setLineDash([]);
        // image plane, pinhole, circle
        g.strokeStyle = T.text;
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(pin - fLen, cy - 30); g.lineTo(pin - fLen, cy + 30); g.stroke();
        g.fillStyle = T.text;
        g.beginPath(); g.arc(pin, cy, 3, 0, 2 * Math.PI); g.fill();
        g.strokeStyle = T.force;
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(pin - fLen, cy - halfImg); g.lineTo(pin - fLen, cy + halfImg); g.stroke();
        g.strokeStyle = "#1414f0";
        g.beginPath(); g.moveTo(zx, cy - halfD); g.lineTo(zx, cy + halfD); g.stroke();
        label(g, `d = ${st.d.toFixed(0)} px`, [pin - fLen - 4, cy - 40], T.force, "left");
        label(g, `f = ${c.f} px`, [pin - fLen / 2, cy + 44], T.text, "center");
        label(g, `D = ${c.D.toFixed(3)} m`, [zx, cy - halfD - 12], T.text, "center");
        arrow(g, [pin, cy + 22], [zx, cy + 22], T.actual, 1.5, 7);
        label(g, `z = fD/d = ${z.toFixed(3)} m`, [(pin + zx) / 2, cy + 36], T.actual, "center");
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    const table = ui.valueTable({
      head: ["", "Simulator", "echter Roboter"],
      rows: [
        ["Brennweite $f$", "320 px", "355 px"],
        ["Kreis $D$", "0.107 m", "0.15 m (ausgedruckt)"],
        ["Soll-Durchmesser $d_d$", "55 px", "65 px"],
        ["Abstand beim Soll $z = fD/d_d$", ui.fmt(V.depthFromDiameter(55, V.CAM), 3) + " m", ui.fmt(V.depthFromDiameter(65, V.REAL_CAM), 3) + " m"],
      ],
    });
    const dSlider = ui.slider({ label: "d", min: 20, max: 120, step: 1, value: st.d, unit: "px", digits: 0, color: ui.COLORS.force, onInput: (v) => { st.d = v; view.redraw(); } });
    const camSwitch = ui.segmented({
      options: [{ value: "sim", label: "Simulator" }, { value: "real", label: "echter Roboter" }],
      value: "real",
      onChange: (v) => {
        st.real = v === "real";
        st.d = cam().dDesired;
        dSlider.set(st.d);
        view.redraw();
      },
    });
    ctx.text.append(
      ui.p("In der Präsentation läuft euer Code am echten Puma mit einer Webcam und einem ausgedruckten blauen Kreis. Andere Kamera, anderer Kreis, also andere Zahlen."),
      camSwitch,
      dSlider,
      ui.p("Dazu kommen Licht, Schatten und Bildrauschen. Darum muss <code>findCircleFeature</code> robust sein: Prüfung des Kreises, Tiefpass, kein Befehl ohne Kreis. Laut Readme muss die Bildverarbeitung vorher mit einer echten Kamera getestet werden (Build mit <code style='white-space:nowrap'>-DCMAKE_BUILD_TYPE=RealCamera</code>)."),
      ui.quiz({
        question: "Was müsst ihr in <code>cv_control.cpp</code> für die echte Kamera ändern?",
        options: ["nichts, $f$, $D$ und $d_d$ kommen über <code>initVisualServoing</code>", "$f = 355$ in <code>estimateCircleDepth</code> eintragen", "den Soll-Durchmesser in <code>controlRobot</code> auf 65 setzen"],
        correct: 0,
        hints: ["", "Hart codierte Werte wären genau der Fehler: Die Funktion bekommt $f$ als Parameter.", "Das Soll kommt als <code>desired_s_opencvf</code> aus <code>cv_main.cpp</code>."],
        explain: "<code>cv_main.cpp</code> wählt die Werte je nach Kamera (<code>USE_SIMULATED_CAMERA</code>) und übergibt sie an <code>initVisualServoing</code>. Unser Code benutzt nur diese Variablen.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Was sich ändert" }, table),
      ctx.code.show({ file: "cv_control.cpp", from: "void initVisualServoing", title: "Die Werte kommen als Parameter" }),
      ui.callout("bericht", "Bericht A3, Task 3 (a): Beispiel mit den Werten des Simulators, $z = 320 \\cdot 0.107 / 55 = 0.62$ m (mit $D = 0.25 \\cdot 110/256 = 0.1074$ m ungerundet 0.625 m). Task 3 (b): wie man $f$ misst."),
      ui.presentation({ items: PRESENTATION })
    );
  },
};

export const STEPS_ENDE = [STEP_SIMULATOR, STEP_AUFNAHME, STEP_ECHT];
