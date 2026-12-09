// Chapter 15, steps 6 and 7: low-pass filter over time, and "no circle, no command".
import { makeFilter } from "./15-hough.js";
import { imageStage, animator } from "./15-zeichnen.js";
import { makeRandom } from "./14-szene.js";
import { STEPS_E } from "./15-schritte-e.js";

const DT = 0.1; // the image loop runs with 10 Hz
const N = 61;
const trueU = (t) => (t < 2 ? 160 : t < 3 ? 160 + 40 * (t - 2) : 200);

function makeSeries(sigma, weight, seed) {
  const rnd = makeRandom(seed);
  const t = [], truth = [], meas = [], filt = [], clean = [];
  const f = makeFilter({ weight });
  const g = makeFilter({ weight });
  for (let k = 0; k < N; k++) {
    const tk = k * DT;
    const m = [trueU(tk) + sigma * rnd(), 120 + sigma * rnd(), 27.5 + 0.5 * sigma * rnd()];
    t.push(tk); truth.push(trueU(tk)); meas.push(m);
    filt.push(f.step(m).out);
    clean.push(g.step([trueU(tk), 120, 27.5]).out[0]);
  }
  return { t, truth, meas, filt, clean };
}

const stepTiefpass = {
  id: "tiefpass",
  title: "Ruhige Werte: Tiefpass über die Zeit",
  mount(ctx) {
    const { ui } = ctx;
    const C = ui.COLORS;
    const state = { sigma: 4, w: 0.6, seed: 5, k: 0, acc: 0 };
    let S = makeSeries(state.sigma, state.w, state.seed);
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const s = Math.max(0.1, Math.min((w - 16) / 320, (h - 40) / 240));
      const ox = (w - 320 * s) / 2, oy = 28;
      g.fillStyle = "#cccccc";
      g.fillRect(ox, oy, 320 * s, 240 * s);
      const k = state.k;
      const ring = (u, v, r, color, width, dash) => {
        g.beginPath();
        g.arc(ox + u * s, oy + v * s, r * s, 0, 2 * Math.PI);
        g.strokeStyle = color;
        g.lineWidth = width;
        g.setLineDash(dash || []);
        g.stroke();
        g.setLineDash([]);
      };
      g.beginPath();
      g.arc(ox + S.truth[k] * s, oy + 120 * s, 27.5 * s, 0, 2 * Math.PI);
      g.fillStyle = "#1414f0";
      g.fill();
      ring(S.meas[k][0], S.meas[k][1], S.meas[k][2], "#ff9a00", 1.5, [4, 3]);
      ring(S.filt[k][0], S.filt[k][1], S.filt[k][2], "#00e000", 2.5);
      g.font = "13px sans-serif";
      g.fillStyle = T.text;
      g.fillText(`t = ${S.t[k].toFixed(1)} s   orange: gemessen   grün: gefiltert`, ox, 18);
    });
    const plot = ctx.plot.create({
      height: 200, xLabel: "t [s]", yLabel: "u [px]",
      series: [
        { id: "true", label: "wahr", color: C.desired, dash: [6, 4], x: [], y: [] },
        { id: "meas", label: "gemessen", color: "#eb6834", width: 1, x: [], y: [] },
        { id: "filt", label: "gefiltert", color: C.actual, width: 2.2, x: [], y: [] },
      ],
      cursor: true,
      onCursor: (x) => { state.k = Math.max(0, Math.min(N - 1, Math.round(x / DT))); refresh(); },
    });
    const live = ui.tex("", { display: true });
    const table = ui.valueTable({ head: ["", "gemessen", "gefiltert"], rows: [], digits: 2 });
    const rms = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length);
    const rebuild = () => {
      S = makeSeries(state.sigma, state.w, state.seed);
      plot.setData("true", S.t, S.truth);
      plot.setData("meas", S.t, S.meas.map((m) => m[0]));
      plot.setData("filt", S.t, S.filt.map((m) => m[0]));
      const still = S.t.map((t, i) => i).filter((i) => S.t[i] < 2);
      const endRamp = Math.round(3 / DT);
      table.setRows([
        ["Streuung, solange der Kreis still steht (RMS) [px]", rms(still.map((i) => S.meas[i][0]), still.map((i) => S.truth[i])), rms(still.map((i) => S.filt[i][0]), still.map((i) => S.truth[i]))],
        ["Rückstand am Ende der Bewegung, ohne Rauschen [px]", 0, S.truth[endRamp] - S.clean[endRamp]],
      ]);
      refresh();
    };
    const refresh = () => {
      const k = state.k;
      plot.setCursor(S.t[k]);
      const prev = k > 0 ? S.filt[k - 1][0] : S.meas[0][0];
      live.set(k > 0
        ? `u_k = w\\,m_k + (1-w)\\,u_{k-1} = ${ui.num(state.w)} \\cdot ${ui.num(S.meas[k][0], 1)} + ${ui.num(1 - state.w)} \\cdot ${ui.num(prev, 1)} = ${ui.num(S.filt[k][0], 1)}`
        : `u_0 = m_0 = ${ui.num(S.meas[0][0], 1)}\\quad(\\text{erstes Bild: nichts zu mischen})`);
      view.redraw();
    };
    const anim = animator(ctx, (dt) => {
      state.acc += dt;
      if (state.acc >= DT) { state.acc = 0; state.k = (state.k + 1) % N; refresh(); }
      return true;
    });
    const playBtn = ui.button("Abspielen", () => {
      if (anim.running) { anim.stop(); playBtn.textContent = "Abspielen"; } else { anim.start(); playBtn.textContent = "Anhalten"; }
    }, { variant: "primary" });
    ctx.text.append(
      ui.p("Jede Messung rauscht ein wenig. Damit der Roboter nicht bei jedem Bild zuckt, mischt <code>findCircleFeature</code> den neuen Kreis mit dem des vorigen Bildes: 60 % neu, 40 % alt. Das ist ein Tiefpass (low-pass filter) über die Zeit. Ab $t = 2$ s bewegt sich der Kreis um 40 px nach rechts."),
      ui.slider({ label: "w", min: 0.1, max: 1, step: 0.05, value: state.w, digits: 2, color: C.actual, onInput: (v) => { state.w = v; rebuild(); } }),
      ui.slider({ label: "\\sigma", min: 0, max: 8, step: 0.5, value: state.sigma, unit: "px", digits: 1, color: C.warn, onInput: (v) => { state.sigma = v; rebuild(); } }),
      ui.buttons(playBtn, ui.button("Neues Rauschen", () => { state.seed++; rebuild(); })),
      ui.quiz({
        question: "Was passiert mit $w = 1$?",
        options: ["Kein Filter: der Ausgang ist genau die Messung", "Der Ausgang bleibt immer beim ersten Wert", "Der Filter wird doppelt so stark"],
        correct: 0,
        hints: ["", "Das wäre $w = 0$: dann zählt nur der alte Wert.", "Je größer $w$, desto mehr zählt die neue Messung."],
        explain: "$w$ ist das Gewicht der neuen Messung (<code>NEW_MEASUREMENT_WEIGHT</code>, „1 = no filtering“). Kleineres $w$ glättet stärker, folgt einer echten Bewegung aber langsamer.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Ein Filterschritt (Zeitmarke im Plot ziehen)" }, live, table),
      plot.el,
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a), Punkt 5: „Centre and radius are mixed with the values of the previous image (60 % new, 40 % old). A single noisy measurement then does not make the robot jump.“"),
      ctx.code.show({ file: "cv_control.cpp", from: "// Low-pass filter: mix", lines: 10, mark: ["crcl.center.x = w *"], title: "Tiefpass in findCircleFeature" }),
      ui.callout("beobachtung", "Messreihe, Rauschen und die Bewegung um 40 px rechnet diese Lernumgebung. Dass ein stärkerer Filter hinterherhinkt, zeigt die zweite Zeile der Tabelle.")
    );
    rebuild();
  },
};

