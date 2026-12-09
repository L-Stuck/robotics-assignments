// Chapter 17, steps 3-4: derivative with respect to time, and the camera moves instead of the circle.
import { stageCanvas, animate, label, arrow, splitBoxes, caption, SHAPE } from "./16-kamera-helfer.js";
import { feature, drawScene, drawFeatureMotion } from "./17-helfer.js";
import { B3C } from "./17-schritte-a.js";

// ---------------------------------------------------------------------------
export const ableitung = {
  id: "ableitung",
  title: "Schritt 2: Ableitung nach der Zeit",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const q = [0.08, -0.04, 0.6];
    const dq = [-0.1, 0, -0.1];
    const rates = () => {
      const z2 = q[2] * q[2];
      return [(f * (q[2] * dq[0] - q[0] * dq[2])) / z2, (f * (q[2] * dq[1] - q[1] * dq[2])) / z2, (-f * D * dq[2]) / z2];
    };
    const view = stageCanvas(ctx, (g, w, h) => {
      const r = rates();
      drawScene(g, V, ui, { x: 0, y: 0, w, h }, q, {
        title: "Der Kreis bewegt sich mit q̇ (Pfeil: Weg in 0.5 s)",
        extra: (g2, sc, s) => drawFeatureMotion(g2, sc, s, r),
      });
    });
    const live = ui.tex("", { display: true });
    const table = ui.valueTable({ head: ["", "$\\dot u$", "$\\dot v$", "$\\dot d$"], rows: [], digits: 2 });
    function update() {
      const r = rates();
      const n = ui.num;
      live.set(`\\begin{aligned} \\dot u &= f\\,\\frac{q_z \\dot q_x - q_x \\dot q_z}{q_z^2} = ${f} \\cdot \\frac{${n(q[2])} \\cdot (${n(dq[0])}) - ${n(q[0])} \\cdot (${n(dq[2])})}{${n(q[2])}^2} = ${n(r[0], 2)}\\,\\tfrac{\\text{px}}{\\text{s}} \\\\ \\dot d &= -\\frac{f\\,D}{q_z^2}\\,\\dot q_z = -\\frac{${f} \\cdot ${n(D, 4)}}{${n(q[2])}^2} \\cdot (${n(dq[2])}) = ${n(r[2], 2)}\\,\\tfrac{\\text{px}}{\\text{s}} \\end{aligned}`);
      const h = 1e-6;
      const s0 = feature(V, q), s1 = feature(V, V.add(q, V.scale(dq, h)));
      table.setRows([["Formel", ...r], ["Differenzenquotient $\\frac{s(t + h) - s(t)}{h}$", ...V.scale(V.sub(s1, s0), 1 / h)]]);
      view.redraw();
    }
    const cols = [C.axisX, C.axisY, C.axisZ];
    const sl = ["\\dot q_x", "\\dot q_y", "\\dot q_z"].map((n, i) => ui.slider({ label: n, min: -0.3, max: 0.3, step: 0.01, value: dq[i], unit: "m/s", color: cols[i], onInput: (x) => { dq[i] = x; update(); } }));

    ctx.text.append(
      ui.p("<b>Schritt 2:</b> Der Kreis bewegt sich im Kamera-Frame mit $\\dot q = (\\dot q_x, \\dot q_y, \\dot q_z)$. Wie schnell ändern sich $u$, $v$, $d$? Leite nach der Zeit ab. Für $u$ und $v$ brauchst du die Quotientenregel (quotient rule) $\\left(\\frac{a}{b}\\right)' = \\frac{a' b - a b'}{b^2}$:"),
      ui.tex("\\dot u = f\\,\\frac{q_z \\dot q_x - q_x \\dot q_z}{q_z^2}, \\quad \\dot v = f\\,\\frac{q_z \\dot q_y - q_y \\dot q_z}{q_z^2}, \\quad \\dot d = -\\frac{f\\,D}{q_z^2}\\,\\dot q_z", { display: true }),
      ...sl,
      ui.quiz({
        question: "Der Kreis kommt näher ($\\dot q_z < 0$). Welches Vorzeichen hat $\\dot d$?",
        options: ["Positiv, $d$ wächst", "Negativ, $d$ schrumpft", "$\\dot d = 0$"],
        correct: 0,
        hints: ["", "Schau auf das Minus in $\\dot d = -\\frac{fD}{q_z^2}\\dot q_z$.", "$\\dot d$ hängt doch von $\\dot q_z$ ab."],
        explain: "Minus mal Minus: $\\dot d = -\\frac{fD}{q_z^2}\\,\\dot q_z > 0$. Ein näherer Kreis wird größer.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Schritt 2 live" }, live, table),
      ui.callout("bericht", B3C + ", Step 2: derivative with respect to time. Die drei Gleichungen stehen dort genau so."),
      ui.callout("beobachtung", "Gegenprobe der Lernumgebung: Der Differenzenquotient mit $h = 10^{-6}$ s stimmt mit der Formel überein.")
    );
    update();
  },
};

