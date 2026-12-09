// Chapter 15, steps 4 and 5: the plausibility check (isPlausibleCircle), occlusion and image border.
import { scene, IDEAL, shapeCentre, offsetPose } from "./15-szene.js";
import { plausibility, CHECK } from "./15-hough.js";
import { occlude, preprocess, W } from "./15-bild.js";
import { imageStage, layoutImages, drawGray, drawCamera, caption, frame, inImage, circle, dot, drawRays, eventToImage } from "./15-zeichnen.js";
import { STEPS_D } from "./15-schritte-d.js";

const pct = (x) => Math.round(100 * x) + " %";

// table with the three checks and the result
export function checkTable(ui) {
  const table = ui.valueTable({ head: ["Prüfung", "Ergebnis", "nötig", ""], rows: [] });
  const verdict = ui.h("div", { style: { fontWeight: "600", fontSize: "16px", marginTop: "8px" } });
  const mark = (ok) => `<span style="color:var(${ok ? "--ok" : "--no"});font-weight:700">${ok ? "✓" : "✗"}</span>`;
  const el = ui.h("div", {}, ui.h("div", { style: { overflowX: "auto", maxWidth: "100%" } }, table), verdict);
  el.set = (p) => {
    table.setRows([
      ["sichtbare Richtungen", `${p.visible} von ${CHECK.directions} (${pct(p.visibleFrac)})`, "≥ 30 %", mark(p.visibleOk)],
      ["Innenpunkte mit Farbe", `${p.inner} von ${p.visible} (${pct(p.innerFrac)})`, "≥ 60 %", mark(p.innerOk)],
      ["Außenpunkte ohne Farbe", `${p.outer} von ${p.visible} (${pct(p.outerFrac)})`, "≥ 65 %", mark(p.outerOk)],
    ]);
    const reason = !p.visibleOk ? "zu wenig vom Kreis im Bild" : !p.innerOk ? "innen fehlt die Farbe" : !p.outerOk ? "außen ist zu viel Farbe (Teil einer größeren Form)" : "";
    verdict.innerHTML = p.valid
      ? `<span style="color:var(--ok)">✓ gültig: findCircleFeature darf ihn benutzen</span>`
      : `<span style="color:var(--no)">✗ verworfen: ${reason}</span>`;
  };
  return el;
}

// dragging the centre of the candidate circle with the pointer
function dragCentre(view, getRect, onMove) {
  let dragging = false;
  const move = (ev) => {
    const p = eventToImage(view, getRect(), ev);
    if (p) onMove(p);
  };
  view.canvas.style.touchAction = "none";
  view.canvas.style.cursor = "grab";
  view.canvas.addEventListener("pointerdown", (ev) => {
    dragging = true;
    view.canvas.setPointerCapture(ev.pointerId);
    move(ev);
  });
  view.canvas.addEventListener("pointermove", (ev) => dragging && move(ev));
  view.canvas.addEventListener("pointerup", () => (dragging = false));
  view.canvas.addEventListener("pointercancel", () => (dragging = false));
}

