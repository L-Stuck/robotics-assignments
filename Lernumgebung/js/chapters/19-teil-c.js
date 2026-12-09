// Chapter 19, steps 8-9: cross-check with the recording, real robot and presentation.
import { subText } from "./18-szene.js";
import { recordingView } from "./19-teil-b.js";

const CODE = "cv_control.cpp";

// ---------------------------------------------------------------------------
export const stepGegenprobe = {
  id: "gegenprobe",
  title: "Gegenprobe: dieselben Befehle",
  async mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const stage = ctx.stage.custom();
    const run = await V.loadServoRun();
    if (!ctx.active) return;
    const st = { t: 6 };
    const compute = (i) => {
      const s = run.at(i);
      if (!s.found) return null;
      return { s, r: V.controlStep({ circle: { u: s.u, v: s.v, d: s.d }, x: s.x, quat: s.quat }) };
    };
    const view = recordingView(ui, V, run, () => st.t, (s) => {
      const c = compute(s.i);
      return c ? [{ text: "goto " + c.r.target.map((v) => v.toFixed(4)).join(" ") + " …", color: "#00a000" }] : [];
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    // difference over the whole run [mm]
    const diff = run.t.map((_, i) => {
      const c = compute(i);
      return c ? V.norm(V.sub(c.r.target, c.s.target)) * 1000 : NaN;
    });
    const valid = diff.filter((d) => Number.isFinite(d));
    const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
    const worst = Math.max(...valid);

    const pDiff = ctx.plot.create({
      height: 170, xLabel: "t [s]", yLabel: "Abstand [mm]",
      series: [{ id: "diff", label: "berechnet − aufgezeichnet", color: C.force, x: run.t, y: diff }],
      cursor: true, onCursor: (t) => player.seek(t),
    });
    const table = ui.valueTable({ head: ["Ziel des Befehls", "$x$", "$y$", "$z$"], rows: [] });
    const info = ui.p("");
    const update = () => {
      const i = run.indexAt(st.t);
      const c = compute(i);
      if (!c) {
        table.setRows([["kein Kreis in diesem Bild", "–", "–", "–"]]);
        info.innerHTML = "In diesem Bild gibt es keinen Befehl.";
      } else {
        table.setRows([
          ["berechnet (<code>vision.controlStep</code>)", ...c.r.target.map((v) => ui.fmt(v, 4))],
          ["aufgezeichnet (C++)", ...c.s.target.map((v) => ui.fmt(v, 4))],
        ]);
        info.innerHTML = ui.rich(`Bild ${i}: Unterschied ${ui.fmt(diff[i], 2)} mm` + (c.r.limited ? ", Grenze aktiv" : ""));
      }
      pDiff.setCursor(st.t);
      view.redraw();
    };
    const player = ui.player({ t0: run.tStart, t1: run.tEnd, speeds: [0.5, 1, 2, 4], speed: 1, onTime: (t) => { st.t = t; update(); } });
    ctx.onLeave(() => player.pause());
    player.seek(st.t, { silent: true });

    ctx.text.append(
      ui.p("Stimmt das, was du in diesem Kapitel nachgerechnet hast, mit dem echten Code überein? Für jedes Bild der Aufnahme nehmen wir den aufgezeichneten Kreis, die Position und das Quaternion und rechnen <code>controlRobot</code> nach. Dann vergleichen wir mit dem Ziel, das der C++-Code wirklich geschickt hat."),
      player,
      table,
      info,
      ui.callout("beobachtung", `Über ${valid.length} Bilder: im Mittel ${ui.fmt(mean, 2)} mm, höchstens ${ui.fmt(worst, 2)} mm Unterschied. Die Reste kommen von der Rundung im Log (Kreis auf 0.1 px, Position auf 0.1 mm genau).`),
      ui.quiz({
        question: "Was zeigt diese Gegenprobe?",
        options: ["Die Formeln der Lernumgebung rechnen dasselbe wie <code>cv_control.cpp</code>", "Der Roboter erreicht jedes Ziel genau", "Der Kreis wird in jedem Bild gefunden"],
        correct: 0,
        hints: ["", "Verglichen wird der <b>Befehl</b>, nicht die Position, die der Roboter danach erreicht.", "In zwei Bildern fehlt er (Lücken im Plot)."],
        explain: "Aus denselben Eingaben kommen dieselben Befehle. Damit sind auch die Zwischenwerte in Schritt 1 dieses Kapitels die des echten Codes.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(pDiff.el, ctx.code.show({ file: CODE, from: "// Workspace limitation:", to: "putText(img,cmdbuf", mark: ['sprintf(cmdbuf,"goto'], maxHeight: 220 }));
    update();
  },
};

// ---------------------------------------------------------------------------
const PRES = [
  {
    q: { de: "Erklärt eine Runde eurer Regelschleife.", en: "Walk us through one cycle of your control loop." },
    a: {
      de: "Kamera an der Hand, bildbasiert. Pro Bild (10 Hz): Kreis finden, $s = (u, v, d)$ in den Feature-Frame, Fehler $e = s_d - s$, Tiefe $z = fD/d$, Bild-Jacobi $J_I$, $\\dot s = e/t_0$, Kamerageschwindigkeit $J_I^{-1}\\dot s$, zweimal drehen bis in den Basis-Frame, Schritt $= v\\,\\Delta t$, Ziel = Position + Schritt, auf die Kugel begrenzen, <code>goto</code> schicken.",
      en: "Eye-in-hand, image-based. For every image (10 Hz): find the circle, move $s = (u, v, d)$ to the feature frame, error $e = s_d - s$, depth $z = fD/d$, image Jacobian $J_I$, $\\dot s = e/t_0$, camera velocity $J_I^{-1}\\dot s$, rotate twice into the base frame, step $= v\\,\\Delta t$, target = position + step, limit it to the sphere, send <code>goto</code>.",
    },
  },
  {
    q: { de: "Was bedeutet $t_0 = 0.3$ s, und was passiert, wenn man es kleiner macht?", en: "What does $t_0 = 0.3$ s mean, and what happens if you make it smaller?" },
    a: {
      de: "$t_0$ macht aus dem Bildfehler eine Geschwindigkeit. Pro Runde ($\\Delta t = 0.1$ s) wird etwa $\\Delta t/t_0 = 1/3$ des Fehlers abgebaut. Kleineres $t_0$ ist schneller, aber ab $t_0 < \\Delta t$ springt der Kreis über die Mitte hinaus, bei $t_0 \\le \\Delta t/2$ schwingt es oder wird instabil (in unserem vereinfachten Modell).",
      en: "$t_0$ turns the image error into a velocity. Each cycle ($\\Delta t = 0.1$ s) removes about $\\Delta t/t_0 = 1/3$ of the error. A smaller $t_0$ is faster, but below $t_0 = \\Delta t$ the circle overshoots the centre, and at $t_0 \\le \\Delta t/2$ it oscillates or becomes unstable (in our simplified model).",
    },
  },
  {
    q: { de: "Warum begrenzt ihr auf eine Kugel, und wie?", en: "Why do you limit to a sphere, and how?" },
    a: {
      de: "Der gestreckte Arm ist eine Singularität, dort wird der Regler des Roboters unbrauchbar. Das Blatt gibt eine Kugel mit 0.85 m um die Basis vor. Liegt das Ziel $p$ weiter weg, schicken wir $p\\cdot 0.85/\\lVert p\\rVert$: gleiche Richtung, Abstand 0.85 m.",
      en: "The stretched arm is a singularity where the robot's controller becomes useless. The sheet prescribes a sphere of 0.85 m around the base. If the target $p$ is further away, we send $p\\cdot 0.85/\\lVert p\\rVert$: same direction, distance 0.85 m.",
    },
  },
  {
    q: { de: "Was passiert an der Grenze?", en: "What happens at the limit?" },
    a: {
      de: "Der Roboter fährt bis 0.85 m und bleibt an dem Kugelpunkt stehen, der der Wunschposition am nächsten liegt. Der Bildfehler geht dann nicht auf null (in der Aufnahme bis etwa 20 px). Er kann auf der Kugel weiterfahren und wieder hinein, sobald die Ebene zurückkommt.",
      en: "The robot moves out to 0.85 m and stops at the point of the sphere closest to the wanted position. The image error then does not go to zero (up to about 20 px in our recording). It can still move along the sphere and back inside as soon as the plane comes back.",
    },
  },
  {
    q: { de: "Was passiert, wenn kein Kreis erkannt wird?", en: "What happens if no circle is detected?" },
    a: {
      de: "<code>findCircleFeature</code> gibt <code>false</code> zurück, <code>controlRobot</code> wird nicht aufgerufen, es gibt keinen neuen Befehl. Der Roboter bleibt beim letzten Ziel stehen.",
      en: "<code>findCircleFeature</code> returns <code>false</code>, <code>controlRobot</code> is not called, and no new command is sent. The robot stays at its last target.",
    },
  },
  {
    q: { de: "Wie habt ihr das Ganze getestet, und was ändert sich am echten Roboter?", en: "How did you test it, and what changes on the real robot?" },
    a: {
      de: "Im Simulator mit der Ebene: nach etwa 2 s mittig, am Ende innerhalb 3 px; Kreis in 564 von 566 Bildern gefunden; Abstand nie über 0.85 m; auch bei $d = 26$ px erkannt. Am echten Roboter ändern sich nur die Parameter ($f = 355$ px, $D = 0.15$ m, $d_d = 65$ px). Sie kommen über <code>initVisualServoing</code>, im Code ist nichts davon fest.",
      en: "In the simulator with the textured plane: centred after about 2 s, within 3 px at the end; circle found in 564 of 566 images; distance never above 0.85 m; still detected at $d = 26$ px. On the real robot only the parameters change ($f = 355$ px, $D = 0.15$ m, $d_d = 65$ px). They come through <code>initVisualServoing</code>; none of them is hard-coded.",
    },
  },
];

// side view: pinhole, image plane and the circle at the desired distance, for one camera
function drawPinhole(ui, g, x0, y0, wAvail, cam, label, active) {
  const T = ui.themeColors();
  const zd = (cam.f * cam.D) / cam.dDesired;
  const s = (wAvail - 120) / 0.85; // px per metre, room for the label on the right
  const alpha = active ? 1 : 0.4;
  g.save();
  g.globalAlpha = alpha;
  const half = (cam.D / 2) * s;
  const xc = x0 + zd * s;
  g.strokeStyle = T.muted;
  g.setLineDash([3, 3]);
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(xc, y0 - half); g.moveTo(x0, y0); g.lineTo(xc, y0 + half); g.stroke();
  g.setLineDash([]);
  g.fillStyle = ui.themed("#1414f0");
  g.fillRect(xc - 2, y0 - half, 4, 2 * half);
  g.fillStyle = T.text;
  g.beginPath(); g.arc(x0, y0, 4, 0, 2 * Math.PI); g.fill();
  subText(g, label, x0, y0 - half - 18, { color: T.text, size: 13, bold: true });
  subText(g, "z_d = " + ui.fmt(zd, 3) + " m", (x0 + xc) / 2, y0 + half + 14, { color: T.text, halo: T.halo, size: 12, align: "center" });
  subText(g, "D = " + ui.fmt(cam.D, 3) + " m", xc + 8, y0, { color: T.text, halo: T.halo, size: 12 });
  g.restore();
}

export const stepPraesentation19 = {
  id: "praesentation",
  title: "Echter Roboter und Präsentation",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    let which = "sim";
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        drawPinhole(ui, g, 20, h * 0.3, w, V.CAM, "Simulator", which === "sim");
        drawPinhole(ui, g, 20, h * 0.74, w, V.REAL_CAM, "Echter Roboter", which === "real");
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const table = ui.valueTable({
      head: ["", "Simulator", "echter Roboter"],
      rows: [
        ["Brennweite $f$ [px]", String(V.CAM.f), String(V.REAL_CAM.f)],
        ["Kreis $D$ [m]", ui.fmt(V.CAM.D, 3), ui.fmt(V.REAL_CAM.D, 3)],
        ["Soll-Durchmesser $d_d$ [px]", String(V.CAM.dDesired), String(V.REAL_CAM.dDesired)],
        ["Soll-Abstand $z_d = fD/d_d$ [m]", ui.fmt(V.depthFromDiameter(V.CAM.dDesired, V.CAM), 3), ui.fmt(V.depthFromDiameter(V.REAL_CAM.dDesired, V.REAL_CAM), 3)],
      ],
    });
    const sel = ui.segmented({ options: [{ value: "sim", label: "Simulator" }, { value: "real", label: "echter Roboter" }], value: which, onChange: (v) => { which = v; view.redraw(); } });

    ctx.text.append(
      ui.p("In der Präsentation läuft derselbe Code am echten Puma mit einem ausgedruckten blauen Kreis. Nur die Kamera ist eine andere. Vergleiche die Soll-Abstände."),
      sel,
      table,
      ui.callout("merke", "Im Code ist keine dieser Zahlen fest. <code>cv_main.cpp</code> übergibt sie an <code>initVisualServoing</code>; für die echte Kamera wird mit <code>-DCMAKE_BUILD_TYPE=RealCamera</code> gebaut (Readme der Vorlage)."),
      ui.presentation({ items: PRES })
    );
    ctx.board.append(
      ui.callout("bericht", "Bericht A3, Teil B (alle Tasks) und Test in the simulator. Die Werte der echten Kamera stehen in <code>cv_main.cpp</code> der Vorlage."),
      ctx.code.show({ file: CODE, from: "void initVisualServoing", mark: ["void initVisualServoing"] })
    );
    ctx.done();
  },
};
