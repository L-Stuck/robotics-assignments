// Chapter 18, steps 1-4: why we transform, free vectors, camera -> end effector, the quaternion.
import { scene3d, drawBase, drawPlane, drawCamera, vecText, column, subText, texButton, AXIS_NAMES } from "./18-szene.js";

const CODE = "cv_control.cpp";

// fit points for the wall scene: base, plane, end effector
export function wallFit(V) {
  const pl = V.PLANE_DEFAULT;
  return [[0, 0, 0], [pl[0] - 0.13, pl[1], pl[2] - 0.13], [pl[0] + 0.13, pl[1], pl[2] + 0.13], V.WALL_POSE];
}

// ---------------------------------------------------------------------------
export const stepWarum = {
  id: "warum",
  title: "Warum transformieren?",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    let show = "all";
    const alpha = (k) => (show === "all" || show === k ? 1 : 0.18);
    const view = scene3d({
      ui,
      fit: wallFit(V),
      draw(S) {
        drawPlane(S, V, V.PLANE_DEFAULT);
        S.g.save();
        S.g.globalAlpha = alpha("base");
        drawBase(S);
        S.g.restore();
        const pose = drawCamera(S, V, V.WALL_POSE, V.WALL_QUAT, { cone: 0.22 });
        S.frame(V.WALL_POSE, V.quatToR(V.WALL_QUAT), 0.12, AXIS_NAMES.ee, { alpha: alpha("ee") });
        S.frame(pose.pos, pose.R, 0.12, AXIS_NAMES.cam, { alpha: alpha("cam") });
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const sel = ui.segmented({
      options: [
        { value: "all", label: "alle" },
        { value: "cam", label: "Kamera" },
        { value: "ee", label: "Endeffektor" },
        { value: "base", label: "Basis" },
      ],
      value: "all",
      onChange: (v) => {
        show = v;
        view.redraw();
      },
    });

    ctx.text.append(
      ui.p("Die Bild-Jacobi-Matrix liefert $\\dot p_c = J_I^{-1}\\dot s$: wie schnell sich die <b>Kamera</b> bewegen soll. Diese Zahlen stehen im <b>Kamera-Frame</b> (camera frame). Der Roboter versteht aber nur <code>goto x y z …</code>, also eine Position im <b>Basis-Frame</b> (base frame)."),
      ui.p("Dazwischen liegt der <b>Endeffektor-Frame</b> (end-effector frame). Schalte die Frames einzeln ein und dreh die Ansicht mit der Maus."),
      sel,
      ui.valueTable({
        head: ["Frame", "Ursprung", "wer rechnet dort"],
        rows: [
          ["Kamera", "Lochblende", "$J_I^{-1}$ liefert ${}^{C}v$"],
          ["Endeffektor", "Hand (<code>gv.x</code>)", "fest mit der Kamera verbunden"],
          ["Basis", "Fuß des Roboters", "<code>x_current_bf</code>, <code>goto</code>"],
        ],
      }),
      ui.tex("{}^{0}v \\;=\\; {}^{0}_{EE}R \\;\\, {}^{EE}_{\\;\\;C}R \\;\\, {}^{C}v", { display: true }),
      ui.quiz({
        question: "In welchem Frame muss die Zielposition für <code>goto</code> stehen?",
        options: ["im Kamera-Frame", "im Endeffektor-Frame", "im Basis-Frame", "im Feature-Frame (Bildmitte)"],
        correct: 2,
        hints: ["Die Kamera bewegt sich mit; der Roboter braucht einen festen Bezug.", "Der Endeffektor bewegt sich mit dem Roboter.", "", "Der Feature-Frame liegt im Bild, in Pixeln."],
        explain: "Der Roboter fährt im Basis-Frame. Deshalb dreht <code>controlRobot</code> die Geschwindigkeit zweimal: Kamera → Endeffektor → Basis.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.callout("bericht", "Bericht A3, Teil B, Task 4: zwei Drehungen, Kamera → Endeffektor (fest, Fig. 2) und Endeffektor → Basis (aus dem Quaternion)."),
      ctx.code.show({ file: CODE, from: "PrVector3 vel_ee_cf = Jv_inv*vel_f_ff;", lines: 7, mark: ["transformVelocityFromCFToEEF(vel_ee_cf", "transformVelocityFromEEFToBF(x, vel_ee_eef"] })
    );
  },
};

// ---------------------------------------------------------------------------
// 2D sketch: the same arrow in two frames A and B (B shifted by t and turned by theta)
function drawTwoFrames(ui, g, w, h, st) {
  const T = ui.themeColors();
  const s = Math.min(w / 3.2, h / 2.4);
  const ox = w / 2 - 1.25 * s, oy = h / 2 + 0.85 * s;
  const P = (p) => [ox + p[0] * s, oy - p[1] * s];
  const arrow = (a, v, color, label, width = 2.2) => {
    const p = P(a), q = P([a[0] + v[0], a[1] + v[1]]);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = width;
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0] - ux * 6, q[1] - uy * 6); g.stroke();
    g.beginPath(); g.moveTo(q[0], q[1]);
    g.lineTo(q[0] - ux * 10 - uy * 4.5, q[1] - uy * 10 + ux * 4.5);
    g.lineTo(q[0] - ux * 10 + uy * 4.5, q[1] - uy * 10 - ux * 4.5);
    g.closePath(); g.fill();
    if (label) subText(g, label, q[0] + 5, q[1] - 7, { color, halo: T.halo, size: 13 });
  };
  const frame = (o, th, name, alpha) => {
    g.save();
    g.globalAlpha = alpha;
    arrow(o, [0.55 * Math.cos(th), 0.55 * Math.sin(th)], T.axisX, "x_" + name);
    arrow(o, [-0.55 * Math.sin(th), 0.55 * Math.cos(th)], T.axisY, "y_" + name);
    const p = P(o);
    g.fillStyle = T.text;
    g.font = "bold 13px sans-serif";
    g.fillText(name, p[0] - 16, p[1] + 16);
    g.restore();
  };
  frame([0, 0], 0, "A", 1);
  frame(st.t, st.theta, "B", 1);
  // the point P and the velocity v at P
  const pt = [1.6, 0.9];
  g.fillStyle = T.text;
  const pp = P(pt);
  g.beginPath(); g.arc(pp[0], pp[1], 4, 0, 2 * Math.PI); g.fill();
  g.font = "13px sans-serif";
  g.fillText("P", pp[0] - 14, pp[1] + 14);
  g.save();
  g.setLineDash([4, 4]);
  g.strokeStyle = T.muted;
  g.lineWidth = 1;
  for (const o of [[0, 0], st.t]) {
    const a = P(o);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(pp[0], pp[1]); g.stroke();
  }
  g.restore();
  arrow(pt, st.v, T.force, "v", 2.6);
}

export const stepFrei = {
  id: "frei",
  title: "Eine Geschwindigkeit ist ein freier Vektor",
  mount(ctx) {
    const { ui } = ctx;
    const st = { t: [0.3, 0.35], theta: 0, v: [0.5, 0.35] };
    const view = ui.canvas({ fill: true, draw: (g, w, h) => drawTwoFrames(ui, g, w, h, st) });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const table = ui.valueTable({ head: ["", "in A", "in B"], rows: [["Punkt $P$ [m]", "", ""], ["Geschwindigkeit $v$ [m/s]", "", ""]] });
    const live = ui.tex("", { display: true });
    const update = () => {
      const c = Math.cos(st.theta), s = Math.sin(st.theta);
      const toB = (v) => [c * v[0] + s * v[1], -s * v[0] + c * v[1]];
      const pA = [1.6, 0.9];
      const pB = toB([pA[0] - st.t[0], pA[1] - st.t[1]]);
      const vB = toB(st.v);
      table.setCell(0, 1, vecText(ui, pA)).setCell(0, 2, vecText(ui, pB));
      table.setCell(1, 1, vecText(ui, st.v)).setCell(1, 2, vecText(ui, vB));
      const n = ui.num;
      live.set(`{}^{A}v = R(\\theta)\\,{}^{B}v:\\quad \\begin{pmatrix}${n(st.v[0])}\\\\${n(st.v[1])}\\end{pmatrix} = \\begin{pmatrix}${n(c)} & ${n(-s)}\\\\${n(s)} & ${n(c)}\\end{pmatrix}\\begin{pmatrix}${n(vB[0])}\\\\${n(vB[1])}\\end{pmatrix}`);
      view.redraw();
    };
    const sT = ui.slider({ label: "t_x", min: 0, max: 1.4, step: 0.01, value: st.t[0], unit: "m", color: ui.COLORS.muted, onInput: (v) => { st.t[0] = v; update(); } });
    const sTh = ui.slider({ label: "\\theta", min: -Math.PI, max: Math.PI, step: 0.01, value: 0, unit: "rad", color: ui.COLORS.joint[1], onInput: (v) => { st.theta = v; update(); } });

    ctx.text.append(
      ui.p("Frame B ist gegen Frame A verschoben ($t_x$) und gedreht ($\\theta$). Der Punkt $P$ und der Pfeil $v$ bleiben fest. Beobachte, welche Zahlen sich ändern."),
      ui.predict({
        question: "Du verschiebst Frame B nur (Regler $t_x$), ohne ihn zu drehen. Ändern sich die Zahlen der Geschwindigkeit in B?",
        options: ["Ja, wie beim Punkt", "Nein"],
        correct: 1,
        answer: "Nein. Die Position von $P$ in B ändert sich, die Geschwindigkeit nicht. Ein Pfeil hat keinen festen Ort, er ist ein <b>freier Vektor</b> (free vector). Nur die Drehung ändert seine Zahlen.",
      }),
      sT,
      sTh,
      table,
      ui.p("Für einen Punkt gilt ${}^{A}p = R\\,{}^{B}p + t$. Leitest du nach der Zeit ab, fällt das feste $t$ weg:"),
      live,
      ui.quiz({
        question: "Was braucht man, um eine Geschwindigkeit von Frame B nach Frame A umzurechnen?",
        options: ["nur die Drehung $R$", "Drehung $R$ und Verschiebung $t$", "nur die Verschiebung $t$"],
        correct: 0,
        hints: ["", "Schieb $t_x$ hin und her und schau auf die Zeile $v$.", "Die Verschiebung ändert an $v$ gar nichts."],
        explain: "Darum stehen in <code>transformVelocityFromCFToEEF</code> und <code>transformVelocityFromEEFToBF</code> nur Drehungen. Der Abstand von 0.16 m zwischen Kamera und Hand spielt keine Rolle.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.callout("bericht", "Bericht A3, Teil B, Task 4: „A velocity is a free vector, so we only rotate it.“"),
      ctx.code.show({ file: CODE, from: "* x_current_bf = (x, y, z, w, qx, qy, qz)", to: "void transformVelocityFromEEFToBF", mark: ["Only the orientation matters for a velocity"] })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
// 2D sketch seen from behind the camera (Z into the screen): left the end-effector axes,
// right the camera axes, both with the same velocity arrow (screen: right = X_c, down = Y_c)
function drawCamEE(ui, g, w, h, v) {
  const T = ui.themeColors();
  const half = w / 2;
  const L = Math.min(half * 0.32, h * 0.26);
  const sc = L / 0.3; // 0.3 m/s = length of an axis
  const panel = (cx, title, axes, zName) => {
    const cy = h * 0.52;
    subText(g, title, cx, 16, { color: T.text, size: 13, align: "center", bold: true });
    for (const [dx, dy, color, name] of axes) {
      arrow2(g, cx, cy, cx + dx * L, cy + dy * L, color, 2);
      subText(g, name, cx + dx * (L + 16), cy + dy * (L + 12), { color, halo: T.halo, size: 13, align: "center" });
    }
    // z axis into the screen
    g.strokeStyle = T.axisZ;
    g.lineWidth = 1.6;
    g.beginPath(); g.arc(cx, cy, 7, 0, 2 * Math.PI); g.stroke();
    g.beginPath(); g.moveTo(cx - 5, cy - 5); g.lineTo(cx + 5, cy + 5); g.moveTo(cx + 5, cy - 5); g.lineTo(cx - 5, cy + 5); g.stroke();
    subText(g, zName + " (in den Bildschirm)", cx - 10, cy + 22, { color: T.axisZ, halo: T.halo, size: 11, align: "right" });
    // the velocity (same arrow in both panels)
    const ex = cx + v[0] * sc, ey = cy + v[1] * sc;
    if (Math.hypot(v[0], v[1]) * sc > 2) arrow2(g, cx, cy, ex, ey, T.force, 3);
    subText(g, "v", ex + 6, ey - 8, { color: T.force, halo: T.halo, size: 14, bold: true });
  };
  panel(half * 0.5, "Endeffektor-Frame", [[0, -1, T.axisX, "x_EE"], [1, 0, T.axisY, "y_EE"]], "z_EE");
  panel(half * 1.5, "Kamera-Frame", [[1, 0, T.axisX, "X_c"], [0, 1, T.axisY, "Y_c"]], "Z_c");
  g.strokeStyle = T.grid;
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(half, 26); g.lineTo(half, h - 10); g.stroke();
  subText(g, "v_z = " + ui.fmt(v[2]) + " m/s (entlang z, in beiden Frames gleich)", half, h - 14, { color: T.muted, size: 11, align: "center" });
}
function arrow2(g, x0, y0, x1, y1, color, width) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = width;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - ux * 6, y1 - uy * 6); g.stroke();
  g.beginPath(); g.moveTo(x1, y1);
  g.lineTo(x1 - ux * 11 - uy * 5, y1 - uy * 11 + ux * 5);
  g.lineTo(x1 - ux * 11 + uy * 5, y1 - uy * 11 - ux * 5);
  g.closePath(); g.fill();
}

export const stepKameraEE = {
  id: "kamera-ee",
  title: "Kamera → Endeffektor: eine feste Drehung",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const v = [0.2, 0, 0];
    const view = ui.canvas({ fill: true, draw: (g, w, h) => drawCamEE(ui, g, w, h, v) });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const R = ui.matrix({
      name: "{}^{EE}_{\\;\\;C}R",
      values: V.R_EE_CAM,
      digits: 0,
      width: 2.4,
      colLabels: ["$X_c$", "$Y_c$", "$Z_c$"],
      rowLabels: ["$x_{EE}$", "$y_{EE}$", "$z_{EE}$"],
      colColors: [C.axisX, C.axisY, C.axisZ],
    });
    const live = ui.tex("", { display: true });
    const table = ui.valueTable({ head: ["", "$x$", "$y$", "$z$"], rows: [["${}^{C}v$ (Kamera)", 0, 0, 0], ["${}^{EE}v$ (Endeffektor)", 0, 0, 0]] });
    const sliders = [0, 1, 2].map((i) =>
      ui.slider({ label: ["v_x", "v_y", "v_z"][i], min: -0.3, max: 0.3, step: 0.01, value: v[i], unit: "m/s", color: [C.axisX, C.axisY, C.axisZ][i], onInput: (val) => { v[i] = val; update(); } })
    );
    const update = () => {
      const e = V.cameraToEE(v);
      table.setRows([["${}^{C}v$ (Kamera)", ...v], ["${}^{EE}v$ (Endeffektor)", ...e]]);
      const n = ui.num;
      live.set(`{}^{EE}v = {}^{EE}_{\\;\\;C}R\\;{}^{C}v = \\begin{pmatrix}-v_y\\\\ v_x\\\\ v_z\\end{pmatrix} = \\begin{pmatrix}${n(e[0])}\\\\${n(e[1])}\\\\${n(e[2])}\\end{pmatrix}`);
      view.redraw();
    };
    const preset = (vals) => () => {
      vals.forEach((x, i) => { v[i] = x; sliders[i].set(x); });
      update();
    };

    ctx.text.append(
      ui.p("Die Kamera ist fest an der Hand montiert. Fig. 2 des Blatts zeigt: beide $z$-Achsen zeigen in dieselbe Richtung, $X_c$ zeigt entlang $Y_{EE}$ und $Y_c$ gegen $X_{EE}$. Links und rechts siehst du denselben Pfeil $v$, einmal in jedem Frame."),
      ...sliders,
      ui.buttons(
        texButton(ui, "Bild rechts ($X_c$)", preset([0.2, 0, 0])),
        texButton(ui, "Bild unten ($Y_c$)", preset([0, 0.2, 0])),
        texButton(ui, "nach vorn ($Z_c$)", preset([0, 0, 0.2]))
      ),
      table,
      ui.callout("merke", "Die <b>Spalten</b> der Rotationsmatrix sind die Achsen der Kamera, geschrieben im Endeffektor-Frame: $X_c = (0, 1, 0)$, $Y_c = (-1, 0, 0)$, $Z_c = (0, 0, 1)$. Diese Drehung ändert sich nie, deshalb steht sie fest im Code."),
      ui.quiz({
        question: "Die Kamera soll im Bild nach rechts fahren ($+X_c$). Welche Richtung ist das im Endeffektor-Frame?",
        options: ["$+x_{EE}$", "$+y_{EE}$", "$-x_{EE}$", "$+z_{EE}$"],
        correct: 1,
        hints: ["Drück „Bild rechts“ und lies die Zeile Endeffektor.", "", "$-x_{EE}$ ist $Y_c$, also Bild unten.", "$z$ ist die Blickrichtung."],
        explain: "Erste Spalte von $R$: $X_c = (0, 1, 0)$ im Endeffektor-Frame, also $+y_{EE}$.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Feste Drehung, live" }, R, live),
      ui.callout("bericht", "Bericht A3, Teil B, Task 4: ${}^{EE}v = {}^{EE}_{\\;\\;C}R\\,{}^{C}v$, Matrix aus Fig. 2 des Blatts."),
      ctx.code.show({ file: CODE, from: "void transformVelocityFromCFToEEF", mark: ["vector_eef[0] = -vector_cf[1];", "vector_eef[1] = vector_cf[0];", "vector_eef[2] = vector_cf[2];"] })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const stepQuaternion = {
  id: "quaternion",
  title: "Das Quaternion: vier Zahlen für die Drehung",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const raw = V.WALL_QUAT; // the four numbers x_current_bf[3..6]
    let order = "wxyz";
    let shown = false;
    const quat = () => (order === "wxyz" ? raw.slice() : [raw[3], raw[0], raw[1], raw[2]]);

    const view = scene3d({
      ui,
      fit: wallFit(V),
      draw(S) {
        drawPlane(S, V, V.PLANE_DEFAULT);
        drawBase(S);
        const q = quat();
        const pose = drawCamera(S, V, V.WALL_POSE, q, { cone: shown ? 0.22 : 0 });
        S.frame(V.WALL_POSE, V.quatToR(q), 0.13, AXIS_NAMES.ee, { alpha: shown ? 1 : 0.25 });
        if (shown) S.arrow(pose.pos, column(pose.R, 0).map((c) => c * 0.2), "#8e44ad", "Bild rechts");
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const xbf = V.WALL_POSE.concat(raw);
    const names = ["$x$", "$y$", "$z$", "$w$", "$q_x$", "$q_y$", "$q_z$"];
    const vals = ui.valueTable({
      head: ["Index", "Bedeutung", "Wert (Startpose)"],
      rows: xbf.map((x, i) => [String(i), names[i] + (i < 3 ? " Position [m]" : " Quaternion"), ui.fmt(x, 3)]),
    });
    const cols = ui.valueTable({ head: ["Achse im Basis-Frame", "Wert"], rows: [] });
    const norm = ui.tex("", { display: true });
    const update = () => {
      const q = quat();
      const R = V.quatToR(q);
      cols.setRows([
        ["$X_{EE}$ (1. Spalte)", vecText(ui, column(R, 0))],
        ["$Y_{EE}$ (2. Spalte)", vecText(ui, column(R, 1))],
        ["$Z_{EE}$ (3. Spalte, Blick)", vecText(ui, column(R, 2))],
        ["$X_c = Y_{EE}$ (Bild rechts)", vecText(ui, column(R, 1))],
      ]);
      norm.set(`\\lVert q\\rVert = \\sqrt{w^2 + q_x^2 + q_y^2 + q_z^2} = \\sqrt{${q.map((x) => ui.num(x) + "^2").join(" + ")}} = ${ui.num(V.norm(q))}`);
      view.redraw();
    };
    const sel = ui.segmented({
      options: [{ value: "wxyz", label: "lesen als $(w, q_x, q_y, q_z)$" }, { value: "xyzw", label: "falsch: $(q_x, q_y, q_z, w)$" }],
      value: "wxyz",
      onChange: (v) => { order = v; update(); },
    });
    const extra = ui.h("div", { hidden: true },
      sel,
      cols,
      ui.callout("beobachtung", "Selbst nachgerechnet: Die falsche Reihenfolge ergibt hier <b>ebenfalls</b> $Z_{EE} = (0, -1, 0)$. Aber $X$ und $Y$ sind um $\\pi$ gedreht: „Bild rechts“ zeigt dann nach $+x$ statt $-x$, und der Regler würde den Kreis in $u$ und $v$ wegschieben. Der Blick auf $Z$ allein beweist die Reihenfolge also nicht. Sicher machen es zwei Dinge aus dem Bericht: Im Simulator stimmen die vier Werte mit dem Quaternion-Objekt <code>gv.T</code> überein (Skalarteil zuerst), und in der Aufnahme läuft der Kreis in die Mitte.")
    );

    ctx.text.append(
      ui.p("<code>x_current_bf</code> hat 7 Werte: 3 für die Position, 4 für die Orientierung (Tabelle auf der Tafel). Die Orientierung ist ein <b>Einheitsquaternion</b> (unit quaternion): vier Zahlen mit der Länge 1, der skalare Teil $w$ zuerst."),
      ui.predict({
        question: "Startpose der Bildschleife: Quaternion $(0.5, 0.5, -0.5, 0.5)$. Wohin zeigt die Blickrichtung $Z_{EE}$ im Basis-Frame?",
        options: ["nach $-y$, zur Wand", "nach $+z$, nach oben", "nach $-x$"],
        correct: 0,
        answer: "Mit $(w, q_x, q_y, q_z)$ ergibt die Matrix $Z_{EE} = (0, -1, 0)$: Die Kamera schaut zur Ebene bei $y = -1$ m. Ob das schon die Reihenfolge beweist, siehst du gleich.",
        onReveal: () => { shown = true; extra.hidden = false; update(); },
      }),
      extra,
      ui.callout("beobachtung", "Ergänzung, nicht im Bericht: Ein Einheitsquaternion beschreibt eine Drehung um eine Achse $n$ um den Winkel $\\theta$: $w = \\cos(\\theta/2)$, $(q_x, q_y, q_z) = n\\sin(\\theta/2)$. Für die Wandpose: $\\theta = 2.09$ rad, $n = (1, -1, 1)/\\sqrt 3$.", { title: "Ergänzung" }),
      ui.quiz({
        question: "Welche Einträge von <code>x_current_bf</code> bilden das Quaternion, und welcher ist $w$?",
        options: ["Index 0 bis 3, $w$ = Index 0", "Index 3 bis 6, $w$ = Index 3", "Index 3 bis 6, $w$ = Index 6"],
        correct: 1,
        hints: ["Index 0 bis 2 ist die Position.", "", "Im Simulator steht der skalare Teil vorn."],
        explain: "Im Code: <code>w = x_current_bf[3]</code>, dann <code>qx</code>, <code>qy</code>, <code>qz</code> aus Index 4 bis 6.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "<code>x_current_bf</code> in der Startpose" }, vals, norm),
      ui.callout("bericht", "Bericht A3, Teil B, Task 4: Quaternion $(w, q_x, q_y, q_z)$, skalarer Teil zuerst; Probe mit der Startpose $(0.5, 0.5, -0.5, 0.5)$ ergibt $Z_{EE} = (0, -1, 0)$, und Vergleich mit <code>PrQuaternion</code> für fünf Quaternionen."),
      ctx.code.show({ file: CODE, from: "void transformVelocityFromEEFToBF", mark: ["float w = x_current_bf[3];", "float qz = x_current_bf[6];"], lines: 7 })
    );
    update();
  },
};
