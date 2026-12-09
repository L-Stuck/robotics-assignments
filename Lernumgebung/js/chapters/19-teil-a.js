// Chapter 19, steps 1-4: one pass of controlRobot, a third per round, why a limit, the limit in the code.
import { scene3d, drawBase, drawSphere, vecText, vecTex, matTex, subText } from "./18-szene.js";

const CODE = "cv_control.cpp";

// draws the 320 x 240 camera image centred into a w x h box; returns the transform for pointer input
export function drawCamBox(V, g, w, h, opts) {
  const s = Math.min(w / V.CAM.width, h / V.CAM.height);
  const ox = (w - V.CAM.width * s) / 2, oy = (h - V.CAM.height * s) / 2;
  g.save();
  g.translate(ox, oy);
  g.scale(s, s);
  V.drawCameraView(g, opts);
  if (opts.desired) {
    // desired feature: dashed circle with the desired diameter in the image centre
    g.strokeStyle = "#7a7a7a";
    g.setLineDash([4, 3]);
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(V.CAM.width / 2, V.CAM.height / 2, V.CAM.dDesired / 2, 0, 2 * Math.PI);
    g.stroke();
  }
  g.restore();
  return { s, ox, oy };
}

// end-effector position (wall orientation) at which the circle of `plane` appears at (u, v) with diameter d
export function eeForCircle(V, u, v, d, plane = V.PLANE_DEFAULT) {
  const z = V.depthFromDiameter(d);
  const pc = [((u - V.CAM.width / 2) * z) / V.CAM.f, ((v - V.CAM.height / 2) * z) / V.CAM.f, z];
  const R = V.cameraPose([0, 0, 0], V.WALL_QUAT).R;
  const camPos = V.sub(V.circleCenterWorld(plane), V.mul3(R, pc));
  const Ree = V.quatToR(V.WALL_QUAT);
  return V.add(camPos, V.scale([Ree[0][2], Ree[1][2], Ree[2][2]], V.CAMERA_OFFSET));
}

// rows of the walk through controlRobot: [label, formula (TeX), value(r) -> TeX/text, code anchor]
const ROWS = [
  ["Kreis im Bild", "s = (u, v, d)", (r, ui) => vecText(ui, r.sCurrentCv, 1) + " px", "current_s_opencvf[2] = 2*crcl.radius;"],
  ["Feature-Frame", "s - (160, 120, 0)", (r, ui) => vecText(ui, r.sCurrent, 1) + " px", "transformFromOpenCVFToFF(current_s_opencvf, current_s_ff);"],
  ["Fehler", "e = s_d - s", (r, ui) => vecText(ui, r.error, 1) + " px", "PrVector3 error_s_ff = desired_s_ff - current_s_ff;"],
  ["Tiefe", "z = fD/d", (r, ui) => ui.fmt(r.z) + " m", "float z = estimateCircleDepth("],
  ["Bild-Jacobi", "J_I(u, v, z)", (r, ui) => "$" + matTex(ui, r.J, 0) + "$", "getImageJacobianCFToFF(Jv, current_s_ff[0]"],
  ["Merkmal soll", "\\dot s = e / t_0", (r, ui) => vecText(ui, r.vFeature, 0) + " px/s", "PrVector3 vel_f_ff = error_s_ff / t0;"],
  ["Kamera", "{}^{C}v = J_I^{-1}\\dot s", (r, ui) => vecText(ui, r.vCam) + " m/s", "PrVector3 vel_ee_cf = Jv_inv*vel_f_ff;"],
  ["Endeffektor", "{}^{EE}v = (-v_y, v_x, v_z)", (r, ui) => vecText(ui, r.vEE) + " m/s", "transformVelocityFromCFToEEF(vel_ee_cf, vel_ee_eef);"],
  ["Basis", "{}^{0}v = {}^{0}_{EE}R\\,{}^{EE}v", (r, ui) => vecText(ui, r.vBase) + " m/s", "transformVelocityFromEEFToBF(x, vel_ee_eef, vel_ee_bf);"],
  ["Schritt", "{}^{0}v\\,\\Delta t", (r, ui) => vecText(ui, r.step, 3) + " m", "PrVector3 step_ee_bf = vel_ee_bf * dt;"],
  ["Ziel", "p = x + \\text{Schritt}", (r, ui) => vecText(ui, r.wanted, 3) + " m", "desired_ee_pose_bf[0] += step_ee_bf[0];"],
  ["Grenze", "\\lVert p\\rVert \\le 0.85\\,?", (r, ui) => ui.fmt(r.distance, 3) + " m" + (r.limited ? " → begrenzt" : " → frei"), "if (distance_to_base > WORKSPACE_RADIUS)"],
  ["Befehl", "\\texttt{goto}", (r) => '<code style="white-space: normal; word-break: break-word">' + r.cmd + "</code>", 'sprintf(cmdbuf,"goto'],
];