// ---------------------------------------------------------------------------
const C_VEL = "#8e44ad";

// top view (x down, z right), isotropic: camera with field of view and the circle seen edge-on
function drawTop(g, ui, V, box, cam, circle, { vCam = null, vCircle = null, title }) {
  const T = ui.themeColors();
  caption(g, ui, box, title);
  const zMin = -0.25, zMax = 1.0, xMax = 0.45;
  const sc = Math.min((box.w - 30) / (zMax - zMin), (box.h - 50) / (2 * xMax));
  const ox = box.x + 15 - zMin * sc + (box.w - 30 - (zMax - zMin) * sc) / 2;
  const oy = box.y + 30 + (box.h - 40) / 2;
  const P = (z, x) => [ox + z * sc, oy + x * sc];
  const half = Math.atan(V.CAM.width / 2 / V.CAM.f);
  const [cx, cy] = P(cam[1], cam[0]);
  g.save();
  g.strokeStyle = T.muted;
  g.lineWidth = 1;
  g.setLineDash([4, 4]);
  g.beginPath();
  g.moveTo(cx, cy); g.lineTo(cx + 0.9 * sc, cy - Math.tan(half) * 0.9 * sc);
  g.moveTo(cx, cy); g.lineTo(cx + 0.9 * sc, cy + Math.tan(half) * 0.9 * sc);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = T.text;
  g.fillRect(cx - 18, cy - 9, 18, 18);
  label(g, ui, "Kamera", cx - 9, cy + 20, T.text, { align: "center", size: 11 });
  const [a0, a1] = P(circle[1], circle[0] - V.CAM.D / 2);
  const [b0, b1] = P(circle[1], circle[0] + V.CAM.D / 2);
  g.strokeStyle = ui.themed(SHAPE);
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(a0, a1); g.lineTo(b0, b1); g.stroke();
  label(g, ui, "Kreis", b0 + 8, b1 + 6, ui.themed(SHAPE), { size: 11 });
  // velocity arrows show the way in 2 s
  const vel = ui.themed(C_VEL);
  if (vCam) {
    arrow(g, cx, cy, cx + 2 * vCam[1] * sc, cy + 2 * vCam[0] * sc, vel, 2.2, 9);
    label(g, ui, "v", cx + 2 * vCam[1] * sc + 6, cy + 2 * vCam[0] * sc + 6, vel, { bold: true });
  }
  if (vCircle) {
    const mx = (a0 + b0) / 2, my = (a1 + b1) / 2;
    arrow(g, mx, my, mx + 2 * vCircle[1] * sc, my + 2 * vCircle[0] * sc, vel, 2.2, 9);
    label(g, ui, "−v", mx + 2 * vCircle[1] * sc + 6, my + 2 * vCircle[0] * sc - 8, vel, { bold: true });
  }
  arrow(g, box.x + 14, box.y + 28, box.x + 44, box.y + 28, T.axisZ, 1.4, 6);
  arrow(g, box.x + 14, box.y + 28, box.x + 14, box.y + 56, T.axisX, 1.4, 6);
  label(g, ui, "z", box.x + 48, box.y + 28, T.axisZ, { size: 11 });
  label(g, ui, "x", box.x + 20, box.y + 54, T.axisX, { size: 11 });
  g.restore();
}

