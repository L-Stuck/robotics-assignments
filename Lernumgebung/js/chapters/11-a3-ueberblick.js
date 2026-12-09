// Chapter 11: overview of Assignment 3 (visual servoing with an eye-in-hand camera).
// Every step uses its own stage (ctx.stage.custom()); the 3-joint arm of Assignment 2 is never shown.
import { splitBoxes, drawCamera, drawTopView, servoRound, imageText, planeSliders, imgToCanvas, canvasToImg, poseForFeature, arrow, label } from "./11-a3-szene.js";
import { themeColors } from "../core/colors.js";
import { STEPS_MITTE } from "./11-a3-mitte.js";
import { STEPS_ENDE } from "./11-a3-ende.js";

const STEP_ZIEL = {
  id: "ziel",
  title: "Worum es geht: Die Kamera zieht nach",
  mount(ctx) {
    const { ui } = ctx;
    const V = ctx.vision;
    const stage = ctx.stage.custom();
    const state = { x: V.WALL_POSE.slice(), plane: V.PLANE_DEFAULT.slice(), target: null, limited: false };
    let running = true;
    let rounds = 0;
    let topM = null;
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const [a, b] = splitBoxes(w, h);
        const obs = V.observeCircle(state.x, V.WALL_QUAT, state.plane);
        drawCamera(g, a, { eePos: state.x, plane: state.plane, detected: obs.visible ? obs : null, text: imageText(obs, state.limited) });
        topM = drawTopView(g, b, { x: state.x, plane: state.plane, target: state.target, limited: state.limited, title: "Draufsicht: Ebene ziehen" });
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    // drag the plane in the top view
    let drag = false;
    const nearPlane = (ev) => {
      if (!topM) return false;
      const [px, py] = view.toLocal(ev);
      const p = topM.to(state.plane[0], state.plane[1]);
      return Math.abs(py - p[1]) < 16 && Math.abs(px - p[0]) < 0.2 * topM.s + 16;
    };
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    view.canvas.addEventListener("pointerdown", (ev) => {
      if (!nearPlane(ev)) return;
      drag = true;
      view.canvas.setPointerCapture(ev.pointerId);
    });
    view.canvas.addEventListener("pointermove", (ev) => {
      if (!drag) {
        view.canvas.style.cursor = nearPlane(ev) ? "grab" : "";
        return;
      }
      const [wx, wy] = topM.from(...view.toLocal(ev));
      state.plane[0] = clamp(wx, -0.45, 0.45);
      state.plane[1] = clamp(wy, -1.7, -0.85);
      sliders.sync();
      update();
    });
    const endDrag = () => (drag = false);
    view.canvas.addEventListener("pointerup", endDrag);
    view.canvas.addEventListener("pointercancel", endDrag);

    const table = ui.valueTable({
      head: ["", "$u$ [px]", "$v$ [px]", "$d$ [px]"],
      rows: [["Ist $s$", 0, 0, 0], ["Soll $s_d$", 160, 120, 55], ["Fehler $s_d - s$", 0, 0, 0]],
      digits: 1,
    });
    const info = ui.p("");
    function update() {
      const obs = V.observeCircle(state.x, V.WALL_QUAT, state.plane);
      if (obs.visible) {
        table.setRows([["Ist $s$", obs.u, obs.v, obs.d], ["Soll $s_d$", 160, 120, 55], ["Fehler $s_d - s$", 160 - obs.u, 120 - obs.v, 55 - obs.d]]);
      } else table.setRows([["Ist $s$", "–", "–", "–"], ["Soll $s_d$", 160, 120, 55], ["Fehler $s_d - s$", "–", "–", "–"]]);
      info.innerHTML = ui.rich(`Runde ${rounds}, Abstand Hand – Basis ${ui.fmt(V.norm(state.x), 3)} m` + (state.limited ? " · <b style='color:var(--warn)'>Grenze aktiv</b>" : "") + (obs.visible ? "" : " · kein Kreis, kein Befehl"));
      view.redraw();
    }
    const round = () => {
      servoRound(state);
      rounds++;
      update();
    };
    const timer = setInterval(() => running && round(), 100);
    ctx.onLeave(() => clearInterval(timer));

    const sliders = planeSliders(ui, state, update);
    const loopToggle = ui.toggle({ label: "Regelkreis läuft (10 Runden pro Sekunde)", value: true, onChange: (on) => (running = on) });
    const reset = () => {
      state.x = V.WALL_POSE.slice();
      state.plane = V.PLANE_DEFAULT.slice();
      state.target = null;
      state.limited = false;
      rounds = 0;
      sliders.sync();
      update();
    };

    ctx.text.append(
      ui.p("In Assignment 3 sitzt eine Kamera an der Hand des Puma (eye-in-hand). Vor ihm steht eine Ebene mit einem blauen Kreis. <b>Ziel:</b> Der Roboter bewegt sich so, dass der Kreis in der <b>Bildmitte</b> bleibt und im Bild immer <b>55 px</b> groß ist."),
      ui.p("Verschieb die Ebene mit den Reglern (Mitte der Ebene im Basis-Frame; je kleiner $y$, desto weiter weg) oder zieh sie in der Draufsicht. Beobachte das Kamerabild."),
      ...sliders,
      loopToggle,
      ui.buttons(ui.button("Eine Runde", () => !running && round(), { variant: "small", title: "Nur wenn der Regelkreis angehalten ist" }), ui.button("Zurück zum Start", reset, { variant: "small" })),
      ui.predict({
        question: "Der Regelkreis läuft, und die Ebene rückt 0.3 m weiter weg. Was macht der Roboter?",
        options: ["Er fährt hinterher, bis der Kreis wieder 55 px groß ist", "Er bleibt stehen, der Kreis wird nur kleiner", "Er fährt zurück zur Basis"],
        correct: 0,
        answer: "Er fährt hinterher. Ein kleinerer Kreis heißt: zu weit weg. Der Fehler $d_d - d$ ist positiv, also fährt die Kamera nach vorn, bis $d = 55$ px.",
        onReveal: () => {
          running = true;
          loopToggle.value = true;
          state.plane[1] = Math.max(-1.7, state.plane[1] - 0.3);
          sliders.sync();
          update();
        },
      }),
      ui.quiz({
        question: "Wann schickt die Bildschleife keinen Schritt mehr (Schritt null)?",
        options: ["Kreis in der Bildmitte und 55 px groß", "Kamera genau 1 m vor der Ebene", "Roboter in der Startpose"],
        correct: 0,
        hints: ["", "Die Entfernung zur Ebene misst niemand direkt. Geregelt wird, was im Bild zu sehen ist.", "Die Startpose ist nur der Anfang. Danach folgt der Roboter dem Kreis."],
        explain: "Der Schritt ist proportional zum Fehler im Bild $s_d - s$. Ist der Fehler null, steht der Roboter.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Merkmal im Bild, live" }, table, info),
      ui.callout("beobachtung", "Das ist ein <b>vereinfachtes Modell</b> der Lernumgebung: ideale Kamera, und der Roboter schafft pro Runde 85 % des Wegs zum Ziel. Die Szene (Ebene bei $y = -1$ m, Kamera 0.16 m hinter <code>gv.x</code>) haben wir im Simulator bestimmt. Den echten Verlauf zeigt die Aufnahme in Schritt 8."),
      ui.callout("bericht", "Bericht A3, Teil B (Visual Servoing) und Abschnitt „Test in the simulator“."),
      ctx.code.show({ file: "cv_control.cpp", from: "void controlRobot", mark: ["sprintf(cmdbuf,\"goto"], maxHeight: 220, title: "controlRobot: am Ende steht der goto-Befehl" })
    );
    update();
  },
};

