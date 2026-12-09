// Chapter 15, steps 8 and 9: OpenCV frame -> feature frame (task B2 (b)), and how we tested.
import { scene, IDEAL, offsetPose } from "./15-szene.js";
import { plausibility, CHECK } from "./15-hough.js";
import { W, H } from "./15-bild.js";
import { imageStage, layoutImages, drawGray, drawCamera, caption, frame, inImage, circle, dot, drawRays, eventToImage } from "./15-zeichnen.js";
import { drawArrow } from "./14-zeichnen.js";
import { PRESENTATION } from "./15-praesentation.js";

const stepFrames = {
  id: "frames",
  title: "Vom OpenCV-Frame zum Feature-Frame",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const s = { u: 215, v: 80, d: 55 };
    let rect = null;
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      [rect] = layoutImages(w, h, 1);
      drawCamera(g, rect, { eePos: IDEAL, cross: false });
      frame(g, rect, T.frame);
      caption(g, rect, "Kreis mit der Maus verschieben", T.text);
      inImage(g, rect, (gg) => {
        const ax = (x0, y0, color, name) => {
          drawArrow(gg, x0, y0, x0 + 40, y0, color, { width: 1.8, head: 6 });
          drawArrow(gg, x0, y0, x0, y0 + 40, color, { width: 1.8, head: 6 });
          gg.font = "bold 10px sans-serif";
          gg.lineWidth = 3;
          gg.strokeStyle = "rgba(255,255,255,0.85)";
          gg.fillStyle = color;
          for (const [t, x, y] of [["u", x0 + 42, y0 + 4], ["v", x0 + 3, y0 + 50], [name, x0 + 8, y0 + 18]]) {
            gg.strokeText(t, x, y);
            gg.fillText(t, x, y);
          }
        };
        ax(2, 2, "#d9363e", "OpenCV");
        ax(W / 2, H / 2, "#7a2bd6", "Feature");
        gg.setLineDash([3, 3]);
        gg.lineWidth = 1;
        gg.strokeStyle = "#d9363e";
        gg.beginPath(); gg.moveTo(2, 2); gg.lineTo(s.u, s.v); gg.stroke();
        gg.strokeStyle = "#7a2bd6";
        gg.beginPath(); gg.moveTo(W / 2, H / 2); gg.lineTo(s.u, s.v); gg.stroke();
        gg.setLineDash([]);
        circle(gg, s.u, s.v, s.d / 2, "#00e000", { width: 2 });
        dot(gg, s.u, s.v, 2.5, "#ff0000");
      });
    });
    const table = ui.valueTable({ head: ["", "$u$", "$v$", "$d$"], rows: [], digits: 1 });
    const live = ui.tex("", { display: true });
    const update = () => {
      const ff = V.opencvToFeature([s.u, s.v, s.d]);
      table.setRows([["OpenCV-Frame", s.u, s.v, s.d], ["Feature-Frame", ...ff]]);
      live.set(`\\begin{aligned} u_{ff} &= u_{cv} - \\tfrac{w}{2} = ${ui.num(s.u, 0)} - 160 = ${ui.num(ff[0], 0)} \\\\ v_{ff} &= v_{cv} - \\tfrac{h}{2} = ${ui.num(s.v, 0)} - 120 = ${ui.num(ff[1], 0)} \\\\ d_{ff} &= d_{cv} = ${ui.num(s.d, 0)} \\end{aligned}`);
      view.redraw();
    };
    let dragging = false;
    const move = (ev) => {
      const p = rect && eventToImage(view, rect, ev);
      if (p) { s.u = Math.round(p[0]); s.v = Math.round(p[1]); update(); }
    };
    view.canvas.style.touchAction = "none";
    view.canvas.style.cursor = "grab";
    view.canvas.addEventListener("pointerdown", (ev) => { dragging = true; view.canvas.setPointerCapture(ev.pointerId); move(ev); });
    view.canvas.addEventListener("pointermove", (ev) => dragging && move(ev));
    view.canvas.addEventListener("pointerup", () => (dragging = false));
    const place = (u, v) => () => { s.u = u; s.v = v; update(); };
    ctx.text.append(
      ui.p("OpenCV zählt Pixel ab der Ecke <b>oben links</b>, $u$ nach rechts, $v$ nach unten. Unser Regler rechnet im Feature-Frame, dessen Ursprung in der <b>Bildmitte</b> liegt, mit denselben Achsrichtungen. Dort gelten die Formeln der Lochkamera. Zieh den Kreis und vergleich beide Koordinaten."),
      ui.buttons(ui.button("Bildmitte (Soll)", place(160, 120), { variant: "small" }), ui.button("oben links", place(0, 0), { variant: "small" }), ui.button("unten rechts", place(W, H), { variant: "small" })),
      ui.slider({ label: "d", min: 10, max: 120, step: 1, value: s.d, unit: "px", digits: 0, color: C.joint[2], onInput: (v) => { s.d = v; update(); } }),
      ui.quiz({
        question: "Der Soll-Kreis ist $(160, 120, 55)$ im OpenCV-Frame. Was ist er im Feature-Frame?",
        options: ["$(0,\\ 0,\\ 55)$", "$(0,\\ 0,\\ 0)$", "$(-160,\\ -120,\\ 55)$"],
        correct: 0,
        hints: ["", "Der Durchmesser ist eine Länge und ändert sich nicht.", "Abgezogen wird die halbe Bildgröße, nicht addiert. Und die Mitte wird zum Ursprung."],
        explain: "Nur der Ursprung wandert um die halbe Bildgröße. Der Soll-Kreis liegt genau im neuen Ursprung, $d$ bleibt 55 px.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Beide Frames live" }, table, live),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (b): „The axes point in the same directions, so we only shift the origin by half of the image size ($w = 320$, $h = 240$). The diameter is a length and does not change.“"),
      ctx.code.show({ file: "cv_control.cpp", from: "void transformFromOpenCVFToFF", mark: ["vector_ff[0] =", "vector_ff[1] =", "vector_ff[2] ="], title: "transformFromOpenCVFToFF" })
    );
    update();
  },
};