// ---------------------------------------------------------------------------
export const kamerabewegung = {
  id: "kamerabewegung",
  title: "Schritt 3: Die Kamera bewegt sich",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const { f, D } = V.CAM;
    const CIRCLE = [0.05, 0.6];               // circle in the world, top view: (x, z)
    const st = { t: 0, v: [0.15, 0, 0.1] };   // camera velocity (vx, vy, vz)
    let cancel = null;
    const qNow = () => [CIRCLE[0] - st.v[0] * st.t, 0, CIRCLE[1] - st.v[2] * st.t];
    const view = stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.5);
      const cam = [st.v[0] * st.t, st.v[2] * st.t];
      const q = qNow();
      drawTop(g, ui, V, a, cam, CIRCLE, { vCam: [st.v[0], st.v[2]], title: "Welt von oben: der Kreis steht still (Pfeil: Weg in 2 s)" });
      drawTop(g, ui, V, b, [0, 0], [q[0], q[2]], { vCircle: [-st.v[0], -st.v[2]], title: "Sicht der Kamera: q̇ = −v" });
    });
    const live = ui.tex("", { display: true });
    const result = ui.tex("", { display: true });
    function update() {
      const q = qNow();
      const n = ui.num;
      const [u] = V.project(q);
      live.set(`\\dot q = -v: \\quad \\dot q_x = ${n(-st.v[0])}, \\quad \\dot q_y = ${n(-st.v[1])}, \\quad \\dot q_z = ${n(-st.v[2])}\\ \\tfrac{\\text{m}}{\\text{s}}`);
      result.set(`\\begin{aligned} \\dot u &= -\\frac{f}{z}\\,v_x + \\frac{u}{z}\\,v_z = -\\frac{${f}}{${n(q[2])}} \\cdot ${n(st.v[0])} + \\frac{${n(u, 1)}}{${n(q[2])}} \\cdot ${n(st.v[2])} = ${n((-f / q[2]) * st.v[0] + (u / q[2]) * st.v[2], 1)}\\,\\tfrac{\\text{px}}{\\text{s}} \\\\ \\dot d &= \\frac{f\\,D}{z^2}\\,v_z = ${n(((f * D) / (q[2] * q[2])) * st.v[2], 1)}\\,\\tfrac{\\text{px}}{\\text{s}} \\end{aligned}`);
      view.redraw();
    }
    const tSl = ui.slider({ label: "t", min: 0, max: 1.5, step: 0.01, value: 0, unit: "s", color: C.desired, onInput: (x) => { st.t = x; update(); } });
    const mk = (i, name, col) => ui.slider({ label: name, min: -0.3, max: 0.3, step: 0.01, value: st.v[i], unit: "m/s", color: col, onInput: (x) => { st.v[i] = x; update(); } });
    const play = () => {
      if (cancel) cancel();
      cancel = animate(ctx, 2500, (k) => { st.t = 1.5 * k; tSl.set(st.t); update(); });
    };

    ctx.text.append(
      ui.p("<b>Schritt 3:</b> In Wirklichkeit bewegt sich nicht der Kreis, sondern die Kamera, mit $(v_x, v_y, v_z)$ und ohne Drehung. Von der Kamera aus gesehen bewegt sich der Kreis dann genau entgegengesetzt. Das Tutorial schreibt allgemein $\\dot q = -\\Omega \\times q - v$; hier ist $\\Omega = 0$, also $\\dot q = -v$."),
      ui.p("Spiel die Bewegung ab und vergleich die beiden Ansichten. Danach setzt du $\\dot q = -v$ in Schritt 2 ein und ersetzt $q_x / q_z = u / f$, $q_y / q_z = v / f$."),
      mk(0, "v_x", C.axisX), mk(2, "v_z", C.axisZ), tSl,
      ui.buttons(ui.button("Abspielen", play, { variant: "primary" })),
      ui.quiz({
        question: "Die Kamera fährt mit $v_x = 0.1$ m/s nach rechts. Wie bewegt sich der Kreis im Kamera-Frame?",
        options: ["$\\dot q_x = -0.1$ m/s", "$\\dot q_x = +0.1$ m/s", "$\\dot q_x = 0$, er steht ja still"],
        correct: 0,
        hints: ["", "Das wäre richtig, wenn sich der Kreis selbst bewegen würde.", "In der Welt steht er still, aber nicht relativ zur Kamera."],
        explain: "$\\dot q = -v$. Eingesetzt in $\\dot u = f(q_z \\dot q_x - q_x \\dot q_z)/q_z^2$ gibt das $\\dot u = -\\frac{f}{z} v_x + \\frac{u}{z} v_z$.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Einsetzen live" }, live, result),
      ui.callout("bericht", [
        B3C + ", Step 3: „The circle does not move. If the camera moves with the velocity $(v_x, v_y, v_z)$ and does not rotate, the circle moves in the camera frame with the opposite velocity.“ Ergebnis:",
        ui.tex("\\dot u = -\\frac{f}{z}\\,v_x + \\frac{u}{z}\\,v_z, \\quad \\dot v = -\\frac{f}{z}\\,v_y + \\frac{v}{z}\\,v_z, \\quad \\dot d = \\frac{f\\,D}{z^2}\\,v_z", { display: true }),
      ]),
      ui.callout("merke", "Warum darf man $q_x / q_z$ durch $u / f$ ersetzen? Das ist Schritt 1 umgestellt: $u = f\\,q_x / q_z$. So stehen in $J_I$ nur Größen, die der Code kennt: $u$, $v$ aus dem Bild, $z$ aus <code>estimateCircleDepth</code>.")
    );
    update();
  },
};