// ---------------------------------------------------------------------------
export const stepAblauf = {
  id: "ablauf",
  title: "Eine Runde von controlRobot, Zeile für Zeile",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const st = { u: 200, v: 100, d: 45, row: 0 };
    const state = () => {
      const x = eeForCircle(V, st.u, st.v, st.d);
      return { x, r: V.controlStep({ circle: { u: st.u, v: st.v, d: st.d }, x }) };
    };
    let tf = null;
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const { x, r } = state();
        tf = drawCamBox(V, g, w, h, {
          eePos: x,
          detected: { u: st.u, v: st.v, d: st.d },
          desired: true,
          text: [`u=${st.u.toFixed(0)} v=${st.v.toFixed(0)} d=${st.d.toFixed(0)}`, { text: r.limited ? "workspace limit" : "", color: "#e00000" }],
        });
        const T = ui.themeColors();
        subText(g, "Kreis mit der Maus ziehen · grau gestrichelt: Soll", w - 6, h - 10, { color: T.muted, size: 11, align: "right" });
      },
    });
    const stage = ctx.stage.custom();
    stage.append(view);
    ctx.onLeave(() => view.destroy());

    // drag the circle in the image
    let dragging = false;
    const toImage = (ev) => {
      const [px, py] = view.toLocal(ev);
      return [(px - tf.ox) / tf.s, (py - tf.oy) / tf.s];
    };
    const moveTo = (ev) => {
      const [u, v] = toImage(ev);
      st.u = Math.max(20, Math.min(300, u));
      st.v = Math.max(20, Math.min(220, v));
      update();
    };
    view.canvas.addEventListener("pointerdown", (ev) => {
      if (!tf) return;
      dragging = true;
      view.canvas.setPointerCapture(ev.pointerId);
      moveTo(ev);
    });
    view.canvas.addEventListener("pointermove", (ev) => dragging && moveTo(ev));
    view.canvas.addEventListener("pointerup", () => (dragging = false));

    const table = ui.valueTable({ head: ["", "Rechnung", "Wert"], rows: [] });
    const codeBox = ui.h("div");
    const showCode = () => {
      codeBox.textContent = "";
      codeBox.append(ctx.code.show({ file: CODE, from: "void controlRobot", mark: [ROWS[st.row][3]], maxHeight: 230, title: `Zeile ${st.row + 1} von ${ROWS.length}: ${ROWS[st.row][0]}` }));
    };
    const update = () => {
      const { r } = state();
      table.setRows(ROWS.map((row, i) => [(i === st.row ? "▶ " : "") + row[0], "$" + row[1] + "$", row[2](r, ui)]));
      [...table.tBodies[0].rows].forEach((tr, i) => (tr.style.background = i === st.row ? "var(--hl)" : ""));
      view.redraw();
    };
    const go = (k) => {
      st.row = (st.row + k + ROWS.length) % ROWS.length;
      update();
      showCode();
    };
    const sD = ui.slider({ label: "d", min: 26, max: 100, step: 1, value: st.d, unit: "px", digits: 0, color: ui.COLORS.desired, onInput: (v) => { st.d = v; update(); } });

    ctx.text.append(
      ui.p("Hier läuft <b>eine</b> Runde der Bildschleife (10 Hz). Zieh den Kreis im Kamerabild und ändere seinen Durchmesser $d$. Auf der Tafel stehen alle Zwischenwerte von <code>controlRobot</code>, mit „Zeile →“ gehst du Zeile für Zeile durch den Quelltext."),
      sD,
      ui.buttons(ui.button("← Zeile", () => go(-1), { variant: "small" }), ui.button("Zeile →", () => go(1), { variant: "primary" })),
      ui.callout("beobachtung", "Die Lernumgebung legt den Endeffektor so, dass der Kreis genau dort im Bild erscheint (Blick zur Wand). Gerechnet wird mit <code>vision.controlStep</code>, denselben Formeln wie im Code."),
      ui.quiz({
        question: "Der Kreis ist genau in der Bildmitte, aber zu klein ($d = 40$ px). In welche Richtung im Kamera-Frame fährt die Kamera?",
        options: ["$+Z_c$, auf die Wand zu", "$-Z_c$, von der Wand weg", "gar nicht, $u$ und $v$ stimmen ja"],
        correct: 0,
        hints: ["", "Ein kleiner Kreis heißt: zu weit weg.", "Der Fehler in $d$ ist nicht null: $e_d = 55 - 40 = 15$ px."],
        explain: "Zu klein = zu weit weg. $e_d > 0$, und über $J_{33} = fD/z^2$ wird daraus $v_z > 0$: die Kamera fährt auf den Kreis zu.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      table,
      codeBox,
      ui.callout("bericht", "Bericht A3, Teil B: Tasks 2 (b), 3, 4 und 5 sind genau diese Zeilen. Die Werte $t_0 = 0.3$ s und $\\Delta t = 0.1$ s kommen aus <code>initVisualServoing</code>.")
    );
    update();
    showCode();
  },
};