const stepPlausibel = {
  id: "plausibel",
  title: "Ist das wirklich ein Kreis?",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const sc = scene(IDEAL);
    const tri = shapeCentre("triangle"), bar = shapeCentre("barEnd"), real = sc.circle;
    const presets = [
      { label: "Echter Kreis", c: { u: real.u, v: real.v, r: real.r } },
      { label: "Im Dreieck", c: { u: tri[0], v: tri[1], r: 12 } },
      { label: "Balkenende", c: { u: bar[0], v: bar[1], r: real.r } },
      { label: "Zu groß", c: { u: real.u, v: real.v, r: 45 } },
      { label: "Zu klein", c: { u: real.u, v: real.v, r: 12 } },
    ];
    const cand = Object.assign({}, presets[1].c);
    let rect = null;
    let result = plausibility(sc.back, cand);
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      [rect] = layoutImages(w, h, 1);
      drawGray(g, rect, sc.back);
      frame(g, rect, T.frame);
      caption(g, rect, "Kandidat ziehen: Mittelpunkt mit der Maus verschieben", T.text);
      inImage(g, rect, (gg) => {
        drawRays(gg, result);
        circle(gg, cand.u, cand.v, cand.r, result.valid ? "#00e000" : "#ff9a00", { width: 1.6 });
        dot(gg, cand.u, cand.v, 2.2, "#ff0000");
      });
    });
    const table = checkTable(ui);
    const update = () => {
      result = plausibility(sc.back, cand);
      table.set(result);
      view.redraw();
    };
    dragCentre(view, () => rect, ([u, v]) => { cand.u = u; cand.v = v; update(); });
    const radius = ui.slider({ label: "r", min: 5, max: 70, step: 0.5, value: cand.r, unit: "px", digits: 1, color: C.joint[1], onInput: (v) => { cand.r = v; update(); } });
    const usePreset = (pr) => { Object.assign(cand, pr.c); radius.set(cand.r); update(); };
    ctx.text.append(
      ui.p("Hough sieht nur Kanten und findet deshalb auch „Kreise“ in Ecken anderer Formen. Ein echter Kreis ist aber <b>gefüllt</b> und <b>hört am Rand auf</b>. <code>isPlausibleCircle</code> prüft das in 72 Richtungen: ein Punkt innen bei $0.7\\,r$ (soll Farbe haben) und einer außen bei $1.3\\,r$ (soll keine haben). Grün heißt: wie erwartet."),
      ui.buttons(...presets.map((pr) => ui.button(pr.label, () => usePreset(pr), { variant: "small" }))),
      radius,
      ui.quiz({
        question: "Der Kandidat liegt im Dreieck. Welche Prüfung schlägt fehl?",
        options: ["Außenpunkte: außen ist zu viel Farbe", "Innenpunkte: innen fehlt die Farbe", "Sichtbarkeit: zu wenig im Bild"],
        correct: 0,
        hints: ["", "Innen ist das Dreieck voll Farbe, die Innenpunkte sind grün.", "Alle 72 Richtungen liegen im Bild."],
        explain: "Die Farbe geht außerhalb des Kandidaten in vielen Richtungen weiter. Hough hat also nur einen Teil einer größeren Form gefunden.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Ergebnis von isPlausibleCircle" }, table),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a), Punkt 4: „A real circle is filled with the colour and ends at its border. So we look in 72 directions around the centre.“ Mindestens 60 % der Innenpunkte mit Farbe, mindestens 65 % der Außenpunkte ohne Farbe."),
      ctx.code.show({ file: "cv_control.cpp", from: "bool isPlausibleCircle", mark: ["int inner_x =", "int outer_x =", "return coloured_inner_points >="], title: "isPlausibleCircle", maxHeight: 300 }),
      ui.callout("beobachtung", "Ein Pixel zählt als „hat Farbe“, wenn es im geglätteten Bild heller als 127 ist (<code>COLOUR_THRESHOLD</code>). Ein kleiner Kandidat (etwa $r = 9$ px), der genau in den Balken passt, würde die Prüfung bestehen. Dass <code>HoughCircles</code> ihn nicht liefert, liegt am Mindestabstand: Es kommt nur der Kreis mit den meisten Stimmen zurück (Schritt 3).")
    );
    update();
  },
};