// one frame of findCircleFeature with the state of cv_control.cpp
function runFrames(found) {
  let misses = 0, valid = false;
  return found.map((f) => {
    let mixed = false;
    if (!f) {
      misses++;
      if (misses > 5) valid = false;
    } else {
      misses = 0;
      mixed = valid;
      valid = true;
    }
    return { found: f, misses, valid, mixed };
  });
}
const ROWS = ["Kreis gefunden?", "images_without_circle", "previous_circle_valid", "Rückgabe", "Befehl an den Roboter", "Filter"];

const stepKeinKreis = {
  id: "keinkreis",
  title: "Kein Kreis, kein Befehl",
  mount(ctx) {
    const { ui } = ctx;
    const found = [1, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1].map(Boolean);
    let layout = null;
    const view = imageStage(ctx, (g, w, h) => {
      const T = ui.themeColors();
      const frames = runFrames(found);
      const labelW = Math.min(170, w * 0.34);
      const cw = (w - labelW - 12) / found.length;
      const rh = Math.min(44, (h - 40) / ROWS.length);
      const y0 = 30;
      layout = { labelW, cw, rh, y0 };
      g.font = "12px sans-serif";
      g.textBaseline = "middle";
      g.fillStyle = T.muted;
      g.fillText("Bild Nr. (klicken schaltet um)", 6, 14);
      ROWS.forEach((name, r) => {
        g.fillStyle = T.text;
        g.textAlign = "left";
        g.font = r === 1 || r === 2 ? "11px monospace" : "12px sans-serif";
        g.fillText(name, 6, y0 + r * rh + rh / 2, labelW - 8);
      });
      g.textAlign = "center";
      frames.forEach((fr, i) => {
        const x = labelW + i * cw, cx = x + cw / 2;
        g.font = "11px sans-serif";
        g.fillStyle = T.muted;
        g.fillText(String(i + 1), cx, 14);
        g.fillStyle = ui.themed(fr.found ? "#d8f3e0" : "#fbe0dc", "bg");
        g.fillRect(x + 1, y0 + 1, cw - 2, rh - 2);
        const cells = [
          [fr.found ? "✓" : "✗", fr.found ? T.joint[2] : T.warn],
          [String(fr.misses), T.text],
          [fr.valid ? "ja" : "nein", fr.valid ? T.text : T.warn],
          [fr.found ? "true" : "false", fr.found ? T.text : T.warn],
          [fr.found ? "goto" : "–", fr.found ? T.actual : T.muted],
          [fr.found ? (fr.mixed ? "60/40" : "neu") : "–", fr.found && !fr.mixed ? T.force : T.muted],
        ];
        cells.forEach(([text, color], r) => {
          g.fillStyle = color;
          g.font = (r === 0 ? "bold 15px" : cw < 34 ? "9px" : "11px") + " sans-serif";
          g.fillText(text, cx, y0 + r * rh + rh / 2);
        });
        g.strokeStyle = T.grid;
        g.strokeRect(x + 0.5, y0 + 0.5, cw - 1, rh * ROWS.length - 1);
      });
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
    });
    view.canvas.style.cursor = "pointer";
    view.canvas.addEventListener("click", (ev) => {
      if (!layout) return;
      const [x, y] = view.toLocal(ev);
      const i = Math.floor((x - layout.labelW) / layout.cw);
      if (i >= 0 && i < found.length && y > 4 && y < layout.y0 + layout.rh * ROWS.length) {
        found[i] = !found[i];
        view.redraw();
      }
    });
    const recording = ui.callout("beobachtung", "Aufnahme im Simulator wird geladen …");
    ctx.text.append(
      ui.p("Findet <code>findCircleFeature</code> keinen gültigen Kreis, gibt es <code>false</code> zurück. Dann rechnet <code>cv_main.cpp</code> keinen neuen Befehl, und der Roboter bleibt, wo er ist. Ohne Messung weiß der Regler nicht, wohin er fahren soll; Stehenbleiben ist die vorsichtige Wahl."),
      ui.p("Die Bühne zeigt 14 Bilder hintereinander. Klick auf ein Bild, um „Kreis gefunden“ umzuschalten. Achte auf den Zähler und darauf, wann der Filter neu startet (Zeile Filter: 60/40 = mit dem alten Kreis gemischt, neu = ohne Mischen)."),
      ui.quiz({
        question: "Nach wie vielen Bildern ohne Kreis wird der Tiefpass neu gestartet?",
        options: ["Wenn mehr als 5 Bilder hintereinander ohne Kreis waren", "Sofort beim ersten Bild ohne Kreis", "Nie"],
        correct: 0,
        hints: ["", "Bild 4 hat keinen Kreis, trotzdem wird in Bild 5 gemischt.", "Doch: <code>previous_circle_valid = false</code>."],
        explain: "Der Zähler <code>images_without_circle</code> steigt bei jedem Bild ohne Kreis. Ist er größer als <code>MAX_IMAGES_WITHOUT_CIRCLE</code> = 5, wird der alte Kreis vergessen. Das nächste gefundene Bild startet ohne Mischen neu, sonst würde ein alter, längst falscher Kreis eingemischt.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (a), Punkte 5 und 6: „If more than 5 images in a row have no circle, the filter starts again.“ und „If there is no valid circle, the function returns <code>false</code>. Then no new command is sent and the robot stays where it is.“"),
      ctx.code.show({ file: "cv_control.cpp", from: "if (!found) {", lines: 9, mark: ["previous_circle_valid = false;", "return false;"], title: "Kein Kreis in findCircleFeature" }),
      recording
    );
    ctx.vision.loadServoRun().then((run) => {
      if (!ctx.active) return;
      const n = run.found.length, k = run.found.filter((f) => f).length;
      recording.querySelector(".ui-callout-body").innerHTML = ui.rich(`In der Aufnahme <code>a3_servo</code> aus dem Simulator wurde der Kreis in ${k} von ${n} Bildern gefunden (10 Bilder pro Sekunde, ${ui.fmt(run.tEnd - run.tStart, 1)} s).`);
    }).catch(() => {
      if (ctx.active) recording.querySelector(".ui-callout-body").textContent = "Die Aufnahme konnte nicht geladen werden.";
    });
  },
};

export const STEPS_D = [stepTiefpass, stepKeinKreis, ...STEPS_E];
