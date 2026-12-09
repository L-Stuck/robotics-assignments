// Chapter 18, steps 5-8: quaternion -> matrix, end effector -> base, the whole chain, presentation.
import { scene3d, drawBase, drawPlane, drawCamera, vecTex, column, AXIS_NAMES } from "./18-szene.js";
import { wallFit } from "./18-teil-a.js";

const CODE = "cv_control.cpp";
const AXIS_COLS = (C) => [C.axisX, C.axisY, C.axisZ];

// the formula of the report, written out, without normalising first (to show why the code normalises)
function rawQuatToR([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

// the end effector turned away from the wall pose: yaw about z0, then pitch about x0 (base axes)
export function turnedQuat(V, yaw, pitch) {
  return V.quatMul(V.quatFromAxisAngle([0, 0, 1], yaw), V.quatMul(V.quatFromAxisAngle([1, 0, 0], pitch), V.WALL_QUAT));
}

const FORMULA =
  "{}^{0}_{EE}R = \\begin{pmatrix} 1 - 2(q_y^2 + q_z^2) & 2(q_x q_y - w q_z) & 2(q_x q_z + w q_y) \\\\ 2(q_x q_y + w q_z) & 1 - 2(q_x^2 + q_z^2) & 2(q_y q_z - w q_x) \\\\ 2(q_x q_z - w q_y) & 2(q_y q_z + w q_x) & 1 - 2(q_x^2 + q_y^2) \\end{pmatrix}";

const PRES_ITEMS = [
  {
    q: { de: "Warum braucht ihr zwei Transformationen?", en: "Why do you need two transformations?" },
    a: {
      de: "$J_I^{-1}$ liefert die Geschwindigkeit der Kamera im Kamera-Frame. Der Roboter bekommt aber mit <code>goto</code> eine Position im Basis-Frame. Also drehen wir zweimal: Kamera → Endeffektor (fest, aus Fig. 2) und Endeffektor → Basis (aus dem aktuellen Quaternion).",
      en: "$J_I^{-1}$ gives the camera velocity in the camera frame. The robot, however, gets a position in the base frame with <code>goto</code>. So we rotate twice: camera → end effector (fixed, from Fig. 2) and end effector → base (from the current quaternion).",
    },
  },
  {
    q: { de: "Warum nur drehen und nicht verschieben?", en: "Why do you only rotate and not translate?" },
    a: {
      de: "Eine Geschwindigkeit ist ein freier Vektor. Aus ${}^{A}p = R\\,{}^{B}p + t$ wird nach der Ableitung ${}^{A}v = R\\,{}^{B}v$, weil der feste Abstand $t$ wegfällt.",
      en: "A velocity is a free vector. From ${}^{A}p = R\\,{}^{B}p + t$ we get ${}^{A}v = R\\,{}^{B}v$ after differentiating, because the constant offset $t$ drops out.",
    },
  },
  {
    q: { de: "Wie sieht die Matrix Kamera → Endeffektor aus, und woher kommt sie?", en: "What does the camera → end-effector matrix look like, and where does it come from?" },
    a: {
      de: "Aus Fig. 2: $Z_c = Z_{EE}$, $X_c = Y_{EE}$, $Y_c = -X_{EE}$. Die Spalten sind die Kameraachsen im Endeffektor-Frame, also $((0,1,0), (-1,0,0), (0,0,1))$. Im Code: ${}^{EE}v = (-v_y, v_x, v_z)$.",
      en: "From Fig. 2: $Z_c = Z_{EE}$, $X_c = Y_{EE}$, $Y_c = -X_{EE}$. The columns are the camera axes in the end-effector frame, so $((0,1,0), (-1,0,0), (0,0,1))$. In the code: ${}^{EE}v = (-v_y, v_x, v_z)$.",
    },
  },
  {
    q: { de: "In welcher Reihenfolge steht das Quaternion, und wie habt ihr das geprüft?", en: "In which order is the quaternion stored, and how did you check it?" },
    a: {
      de: "$(w, q_x, q_y, q_z)$ in <code>x[3..6]</code>, der skalare Teil zuerst. Wir haben unsere Matrix mit <code>PrQuaternion</code> des Simulators für fünf Quaternionen verglichen. Und die Startpose $(0.5, 0.5, -0.5, 0.5)$ ergibt $Z_{EE} = (0, -1, 0)$, den Blick zur Ebene bei $y = -1$ m.",
      en: "$(w, q_x, q_y, q_z)$ in <code>x[3..6]</code>, scalar part first. We compared our matrix with the simulator class <code>PrQuaternion</code> for five quaternions. And the start pose $(0.5, 0.5, -0.5, 0.5)$ gives $Z_{EE} = (0, -1, 0)$, the view towards the plane at $y = -1$ m.",
    },
  },
  {
    q: { de: "Warum normiert ihr das Quaternion?", en: "Why do you normalise the quaternion?" },
    a: {
      de: "Nur ein Einheitsquaternion ergibt eine reine Drehung. Ist die Länge nicht 1 (z. B. durch Rundung), würde die Matrix den Vektor auch strecken.",
      en: "Only a unit quaternion gives a pure rotation. If the length is not 1 (e.g. because of rounding), the matrix would also stretch the vector.",
    },
  },
  {
    q: { de: "Der Kreis ist rechts im Bild. Wohin fährt der Roboter in der Startpose?", en: "The circle is on the right of the image. Where does the robot move in the start pose?" },
    a: {
      de: "Die Kamera fährt nach $+X_c$, das ist $+y_{EE}$ und in der Wandpose $-x_0$ im Basis-Frame.",
      en: "The camera moves along $+X_c$, which is $+y_{EE}$ and, in the wall pose, $-x_0$ in the base frame.",
    },
  },
];

// ---------------------------------------------------------------------------
export const stepMatrix = {
  id: "matrix",
  title: "Vom Quaternion zur Rotationsmatrix",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const st = { yaw: 0, pitch: 0, stretch: false };
    const quat = () => {
      const q = turnedQuat(V, st.yaw, st.pitch);
      return st.stretch ? q.map((x) => x * 1.2) : q;
    };

    const view = scene3d({
      ui,
      fit: wallFit(V),
      draw(S) {
        drawPlane(S, V, V.PLANE_DEFAULT);
        drawBase(S);
        const q = quat();
        drawCamera(S, V, V.WALL_POSE, q, { cone: 0.22 });
        S.frame(V.WALL_POSE, st.stretch ? rawQuatToR(q) : V.quatToR(q), 0.14, AXIS_NAMES.ee);
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const qTable = ui.valueTable({ head: ["", "$w$", "$q_x$", "$q_y$", "$q_z$", "$\\lVert q\\rVert$"], rows: [["Quaternion", 0, 0, 0, 0, 0]] });
    const M = ui.matrix({ name: "{}^{0}_{EE}R", values: V.quatToR(V.WALL_QUAT), colLabels: ["$X_{EE}$", "$Y_{EE}$", "$Z_{EE}$"], colColors: AXIS_COLS(C), width: 3.4 });
    const lengths = ui.valueTable({ head: ["Länge der Spalte", "$X_{EE}$", "$Y_{EE}$", "$Z_{EE}$"], rows: [["", 1, 1, 1]] });
    const update = () => {
      const q = quat();
      const R = st.stretch ? rawQuatToR(q) : V.quatToR(q);
      qTable.setRows([["Quaternion", ...q, V.norm(q)]]);
      M.set(R);
      const ls = [0, 1, 2].map((j) => V.norm(column(R, j)));
      lengths.setRows([[st.stretch ? "ohne Normieren" : "normiert", ...ls]]);
      M.clearHighlight();
      if (st.stretch) M.highlight({ col: 0 }, "var(--no-soft)").highlight({ col: 1 }, "var(--no-soft)").highlight({ col: 2 }, "var(--no-soft)");
      view.redraw();
    };
    const sYaw = ui.slider({ label: "um z₀", labelTex: false,min: -Math.PI / 2, max: Math.PI / 2, step: 0.01, value: 0, unit: "rad", color: C.axisZ, onInput: (v) => { st.yaw = v; update(); } });
    const sPitch = ui.slider({ label: "um x₀", labelTex: false,min: -Math.PI / 2, max: Math.PI / 2, step: 0.01, value: 0, unit: "rad", color: C.axisX, onInput: (v) => { st.pitch = v; update(); } });
    const tg = ui.toggle({ label: "Quaternion 20 % zu lang und <b>nicht</b> normieren", value: false, onChange: (on) => { st.stretch = on; update(); } });

    ctx.text.append(
      ui.p("Dreh den Endeffektor aus der Wandpose, um die Achse $z_0$ oder $x_0$ der Basis. Das Quaternion ändert sich, und die Formel aus dem Bericht macht daraus die Rotationsmatrix. Ihre <b>Spalten</b> sind die Achsen des Endeffektors im Basis-Frame."),
      sYaw,
      sPitch,
      qTable,
      ui.p("Jetzt der Grund für das Normieren im Code: Schalte ein zu langes Quaternion ein und schau auf die Längen der Spalten."),
      tg,
      lengths,
      ui.quiz({
        question: "Warum normiert <code>transformVelocityFromEEFToBF</code> das Quaternion, bevor es die Matrix baut?",
        options: ["Sonst würde $R$ den Vektor nicht nur drehen, sondern auch strecken oder verzerren", "Weil der Simulator die Winkel in Grad liefert", "Damit $w$ immer positiv ist"],
        correct: 0,
        hints: ["", "Ein Quaternion enthält keine Grad-Angabe.", "Das Vorzeichen von $w$ ist egal: $q$ und $-q$ geben dieselbe Matrix."],
        explain: "Nur mit $\\lVert q\\rVert = 1$ sind alle Spalten Einheitsvektoren, also eine reine Drehung. Die Werte aus dem Simulator sind gerundet; das Normieren macht die Länge wieder genau 1.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Formel (Bericht A3, Teil B, Task 4)" }, ui.tex(FORMULA, { display: true })),
      ui.card({ title: "Mit den aktuellen Zahlen" }, M),
      ctx.code.show({ file: CODE, from: "void transformVelocityFromEEFToBF", mark: ["float length = sqrt", ...["00", "01", "02", "10", "11", "12", "20", "21", "22"].map((k) => "float r" + k)], maxHeight: 260 })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
const DIRS = [
  { value: "right", label: "Bild rechts ($X_c$)", v: [0.2, 0, 0] },
  { value: "down", label: "Bild unten ($Y_c$)", v: [0, 0.2, 0] },
  { value: "fwd", label: "nach vorn ($Z_c$)", v: [0, 0, 0.2] },
];

export const stepEEBasis = {
  id: "ee-basis",
  title: "Endeffektor → Basis: hängt von der Stellung ab",
  async mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const st = { yaw: 0, dir: DIRS[0] };
    const quat = () => turnedQuat(V, st.yaw, 0);
    const vBase = () => V.eeToBase(quat(), V.cameraToEE(st.dir.v));

    const view = scene3d({
      ui,
      fit: wallFit(V),
      draw(S) {
        drawPlane(S, V, V.PLANE_DEFAULT);
        drawBase(S);
        const pose = drawCamera(S, V, V.WALL_POSE, quat(), { cone: 0.2, eeFrame: true });
        S.arrow(pose.pos, vBase().map((x) => x * 1.2), "#8e44ad", "v");
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const Rfix = ui.matrix({ name: "{}^{EE}_{\\;\\;C}R", values: V.R_EE_CAM, digits: 0, width: 2.4 });
    const Rvar = ui.matrix({ name: "{}^{0}_{EE}R", values: V.quatToR(V.WALL_QUAT), width: 3.4, colLabels: ["$X_{EE}$", "$Y_{EE}$", "$Z_{EE}$"], colColors: AXIS_COLS(C) });
    const live = ui.tex("", { display: true });
    const update = () => {
      Rvar.set(V.quatToR(quat()));
      const vEE = V.cameraToEE(st.dir.v);
      live.set(`{}^{C}v = ${vecTex(ui, st.dir.v)} \\;\\to\\; {}^{EE}v = ${vecTex(ui, vEE)} \\;\\to\\; {}^{0}v = ${vecTex(ui, vBase())}`);
      view.redraw();
    };
    const sYaw = ui.slider({ label: "um z₀", labelTex: false,min: -Math.PI, max: Math.PI, step: 0.01, value: 0, unit: "rad", color: C.axisZ, onInput: (v) => { st.yaw = v; update(); } });
    const dirSel = ui.segmented({ options: DIRS.map((d) => ({ value: d.value, label: d.label })), value: "right", onChange: (v) => { st.dir = DIRS.find((d) => d.value === v); update(); } });

    ctx.text.append(
      ui.p("Die zweite Drehung ist anders als die erste: Wenn der Roboter seine Hand dreht, dreht sich der Endeffektor-Frame gegenüber der Basis mit. Wähl eine Richtung im Kamerabild und dreh die Hand."),
      ui.predict({
        question: "Der Roboter dreht die Hand um $z_0$. Welche Matrix ändert sich?",
        options: ["nur ${}^{EE}_{\\;\\;C}R$", "nur ${}^{0}_{EE}R$", "beide"],
        correct: 1,
        answer: "Nur ${}^{0}_{EE}R$. Die Kamera sitzt fest an der Hand, ${}^{EE}_{\\;\\;C}R$ bleibt gleich. Deshalb liest der Code in jeder Runde das aktuelle Quaternion aus <code>x</code>.",
        onReveal: () => { st.yaw = Math.PI / 2; sYaw.set(st.yaw); update(); },
      }),
      dirSel,
      sYaw,
      ui.quiz({
        question: "Warum darf man ${}^{0}_{EE}R$ nicht fest in den Code schreiben?",
        options: ["Weil sie von der aktuellen Orientierung des Endeffektors abhängt", "Weil sie nur für $v_z$ gilt", "Weil der Abstand zur Basis darin steht"],
        correct: 0,
        hints: ["", "Sie dreht alle drei Komponenten.", "Für eine Geschwindigkeit spielt der Abstand keine Rolle (freier Vektor)."],
        explain: "Das steht schon im Kommentar der Vorlage: „You cannot hard code this transformation because it depends of the current orientation“.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.row(ui.card({ title: "fest" }, Rfix), ui.card({ title: "ändert sich" }, Rvar)),
      live,
      ui.callout("bericht", "Bericht A3, Teil B, Task 4: „This rotation changes when the robot moves.“"),
      ctx.code.show({ file: CODE, from: "* transformVelocityFromEEFToBF", to: "void transformVelocityFromEEFToBF", mark: ["You cannot hard code this transformation"] })
    );
    update();

    // how much the orientation really changes in the recording (live from the data)
    const run = await V.loadServoRun();
    if (!ctx.active) return;
    let worst = 0;
    for (let i = 0; i < run.n; i++) {
      const q = [0, 1, 2, 3].map((k) => run.quat[k][i]);
      const d = Math.abs(V.dot(q, V.WALL_QUAT)) / V.norm(q);
      worst = Math.max(worst, 2 * Math.acos(Math.min(1, d)));
    }
    ctx.text.insertBefore(
      ui.callout("beobachtung", `In der Aufnahme <code>a3_servo</code> befiehlt der Code immer dieselbe Orientierung. Das gemessene Quaternion weicht trotzdem bis zu ${ui.fmt(worst, 3)} rad davon ab. Der Code rechnet mit dem gemessenen Wert.`),
      ctx.text.lastChild
    );
  },
};

// ---------------------------------------------------------------------------
export const stepKette = {
  id: "kette",
  title: "Die ganze Kette mit Zahlen",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const v = [0.2, 0, 0];
    let shown = false;
    const view = scene3d({
      ui,
      fit: wallFit(V),
      draw(S) {
        drawPlane(S, V, V.PLANE_DEFAULT);
        drawBase(S);
        const pose = drawCamera(S, V, V.WALL_POSE, V.WALL_QUAT, { cone: 0.22, camFrame: true });
        if (shown) S.arrow(pose.pos, V.eeToBase(V.WALL_QUAT, V.cameraToEE(v)).map((x) => x * 1.2), "#8e44ad", "v");
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    const cards = ["Kamera ${}^{C}v$", "Endeffektor ${}^{EE}v$", "Basis ${}^{0}v$"].map((t) => {
      const tx = ui.tex("", { display: true });
      return { tx, el: ui.card({ title: t }, tx) };
    });
    const Rall = ui.matrix({
      name: "{}^{0}_{C}R = {}^{0}_{EE}R\\;{}^{EE}_{\\;\\;C}R",
      values: V.matmul3(V.quatToR(V.WALL_QUAT), V.R_EE_CAM),
      digits: 0,
      width: 2.4,
      colLabels: ["$X_c$", "$Y_c$", "$Z_c$"],
      rowLabels: ["$x_0$", "$y_0$", "$z_0$"],
      colColors: AXIS_COLS(C),
    });
    const names = ["x", "y", "z"];
    const dirText = (vec) => {
      const k = [0, 1, 2].reduce((a, b) => (Math.abs(vec[b]) > Math.abs(vec[a]) ? b : a), 0);
      return (vec[k] < 0 ? "$-" : "$+") + names[k] + "_0$";
    };
    const dirTable = ui.valueTable({
      head: ["im Bild", "Kamera-Frame", "Basis-Frame (Wandpose)"],
      rows: [["rechts", "$+X_c$", ""], ["unten", "$+Y_c$", ""], ["auf die Wand zu", "$+Z_c$", ""]].map((r, i) => {
        const e = [0, 0, 0];
        e[i] = 1;
        r[2] = dirText(V.eeToBase(V.WALL_QUAT, V.cameraToEE(e)));
        return r;
      }),
    });
    const sliders = [0, 1, 2].map((i) =>
      ui.slider({ label: ["v_x", "v_y", "v_z"][i], min: -0.3, max: 0.3, step: 0.01, value: v[i], unit: "m/s", color: AXIS_COLS(C)[i], onInput: (val) => { v[i] = val; update(); } })
    );
    const update = () => {
      const e = V.cameraToEE(v);
      const b = V.eeToBase(V.WALL_QUAT, e);
      [v, e, b].forEach((vec, k) => cards[k].tx.set(vecTex(ui, vec)));
      view.redraw();
    };
    const rest = ui.h("div", { hidden: true }, ...sliders, ui.row(...cards.map((c) => c.el)), dirTable);

    ctx.text.append(
      ui.p("Jetzt alles zusammen, in der Startpose der Bildschleife (Quaternion $(0.5, 0.5, -0.5, 0.5)$)."),
      ui.predict({
        question: "Der Kreis liegt <b>rechts</b> im Bild ($u > 160$). Die Kamera muss nach rechts, damit er in die Mitte rutscht. Wohin fährt der Endeffektor im Basis-Frame?",
        options: ["nach $+x_0$", "nach $-x_0$", "nach $-y_0$ (zur Wand)", "nach $-z_0$"],
        correct: 1,
        answer: "Nach $-x_0$. Bild rechts ist $X_c$, das ist $+y_{EE}$, und das ist in der Wandpose $-x_0$. Die Kamera schaut zur Wand, also liegt „rechts im Bild“ auf der Seite von $-x$.",
        onReveal: () => { shown = true; rest.hidden = false; update(); },
      }),
      rest,
      ui.quiz({
        question: "„Bild unten“ ($+Y_c$) ist in der Wandpose im Basis-Frame …",
        options: ["$-z_0$ (nach unten)", "$+z_0$", "$-y_0$", "$+x_0$"],
        correct: 0,
        hints: ["", "Die Kamera hängt aufrecht: unten im Bild ist unten in der Welt.", "$-y_0$ ist die Blickrichtung $Z_c$.", "$\\pm x_0$ ist links/rechts im Bild."],
        explain: "Zweite Spalte von ${}^{0}_{C}R$: $Y_c = (0, 0, -1)$. Die Kamera hängt aufrecht, Bild unten ist unten in der Welt.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      Rall,
      ui.callout("bericht", "Bericht A3, Teil B, Task 4: In der Startpose ist $Z_{EE} = (0, -1, 0)$, die Kamera schaut zur Ebene. Die beiden anderen Richtungen ($X_c = -x_0$, $Y_c = -z_0$) rechnet die Tabelle hier mit derselben Formel aus."),
      ctx.code.show({ file: CODE, from: "PrVector3 vel_ee_cf = Jv_inv*vel_f_ff;", lines: 7, mark: ["transformVelocityFromCFToEEF(vel_ee_cf", "transformVelocityFromEEFToBF(x, vel_ee_eef"] })
    );
    update();
  },
};

// ---------------------------------------------------------------------------
export const stepPraesentation18 = {
  id: "praesentation",
  title: "Für die Präsentation",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const view = scene3d({
      ui,
      fit: wallFit(V),
      draw(S) {
        drawPlane(S, V, V.PLANE_DEFAULT);
        drawBase(S);
        drawCamera(S, V, V.WALL_POSE, V.WALL_QUAT, { cone: 0.22, camFrame: true, eeFrame: true });
      },
    });
    ctx.stage.custom().append(view);
    ctx.onLeave(() => view.destroy());

    ctx.text.append(
      ui.p("Die ganze Aufgabe B4 in einer Zeile:"),
      ui.tex("{}^{0}v = {}^{0}_{EE}R(q)\\;{}^{EE}_{\\;\\;C}R\\;{}^{C}v,\\qquad {}^{EE}_{\\;\\;C}R\\;{}^{C}v = (-v_y,\\ v_x,\\ v_z)", { display: true }),
      ui.p("Erst laut antworten, dann aufklappen. Mit EN/DE wechselst du die Sprache der Antwort."),
      ui.presentation({ items: PRES_ITEMS })
    );
    ctx.board.append(
      ctx.code.show({ file: CODE, from: "void transformVelocityFromCFToEEF", maxHeight: 160 }),
      ctx.code.show({ file: CODE, from: "void transformVelocityFromEEFToBF", maxHeight: 220 })
    );
    ctx.done();
  },
};
