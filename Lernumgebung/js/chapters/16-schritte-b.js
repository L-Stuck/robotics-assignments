// Chapter 16, steps 4-5: estimateCircleDepth in the code, the assumption "parallel to the image plane".
import { SHAPE, splitBoxes, caption, drawPinhole, drawCameraBox, eeForCircle, stageCanvas, label } from "./16-kamera-helfer.js";

const B3A = "Bericht A3, Teil B, Task 3 (a)";

// ---------------------------------------------------------------------------
export const codeTiefe = {
  id: "code",
  title: "estimateCircleDepth im Code",
  mount(ctx) {
    const { ui, vision: V, plot } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const st = { r: 27.5 };
    const depth = () => V.depthFromDiameter(2 * st.r);
    const view = stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.5);
      const z = depth();
      caption(g, ui, a, "Von oben");
      if (z > 0) {
        const far = z > 4;
        drawPinhole(g, ui, a, { axis: "X_c", zMax: far ? 1.6 : Math.max(1.6, z + 0.15), dims: !far, objects: far ? [] : [{ a: [z, -D / 2], b: [z, D / 2], label: "D", imageLabel: "2r" }] });
        if (far) label(g, ui, "z = " + ui.fmt(z, 1) + " m: sehr weit weg", a.x + a.w / 2, a.y + a.h - 14, ui.themeColors().text, { align: "center" });
        const c = V.featureToOpencv([0, 0, 2 * st.r]);
        drawCameraBox(g, V, ui, b, { eePos: eeForCircle(V, [0, 0, z]), detected: { u: c[0], v: c[1], d: 2 * st.r }, text: ["r=" + st.r.toFixed(1) + " d=" + (2 * st.r).toFixed(0)] });
      } else {
        drawPinhole(g, ui, a, { axis: "X_c", dims: false });
        drawCameraBox(g, V, ui, b, { blank: true });
        label(g, ui, "Radius 0: kein Kreis, z = 0", b.x + b.w / 2, b.y + b.h / 2, ui.themed(C.warn), { align: "center", bold: true });
      }
    });
    const ds = [], zs = [];
    for (let d = 8; d <= 160; d += 1) {
      ds.push(d);
      zs.push(V.depthFromDiameter(d));
    }
    const p = plot.create({
      height: 190, xLabel: "d = 2r [px]", yLabel: "z [m]", yRange: [0, 4.5], xRange: [0, 160],
      series: [{ id: "z", label: "z = f D / d", color: C.axisZ, x: ds, y: zs }],
      vMarkers: [{ x: 55, label: "Soll 55 px", color: C.desired }],
      legendValues: false,
    });
    const live = ui.tex("", { display: true });
    function update() {
      const z = depth();
      const n = ui.num;
      if (st.r > 0) live.set(`d = 2r = 2 \\cdot ${n(st.r, 1)} = ${n(2 * st.r, 1)}\\,\\text{px}, \\qquad z = \\frac{f\\,D}{d} = \\frac{${f} \\cdot ${n(D, 4)}}{${n(2 * st.r, 1)}} = ${n(z, 3)}\\,\\text{m}`);
      else live.set("r = 0 \\;\\Rightarrow\\; \\text{return } 0");
      p.setPoint("now", 2 * st.r, Math.min(z, 4.5), { color: C.warn, label: st.r > 0 ? ui.fmt(z, 2) + " m" : "0" });
      view.redraw();
    }
    const sr = ui.slider({ label: "r", min: 0, max: 80, step: 0.5, value: st.r, unit: "px", color: C.joint[1], digits: 1, onInput: (v) => { st.r = v; update(); } });

    ctx.text.append(
      ui.p("In eurer Abgabe rechnet <code>estimateCircleDepth</code> genau $z = fD/d$. Die Funktion bekommt den erkannten Kreis <code>crcl</code> mit dem <b>Radius</b> in Pixeln. Der Durchmesser ist also <code>2 * radius</code>."),
      ui.p("Zieh den Radius bis ganz nach links auf 0."),
      sr,
      ui.predict({
        question: "Was würde bei Radius 0 ohne die Abfrage <code>if (diameter_px &lt;= 0.0f)</code> passieren?",
        options: ["Division durch null, $z$ wird unendlich (inf)", "$z$ wird 0", "Der alte Wert von $z$ bleibt"],
        correct: 0,
        answer: "$f \\cdot D / 0$ ergibt in <code>float</code> unendlich. Damit wären $J_I$ und alle Geschwindigkeiten unbrauchbar. Deshalb gibt die Funktion 0 zurück (Bericht: „so that we never divide by zero“). Zusätzlich schickt <code>controlRobot</code> bei Radius 0 nur <code>float</code>.",
      }),
      ui.quiz({
        question: "Der erkannte Radius ist 27.5 px. Was gibt <code>estimateCircleDepth</code> zurück?",
        options: ["0.62 m", "1.25 m", "0.31 m"],
        correct: 0,
        hints: ["", "Du hast den Radius als Durchmesser genommen. $d = 2r = 55$ px.", "Das wäre bei $d = 110$ px."],
        explain: "$d = 55$ px, $z = 320 \\cdot 0.107 / 55 = 0.62$ m. Genau der Soll-Abstand.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "z aus dem Radius" }, live, p.el),
      ui.callout("bericht", B3A + ": „In the code $d$ is two times the radius of the detected circle. If the radius is 0 we return 0, so that we never divide by zero.“"),
      ctx.code.show({ file: "cv_control.cpp", from: "float estimateCircleDepth", mark: ["float diameter_px = 2.0f * crcl.radius;", "if (diameter_px <= 0.0f)", "return f * diameter / diameter_px;"], title: "estimateCircleDepth" }),
      ctx.code.show({ file: "cv_control.cpp", from: "void controlRobot", to: "float z = estimateCircleDepth", mark: ["if (crcl.radius == 0)", "float z = estimateCircleDepth(f, diameter_real, crcl);"], title: "Aufruf in controlRobot" })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
// circle turned by th about the vertical axis of the camera; outline in the image (feature frame)
function tiltedOutline(f, z0, r, th, n = 360) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const phi = (2 * Math.PI * i) / n;
    const a = r * Math.cos(phi), b = r * Math.sin(phi);
    const z = z0 + a * Math.sin(th);
    pts.push([(f * a * Math.cos(th)) / z, (f * b) / z]);
  }
  return pts;
}
const extent = (pts, k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));