const STEP_BEGRIFFE = {
  id: "begriffe",
  title: "Begriffe aus dem Blatt",
  mount(ctx) {
    const { ui } = ctx;
    const V = ctx.vision;
    const stage = ctx.stage.custom();
    const state = { mode: "image", see: "eol" };
    const x = V.WALL_POSE.slice();
    const plane = V.PLANE_DEFAULT.slice();
    const ideal = V.idealPosition(plane);
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = themeColors();
        const [a, b] = splitBoxes(w, h);
        const obs = V.observeCircle(x, V.WALL_QUAT, plane);
        g.globalAlpha = state.mode === "image" ? 1 : 0.35;
        const f = drawCamera(g, a, { eePos: x, plane, detected: obs }, "Bildbasiert: Fehler im Bild [px]");
        const c = imgToCanvas(f, obs.u, obs.v), mid = imgToCanvas(f, 160, 120);
        arrow(g, c, mid, T.force, 2.5, 9);
        label(g, `e = (${(160 - obs.u).toFixed(0)}, ${(120 - obs.v).toFixed(0)}, ${(55 - obs.d).toFixed(0)}) px`, [f.ox + 6, f.oy + f.h - 10], T.force);
        if (state.see === "ecl") {
          g.strokeStyle = T.desired;
          g.setLineDash([5, 4]);
          g.lineWidth = 2;
          g.strokeRect(f.ox + f.w * 0.62, f.oy + f.h * 0.7, f.w * 0.3, f.h * 0.28);
          g.setLineDash([]);
          label(g, "Hand? (ECL)", [f.ox + f.w * 0.64, f.oy + f.h * 0.78], T.text);
        }
        g.globalAlpha = state.mode === "position" ? 1 : 0.35;
        const M = drawTopView(g, b, { x, plane, title: "Positionsbasiert: Fehler im Raum [m]", sphere: false });
        arrow(g, M.to(x[0], x[1]), M.to(ideal[0], ideal[1]), T.force, 2.5, 9);
        const e = V.sub(ideal, x);
        label(g, `e = (${e.map((v) => v.toFixed(2)).join(", ")}) m`, [b.x + 6, b.y + b.h - 10], T.force);
        g.globalAlpha = 1;
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    const modeSwitch = ui.segmented({
      options: [{ value: "image", label: "bildbasiert (image-based)" }, { value: "position", label: "positionsbasiert (position-based)" }],
      value: "image",
      onChange: (v) => { state.mode = v; view.redraw(); },
    });
    const seeSwitch = ui.segmented({
      options: [{ value: "eol", label: "nur das Ziel im Bild (EOL)" }, { value: "ecl", label: "Ziel und Hand im Bild (ECL)" }],
      value: "eol",
      onChange: (v) => { state.see = v; view.redraw(); },
    });
    ctx.text.append(
      ui.p("Das Blatt unterscheidet zwei Dinge. <b>Was wird geregelt?</b> Bei <b>positionsbasiert</b> die Lage der Hand relativ zum Objekt (Fehler in Metern). Bei <b>bildbasiert</b> Merkmale im Bild (Fehler in Pixeln)."),
      modeSwitch,
      ui.p("<b>Was sieht die Kamera?</b> Nur das Ziel: endpoint open-loop (<b>EOL</b>). Ziel und Endeffektor: endpoint closed-loop (<b>ECL</b>)."),
      seeSwitch,
      ui.p("Wir haben die Kamera an der Hand (<b>eye-in-hand</b>) und regeln bildbasiert. Die Hand trägt die Kamera, sie ist selbst nicht im Bild. Deshalb ist es EOL."),
      ui.quiz({
        question: "Was trifft auf unseren Aufbau zu? (mehrere richtig)",
        options: ["eye-in-hand", "bildbasiert (image-based)", "endpoint open-loop (EOL)", "positionsbasiert (position-based)", "endpoint closed-loop (ECL)"],
        correct: [0, 1, 2],
        hints: ["", "", "", "Wir rechnen den Fehler in Pixeln, nicht in Metern.", "Die Kamera sieht die Hand nicht, nur den Kreis."],
        explain: "Kamera an der Hand, Fehler $s_d - s$ in Pixeln, und im Bild ist nur das Ziel: image-based EOL mit eye-in-hand. So steht es auch im Blatt.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.callout("merke", "Bildbasiert heißt: Wir brauchen die Lage des Kreises im Raum nicht. Der Fehler wird direkt im Bild gemessen. Die Bild-Jacobi-Matrix $J_I$ übersetzt ihn in eine Bewegung der Kamera: $\\dot s = J_I\\, \\dot p_c$."),
      ui.callout("bericht", "Aufgabenblatt A3, Einleitung von Teil B: „image-based EOL approach“ mit einer Webcam am Endeffektor (eye-in-hand). Geregelt wird nur die Position, die Orientierung bleibt fest."),
      ui.callout("beobachtung", "Die Skizzen sind vereinfacht. Der gestrichelte Kasten „Hand?“ zeigt nur, wo bei ECL zusätzlich der Endeffektor im Bild wäre."),
      ctx.code.show({ file: "cv_control.cpp", from: "PrVector3 error_s_ff", lines: 1, title: "Der Fehler wird im Bild gerechnet (controlRobot)" })
    );
  },
};

const STEP_MERKMAL = {
  id: "merkmal",
  title: "Das Merkmal: ein Kreis als s = (u, v, d)",
  mount(ctx) {
    const { ui } = ctx;
    const V = ctx.vision;
    const stage = ctx.stage.custom();
    const s = { u: 210, v: 80, d: 40 };
    let fit = null;
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = themeColors();
        const eePos = poseForFeature(s.u, s.v, s.d);
        fit = drawCamera(g, { x: 0, y: 0, w, h }, { eePos, detected: s, text: [] }, `Kamerabild: Kreis ziehen (u = ${s.u.toFixed(0)}, v = ${s.v.toFixed(0)}, d = ${s.d.toFixed(0)} px)`);
        const o = imgToCanvas(fit, 0, 0), m = imgToCanvas(fit, 160, 120), c = imgToCanvas(fit, s.u, s.v);
        // OpenCV frame (top left) and feature frame (centre)
        arrow(g, [o[0] + 2, o[1] + 2], [o[0] + 46, o[1] + 2], T.axisX, 2, 7);
        arrow(g, [o[0] + 2, o[1] + 2], [o[0] + 2, o[1] + 46], T.axisY, 2, 7);
        label(g, "OpenCV-Frame", [o[0] + 8, o[1] + 56], T.text);
        arrow(g, m, [m[0] + 40, m[1]], T.axisX, 2, 7);
        arrow(g, m, [m[0], m[1] + 40], T.axisY, 2, 7);
        label(g, "Feature-Frame", [m[0] + 6, m[1] + 52], T.text);
        // desired circle (dashed) and error arrow
        g.strokeStyle = T.desired;
        g.setLineDash([5, 4]);
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(m[0], m[1], (55 / 2) * fit.s, 0, 2 * Math.PI);
        g.stroke();
        g.setLineDash([]);
        if (Math.hypot(c[0] - m[0], c[1] - m[1]) > 8) arrow(g, c, m, T.force, 2, 8);
      },
    });
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    let drag = false;
    const moveTo = (ev) => {
      if (!fit) return;
      const [u, v] = canvasToImg(fit, ...view.toLocal(ev));
      s.u = Math.min(300, Math.max(20, u));
      s.v = Math.min(220, Math.max(20, v));
      update();
    };
    view.canvas.style.cursor = "pointer";
    view.canvas.addEventListener("pointerdown", (ev) => {
      drag = true;
      view.canvas.setPointerCapture(ev.pointerId);
      moveTo(ev);
    });
    view.canvas.addEventListener("pointermove", (ev) => drag && moveTo(ev));
    view.canvas.addEventListener("pointerup", () => (drag = false));
    view.canvas.addEventListener("pointercancel", () => (drag = false));

    const dSlider = ui.slider({ label: "d", min: 26, max: 110, step: 1, value: s.d, unit: "px", digits: 0, color: ui.COLORS.force, onInput: (v) => { s.d = v; update(); } });
    const live = ui.tex("", { display: true });
    function update() {
      const n = (v) => ui.num(v, 0);
      live.set(
        `s_{cv} = (${n(s.u)},\\ ${n(s.v)},\\ ${n(s.d)}) \\quad\\Rightarrow\\quad s_{ff} = (${n(s.u - 160)},\\ ${n(s.v - 120)},\\ ${n(s.d)})` +
          `\\\\[4pt] e = s_d - s = (0,\\ 0,\\ 55) - (${n(s.u - 160)},\\ ${n(s.v - 120)},\\ ${n(s.d)}) = (${n(160 - s.u)},\\ ${n(120 - s.v)},\\ ${n(55 - s.d)})\\ \\text{px}`
      );
      view.redraw();
    }

    ctx.text.append(
      ui.p("Der Regler sieht vom Bild nur drei Zahlen, das Merkmal (feature) $s = (u, v, d)$: Mittelpunkt $u$, $v$ und Durchmesser $d$ des Kreises in Pixeln."),
      ui.p("Klick ins Kamerabild oder zieh den Kreis. Der Regler ändert den Durchmesser."),
      dSlider,
      ui.p("Soll ist $s_d = (160, 120, 55)$ im <b>OpenCV-Frame</b> (Ursprung oben links). Im <b>Feature-Frame</b> liegt der Ursprung in der Bildmitte, dort ist das Soll $(0, 0, 55)$. $d$ ist eine Länge und bleibt gleich."),
      ui.quiz({
        question: "Der Kreis ist mittig, aber nur $d = 40$ px groß. Was muss die Kamera tun?",
        options: ["näher an die Ebene heran", "weiter weg", "zur Seite fahren"],
        correct: 0,
        hints: ["", "Dann würde der Kreis noch kleiner.", "Mittig ist er schon, $u$ und $v$ stimmen."],
        explain: "Ein kleiner Kreis ist weit weg ($d = fD/z$). Der Fehler $55 - 40 = 15$ px ist positiv, also fährt die Kamera vor.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Ist, Soll und Fehler, live" }, live),
      ui.callout("bericht", "Bericht A3, Teil B, Task 2 (b): $u_{ff} = u_{cv} - \\frac{w}{2}$, $v_{ff} = v_{cv} - \\frac{h}{2}$, $d_{ff} = d_{cv}$. Sollwerte im Abschnitt „Test in the simulator“."),
      ctx.code.show({ file: "cv_control.cpp", from: "PrVector3 current_s_opencvf;", lines: 11, mark: ["current_s_opencvf[2] = 2*crcl.radius;", "PrVector3 error_s_ff"], title: "controlRobot: Merkmal, Soll und Fehler" })
    );
    update();
  },
};

export default {
  id: "k11",
  title: "Assignment 3 im Überblick",
  kurz: "Kamera an der Hand, ein Kreis als Ziel",
  aufgabe: "–",
  steps: [STEP_ZIEL, STEP_BEGRIFFE, STEP_MERKMAL, ...STEPS_MITTE, ...STEPS_ENDE],
};
