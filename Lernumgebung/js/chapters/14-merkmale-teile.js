// Chapter 14, steps 3 to 7: one point (underconstrained), three points (singular on a line),
// four points (least squares), our circle (3 x 3) and the table of the report.
import * as S from "./14-szene.js";
import { drawImage, drawArrow, imageFrame, POINT_COLORS, DOF_COLORS, imageStage, animator } from "./14-zeichnen.js";
import { STEPS_C } from "./14-merkmale-schluss.js";

// small rotation update R * exp([w] dt) (Rodrigues), used to move the camera in the top view
function rotate(R, w, dt) {
  const ang = Math.hypot(w[0], w[1], w[2]) * dt;
  if (ang < 1e-12) return R;
  const k = w.map((x) => (x * dt) / ang);
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  const E = [
    [c + k[0] * k[0] * t, k[0] * k[1] * t - k[2] * s, k[0] * k[2] * t + k[1] * s],
    [k[1] * k[0] * t + k[2] * s, c + k[1] * k[1] * t, k[1] * k[2] * t - k[0] * s],
    [k[2] * k[0] * t - k[1] * s, k[2] * k[1] * t + k[0] * s, c + k[2] * k[2] * t],
  ];
  return S.matMul(R, E);
}
const ID3 = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// top view of the scene (world x to the right, world z = viewing direction upwards)
function drawTopView(g, x0, y0, w, h, ui, cam, world) {
  const T = ui.themeColors();
  g.fillStyle = T.bg;
  g.fillRect(x0, y0, w, h);
  g.strokeStyle = T.frame;
  g.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  const sc = Math.min(w / 0.5, h / 0.75);
  const P = (x, z) => [x0 + w / 2 + x * sc, y0 + h - 18 - (z + 0.05) * sc];
  g.font = "12px sans-serif";
  g.fillStyle = T.muted;
  g.fillText("Blick von oben", x0 + 6, y0 + 15);
  world.forEach((p, i) => {
    const [px, py] = P(p[0], p[2]);
    g.fillStyle = ui.themed(POINT_COLORS[i]);
    g.beginPath();
    g.arc(px, py, 5, 0, 2 * Math.PI);
    g.fill();
  });
  const [sx, sy] = P(0, 0);
  g.strokeStyle = T.muted;
  g.setLineDash([3, 3]);
  g.beginPath();
  g.arc(sx, sy, 6, 0, 2 * Math.PI);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = T.muted;
  g.fillText("Start", sx + 9, sy + 14);
  const [cx, cy] = P(cam.t[0], cam.t[2]);
  const zx = cam.R[0][2], zz = cam.R[2][2];
  const xx = cam.R[0][0], xz = cam.R[2][0];
  const L = 0.09 * sc, half = 0.05 * sc;
  g.fillStyle = ui.themed("#7a7a7a");
  g.globalAlpha = 0.35;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + L * zx + half * xx, cy - L * zz - half * xz);
  g.lineTo(cx + L * zx - half * xx, cy - L * zz + half * xz);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
  drawArrow(g, cx, cy, cx + L * 1.3 * zx, cy - L * 1.3 * zz, T.axisZ, { width: 2, head: 7 });
  drawArrow(g, cx, cy, cx + L * 0.8 * xx, cy - L * 0.8 * xz, T.axisX, { width: 2, head: 7 });
  g.fillStyle = T.text;
  g.fillText("Kamera", cx - 22, cy - L * 1.3 - 6);
}

const MOTIONS = {
  vx: { label: "A: $v_x$", p: [0.05, 0, 0, 0, 0, 0] },
  wy: { label: "B: $\\omega_y$", p: [0, 0, 0, 0, 0.1, 0] },
  vz: { label: "C: $v_z$", p: [0, 0, 0.1, 0, 0, 0] },
  wz: { label: "D: $\\omega_z$", p: [0, 0, 0, 0, 0, 0.3] },
};