export const schraeg = {
  id: "schraeg",
  title: "Annahme: parallel zur Bildebene",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const r = D / 2;
    const st = { th: 0.6, z: 0.62 };
    const view = stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.5);
      const s = Math.sin(st.th), c = Math.cos(st.th);
      caption(g, ui, a, "Von oben: Kreis um die senkrechte Achse gekippt");
      drawPinhole(g, ui, a, { axis: "X_c", zMax: 1.4, objects: [{ a: [st.z - r * s, -r * c], b: [st.z + r * s, r * c], label: "D", imageLabel: "d_u" }] });
      const pts = tiltedOutline(f, st.z, r, st.th);
      const d0 = V.diameterFromDepth(st.z);
      drawCameraBox(g, V, ui, b, { blank: true }, (g2, sc) => {
        g2.fillStyle = SHAPE;
        g2.beginPath();
        pts.forEach((p, i) => (i ? g2.lineTo(160 + p[0], 120 + p[1]) : g2.moveTo(160 + p[0], 120 + p[1])));
        g2.closePath();
        g2.fill();
        g2.strokeStyle = "#555555";
        g2.setLineDash([4 / sc, 3 / sc]);
        g2.lineWidth = 1.2 / sc;
        g2.beginPath();
        g2.arc(160, 120, d0 / 2, 0, 2 * Math.PI);
        g2.stroke();
        g2.setLineDash([]);
      }, "Kamerabild (gestrichelt: Kreis ohne Kippen)");
    });
    const table = ui.valueTable({ head: ["", "Wert"], rows: [["", 0]] });
    function update() {
      const pts = tiltedOutline(f, st.z, r, st.th);
      const du = extent(pts, 0), dv = extent(pts, 1);
      table.setRows([
        ["Breite im Bild $d_u$ [px]", ui.fmt(du, 1)],
        ["Höhe im Bild $d_v$ [px]", ui.fmt(dv, 1)],
        ["$z$ aus der Breite, $fD/d_u$ [m]", ui.fmt(V.depthFromDiameter(du), 3)],
        ["$z$ aus der Höhe, $fD/d_v$ [m]", ui.fmt(V.depthFromDiameter(dv), 3)],
        ["wahrer Abstand der Mitte [m]", ui.fmt(st.z, 3)],
      ]);
      view.redraw();
    }
    const sth = ui.slider({ label: "\\theta", min: 0, max: 1.2, step: 0.01, value: st.th, unit: "rad", color: C.joint[1], onInput: (v) => { st.th = v; update(); } });
    const sz = ui.slider({ label: "z", min: 0.4, max: 1.2, step: 0.005, value: st.z, unit: "m", color: C.axisZ, digits: 3, onInput: (v) => { st.z = v; update(); } });

    ctx.text.append(
      ui.p("Die Formel $z = fD/d$ setzt voraus, dass der Kreis parallel zur Bildebene steht. Was passiert, wenn er schräg steht? Kipp ihn mit $\\theta$ um die senkrechte Achse."),
      sth, sz,
      ui.predict({
        question: "Der Kreis wird um $\\theta = 0.6$ rad gekippt. Was passiert mit seinem Bild?",
        options: ["Er wird zur schmaleren Ellipse, $z$ aus der Breite wird zu groß", "Er bleibt ein Kreis gleicher Größe", "Er wird breiter, $z$ wird zu klein"],
        correct: 0,
        answer: "Die Breite schrumpft ungefähr mit $\\cos\\theta$, die Höhe bleibt fast gleich. Wer aus der Breite rechnet, schätzt den Kreis zu weit weg. Schon bei $\\theta = 0.6$ rad sind es etwa 20 %.",
      }),
      ui.quiz({
        question: "Warum stimmt die Annahme im Simulator?",
        options: [
          "Die Orientierung bleibt fest (<code>goto … 0.5 0.5 -0.5 0.5</code>) und die Kamera blickt gerade auf die Ebene",
          "HoughCircles rechnet Ellipsen in Kreise um",
          "Die Tiefe wird im Simulator gar nicht gebraucht",
        ],
        correct: 0,
        hints: ["", "HoughCircles sucht nur Kreise; dazu, was es bei einer Ellipse meldet, steht nichts im Bericht.", "$z$ steckt in jedem Eintrag von $J_I$ (nächstes Kapitel)."],
        explain: "Geregelt wird nur die Position, das Quaternion im Befehl ist immer dasselbe. Beim echten Roboter hältst du den Ausdruck selbst: Halte ihn möglichst gerade zur Kamera.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Gekippter Kreis: was die Formel daraus macht" }, table),
      ui.callout("bericht", B3A + ": „We assume that the circle is parallel to the image plane (the camera looks straight at it). Then all points of the circle have the same depth.“"),
      ui.callout("beobachtung", "Eigene Rechnung mit dem Lochkameramodell, nicht im Bericht. Welchen Durchmesser HoughCircles bei einer Ellipse meldet, ist nicht untersucht. Dass die Kamera im Simulator senkrecht auf die Ebene blickt, ist ebenfalls eine Beobachtung (Szenenmodell)."),
      ctx.code.show({ file: "cv_control.cpp", from: "//Command the robot to go to the new desired position", lines: 2, mark: ['sprintf(cmdbuf,"goto'], title: "controlRobot: feste Orientierung im Befehl" })
    );
    update();
  },
};