const stepVerdeckung = {
  id: "verdeckung",
  title: "Verdeckt oder halb aus dem Bild",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const state = { hand: 0.3, side: 0 };
    let view = null;
    let data = null;
    const compute = () => {
      const ee = offsetPose(-state.side, 0, 0);
      const sc = scene(ee);
      const c = sc.circle;
      const hand = state.hand > 0 ? { x0: c.u + c.r - state.hand * 2 * c.r, x1: W + 50, y0: c.v - 1.5 * c.r, y1: c.v + 1.5 * c.r } : null;
      const back = hand ? preprocess(occlude(sc.mask, hand)) : sc.back;
      data = { ee, c, hand, back, result: plausibility(back, c) };
      table.set(data.result);
      if (view) view.redraw();
    };
    view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const [r1, r2] = layoutImages(w, h, 2);
      drawCamera(g, r1, { eePos: data.ee, cross: false });
      if (data.hand) {
        inImage(g, r1, (gg) => {
          gg.fillStyle = "#d9a77c";
          gg.fillRect(data.hand.x0, data.hand.y0, data.hand.x1 - data.hand.x0, data.hand.y1 - data.hand.y0);
        });
      }
      caption(g, r1, "Kamerabild mit „Hand“", T.text);
      drawGray(g, r2, data.back);
      frame(g, r1, T.frame);
      frame(g, r2, T.frame);
      caption(g, r2, "backproject und Prüfung des Kreises", T.text);
      inImage(g, r2, (gg) => {
        drawRays(gg, data.result);
        circle(gg, data.c.u, data.c.v, data.c.r, data.result.valid ? "#00e000" : "#ff9a00", { width: 1.6 });
      });
    });
    const table = checkTable(ui);
    ctx.text.append(
      ui.p("Hält jemand die Hand vor den Kreis, fehlt innen Farbe. Deshalb verlangen wir nur 60 % der Innenpunkte, nicht alle. Liegt der Kreis halb außerhalb des Bildes, werden die Richtungen, deren Punkte nicht im Bild liegen, übersprungen; mindestens 30 % der 72 Richtungen müssen sichtbar sein. Regler <i>Hand</i>: verdeckter Anteil des Durchmessers, Regler <i>Seite</i>: Kamera seitlich verschieben."),
      ui.slider({ label: "Hand", min: 0, max: 0.8, step: 0.02, value: state.hand, digits: 2, labelTex: false, color: C.joint[1], onInput: (v) => { state.hand = v; compute(); } }),
      ui.slider({ label: "Seite", min: 0, max: 0.34, step: 0.005, value: state.side, unit: "m", digits: 3, labelTex: false, color: C.joint[0], onInput: (v) => { state.side = v; compute(); } }),
      ui.quiz({
        question: "Wie viel vom Durchmesser darf die Hand ungefähr verdecken, bevor der Kreis verworfen wird?",
        options: ["Etwas weniger als 40 %", "Gar nichts", "Fast alles"],
        correct: 0,
        hints: ["", "Schieb den Regler: Bis etwa ein Drittel bleibt der Kreis gültig.", "Dann fehlen innen zu viele Punkte (weniger als 60 %)."],
        explain: "Die Innenpunkte liegen auf einem Kreis mit $0.7\\,r$. Verdeckt die Hand gut ein Drittel des Durchmessers, fallen mehr als 40 % von ihnen weg, und die Schwelle 60 % ist nicht mehr erfüllt.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Ergebnis von isPlausibleCircle" }, table),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a), Punkt 4: „We do not ask for all of them, so a circle that is partly hidden (for example by a hand) is still accepted.“ und „Directions that are outside the image are skipped … At least 30 % of the directions must be visible.“"),
      ctx.code.show({ file: "cv_control.cpp", from: "bool isPlausibleCircle", mark: ["if (!inner_in_image || !outer_in_image)", "if (visible_directions < MIN_VISIBLE_FRACTION"], title: "Richtungen außerhalb des Bildes", maxHeight: 300 }),
      ui.callout("beobachtung", "Als Kandidat nimmt dieser Schritt den wahren Kreis, so als hätte <code>HoughCircles</code> ihn gefunden. Die Hand ist ein Rechteck ohne die gewählte Farbe; Closing und Gauß-Filter werden danach neu gerechnet.")
    );
    compute();
  },
};

export const STEPS_C = [stepPlausibel, stepVerdeckung, ...STEPS_D];
