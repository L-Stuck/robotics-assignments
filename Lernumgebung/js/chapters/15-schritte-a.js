// Chapter 15, steps 1 and 2: preprocessing of cv_main.cpp and the idea of the Hough transform.
import { scene, IDEAL } from "./15-szene.js";
import { houghFixed, accMax, votesOverRadius } from "./15-hough.js";
import { imageStage, animator, layoutImages, drawCamera, drawGray, drawHeat, caption, frame, inImage, circle, dot } from "./15-zeichnen.js";

const STAGES = [
  { value: "mask", label: "Schwelle + Maske" },
  { value: "closed", label: "Closing 9×9" },
  { value: "back", label: "Gauß 13×13" },
];

const stepVorverarbeitung = {
  id: "vorverarbeitung",
  title: "Vom Kamerabild zur Rückprojektion",
  mount(ctx) {
    const { ui } = ctx;
    const state = { stage: "back", holes: false };
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const sc = scene(IDEAL, { holes: state.holes ? 60 : 0 });
      const [r1, r2] = layoutImages(w, h, 2);
      drawCamera(g, r1, { eePos: IDEAL, cross: false });
      caption(g, r1, "Kamerabild", T.text);
      drawGray(g, r2, state.stage === "mask" ? sc.noisy : state.stage === "closed" ? sc.closed : sc.back);
      frame(g, r2, T.frame);
      caption(g, r2, "backproject: " + STAGES.find((s) => s.value === state.stage).label, T.text);
    });
    const steps = ui.h("ol", { style: { margin: "4px 0 0", paddingLeft: "20px", lineHeight: "1.5" } },
      [
        "Du ziehst mit der Maus ein Rechteck im Kreis auf. Daraus wird ein Histogramm des Farbtons (hue) berechnet.",
        "Rückprojektion (back projection): Jedes Pixel bekommt den Wert seines Farbtons im Histogramm. Hell heißt: ähnliche Farbe wie die Auswahl.",
        "Schwelle 200: heller wird weiß, der Rest schwarz.",
        "Maske: zu blasse, zu dunkle und zu helle Pixel werden auf 0 gesetzt.",
        "Closing mit einer Ellipse 9×9: kleine Löcher im Fleck werden gefüllt.",
        "Gauß-Filter 13×13: glättet die Ränder, weil die Hough-Transformation empfindlich auf unrunde Ränder reagiert.",
      ].map((t) => ui.h("li", { html: ui.rich(t) }))
    );
    ctx.text.append(
      ui.p("Unser Code bekommt nicht das Kamerabild, sondern ein vorbereitetes Graubild <code>backproject</code>. Es ist hell, wo das Bild die gewählte Farbe hat. Schalte durch die letzten Schritte der Vorverarbeitung in <code>cv_main.cpp</code>."),
      ui.segmented({ options: STAGES, value: state.stage, onChange: (v) => { state.stage = v; view.redraw(); } }),
      ui.toggle({ label: "Löcher in der Maske (Pixel zu hell oder zu blass)", value: false, onChange: (on) => { state.holes = on; view.redraw(); } }),
      ui.quiz({
        question: "Was bekommt <code>findCircleFeature</code> im Argument <code>backproject</code>?",
        options: ["Ein geglättetes Graubild, hell wo die gewählte Farbe ist", "Das farbige Kamerabild", "Nur die Kanten der Formen"],
        correct: 0,
        hints: ["", "Das Kamerabild heißt <code>img</code>; dort zeichnen wir nur das Ergebnis ein.", "Die Kanten sucht erst <code>HoughCircles</code> selbst (Canny)."],
        explain: "Rückprojektion, Schwelle, Maske, Closing und Gauß macht <code>cv_main.cpp</code> vorher. Mit dem Closing verschwinden die Löcher, mit dem Gauß-Filter werden die Ränder weich.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Was cv_main.cpp vor unserem Code macht (10 Bilder pro Sekunde)" }, steps),
      ui.callout("beobachtung", "Im Simulator muss das Rechteck, das du mit der Maus aufziehst, mehr als etwa 200 Pixel groß sein (z. B. 15×15). Sonst bleibt die Rückprojektion schwarz, weil die Vorlage das Histogramm nicht normiert. Taste <code>c</code> löscht die Auswahl."),
      ui.callout("beobachtung", "Die Bilder hier sind vereinfacht nachgebaut: Die Formen der Textur sind direkt weiß (ohne Histogramm), Closing und Gauß-Filter rechnet diese Lernumgebung selbst."),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a): „<code>findCircleFeature</code> gets the preprocessed image <code>backproject</code>. It is bright where the image has the selected colour.“"),
      ctx.code.show({ file: "cv_control.cpp", from: "bool findCircleFeature", lines: 9, mark: ["HoughCircles(backproject"], title: "findCircleFeature bekommt backproject" })
    );
  },
};

const R_MIN = 5;
const R_MAX = 80;

