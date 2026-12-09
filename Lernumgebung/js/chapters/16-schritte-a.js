// Chapter 16, steps 1-4: pinhole camera, projection, depth from the diameter, estimateCircleDepth.
import { IMAGE_COL, splitBoxes, caption, drawPinhole, drawCameraBox, eeForCircle, stageCanvas, label, arrow, animate } from "./16-kamera-helfer.js";

const B3A = "Bericht A3, Teil B, Task 3 (a)";

// ---------------------------------------------------------------------------
export const lochkamera = {
  id: "lochkamera",
  title: "Die Lochkamera",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const D = V.CAM.D;
    const st = { z: 0.7, y: 0.04 };
    const view = stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.55);
      caption(g, ui, a, "Seitenansicht (Kamera-Frame)");
      const d = V.diameterFromDepth(st.z);
      drawPinhole(g, ui, a, { objects: [{ a: [st.z, st.y - D / 2], b: [st.z, st.y + D / 2], label: "D", imageLabel: "d = " + ui.fmt(d, 1) + " px" }] });
      drawCameraBox(g, V, ui, b, { eePos: eeForCircle(V, [0, st.y, st.z]) });
    });
    const table = ui.valueTable({
      head: ["", "Wert"],
      rows: [["Abstand $z$ [m]", 0], ["Durchmesser im Bild $d$ [px]", 0], ["$d \\cdot z$ [px·m]", 0]],
    });
    function update() {
      const d = V.diameterFromDepth(st.z);
      table.setCell(0, 1, ui.fmt(st.z, 3)).setCell(1, 1, ui.fmt(d, 1)).setCell(2, 1, ui.fmt(d * st.z, 1));
      view.redraw();
    }
    const sz = ui.slider({ label: "z", min: 0.3, max: 1.5, step: 0.005, value: st.z, unit: "m", color: C.axisZ, digits: 3, onInput: (v) => { st.z = v; update(); } });
    const sy = ui.slider({ label: "q_y", min: -0.12, max: 0.12, step: 0.005, value: st.y, unit: "m", color: C.axisY, digits: 3, onInput: (v) => { st.y = v; update(); } });
    const moveZ = (from, to) => animate(ctx, 1400, (k) => { st.z = from + (to - from) * k; sz.set(st.z); update(); });

    ctx.text.append(
      ui.p("Eine Kamera bildet die Welt durch einen einzigen Punkt ab, die Lochblende (pinhole). Jeder Lichtstrahl vom Kreis läuft geradlinig durch dieses Loch und trifft die Bildebene (image plane). Die Bühne zeigt das von der Seite und dazu das Kamerabild des Simulators."),
      ui.p("Verschieb den blauen Kreis. Schau auf die Strahlen und auf die Größe $d$ im Bild."),
      sz, sy,
      ui.predict({
        question: "Du schiebst den Kreis von $z = 0.5$ m auf $z = 1.0$ m, also doppelt so weit weg. Wie groß ist er dann im Bild?",
        options: ["Halb so groß", "Gleich groß", "Ein Viertel so groß"],
        correct: 0,
        answer: "Halb so groß. Die Strahlen zu den Rändern werden doppelt so flach. In der Tabelle bleibt deshalb $d \\cdot z$ immer gleich: $d$ ist umgekehrt proportional zu $z$.",
        onReveal: () => moveZ(0.5, 1.0),
      }),
      ui.quiz({
        question: "Wovon hängt ab, wo ein Punkt im Bild landet?",
        options: ["Vom Verhältnis Höhe zu Abstand, $q_y / q_z$", "Nur von der Höhe $q_y$", "Nur vom Abstand $q_z$"],
        correct: 0,
        hints: ["", "Schieb den Kreis weiter weg, ohne die Höhe zu ändern: Er wandert zur Bildmitte.", "Ändere nur $q_y$: Der Kreis wandert im Bild."],
        explain: "Alle Punkte auf einem Strahl durch die Lochblende landen auf demselben Pixel. Auf einem solchen Strahl ist $q_y / q_z$ konstant.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Live" }, table),
      ui.callout("beobachtung", "Zeichnung der Lernumgebung: Die Bildebene liegt im Abstand $f$ <b>vor</b> der Lochblende. So steht das Bild nicht auf dem Kopf, und die Formel des Tutorials hat kein Minuszeichen. Die Höhen sind gestreckt gezeichnet, damit man etwas sieht; Geraden und Verhältnisse bleiben richtig.", { title: "Zur Zeichnung" }),
      ui.callout("bericht", B3A + ": „We use the perspective projection from the tutorial.“ Daraus folgt im nächsten Schritt die Formel."),
      ctx.code.show({ file: "cv_control.cpp", from: "The pinhole camera gives", lines: 2, title: "Kommentar in getImageJacobianCFToFF" })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const projektion = {
  id: "projektion",
  title: "Projektion eines Punktes",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const f = V.CAM.f;
    const q = [0.1, 0.05, 0.6];
    const view = stageCanvas(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const [a, b] = splitBoxes(w, h, 0.55);
      const [su, sv] = V.project(q);
      caption(g, ui, a, "Seitenansicht: q_y und q_z");
      drawPinhole(g, ui, a, { points: [{ p: [q[2], q[1]], label: "q", imageLabel: "s_v = " + ui.fmt(sv, 1) + " px" }], yMax: 0.2 });
      const m = drawCameraBox(g, V, ui, b, { blank: true }, (g2, s) => {
        arrow(g2, 160, 120, 205, 120, ui.themed(C.axisX), 1.5 / s, 7 / s);
        arrow(g2, 160, 120, 160, 165, ui.themed(C.axisY), 1.5 / s, 7 / s);
        g2.fillStyle = ui.themed(IMAGE_COL);
        g2.beginPath();
        g2.arc(160 + su, 120 + sv, 4, 0, 2 * Math.PI);
        g2.fill();
      }, "Kamerabild (Ursprung in der Mitte)");
      const [lx, ly] = m.toCanvas(207, 120);
      label(g, ui, "s_u", lx + 2, ly, T.axisX, { size: 11 });
      const [mx, my] = m.toCanvas(160, 167);
      label(g, ui, "s_v", mx + 4, my + 6, T.axisY, { size: 11 });
      const [px, py] = m.toCanvas(160 + su, 120 + sv);
      if (Math.abs(su) < 160 && Math.abs(sv) < 120) label(g, ui, `(${ui.fmt(su, 1)}, ${ui.fmt(sv, 1)})`, px + 7, py - 9, ui.themed(IMAGE_COL), { size: 11, bold: true });
    });
    const live = ui.tex("", { display: true });
    function update() {
      const [su, sv] = V.project(q);
      const n = ui.num;
      live.set(`s_u = f\\,\\frac{q_x}{q_z} = ${f} \\cdot \\frac{${n(q[0], 3)}}{${n(q[2], 3)}} = ${n(su, 1)}\\,\\text{px}, \\qquad s_v = f\\,\\frac{q_y}{q_z} = ${f} \\cdot \\frac{${n(q[1], 3)}}{${n(q[2], 3)}} = ${n(sv, 1)}\\,\\text{px}`);
      view.redraw();
    }
    const sl = [
      ui.slider({ label: "q_x", min: -0.25, max: 0.25, step: 0.005, value: q[0], unit: "m", color: C.axisX, digits: 3, onInput: (v) => { q[0] = v; update(); } }),
      ui.slider({ label: "q_y", min: -0.15, max: 0.15, step: 0.005, value: q[1], unit: "m", color: C.axisY, digits: 3, onInput: (v) => { q[1] = v; update(); } }),
      ui.slider({ label: "q_z", min: 0.3, max: 1.5, step: 0.005, value: q[2], unit: "m", color: C.axisZ, digits: 3, onInput: (v) => { q[2] = v; update(); } }),
    ];
    const setQ = (v) => { v.forEach((x, i) => { q[i] = x; sl[i].set(x); }); update(); };

    ctx.text.append(
      ui.p("Das Tutorial rechnet einen Punkt $q = (q_x, q_y, q_z)$ im Kamera-Frame (camera frame) so ins Bild:"),
      ui.tex("s_u = f\\,\\frac{q_x}{q_z}, \\qquad s_v = f\\,\\frac{q_y}{q_z}", { display: true }),
      ui.p("$f$ ist die Brennweite (focal length) in Pixeln, $q_z$ der Abstand entlang der Blickrichtung. $s_u$ zählt nach rechts, $s_v$ nach unten, beide ab der Bildmitte. Die Seitenansicht zeigt $q_y$ und $q_z$; $q_x$ wirkt genauso, nur zur Seite."),
      ...sl,
      ui.buttons(ui.button("q = (0.1, 0, 0.5)", () => setQ([0.1, 0, 0.5]), { variant: "small" }), ui.button("q = (0.2, 0, 1.0)", () => setQ([0.2, 0, 1.0]), { variant: "small" })),
      ui.quiz({
        question: "Punkt A liegt bei $q = (0.1, 0, 0.5)$, Punkt B bei $q = (0.2, 0, 1.0)$. Wo landen sie im Bild?",
        options: ["Auf demselben Pixel", "B doppelt so weit von der Mitte wie A", "B halb so weit von der Mitte wie A"],
        correct: 0,
        hints: ["", "Probier beide Knöpfe aus.", "Probier beide Knöpfe aus."],
        explain: "$s_u = 320 \\cdot 0.1 / 0.5 = 320 \\cdot 0.2 / 1.0 = 64$ px. B liegt auf demselben Strahl wie A. Aus einem einzelnen Punkt im Bild kann man den Abstand deshalb nicht ablesen.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Projektion live ($f = 320$ px, simulierte Kamera)" }, live),
      ui.callout("bericht", B3A + ": $s_u = f\\,q_x / q_z$, $s_v = f\\,q_y / q_z$. Die Werte der simulierten Kamera stehen in <code>cv_main.cpp</code>: $f = 320$ px, Bild $320 \\times 240$ px."),
      ui.callout("merke", "Der Ursprung von $s_u$, $s_v$ ist die Bildmitte, so wie im Feature-Frame (feature frame) aus B2 (b). OpenCV zählt dagegen ab der oberen linken Ecke."),
      ctx.code.show({ file: "cv_control.cpp", from: "The pinhole camera gives", lines: 2, title: "Dieselbe Projektion für den Kreis (Kommentar im Code)" })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const durchmesser = {
  id: "durchmesser",
  title: "Vom Durchmesser zur Tiefe",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const wall = V.observeCircle(V.WALL_POSE);
    const st = { z: 0.9 };
    const view = stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.55);
      const d = V.diameterFromDepth(st.z);
      caption(g, ui, a, "Von oben: linker und rechter Randpunkt");
      drawPinhole(g, ui, a, { axis: "X_c", triangles: true, objects: [{ a: [st.z, -D / 2], b: [st.z, D / 2], label: "D", imageLabel: "d" }] });
      const circle = V.featureToOpencv([0, 0, d]);
      drawCameraBox(g, V, ui, b, {
        eePos: eeForCircle(V, [0, 0, st.z]),
        detected: { u: circle[0], v: circle[1], d },
        text: ["d=" + d.toFixed(1)],
      });
    });
    const live = ui.tex("", { display: true });
    const back = ui.tex("", { display: true });
    function update() {
      const d = V.diameterFromDepth(st.z);
      const n = ui.num;
      live.set(`d = s_{u,2} - s_{u,1} = \\frac{f\\,q_{x,2}}{z} - \\frac{f\\,q_{x,1}}{z} = \\frac{f\\,D}{z} = \\frac{${f} \\cdot ${n(D, 4)}}{${n(st.z, 3)}} = ${n(d, 1)}\\,\\text{px}`);
      back.set(`z = \\frac{f\\,D}{d} = \\frac{${f} \\cdot ${n(D, 4)}}{${n(d, 1)}} = ${n(st.z, 3)}\\,\\text{m}`);
      view.redraw();
    }
    const sz = ui.slider({ label: "z", min: 0.3, max: 1.5, step: 0.005, value: st.z, unit: "m", color: C.axisZ, digits: 3, onInput: (v) => { st.z = v; update(); } });
    const go = (z) => {
      const from = st.z;
      animate(ctx, 900, (k) => { st.z = from + (z - from) * k; sz.set(st.z); update(); });
    };

    ctx.text.append(
      ui.p("Der Kreis steht parallel zur Bildebene, die Kamera blickt also gerade darauf. Dann haben alle seine Punkte dieselbe Tiefe $q_z = z$."),
      ui.p("Nimm den linken und den rechten Randpunkt. In Wirklichkeit liegen sie $D$ auseinander ($q_{x,2} - q_{x,1} = D$), im Bild $d$. Die zwei getönten Dreiecke sind ähnlich (similar triangles): $d / f = D / z$. Also kann man aus dem gemessenen $d$ den Abstand $z$ ausrechnen."),
      sz,
      ui.buttons(
        ui.button("Soll: d = 55 px", () => go(V.depthFromDiameter(55)), { variant: "small" }),
        ui.button("Wandpose (Start)", () => go(wall.z), { variant: "small" })
      ),
      ui.quiz({
        question: "Im Bild ist $d = 110$ px, doppelt so groß wie das Soll von 55 px. Wie weit ist der Kreis weg?",
        options: ["0.31 m", "1.25 m", "0.62 m"],
        correct: 0,
        hints: ["", "Doppelt so groß im Bild heißt: näher, nicht weiter weg.", "Das ist der Abstand bei 55 px."],
        explain: "$z = 320 \\cdot 0.107 / 110 = 0.31$ m, halb so weit wie beim Soll. Doppeltes $d$ heißt halbes $z$.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Durchmesser und Tiefe live" }, live, back),
      ui.callout("bericht", B3A + ": $d = fD/z$, also $z = fD/d$. Beispiel mit den Werten des Simulators ($f = 320$ px, $D = 0.107$ m): Beim Soll-Durchmesser $d = 55$ px ist der Kreis $z = 320 \\cdot 0.107 / 55 = 0.62$ m weit weg."),
      ui.callout("beobachtung", `Genau ist $D = 0.25 \\cdot 110 / 256 = ${ui.num(D, 4)}$ m (<code>cv_main.cpp</code>), damit sind es ${ui.num(V.depthFromDiameter(55), 3)} m. In der Wandpose (Start der Bildschleife) sieht die Kamera der Lernumgebung den Kreis mit $d \\approx ${ui.num(wall.d, 0)}$ px, also $z \\approx ${ui.num(wall.z, 2)}$ m (Szenenmodell, Beobachtung).`)
    );
    update();
  },
};