// ---------------------------------------------------------------------------
export const stepDrittel = {
  id: "drittel",
  title: "Ein Drittel pro Runde",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const DUR = 4;
    const st = { t0: 0.3, t: 0, sim: null };
    const run = () => (st.sim = V.simulate({ follow: 1, duration: DUR, gainScale: V.CAM.t0 / st.t0 }));
    run();
    const at = (t) => Math.max(0, Math.min(st.sim.t.length - 1, Math.floor(t / V.CAM.dt + 1e-9))) // the player may report a tiny negative time;

    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const i = at(st.t);
        const s = st.sim;
        drawCamBox(V, g, w, h, {
          eePos: s.x[i],
          desired: true,
          detected: s.found[i] ? { u: s.u[i], v: s.v[i], d: s.d[i] } : null,
          text: [`Runde ${i}: u=${s.u[i].toFixed(0)} v=${s.v[i].toFixed(0)} d=${s.d[i].toFixed(0)}`],
        });
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const err = (arr, ref) => arr.map((a) => (Number.isFinite(a) ? a - ref : NaN));
    const pl = ctx.plot.create({
      height: 210,
      xLabel: "t [s]",
      yLabel: "Fehler [px]",
      series: [
        { id: "u", label: "u − 160", color: C.joint[0], x: st.sim.t, y: err(st.sim.u, 160) },
        { id: "v", label: "v − 120", color: C.joint[1], x: st.sim.t, y: err(st.sim.v, 120) },
        { id: "d", label: "d − 55", color: C.desired, x: st.sim.t, y: err(st.sim.d, 55) },
      ],
      cursor: true,
      onCursor: (t) => player.seek(t),
    });
    const live = ui.tex("", { display: true });
    const table = ui.valueTable({ head: ["Runde", "$u - 160$", "Verhältnis zur Runde davor"], rows: [] });
    const refresh = () => {
      ["u", "v", "d"].forEach((k, j) => pl.setData(k, st.sim.t, err(st.sim[k], [160, 120, 55][j])));
      const q = V.CAM.dt / st.t0;
      live.set(`\\text{Schritt} = \\dot p\\,\\Delta t,\\quad \\dot s = \\frac{e}{t_0} \\;\\Rightarrow\\; \\frac{\\Delta t}{t_0} = \\frac{0.1}{${ui.num(st.t0)}} = ${ui.num(q)},\\quad e_{neu} \\approx (1 - ${ui.num(q)})\\,e = ${ui.num(1 - q)}\\,e`);
      const e = err(st.sim.u, 160);
      table.setRows([0, 1, 2, 3].map((i) => [String(i), ui.fmt(e[i], 1), i ? ui.fmt(e[i] / e[i - 1]) : "–"]));
      view.redraw();
    };
    const player = ui.player({ t0: 0, t1: DUR, onTime: (t) => { st.t = t; pl.setCursor(t); view.redraw(); } });
    ctx.onLeave(() => player.pause());
    const sT0 = ui.slider({ label: "t_0", min: 0.04, max: 0.6, step: 0.01, value: st.t0, unit: "s", color: C.force, onInput: (v) => { st.t0 = v; run(); refresh(); player.seek(0); } });

    ctx.text.append(
      ui.p("In jeder Runde ($\\Delta t = 0.1$ s) fährt der Roboter den Schritt $\\dot p\\,\\Delta t$. Weil $\\dot s = e/t_0$ ist, soll das Bild in dieser Zeit den Anteil $\\Delta t / t_0$ des Fehlers aufholen. Mit $t_0 = 0.3$ s ist das <b>ein Drittel</b>. Spiel den Ablauf ab und lies die Verhältnisse in der Tabelle."),
      player,
      sT0,
      ui.predict({
        question: "Was passiert, wenn du $t_0$ auf $0.05$ s verkleinerst ($\\Delta t / t_0 = 2$)?",
        options: ["noch schneller und genauso ruhig", "der Kreis springt jede Runde über die Mitte hinaus", "es wird langsamer"],
        correct: 1,
        answer: "Der Schritt ist doppelt so groß wie der Fehler: Der Kreis landet jede Runde auf der anderen Seite, das Bild schwingt. Noch kleineres $t_0$ macht es instabil. Bei $t_0 = \\Delta t = 0.1$ s ist der Fehler im Modell nach zwei Runden fast weg, ohne zu schwingen.",
        onReveal: () => { st.t0 = 0.05; sT0.set(0.05); run(); refresh(); player.seek(0); player.play(); },
      }),
      ui.callout("beobachtung", "Vereinfachtes Modell (<code>vision.simulate</code>): ein idealer Roboter, der jeden Befehl vor dem nächsten Bild ganz ausführt. Der echte Roboter hinkt hinterher; in der Aufnahme dauert es etwa 2 s, bis der Kreis mittig ist."),
      ui.quiz({
        question: "Welcher Anteil des Fehlers wird pro Runde abgebaut ($t_0 = 0.3$ s, $\\Delta t = 0.1$ s)?",
        options: ["ein Zehntel", "ein Drittel", "die Hälfte", "der ganze Fehler"],
        correct: 1,
        hints: ["$0.1$ ist $\\Delta t$ allein, teile durch $t_0$.", "", "Das wäre $t_0 = 0.2$ s.", "Das wäre $t_0 = \\Delta t$."],
        explain: "$\\Delta t / t_0 = 0.1 / 0.3 = 1/3$. Der Fehler schrumpft pro Runde etwa auf zwei Drittel.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      pl.el,
      live,
      table,
      ctx.code.show({ file: CODE, from: "void initVisualServoing", mark: ["t0 = 0.3;", "dt = _dt;"] }),
      ctx.code.show({ file: CODE, from: "PrVector3 vel_f_ff = error_s_ff / t0;", lines: 14, mark: ["PrVector3 vel_f_ff = error_s_ff / t0;", "PrVector3 step_ee_bf = vel_ee_bf * dt;"] })
    );
    refresh();
  },
};

// ---------------------------------------------------------------------------
// two-link sketch (upper arm and forearm of the Puma) reaching out to the distance r
const L1 = 0.4318, L2 = 0.4331;
function armFor(r) {
  const c = Math.max(-1, Math.min(1, (r * r - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
  const th2 = Math.acos(c); // elbow angle, 0 = stretched
  const dir = -0.35; // direction of the target from the shoulder [rad]
  const th1 = dir + Math.atan2(L2 * Math.sin(th2), L1 + L2 * Math.cos(th2));
  const elbow = [L1 * Math.cos(th1), L1 * Math.sin(th1)];
  const hand = [r * Math.cos(dir), r * Math.sin(dir)];
  return { th2, elbow, hand, det: L1 * L2 * Math.sin(th2) };
}

export const stepGrenzeWarum = {
  id: "grenze-warum",
  title: "Warum eine Grenze?",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const st = { r: 0.6 };
    const view = ui.canvas({
      fill: true,
      draw(g, w, h) {
        const T = ui.themeColors();
        const s = Math.min(w / 2.1, h / 1.6);
        const ox = w * 0.3, oy = h * 0.42;
        const P = (p) => [ox + p[0] * s, oy - p[1] * s];
        const o = P([0, 0]);
        // sphere of the sheet and the reach of the two links
        g.lineWidth = 1.5;
        g.strokeStyle = T.warn;
        g.setLineDash([]);
        g.beginPath(); g.arc(o[0], o[1], V.WORKSPACE_RADIUS * s, 0, 2 * Math.PI); g.stroke();
        g.strokeStyle = T.muted;
        g.setLineDash([3, 4]);
        g.beginPath(); g.arc(o[0], o[1], (L1 + L2) * s, 0, 2 * Math.PI); g.stroke();
        g.setLineDash([]);
        subText(g, "Kugel 0.85 m", o[0] + 0.62 * s, o[1] - 0.62 * s, { color: T.warn, halo: T.halo, size: 12 });
        subText(g, "Reichweite L_1 + L_2", o[0] - 0.62 * s, o[1] - 0.66 * s, { color: T.muted, halo: T.halo, size: 12, align: "right" });
        const a = armFor(st.r);
        const e = P(a.elbow), hnd = P(a.hand);
        g.lineCap = "round";
        g.strokeStyle = ui.themed("#55606b");
        g.lineWidth = 10;
        g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(e[0], e[1]); g.lineTo(hnd[0], hnd[1]); g.stroke();
        g.fillStyle = T.text;
        for (const p of [o, e]) { g.beginPath(); g.arc(p[0], p[1], 5, 0, 2 * Math.PI); g.fill(); }
        g.fillStyle = st.r > V.WORKSPACE_RADIUS ? T.warn : T.actual;
        g.beginPath(); g.arc(hnd[0], hnd[1], 6, 0, 2 * Math.PI); g.fill();
        subText(g, "Schulter", o[0] - 8, o[1] + 16, { color: T.muted, size: 12, align: "right" });
        subText(g, "Ellbogen", e[0], e[1] - 16, { color: T.muted, halo: T.halo, size: 12, align: "center" });
        subText(g, "Skizze: zwei Glieder, ohne Handgelenk", 8, h - 10, { color: T.muted, size: 11 });
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const table = ui.valueTable({ head: ["", "Wert"], rows: [] });
    const update = () => {
      const a = armFor(st.r);
      const need = (0.1 * st.r) / Math.max(1e-9, a.det);
      table.setRows([
        ["Abstand $r$ [m]", st.r],
        ["Knick im Ellbogen $\\theta_2$ [rad]", a.th2],
        ["$\\det J = L_1 L_2 \\sin\\theta_2$ [m²]", ui.fmt(a.det, 3)],
        ["Ellbogen-Geschwindigkeit für 0.1 m/s nach außen [rad/s]", a.det < 1e-4 ? "∞" : ui.fmt(need)],
      ]);
      view.redraw();
    };
    const sR = ui.slider({ label: "r", min: 0.3, max: L1 + L2, step: 0.001, value: st.r, unit: "m", digits: 3, color: C.actual, onInput: (v) => { st.r = v; update(); } });

    ctx.text.append(
      ui.p("Was passiert, wenn der Kreis immer weiter weg rückt? Der Regler im Bild will einfach hinterher. Zieh die Hand nach außen."),
      sR,
      ui.predict({
        question: "Was passiert mit $\\det J$, wenn der Arm ganz gestreckt ist?",
        options: ["$\\det J$ wird 0", "$\\det J$ wird maximal", "$\\det J$ bleibt gleich"],
        correct: 0,
        answer: "Gestreckt ist $\\theta_2 = 0$, also $\\det J = 0$: eine <b>Singularität</b> (singularity), wie der gestreckte Arm in Assignment 2 (Kapitel 4: $\\det J = -L_1 L_2 c_2$). Um nach außen zu fahren, bräuchte der Ellbogen eine unendlich große Geschwindigkeit. Der Regler des Roboters wird dort unbrauchbar.",
        onReveal: () => { st.r = L1 + L2 - 0.001; sR.set(st.r); update(); },
      }),
      ui.callout("beobachtung", "Die Skizze nimmt nur Oberarm (0.4318 m) und Unterarm (0.4331 m) des Puma aus Assignment 2. Handgelenk und Werkzeug fehlen; die Zahlen zeigen die Richtung, nicht die genaue Grenze des Simulators."),
      ui.quiz({
        question: "Warum begrenzt <code>controlRobot</code> das Ziel auf eine Kugel mit 0.85 m?",
        options: ["Damit der Arm nicht in die gestreckte, singuläre Stellung kommt", "Damit der Kreis im Bild bleibt", "Weil die Kamera nur 0.85 m weit sieht"],
        correct: 0,
        hints: ["", "Die Grenze kümmert sich nicht um das Bild, nur um die Position.", "Die Kamera sieht den Kreis auch bei $d = 26$ px noch (Aufnahme, Bericht)."],
        explain: "Das Blatt gibt die Kugel vor, und der Kommentar im Code nennt den Grund: „keeps the arm away from the singularity of the fully stretched arm“.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      table,
      ui.callout("bericht", "Bericht A3, Teil B, Task 5: Kugel mit $R = 0.85$ m um den Ursprung des Basis-Frames (Vorgabe des Blatts)."),
      ctx.code.show({ file: CODE, from: "// Workspace limitation:", lines: 3, mark: ["This keeps the arm away from the singularity"] })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const sphereFit = (R = 0.85) => [[R, 0, 0], [-R, 0, 0], [0, R, 0], [0, -R, 0], [0, 0, R], [0, 0, -R], [0, -1.05, 0]];

export const stepBegrenzen = {
  id: "begrenzen",
  title: "Die Begrenzung im Code",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const R = V.WORKSPACE_RADIUS;
    const st = { p: [0.2, -0.75, 0.25] };
    const view = scene3d({
      ui,
      fit: sphereFit(R),
      draw(S) {
        drawSphere(S, R);
        drawBase(S, 0.18);
        const lim = V.limitToSphere(st.p, R);
        // drop lines to the equator plane z = 0 as a depth cue
        for (const q of lim.limited ? [st.p, lim.p] : [st.p]) {
          S.line(q, [q[0], q[1], 0], "#6b7785", { width: 1, dash: [2, 3] });
          S.point([q[0], q[1], 0], "#6b7785", "", 2);
        }
        S.line([0, 0, 0], st.p, "#7a7a7a", { width: 1.2, dash: [5, 4] });
        S.point(st.p, lim.limited ? "#7a7a7a" : "#2a78d6", lim.limited ? "Wunsch p" : "Ziel p", 6);
        if (lim.limited) {
          S.point(lim.p, "#c0392b", "p_cmd", 6);
          S.label(lim.p, "workspace limit", "#c0392b", { dx: 8, dy: 16, size: 11 });
        }
      },
      handles: () => [{ id: "p", p: st.p }],
      onDrag: (id, p) => setP(p.map((x) => Math.max(-1.3, Math.min(1.3, x)))),
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const live = ui.tex("", { display: true });
    const sliders = [0, 1, 2].map((i) =>
      ui.slider({ label: ["p_x", "p_y", "p_z"][i], min: -1.3, max: 1.3, step: 0.01, value: st.p[i], unit: "m", color: [C.axisX, C.axisY, C.axisZ][i], onInput: (v) => { st.p[i] = v; update(); } })
    );
    function setP(p) {
      st.p = p;
      sliders.forEach((s, i) => s.set(p[i]));
      update();
    }
    function update() {
      const lim = V.limitToSphere(st.p, R);
      const n = ui.num;
      live.set(
        `\\lVert p\\rVert = ${n(lim.distance, 3)}\\,\\text{m}` +
          (lim.limited
            ? ` > 0.85 \\;\\Rightarrow\\; p_{cmd} = p\\cdot\\frac{0.85}{${n(lim.distance, 3)}} = ${vecTex(ui, lim.p, 3)},\\quad \\lVert p_{cmd}\\rVert = ${n(V.norm(lim.p), 3)}`
            : ` \\le 0.85 \\;\\Rightarrow\\; p_{cmd} = p = ${vecTex(ui, lim.p, 3)}`)
      );
      view.redraw();
    }

    ctx.text.append(
      ui.p("Das Ziel ist $p = x + \\text{Schritt}$. Zieh den Punkt in der Szene (oder mit den Reglern) über die rote Kugel hinaus und beobachte, was der Code daraus macht."),
      ui.predict({
        question: "Das Ziel liegt bei $p = (0, -1.0, 0)$, also 1.0 m weit weg. Was schickt der Code an den Roboter?",
        options: ["$(0, -0.85, 0)$", "nichts, der Roboter bleibt stehen", "$(0, -1.0, 0)$"],
        correct: 0,
        answer: "Er schiebt das Ziel auf der Linie zur Basis zurück auf die Kugel: $p\\cdot 0.85/1.0 = (0, -0.85, 0)$. Die Richtung bleibt, nur der Abstand wird gekürzt.",
        onReveal: () => setP([0, -1.0, 0]),
      }),
      ...sliders,
      ui.callout("merke", "$p\\cdot R/\\lVert p\\rVert$ ist auch der Punkt der Kugel, der $p$ am nächsten liegt. Der Roboter kann auf der Kugel weiterfahren und wieder hinein, denn jede Runde wird neu begrenzt."),
      ui.quiz({
        question: "Was ändert die Begrenzung am Ziel?",
        options: ["nur den Abstand zur Basis, die Richtung bleibt", "nur die Richtung", "Abstand und Orientierung"],
        correct: 0,
        hints: ["", "Die Richtung bleibt gleich, weil der Vektor nur mit einer Zahl malgenommen wird.", "Die Orientierung im Befehl ist immer $(0.5, 0.5, -0.5, 0.5)$."],
        explain: "Alle drei Komponenten werden mit derselben Zahl $0.85/\\lVert p\\rVert$ multipliziert: gleiche Richtung, kürzerer Abstand.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      live,
      ui.callout("bericht", "Bericht A3, Teil B, Task 5: $p_{cmd} = p$, wenn $\\lVert p\\rVert \\le R$, sonst $p \\cdot R/\\lVert p\\rVert$. Ist die Grenze aktiv, steht „workspace limit“ im Kamerabild."),
      ctx.code.show({ file: CODE, from: "float distance_to_base", lines: 10, mark: ["if (distance_to_base > WORKSPACE_RADIUS)", "float scale = WORKSPACE_RADIUS / distance_to_base;"] })
    );
    update();
  },
};