const stepTests = {
  id: "tests",
  title: "Wie wir getestet haben",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const state = { back: 0.6, outer: 0.65 };
    let data = null;
    let view = null;
    const table = ui.valueTable({ head: ["", "Wert"], rows: [] });
    const compute = () => {
      const sc = scene(offsetPose(0, state.back, 0));
      const check = Object.assign({}, CHECK, { minOuter: state.outer });
      data = { sc, result: plausibility(sc.back, sc.circle, check) };
      const r = data.result;
      table.setRows([
        ["Durchmesser des Kreises im Bild", `${ui.fmt(2 * sc.circle.r, 1)} px`],
        ["Außenpunkte ohne Farbe", `${Math.round(100 * r.outerFrac)} %`],
        ["Schwelle", `${Math.round(100 * state.outer)} %`],
        ["Ergebnis", r.valid ? `<span style="color:var(--ok);font-weight:600">✓ gültig</span>` : `<span style="color:var(--no);font-weight:600">✗ verworfen</span>`],
      ]);
      if (view) view.redraw();
    };
    view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const [rect] = layoutImages(w, h, 1);
      // zoom 2x around the circle, clipped to the image box
      const c = data.sc.circle;
      const z = { s: rect.s * 2, w: rect.w * 2, h: rect.h * 2 };
      z.x = rect.x + rect.w / 2 - c.u * z.s;
      z.y = rect.y + rect.h / 2 - c.v * z.s;
      g.save();
      g.beginPath();
      g.rect(rect.x, rect.y, rect.w, rect.h);
      g.clip();
      g.fillStyle = "#000000";
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      drawGray(g, z, data.sc.back);
      inImage(g, z, (gg) => {
        drawRays(gg, data.result);
        circle(gg, c.u, c.v, c.r, data.result.valid ? "#00e000" : "#ff9a00", { width: 1.2 });
      });
      g.restore();
      frame(g, rect, T.frame);
      caption(g, rect, "backproject, 2× vergrößert: Kreis, Dreieck und Balken rücken zusammen", T.text);
    });
    ctx.text.append(
      ui.p("Wir haben Testbilder aus der Textur des Simulators gemacht und durch dieselbe Vorverarbeitung wie in <code>cv_main.cpp</code> geschickt. Dabei fiel auf: Ist der Kreis weit weg, verschmilzt er nach Closing und Gauß-Filter fast mit Dreieck und Balken. Dann haben einige Außenpunkte Farbe. Fahr die Kamera zurück (Regler <i>zurück</i>) und vergleich die Schwellen 65 % und 85 %."),
      ui.slider({ label: "zurück", min: 0, max: 1, step: 0.02, value: state.back, unit: "m", digits: 2, labelTex: false, color: C.joint[0], onInput: (v) => { state.back = v; compute(); } }),
      ui.segmented({ options: [{ value: "0.65", label: "Außenschwelle 65 % (unser Wert)" }, { value: "0.85", label: "85 %" }], value: "0.65", onChange: (v) => { state.outer = Number(v); compute(); } }),
      ui.quiz({
        question: "Warum steht die Außenschwelle bei 65 % und nicht strenger?",
        options: ["Kleine Kreise berühren nach der Glättung Nachbarformen; strenger würde sie verwerfen", "65 % ist eine Vorgabe des Aufgabenblatts", "Damit mehr falsche Kreise durchkommen"],
        correct: 0,
        hints: ["", "Die Begründung steht im Kommentar über <code>MIN_OUTER_FRACTION</code> (Tafel).", "Falsche Kreise fallen trotzdem heraus: 120 Bilder ohne Kreis, nichts erkannt."],
        explain: "Mit 85 % wurden kleine (weit entfernte) Kreise verworfen. 65 % lässt sie durch und hält trotzdem Teile größerer Formen fern.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Prüfung des Kreises bei diesem Abstand" }, table),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a), „How we tested it“ (eigene Tests): 336 Bilder mit Kreis (Radius 14 bis 71 px, auch teils außerhalb des Bildes): in jedem gefunden, nur in einem Bild Fehler über 5 px (dort lag der Kreis größtenteils außerhalb). Bilder mit Flecken, Löchern und einem Balken vor dem Kreis: gefunden, Mittelpunkt auf unter 1 px genau. 120 Bilder ohne Kreis (nur Dreieck und Balken): nichts erkannt."),
      ui.callout("bericht", "Mit halber Auflösung des Stimmenbilds (<code>dp</code> = 2) wurden kleine Kreise manchmal an falscher Stelle gefunden; deshalb <code>dp</code> = 1."),
      ctx.code.show({ file: "cv_control.cpp", from: "// At least this fraction of the outer points must not have the colour", lines: 4, mark: ["const float MIN_OUTER_FRACTION"], title: "Warum nicht strenger" }),
      ui.callout("beobachtung", "Bild und Prozentwerte rechnet die vereinfachte Vorverarbeitung dieser Lernumgebung; die genaue Grenze kann im Simulator etwas anders liegen."),
      ui.presentation({ items: PRESENTATION })
    );
    compute();
  },
};

export const STEPS_E = [stepFrames, stepTests];
