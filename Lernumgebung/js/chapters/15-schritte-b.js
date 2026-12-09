// Chapter 15, step 3: parameters of HoughCircles.
import { scene, IDEAL } from "./15-szene.js";
import { findCandidates } from "./15-hough.js";
import { H } from "./15-bild.js";
import { imageStage, layoutImages, drawGray, caption, frame, inImage, circle, dot } from "./15-zeichnen.js";
import { STEPS_C } from "./15-schritte-c.js";

const MIN_DIST = [
  { value: "10", label: "10 px" },
  { value: "50", label: "50 px" },
  { value: "2000", label: "2000 px (unser Wert)" },
];

const stepParameter = {
  id: "parameter",
  title: "Die Parameter von HoughCircles",
  mount(ctx) {
    const { ui } = ctx;
    const sc = scene(IDEAL);
    const rMin = Math.floor(0.04 * H), rMax = Math.floor(0.75 * H);
    const state = { minDist: 2000, raw: null, range: true };
    const selected = () => {
      if (!state.raw) return [];
      const out = [];
      for (const c of state.raw) if (out.every((o) => Math.hypot(o.u - c.u, o.v - c.v) >= state.minDist)) out.push(c);
      return out;
    };
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const [rect] = layoutImages(w, h, 1);
      drawGray(g, rect, sc.back);
      frame(g, rect, T.frame);
      const list = selected();
      caption(g, rect, state.raw ? `HoughCircles liefert ${list.length} Kreis${list.length === 1 ? "" : "e"} (Mindestabstand ${state.minDist} px)` : "rechne …", T.text);
      inImage(g, rect, (gg) => {
        if (state.range) {
          circle(gg, 160, 120, rMin, "#7aa7ff", { width: 1, dash: [2, 2] });
          circle(gg, 160, 120, rMax, "#7aa7ff", { width: 1, dash: [4, 3] });
        }
        list.forEach((c, i) => {
          circle(gg, c.u, c.v, c.r, i === 0 ? "#00e000" : "#ff9a00", { width: i === 0 ? 2.2 : 1.6, dash: i === 0 ? null : [4, 3] });
          dot(gg, c.u, c.v, 2.2, i === 0 ? "#ff0000" : "#ff9a00");
          gg.font = "bold 11px sans-serif";
          gg.fillStyle = i === 0 ? "#00e000" : "#ff9a00";
          gg.fillText("#" + (i + 1), c.u + c.r * 0.75 + 2, c.v - c.r * 0.75);
        });
      });
    });
    const table = ui.valueTable({
      head: ["Parameter im Code", "Wert", "Warum"],
      rows: [
        ["<code>HOUGH_ACCUMULATOR_RATIO</code> (dp)", "1", "Stimmenbild in voller Auflösung: genauester Mittelpunkt"],
        ["<code>HOUGH_EDGE_THRESHOLD</code>", "100", "obere Schwelle des Canny-Kantendetektors in <code>HoughCircles</code>"],
        ["<code>HOUGH_VOTES_THRESHOLD</code>", "20", "so viele Stimmen braucht ein Kreis; niedrig für kleine und angeschnittene Kreise"],
        ["min. Radius", `0.04 · ${H} → ${rMin} px`, "kleinere Kreise sind Rauschen"],
        ["max. Radius", `0.75 · ${H} → ${rMax} px`, "größere passen nicht ins Bild"],
        ["<code>hcd_min_distance</code>", "2000 px", "größer als das Bild: nur der Kreis mit den meisten Stimmen"],
      ],
    });
    table.querySelectorAll("th, td").forEach((td) => (td.style.textAlign = "left"));
    table.querySelectorAll("tbody td:nth-child(2)").forEach((td) => (td.style.whiteSpace = "nowrap"));
    const wrap = ui.h("div", { style: { overflowX: "auto", maxWidth: "100%" } }, table);
    ctx.text.append(
      ui.p("<code>HoughCircles</code> hat mehrere Stellschrauben. Die wichtigste für uns ist der Mindestabstand (minimum distance) zwischen zwei gefundenen Mittelpunkten. Die Vorlage setzt <code>hcd_min_distance</code> = 2000 px. Probier kleinere Werte aus."),
      ui.segmented({ options: MIN_DIST, value: "2000", onChange: (v) => { state.minDist = Number(v); view.redraw(); } }),
      ui.toggle({ label: "Radiusbereich zeigen (9 px und 180 px um die Bildmitte)", value: true, onChange: (on) => { state.range = on; view.redraw(); } }),
      ui.quiz({
        question: "Was bewirkt der Mindestabstand von 2000 px?",
        options: ["Es kommt nur ein Kreis zurück, der mit den meisten Stimmen", "Kreise müssen 2000 px groß sein", "Die Kamera muss 2000 px vom Kreis entfernt sein"],
        correct: 0,
        hints: ["", "Den Radius begrenzen <code>min_radius</code> und <code>max_radius</code>.", "Das ist ein Abstand im Bild zwischen zwei Mittelpunkten."],
        explain: "Das Bild ist nur 320 × 240 px groß (Diagonale 400 px). Jeder zweite Mittelpunkt läge näher als 2000 px am ersten und wird verworfen. Kleine falsche Kreise neben dem echten verschwinden so.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Unsere Parameter" }, wrap),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a), Punkte 1 bis 3: nur der beste Kreis (Mindestabstand 2000 px), Radius zwischen 4 % und 75 % der Bildhöhe, <code>dp</code> = 1 und 20 Stimmen, mit Testbildern gewählt."),
      ctx.code.show({ file: "cv_control.cpp", from: "const double HOUGH_ACCUMULATOR_RATIO", to: "const float MAX_RADIUS_FRACTION", title: "Parameter der Kreissuche" }),
      ctx.code.show({ file: "cv_control.cpp", from: "HoughCircles(backproject", lines: 2, title: "Aufruf in findCircleFeature" }),
      ui.callout("beobachtung", "Die Kreise #1, #2, … rechnet die vereinfachte Hough-Demonstration dieser Lernumgebung (Stimmen im Verhältnis zum Umfang). OpenCV ordnet anders, das Prinzip des Mindestabstands ist dasselbe.")
    );
    view.redraw();
    const timer = setTimeout(() => {
      if (!ctx.active) return;
      state.raw = findCandidates(sc.edges, { rMin, rMax: 80, minDist: 1, max: 40, minRatio: 0.25 });
      view.redraw();
    }, 60);
    ctx.onLeave(() => clearTimeout(timer));
  },
};

export const STEPS_B = [stepParameter, ...STEPS_C];