const stepHough = {
  id: "hough",
  title: "Hough-Transformation: Kantenpunkte stimmen ab",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const sc = scene(IDEAL);
    const edges = sc.edges;
    const state = { r: 15, upto: edges.length, acc: null, max: null };
    const recompute = () => {
      state.acc = houghFixed(edges, state.r, state.upto);
      state.max = accMax(state.acc);
    };
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const [r1, r2] = layoutImages(w, h, 2);
      drawGray(g, r1, sc.back);
      drawHeat(g, r2, state.acc, Math.max(10, state.max.votes));
      frame(g, r1, T.frame);
      frame(g, r2, T.frame);
      caption(g, r1, `Kantenpunkte: ${Math.min(state.upto, edges.length)} von ${edges.length}`, T.text);
      caption(g, r2, `Stimmen für Mittelpunkte (r = ${state.r} px)`, T.text);
      const current = state.upto > 0 && state.upto < edges.length ? edges[state.upto - 1] : null;
      for (const rect of [r1, r2]) {
        inImage(g, rect, (gg) => {
          if (rect === r1) for (let i = 0; i < Math.min(state.upto, edges.length); i++) dot(gg, edges[i][0], edges[i][1], 0.9, "#ff4040");
          if (current) {
            circle(gg, current[0], current[1], state.r, "#ffd400", { width: 1.2, dash: [3, 2] });
            dot(gg, current[0], current[1], 2.5, "#ffd400");
          }
          if (state.upto >= edges.length && state.max.votes > 0) {
            circle(gg, state.max.x, state.max.y, state.r, "#00e000", { width: 2 });
            dot(gg, state.max.x, state.max.y, 2.5, "#00e000");
          }
        });
      }
    });
    const live = ui.tex("", { display: true });
    const plot = ctx.plot.create({
      height: 180, xLabel: "Radius r [px]", yLabel: "meiste Stimmen", xRange: [R_MIN, R_MAX],
      series: [{ id: "v", label: "meiste Stimmen", color: C.actual, x: [], y: [] }],
      points: [{ id: "now", x: state.r, y: 0, color: C.warn }],
      legend: false,
    });
    let curve = null;
    const update = () => {
      recompute();
      live.set(`\\text{meiste Stimmen} = ${state.max.votes}\\ \\text{bei}\\ (u, v) = (${state.max.x},\\ ${state.max.y})`);
      if (curve) plot.setPoint("now", state.r, curve.votes[Math.round(state.r) - R_MIN] ?? state.max.votes);
      view.redraw();
    };
    const anim = animator(ctx, () => {
      state.upto = Math.min(edges.length, state.upto + 4);
      update();
      return state.upto < edges.length;
    });
    const vote = () => {
      anim.stop();
      state.upto = 0;
      anim.start();
    };
    const slider = ui.slider({ label: "r", min: R_MIN, max: R_MAX, step: 1, value: state.r, unit: "px", digits: 0, color: C.joint[1], onInput: (v) => { state.r = v; anim.stop(); state.upto = edges.length; update(); } });
    ctx.text.append(
      ui.p("Hough sieht nur Kanten. Ein Kantenpunkt weiß nicht, wo auf dem Kreis er liegt. Also stimmt (votes) er für <b>alle</b> Mittelpunkte, die den Abstand $r$ von ihm haben: einen Kreis im Stimmenbild (accumulator). Wo sich viele dieser Kreise treffen, liegt wahrscheinlich ein Mittelpunkt."),
      ui.predict({
        question: "Bei welchem Radius $r$ bekommt ein einzelner Mittelpunkt die meisten Stimmen?",
        options: ["Beim Radius des Kreises im Bild (etwa 27 px)", "Beim größten Radius", "Bei jedem Radius etwa gleich viele"],
        correct: 0,
        answer: "Nur beim richtigen Radius gehen die Stimmkreise aller Kantenpunkte des Kreises durch denselben Punkt. Dann entsteht ein scharfes, helles Maximum. Daneben verschmiert es zu einem Ring.",
        onReveal: () => { state.r = 27; slider.set(27); vote(); },
      }),
      slider,
      ui.buttons(ui.button("Abstimmen lassen (Animation)", vote, { variant: "primary" })),
      ui.quiz({
        question: "Warum stimmt ein Kantenpunkt für einen ganzen Kreis von Mittelpunkten?",
        options: ["Er kennt nur seine Lage; jeder Punkt im Abstand $r$ kann der Mittelpunkt sein", "Weil der Kreis gefüllt ist", "Damit es schneller geht"],
        correct: 0,
        hints: ["", "Hough benutzt nur die Kanten, nicht die Füllung.", "Im Gegenteil: so viele Stimmen kosten Rechenzeit."],
        explain: "Jede Stimme sagt: „Hier könnte ein Mittelpunkt sein.“ Erst die Summe vieler Kantenpunkte zeigt den echten Mittelpunkt.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Ergebnis für den gewählten Radius" }, live),
      plot.el,
      ui.callout("beobachtung", "Vereinfachte Demonstration dieser Lernumgebung: Hier stimmt jeder Kantenpunkt für alle Mittelpunkte im Abstand $r$. OpenCV (<code>HOUGH_GRADIENT</code>) sucht die Kanten mit Canny und stimmt nur entlang der Gradientenrichtung jedes Kantenpunkts ab; danach wählt es den Radius. Die Idee ist dieselbe, die Stimmenzahlen sind andere."),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a): „We find the circle with the Hough transform of OpenCV (<code>HoughCircles</code>) and then check the result.“")
    );
    update();
    // the curve over all radii takes a moment: compute it after the first paint
    const timer = setTimeout(() => {
      if (!ctx.active) return;
      curve = votesOverRadius(edges, R_MIN, R_MAX, 1);
      plot.setData("v", curve.r, curve.votes);
      update();
    }, 60);
    ctx.onLeave(() => clearTimeout(timer));
  },
};

export const STEPS_A = [stepVorverarbeitung, stepHough];