const stepEinPunkt = {
  id: "einpunkt",
  title: "Ein Punkt: zu wenige Gleichungen",
  mount(ctx) {
    const { ui } = ctx;
    const world = [[0, 0, 0.5]];
    const state = { motion: "vx", cam: { R: ID3(), t: [0, 0, 0] }, trail: [], time: 0 };
    const pointsCam = () => world.map((p) => S.matVec(S.transpose(state.cam.R), p.map((v, i) => v - state.cam.t[i])));
    const view = imageStage(ctx, (g, w, h) => {
      const side = w / h > 1.25;
      const iw = side ? w * 0.6 : w, ih = side ? h : h * 0.6;
      const pts = pointsCam();
      const sd = S.matVec(S.stackJacobian(pts), MOTIONS[state.motion].p);
      drawImage(g, iw, ih, ui, { points: pts, arrows: [sd], trails: [state.trail], note: "Kamerabild" });
      if (side) drawTopView(g, iw + 4, 8, w - iw - 12, h - 16, ui, state.cam, world);
      else drawTopView(g, 8, ih + 4, w - 16, h - ih - 12, ui, state.cam, world);
    });
    const table = ui.valueTable({ head: ["", "Wert"], rows: [] });
    const update = () => {
      const pts = pointsCam();
      const p = MOTIONS[state.motion].p;
      const sd = S.matVec(S.stackJacobian(pts), p);
      table.setRows([
        ["$\\dot p_c$ (Kamera)", `$(${p.map((x) => ui.num(x)).join(",\\ ")})$`],
        ["$\\dot s$ (Bild) [px/s]", `$(${sd.map((x) => ui.num(x, 1)).join(",\\ ")})$`],
      ]);
      view.redraw();
    };
    const anim = animator(ctx, (dt) => {
      const p = MOTIONS[state.motion].p;
      state.cam.t = state.cam.t.map((v, i) => v + dt * S.matVec(state.cam.R, p.slice(0, 3))[i]);
      state.cam.R = rotate(state.cam.R, p.slice(3), dt);
      state.trail.push(S.project(pointsCam()[0]));
      state.time += dt;
      update();
      return state.time < 1.5;
    });
    const play = () => {
      anim.stop();
      state.cam = { R: ID3(), t: [0, 0, 0] };
      state.trail = [];
      state.time = 0;
      anim.start();
    };
    const sel = ui.segmented({
      options: Object.entries(MOTIONS).map(([value, m]) => ({ value, label: m.label })),
      value: state.motion,
      onChange: (v) => { state.motion = v; play(); },
    });
    ctx.text.append(
      ui.p("Ein Punkt liefert nur zwei Gleichungen $\\dot s = J_I \\dot p_c$, die Kamera hat aber sechs Unbekannte. Spiel die Bewegungen A bis D ab und vergleich das Kamerabild mit dem Blick von oben."),
      sel,
      ui.buttons(ui.button("Nochmal abspielen", play, { variant: "primary" })),
      ui.predict({
        question: "A verschiebt die Kamera nach rechts, B dreht sie nach rechts. Kann man A und B im Bild unterscheiden?",
        options: ["Ja, man sieht den Unterschied", "Nein, im Bild sieht beides gleich aus"],
        correct: 1,
        answer: "Der Punkt läuft in A und B gleich. Bei C (auf den Punkt zu) und D (um den Sehstrahl drehen) bewegt er sich gar nicht. Ein Punkt sieht also nur 2 von 6 Richtungen.",
      }),
      ui.quiz({
        question: "Wie viele Freiheitsgrade kann man mit einem Punkt regeln?",
        options: ["2", "3", "6"],
        correct: 0,
        hints: ["", "Die Tiefe sieht man an einem Punkt nicht (C bewegt ihn nicht).", "Dafür bräuchte man 6 unabhängige Gleichungen."],
        explain: "2 Gleichungen für 6 Unbekannte: unterbestimmt (underconstrained). Man kann z. B. die Bewegung parallel zur Bildebene regeln.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Zähler" }, ui.tex("\\underbrace{2}_{\\text{Gleichungen}} < \\underbrace{6}_{\\text{Unbekannte}} \\;\\Rightarrow\\; J_I \\in \\mathbb{R}^{2\\times 6}\\ \\text{unterbestimmt}", { display: true }), table),
      ui.callout("bericht", "Bericht A3, Teil B, Task 1, Spalte <i>One point</i>: „Underconstrained: 2 equations for 6 unknowns.“ Nachteil: Abstand und Orientierung lassen sich nicht regeln, und die Tiefe in $J_I$ kann man an einem Punkt nicht messen. Vorteil: sehr einfach (Schwerpunkt eines Farbflecks)."),
      ui.callout("beobachtung", "Der Blick von oben ist eine vereinfachte Skizze dieser Lernumgebung: Punkt 0.5 m vor der Kamera, $\\omega_y = v_x / q_z$ gewählt, damit A und B gleich aussehen.")
    );
    play();
  },
};

export const STEPS_B = [stepEinPunkt, ...STEPS_C];
