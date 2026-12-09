// Chapter 2: DH parameters (task A1).
// Steps 1-2 show one general DH transform between two frames (drawn in the "sim" orientation,
// x right, y up, z towards the viewer). From step 3 on everything is on the arm of Fig. 1
// (model "sheet", y down, z into the page), with the DH frames of the core.

// ---------------------------------------------------------------------------
// local helpers
// ---------------------------------------------------------------------------

const X_GRP = "#c2410c"; // parameters that belong to the x axis (alpha, a)
const Z_GRP = "#1e40af"; // parameters that belong to the z axis (d, theta)
const HL = "var(--hl)"; // highlighted cells (theme token in css/base.css)

function pm(ui, M, d = 2) {
  return "\\begin{pmatrix}" + M.map((r) => r.map((v) => (typeof v === "number" ? ui.num(v, d) : v)).join(" & ")).join(" \\\\ ") + "\\end{pmatrix}";
}

function add(a, b) {
  return a.map((v, i) => v + b[i]);
}

function scale(a, s) {
  return a.map((v) => v * s);
}

function colOf(T, j) {
  return [T[0][j], T[1][j], T[2][j]];
}

function originOf(T) {
  return [T[0][3], T[1][3], T[2][3]];
}

// product of the DH rows [alpha, a, d, theta] (general Craig matrix of the core)
function chain(kin, rows) {
  return rows.reduce((T, r) => kin.matMul(T, kin.dhTransform(r[0], r[1], r[2], r[3])), kin.identity(4));
}

// Frame drawn with arrows. Own helper because RobotView.showFrame only knows the fixed DH frames.
// Hiding draws zero-length arrows (handle.setVisible of an arrow is undone by its next update).
function makeFrame(robot, C, { name, length = 0.14, width = 0.8, showZ = true, frame = "sim" }) {
  const colors = [C.axisX, C.axisY, C.axisZ];
  const idx = showZ ? [0, 1, 2] : [0, 1];
  let T = null, visible = true;
  const arrows = idx.map((j) =>
    robot.addArrow({ from: [0, 0, 0], vec: [0, 0, 0], color: colors[j], label: "xyz"[j] + "_{" + name + "}", width, frame })
  );
  const draw = () => {
    if (!T) return;
    const o = originOf(T);
    idx.forEach((j, k) => arrows[k].set({ from: o, vec: visible ? scale(colOf(T, j), length) : [0, 0, 0] }));
  };
  const api = {
    set(Tn) {
      T = Tn;
      draw();
      return api;
    },
    setVisible(on) {
      visible = !!on;
      draw();
      return api;
    },
    remove() {
      arrows.forEach((a) => a.remove());
    },
  };
  return api;
}

// arc around center c in the plane spanned by unit vectors u, v: from angle 0 to phi
function arc3(c, u, v, r, phi, n = 36) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const a = (phi * k) / n;
    pts.push(add(c, add(scale(u, r * Math.cos(a)), scale(v, r * Math.sin(a)))));
  }
  return pts;
}

function ease(x) {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function animator() {
  let raf = 0, token = 0;
  return {
    run(phases, ms = 900) {
      const my = ++token;
      cancelAnimationFrame(raf);
      let i = 0, start = performance.now();
      return new Promise((resolve) => {
        const tick = (now) => {
          if (my !== token) return resolve(false);
          const x = Math.min(1, (now - start) / ms);
          phases[i](ease(x));
          if (x >= 1) {
            i++;
            start = now;
            if (i >= phases.length) return resolve(true);
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      });
    },
    stop() {
      token++;
      cancelAnimationFrame(raf);
    },
  };
}

// ---------------------------------------------------------------------------
// general DH transform between frame i-1 and frame i (steps 1 and 2)
// ---------------------------------------------------------------------------
const PARAMS = [
  { key: "alpha", tex: "\\alpha_{i-1}", min: -Math.PI, max: Math.PI, unit: "rad", value: 0.6, color: X_GRP },
  { key: "a", tex: "a_{i-1}", min: -0.1, max: 0.5, unit: "m", value: 0.35, color: X_GRP },
  { key: "theta", tex: "\\theta_i", min: -Math.PI, max: Math.PI, unit: "rad", value: 0.7, color: Z_GRP },
  { key: "d", tex: "d_i", min: -0.25, max: 0.25, unit: "m", value: 0.15, color: Z_GRP },
];

function genericDh(ctx) {
  const { ui, kin, robot } = ctx;
  const C = ui.COLORS;
  // arm parked hanging down and faded; view on the two frames from the side
  robot.setJoints([Math.PI / 2, Math.PI / 2, 0]);
  robot.highlight({ joint: 4 });
  // frame i-1 sits at BASE (simulator orientation), away from the parked arm and the pedestal
  const BASE = [0.3, 0.35, 0];
  robot.fitView([0.02, 0.02], [0.85, -0.72], "iso");
  const sh = (pt) => add(pt, BASE);
  const shT = (T) => T.map((r, i) => r.map((v, j) => (j === 3 && i < 3 ? v + BASE[i] : v)));

  const p = {};
  PARAMS.forEach((d) => (p[d.key] = d.value));

  const F0 = makeFrame(robot, C, { name: "i-1", length: 0.15, width: 0.6 });
  F0.set(shT(kin.identity(4)));
  const F1raw = makeFrame(robot, C, { name: "i", length: 0.15, width: 0.9 });
  const F1 = { set: (T) => F1raw.set(shT(T)) };
  const path = (opts) => {
    const h = robot.addPath(Object.assign({ frame: "sim" }, opts, { points: (opts.points || []).map(sh) }));
    const raw = h.setPoints;
    h.setPoints = (pts) => raw(pts.map(sh));
    return h;
  };
  const zPrev = path({ points: [[0, 0, -0.25], [0, 0, 0.3]], color: C.axisZ, dashed: true, width: 1.5 });
  const zCur = path({ color: C.axisZ, dashed: true, width: 1.5 });
  const xCopy = path({ color: C.axisX, dashed: true, width: 1.5 });
  const zCopy = path({ color: C.axisZ, dashed: true, width: 1.5 });
  const el = {
    a: path({ color: X_GRP, width: 5 }),
    alpha: path({ color: X_GRP, width: 3, dashed: true }),
    d: path({ color: Z_GRP, width: 5 }),
    theta: path({ color: Z_GRP, width: 3, dashed: true }),
  };
  const lab = {};
  for (const [k, txt, c] of [["a", "a", X_GRP], ["alpha", "α", X_GRP], ["d", "d", Z_GRP], ["theta", "θ", Z_GRP]])
    lab[k] = (() => {
      const m = robot.addMarker({ at: BASE, label: txt, color: c, size: 0.01, frame: "sim" });
      return { set: (o) => m.set({ at: sh(o.at) }) };
    })();

  const M = ui.matrix({ name: "{}^{i-1}_{\\ \\ i}T", values: kin.identity(4), width: 3.2 });
  let selected = null;

  function update() {
    const { alpha, a, theta, d } = p;
    const T = kin.dhTransform(alpha, a, d, theta);
    F1.set(T);
    M.set(T);
    const ex = [1, 0, 0];
    const yP = [0, Math.cos(alpha), Math.sin(alpha)]; // y after R_X(alpha)
    const zP = [0, -Math.sin(alpha), Math.cos(alpha)]; // z after R_X(alpha) = z_i
    const Mp = [a, 0, 0];
    const O = originOf(T);
    zCur.setPoints([add(O, scale(zP, -0.25)), add(O, scale(zP, 0.3))]);
    el.a.setPoints([[0, 0, 0], Mp]);
    el.d.setPoints([Mp, O]);
    zCopy.setPoints([Mp, add(Mp, [0, 0, 0.17])]);
    el.alpha.setPoints(arc3(Mp, [0, 0, 1], [0, -1, 0], 0.12, alpha));
    xCopy.setPoints([O, add(O, scale(ex, 0.17))]);
    el.theta.setPoints(arc3(O, ex, yP, 0.1, theta));
    lab.a.set({ at: add(scale(Mp, 0.5), [0, -0.03, 0]) });
    lab.d.set({ at: add(add(Mp, scale(zP, d / 2)), [0.02, 0, 0]) });
    lab.alpha.set({ at: add(Mp, add(scale([0, 0, 1], 0.15 * Math.cos(alpha / 2)), scale([0, -1, 0], 0.15 * Math.sin(alpha / 2)))) });
    lab.theta.set({ at: add(O, add(scale(ex, 0.13 * Math.cos(theta / 2)), scale(yP, 0.13 * Math.sin(theta / 2)))) });
  }
  function select(key) {
    selected = key;
    for (const k of Object.keys(el)) el[k].set({ width: !key || k === key ? (k === "a" || k === "d" ? 6 : 3.5) : 1.5 });
  }
  const sliders = {};
  for (const d of PARAMS)
    sliders[d.key] = ui.slider({ label: d.tex, min: d.min, max: d.max, step: 0.01, value: d.value, unit: d.unit, color: d.color, onInput: (v) => ((p[d.key] = v), update()) });
  const setP = (vals) => {
    Object.assign(p, vals);
    for (const k of Object.keys(vals)) sliders[k].set(p[k]);
    update();
  };
  update();
  return { p, sliders, update, select, setP, M, get selected() { return selected; } };
}

// ---------------------------------------------------------------------------
// chapter
// ---------------------------------------------------------------------------
export default {
  id: "k2",
  title: "DH-Parameter",
  kurz: "Die DH-Tabelle aus Fig. 1 ablesen",
  aufgabe: "A1",
  steps: [
    // -----------------------------------------------------------------------
    {
      id: "vier-zahlen",
      title: "Vier Zahlen pro Glied",
      mount(ctx) {
        const { ui } = ctx;
        const anim = animator();
        const g = genericDh(ctx);
        const caption = ui.p("&nbsp;");
        const STEPS = [
          ["alpha", "1. um $x_{i-1}$ drehen: $R_X(\\alpha_{i-1})$"],
          ["a", "2. entlang $x_{i-1}$ verschieben: $D_X(a_{i-1})$"],
          ["theta", "3. um $z_i$ drehen: $R_Z(\\theta_i)$"],
          ["d", "4. entlang $z_i$ verschieben: $D_Z(d_i)$"],
        ];
        function play() {
          const target = Object.assign({}, g.p);
          g.setP({ alpha: 0, a: 0, theta: 0, d: 0 });
          const phases = STEPS.map(([key, text]) => (s) => {
            caption.innerHTML = ui.rich("<b>" + text + "</b>");
            g.select(key);
            g.setP({ [key]: target[key] * s });
          });
          anim.run(phases, 1000).then((ok) => {
            if (!ok || !ctx.active) return;
            g.select(null);
            caption.innerHTML = ui.rich("Fertig: Frame $i$ liegt da, wo die vier Schritte ihn hinbringen.");
          });
        }

        ctx.text.append(
          ui.p("Zwischen zwei Gliedern liegt eine Transformation. Die <b>DH-Konvention</b> (Denavit-Hartenberg, nach Craig wie im Tutorial) beschreibt sie mit nur <b>vier Zahlen</b>. Dafür legt man die Frames nach festen Regeln: $z_i$ entlang der Gelenkachse $i$, $x_{i-1}$ entlang des gemeinsamen Lots (common perpendicular) der Achsen $i-1$ und $i$."),
          ui.p("Probier die vier Regler aus. Jeder macht genau eine Bewegung von Frame $i$. Oder spiel die vier Schritte nacheinander ab."),
          g.sliders.alpha,
          g.sliders.a,
          g.sliders.theta,
          g.sliders.d,
          ui.buttons(ui.button("Vier Schritte abspielen", play, { variant: "primary" })),
          caption,
          ui.quiz({
            question: "In welcher Reihenfolge setzt sich ${}^{i-1}_{\\ \\ i}T$ aus den vier Schritten zusammen (Tutorial T2)?",
            options: [
              "$R_X(\\alpha_{i-1})\\;D_X(a_{i-1})\\;R_Z(\\theta_i)\\;D_Z(d_i)$",
              "$R_Z(\\theta_i)\\;D_Z(d_i)\\;R_X(\\alpha_{i-1})\\;D_X(a_{i-1})$",
              "egal, alle Reihenfolgen geben dasselbe",
            ],
            correct: 0,
            hints: ["", "Erst kommen die beiden Parameter mit Index $i-1$, die zur $x$-Achse gehören.", "Kapitel 1, Schritt 6: Die Reihenfolge ändert das Ergebnis."],
            explain: "Erst um und entlang $x_{i-1}$, dann um und entlang $z_i$. Jeder Schritt geht entlang der Achsen des Frames, der bis dahin erreicht ist.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Allgemeine DH-Matrix (Bericht, Task 2; Tutorial, Craig S. 74)" },
            ui.tex("{}^{i-1}_{\\ \\ i}T = \\begin{pmatrix} c\\theta_i & -s\\theta_i & 0 & a_{i-1} \\\\ s\\theta_i\\,c\\alpha_{i-1} & c\\theta_i\\,c\\alpha_{i-1} & -s\\alpha_{i-1} & -s\\alpha_{i-1}\\,d_i \\\\ s\\theta_i\\,s\\alpha_{i-1} & c\\theta_i\\,s\\alpha_{i-1} & c\\alpha_{i-1} & c\\alpha_{i-1}\\,d_i \\\\ 0 & 0 & 0 & 1 \\end{pmatrix}", { display: true }),
            ui.p("Mit den Werten der Regler:"),
            g.M
          ),
          ui.callout("merke", "Vorteile der DH-Konvention (Tutorial T2): so wenige Parameter wie möglich, gleiche Bezeichnungen für jeden Roboter, und schnell zu rechnen, wichtig für Regelschleifen mit hohem Takt."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "General DH transform between frame i-1 and frame i", lines: 7, title: "Kommentar über computeT0_1" })
        );
        return () => anim.stop();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "messen",
      title: "Wie man die vier Parameter misst",
      mount(ctx) {
        const { ui } = ctx;
        const anim = animator();
        const g = genericDh(ctx);
        const DEF = {
          alpha: "$\\alpha_{i-1}$ (link twist): Winkel von $z_{i-1}$ nach $z_i$, gemessen <b>um</b> $x_{i-1}$.",
          a: "$a_{i-1}$ (link length): Abstand von $z_{i-1}$ zu $z_i$, gemessen <b>entlang</b> $x_{i-1}$.",
          d: "$d_i$ (link offset): Abstand von $x_{i-1}$ zu $x_i$, gemessen <b>entlang</b> $z_i$.",
          theta: "$\\theta_i$ (joint angle): Winkel von $x_{i-1}$ nach $x_i$, gemessen <b>um</b> $z_i$.",
        };
        const def = ui.callout("merke", DEF.alpha, { title: "Definition (Bericht, Task 1)" });
        const body = def.querySelector(".ui-callout-body");
        const seg = ui.segmented({
          options: [
            { value: "alpha", label: "$\\alpha_{i-1}$" },
            { value: "a", label: "$a_{i-1}$" },
            { value: "d", label: "$d_i$" },
            { value: "theta", label: "$\\theta_i$" },
          ],
          value: "alpha",
          onChange: (v) => {
            seg.value = v;
            g.select(v);
            body.innerHTML = ui.rich(DEF[v]);
          },
        });
        g.select("alpha");
        const wiggle = (key, amount) => {
          const from = g.p[key];
          anim.run([(s) => g.setP({ [key]: from + amount * Math.sin(s * Math.PI) }), (s) => g.setP({ [key]: from - amount * Math.sin(s * Math.PI) })], 900);
        };

        ctx.text.append(
          ui.p("Wähle einen Parameter. Rechts wird hervorgehoben, was er misst. Merke dir das Muster: zwei Parameter gehören zur $x$-Achse (orange), zwei zur $z$-Achse (blau)."),
          seg,
          def,
          ui.p("Ein Gelenk bewegt genau <b>einen</b> Parameter, die Gelenkvariable. Die anderen drei sind fest (Tutorial T2). Probier beide Gelenkarten aus:"),
          ui.buttons(
            ui.button("Drehgelenk (revolute) bewegen", () => wiggle("theta", 0.9), { variant: "small" }),
            ui.button("Schubgelenk (prismatic) bewegen", () => wiggle("d", 0.12), { variant: "small" })
          ),
          g.sliders.alpha,
          g.sliders.a,
          g.sliders.theta,
          g.sliders.d,
          ui.quiz({
            question: "Bei einem <b>Drehgelenk</b>: in welchem Parameter steckt die Gelenkvariable $q_i$?",
            options: ["$\\alpha_{i-1}$", "$a_{i-1}$", "$d_i$", "$\\theta_i$"],
            correct: 3,
            hints: ["$\\alpha$ ist der feste Winkel zwischen zwei Gelenkachsen.", "$a$ ist eine feste Länge des Glieds.", "$d_i$ ist die Variable eines Schubgelenks."],
            explain: "Ein Drehgelenk dreht um seine eigene Achse $z_i$, also ändert sich $\\theta_i$. Bei unserem Puma sind alle drei Gelenke Drehgelenke, darum steht $q_i$ immer in der $\\theta$-Spalte.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card(
            { title: "Übersicht (Tutorial T2, Craig S. 69)" },
            ui.valueTable({
              head: ["Parameter", "gehört zu", "Drehgelenk", "Schubgelenk"],
              rows: [
                ["<span style='color:" + X_GRP + "'>$\\alpha_{i-1}$ link twist</span>", "$x_{i-1}$", "fest", "fest"],
                ["<span style='color:" + X_GRP + "'>$a_{i-1}$ link length</span>", "$x_{i-1}$", "fest", "fest"],
                ["<span style='color:" + Z_GRP + "'>$d_i$ link offset</span>", "$z_i$", "fest", "<b>Variable</b>"],
                ["<span style='color:" + Z_GRP + "'>$\\theta_i$ joint angle</span>", "$z_i$", "<b>Variable</b>", "fest"],
              ],
            })
          ),
          ui.callout("merke", "$\\alpha$ und $a$ gehören zur $x$-Achse (Winkel und Abstand zwischen zwei $z$-Achsen), $d$ und $\\theta$ zur $z$-Achse (Abstand und Winkel zwischen zwei $x$-Achsen). Das Vorzeichen eines Winkels kommt aus der Rechte-Hand-Regel um die Messachse."),
          ui.callout("bericht", "Task 1 beginnt genau mit diesen vier Definitionen und dann: „All joints are revolute, so the joint angle $q_i$ is in $\\theta_i$.“"),
          ui.card({ title: "Matrix live" }, g.M)
        );
        return () => anim.stop();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "fig1",
      title: "Die Frames aus Fig. 1",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        robot.fitView([-0.3, 0.35], [1.0, -0.75]);
        robot.enableDrag(true);
        const ORDER = ["0", "1", "2", "3", "E"];
        const INFO = {
          "0": "<b>Frame 0</b> (Basis, base frame): Ursprung in Gelenk 1. $x_0$ zeigt nach rechts, $y_0$ nach <b>unten</b>, $z_0$ in die Seite hinein. Er bewegt sich nie.",
          "1": "<b>Frame 1</b>: gleicher Ursprung, dreht mit Gelenk 1. Bei $q_1 = 0$ liegt er genau auf Frame 0, darum steht in Fig. 1 $x_{0,1}$, $y_{0,1}$. $x_1$ zeigt entlang Glied 1 zu Gelenk 2.",
          "2": "<b>Frame 2</b>: Ursprung in Gelenk 2, also $L_1$ entlang $x_1$. $x_2$ zeigt entlang Glied 2, in der Nullstellung nach <b>oben</b>. $y_2$ zeigt dann nach rechts.",
          "3": "<b>Frame 3</b>: Ursprung in Gelenk 3, $L_2$ entlang $x_2$. $x_3$ zeigt entlang Glied 3, in der Nullstellung ebenfalls nach oben.",
          E: "<b>Frame E</b> (end effector): an der Hand, $L_3$ entlang $x_3$. Gleiche Richtung wie Frame 3, weil dazwischen kein Gelenk ist.",
        };
        const JOINT = { "0": 1, "1": 1, "2": 2, "3": 3, E: null };
        let n = 0;
        const info = ui.h("div", { class: "ui-card", style: { minHeight: "70px" } });
        function show(k) {
          n = Math.max(0, Math.min(5, k));
          robot.hideFrames();
          robot.showFrames(ORDER.slice(0, n));
          const last = ORDER[n - 1];
          info.innerHTML = n ? ui.rich(INFO[last]) : ui.rich("Noch kein Frame gezeigt. Klick auf <b>Nächster Frame</b>.");
          robot.highlight(n && JOINT[last] ? { joint: JOINT[last] } : null);
          nextBtn.textContent = n < 5 ? "Nächster Frame (" + ORDER[n] + ")" : "Alle Frames gezeigt";
        }
        const nextBtn = ui.button("Nächster Frame", () => show(n + 1), { variant: "primary" });

        const table = ui.valueTable({
          head: ["Frame", "Ursprung $x$", "Ursprung $y$", "$x_i$ zeigt nach"],
          rows: ORDER.map((f) => [f, 0, 0, ""]),
        });
        const dirName = (v) => {
          const a = Math.atan2(v[1], v[0]); // sheet frame: y down
          const names = ["rechts", "rechts unten", "unten", "links unten", "links", "links oben", "oben", "rechts oben"];
          const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
          return names[k] + " (" + ui.fmt(v[0]) + ", " + ui.fmt(v[1]) + ")";
        };
        function update(q) {
          const P = kin.framePoses(q);
          ORDER.forEach((f, i) => table.setCell(i, 1, P[f][0][3]).setCell(i, 2, P[f][1][3]).setCell(i, 3, dirName([P[f][0][0], P[f][1][0]])));
        }
        const sliders = ui.jointSliders(robot, { presets: [{ label: "Nullstellung (Fig. 1)", q: [0, 0, 0] }, { label: "(0.4, 0.5, −0.6)", q: [0.4, 0.5, -0.6] }], onChange: update });

        ctx.text.append(
          ui.p("Das Blatt gibt die Frames vor: „Use the frame assignment depicted in Fig. 1“. Fig. 1 zeigt den Arm in der Nullstellung (zero configuration). Geh die Frames nacheinander durch."),
          ui.buttons(nextBtn, ui.button("Alle zeigen", () => show(5), { variant: "small" }), ui.button("Von vorn", () => show(0), { variant: "small" })),
          info,
          ui.p("Danach kannst du die Gelenke bewegen: Jeder Frame hängt an seinem Glied und dreht mit. Mit <b>Schräg</b> oben rechts siehst du die $z$-Achsen."),
          sliders,
          ui.quiz({
            question: "Wohin zeigt $x_2$ in der Nullstellung?",
            options: ["nach rechts, wie $x_1$", "nach oben, entlang Glied 2", "in die Seite hinein"],
            correct: 1,
            hints: ["Zeig Frame 2 bei $q = 0$ und vergleiche mit $x_1$.", "", "In die Seite hinein zeigen die $z$-Achsen."],
            explain: "$x_2$ liegt entlang Glied 2, und das steht in der Nullstellung senkrecht. $x_1$ zeigt dagegen nach rechts. Die beiden Frames sind also schon bei $q_2 = 0$ gegeneinander verdreht (Schritt 6).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Lage der Frames im Frame 0 (live, Fig. 1: y nach unten)" }, table),
          ui.callout("merke", "Alle $z$-Achsen zeigen in die Seite hinein und sind parallel zu den Gelenkachsen. Jede $x$-Achse zeigt entlang ihres Glieds zum nächsten Gelenk. $y$ ergänzt nach der Rechte-Hand-Regel."),
          ui.callout("bericht", "Task 1: „We read the DH parameters from Fig. 1 of the sheet.“ Die Frames selbst haben wir nicht gewählt, sie stehen im Blatt.")
        );
        show(0);
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "tabelle",
      title: "Die DH-Tabelle, Zeile für Zeile",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.fitView([-0.3, 0.35], [1.0, -0.75]);
        const PREV = ["0", "1", "2", "3"];
        const CUR = ["1", "2", "3", "E"];
        const ROWNAME = ["1", "2", "3", "4(E)"];
        const SUB = ["0", "1", "2", "3"];
        const LEN = [0, kin.L1, kin.L2, kin.L3];
        const VAL = [
          ["0", "0", "0", "q_1"],
          ["0", "L_1", "0", "q_2 - \\frac{\\pi}{2}"],
          ["0", "L_2", "0", "q_3"],
          ["0", "L_3", "0", "0"],
        ];
        const revealed = new Set();
        let sel = null;
        let overlays = [];
        let labelUpdaters = [];
        const explain = ui.h("div");

        // --- table in the text column
        const tds = [];
        const table = ui.h("table", { class: "ui-values", style: { width: "100%", margin: "6px 0" } });
        const headTr = ui.h("tr");
        ["$i$", "$\\alpha_{i-1}$", "$a_{i-1}$", "$d_i$", "$\\theta_i$"].forEach((t, c) => {
          const th = ui.h("th", { html: ui.rich(t), style: { textAlign: "center" } });
          if (c === 1 || c === 2) th.style.color = X_GRP;
          if (c === 3 || c === 4) th.style.color = Z_GRP;
          headTr.appendChild(th);
        });
        table.appendChild(ui.h("thead", {}, headTr));
        const tbody = ui.h("tbody");
        table.appendChild(tbody);
        for (let r = 0; r < 4; r++) {
          const tr = ui.h("tr");
          const th = ui.h("th", { style: { cursor: "pointer", textAlign: "center" }, title: "ganze Zeile aufdecken", onclick: () => pickRow(r) }, ROWNAME[r]);
          tr.appendChild(th);
          tds.push([]);
          for (let c = 0; c < 4; c++) {
            const td = ui.h("td", { style: { cursor: "pointer", textAlign: "center", borderRadius: "6px", minWidth: "64px" }, onclick: () => pickCell(r, c) });
            tr.appendChild(td);
            tds[r].push(td);
          }
          tbody.appendChild(tr);
        }
        function liveNum(r, c, q) {
          if (c === 1) return LEN[r];
          if (c === 3) return kin.dhTable(q)[r][3];
          return null;
        }
        function render() {
          const q = robot.getJoints();
          for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++) {
              const td = tds[r][c];
              const key = r + "," + c;
              const isSel = sel && sel.r === r && (sel.c === c || sel.c === null);
              td.style.background = isSel ? HL : "";
              if (!revealed.has(key)) {
                td.innerHTML = "<span style='color:var(--muted)'>?</span>";
                continue;
              }
              const v = liveNum(r, c, q);
              const showNum = v !== null && VAL[r][c] !== "0";
              td.innerHTML = ui.rich("$" + VAL[r][c] + "$") + (showNum ? "<br><span style='font-size:12px;color:var(--muted)'>= " + ui.fmt(v) + "</span>" : "");
            }
        }

        // --- what a cell measures, drawn on the arm (sheet frame, functions follow the joints)
        const pose = (f) => (q) => kin.framePoses(q)[f];
        const org = (f) => (q) => {
          const T = kin.framePoses(q)[f];
          return [T[0][3], T[1][3]];
        };
        const zLine = (f) => (q) => {
          const o = org(f)(q);
          return [[o[0], o[1], -0.25], [o[0], o[1], 0.25]];
        };
        function clearSel() {
          overlays.forEach((h) => h.remove());
          overlays = [];
          labelUpdaters = [];
          robot.hideFrames();
          robot.highlight(null);
        }
        function drawA(r) {
          if (r === 0) {
            overlays.push(robot.addMarker({ at: [0, 0], label: "a_0 = 0: Frame 0 und 1 im selben Punkt", color: X_GRP, size: 0.6 }));
            return;
          }
          robot.highlight({ link: r });
          overlays.push(
            robot.addArrow({
              from: org(PREV[r]),
              vec: (q) => {
                const T = pose(PREV[r])(q);
                return [T[0][0] * LEN[r], T[1][0] * LEN[r]];
              },
              color: X_GRP,
              width: 1.1,
              label: "a_" + SUB[r] + " = L_" + r,
            })
          );
        }
        function drawTheta(r) {
          const sweep = (q) => {
            const Tp = pose(PREV[r])(q);
            const o = org(CUR[r])(q);
            const phi = Math.atan2(Tp[1][0], Tp[0][0]);
            const th = kin.dhTable(q)[r][3];
            const pts = [];
            for (let k = 0; k <= 32; k++) {
              const a = phi + (th * k) / 32;
              pts.push([o[0] + 0.1 * Math.cos(a), o[1] + 0.1 * Math.sin(a)]);
            }
            return pts;
          };
          overlays.push(robot.addPath({ points: sweep, color: Z_GRP, width: 3.5 }));
          overlays.push(
            robot.addPath({
              points: (q) => {
                const Tp = pose(PREV[r])(q);
                const o = org(CUR[r])(q);
                return [o, [o[0] + 0.17 * Tp[0][0], o[1] + 0.17 * Tp[1][0]]];
              },
              color: C.axisX,
              dashed: true,
              width: 2,
            })
          );
          const lab = robot.addMarker({
            at: (q) => {
              const s = sweep(q);
              const m = s[16];
              const o = org(CUR[r])(q);
              return [o[0] + 1.5 * (m[0] - o[0]), o[1] + 1.5 * (m[1] - o[1])];
            },
            label: " ", // placeholder: an overlay made without a label can never get one later
            color: Z_GRP,
            size: 0.01,
          });
          const setLabel = (q) => lab.set({ label: "θ_" + CUR[r].replace("E", "4") + " = " + ui.fmt(kin.dhTable(q)[r][3]) });
          labelUpdaters.push(setLabel);
          setLabel(robot.getJoints());
          overlays.push(lab);
        }
        function drawZ(r, text) {
          robot.setCamera("iso");
          overlays.push(robot.addPath({ points: zLine(PREV[r]), color: C.axisZ, dashed: true, width: 2.5 }));
          overlays.push(robot.addPath({ points: zLine(CUR[r]), color: C.axisZ, dashed: true, width: 2.5 }));
          overlays.push(robot.addMarker({ at: org(CUR[r]), label: text, color: C.axisZ, size: 0.6 }));
        }
        const EXPLAIN = [
          (r) => "$\\alpha_{" + SUB[r] + "} = 0$: Winkel von $z_{" + PREV[r] + "}$ nach $z_{" + CUR[r] + "}$ um $x_{" + PREV[r] + "}$. Die beiden $z$-Achsen (gestrichelt) sind parallel, also ist der Winkel 0.",
          (r) => (r === 0 ? "$a_0 = 0$: Frame 0 und Frame 1 liegen im selben Punkt, der Abstand der Achsen $z_0$ und $z_1$ ist 0." : "$a_{" + SUB[r] + "} = L_" + r + "$: Abstand von $z_{" + PREV[r] + "}$ zu $z_{" + CUR[r] + "}$ entlang $x_{" + PREV[r] + "}$. Das ist die Länge von Glied " + r + "."),
          (r) => "$d_{" + CUR[r].replace("E", "4") + "} = 0$: Abstand von $x_{" + PREV[r] + "}$ zu $x_{" + CUR[r] + "}$ entlang $z_{" + CUR[r] + "}$. Alle Frames liegen in einer Ebene, es gibt keine Verschiebung entlang $z$.",
          (r) =>
            r === 3
              ? "$\\theta_4 = 0$: Zwischen Frame 3 und $E$ ist kein Gelenk, $x_E$ zeigt immer wie $x_3$."
              : "$\\theta_{" + CUR[r] + "}$: Winkel von $x_{" + PREV[r] + "}$ (gestrichelt) nach $x_{" + CUR[r] + "}$ um $z_{" + CUR[r] + "}$. Hier steckt die Gelenkvariable $q_{" + CUR[r] + "}$" + (r === 1 ? ", plus ein fester Versatz (Schritt 6)." : "."),
        ];
        function drawSel() {
          clearSel();
          if (!sel) {
            explain.innerHTML = ui.rich("Klick auf ein <b>?</b> oder auf eine Zeilennummer.");
            return;
          }
          const { r, c } = sel;
          robot.showFrames([PREV[r], CUR[r]]);
          if (c === 0) drawZ(r, "z parallel: α = 0");
          else if (c === 2) drawZ(r, "gleiche Ebene: d = 0");
          else robot.setCamera("front");
          if (c === 1 || c === null) drawA(r);
          if (c === 3 || c === null) drawTheta(r);
          const parts = c === null ? [0, 1, 2, 3] : [c];
          explain.innerHTML = parts.map((k) => "<p>" + ui.rich(EXPLAIN[k](r)) + "</p>").join("");
        }
        function pickCell(r, c) {
          revealed.add(r + "," + c);
          sel = { r, c };
          render();
          drawSel();
        }
        function pickRow(r) {
          for (let c = 0; c < 4; c++) revealed.add(r + "," + c);
          sel = { r, c: null };
          render();
          drawSel();
        }

        const numTable = ui.valueTable({ head: ["Zeile", "$\\alpha_{i-1}$", "$a_{i-1}$", "$d_i$", "$\\theta_i$"], rows: ROWNAME.map((n) => [n, 0, 0, 0, 0]) });
        const sliders = ui.jointSliders(robot, {
          presets: [{ label: "Nullstellung", q: [0, 0, 0] }, { label: "(0.4, 0.5, −0.6)", q: [0.4, 0.5, -0.6] }],
          onChange: (q) => {
            kin.dhTable(q).forEach((row, i) => row.forEach((v, j) => numTable.setCell(i, j + 1, v)));
            labelUpdaters.forEach((f) => f(q));
            render();
          },
        });

        ctx.text.append(
          ui.p("Jetzt füllst du Tabelle 1 des Blatts. Jede Zeile $i$ führt von Frame $i-1$ zu Frame $i$. Klick auf ein <b>?</b>: Der Wert erscheint, und am Arm siehst du, was er misst. Ein Klick auf die Zeilennummer deckt die ganze Zeile auf."),
          table,
          ui.buttons(
            ui.button("Alle aufdecken", () => {
              for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) revealed.add(r + "," + c);
              render();
            }, { variant: "small" })
          ),
          ui.p("Beweg die Gelenke: In der $\\theta$-Spalte laufen die Zahlen mit, alles andere bleibt fest."),
          sliders,
          ui.quiz({
            question: "Was misst $a_1$ in Zeile 2?",
            options: ["die Länge $L_1$ von Glied 1, also den Abstand von $z_1$ und $z_2$ entlang $x_1$", "den Winkel zwischen $x_1$ und $x_2$", "die Verschiebung entlang $z_2$"],
            correct: 0,
            hints: ["", "Das ist $\\theta_2$. Winkel stehen in $\\alpha$ und $\\theta$.", "Das ist $d_2$, und der ist hier 0."],
            explain: "$a_{i-1}$ ist der Abstand der Gelenkachsen, also die Gliedlänge: $a_1 = L_1 = 0.41$ m, $a_2 = L_2 = 0.43$ m, $a_3 = L_3 = 0.06$ m.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Was die gewählte Zelle misst" }, explain),
          ui.card({ title: "Die Tabelle als Zahlen (wie das Array DH im Code)" }, numTable),
          ui.callout("bericht", "Task 1, Tabelle „DH parameters for the 3-DoF RRR Puma“ mit den Zeilen 1, 2, 3, 4(E) und den Spalten $\\alpha_{i-1}$, $a_{i-1}$, $d_i$, $\\theta_i$. Die Längen sind gerundet $L_1 = 0.41$, $L_2 = 0.43$, $L_3 = 0.06$ m; gerechnet wird mit den genauen Werten aus dem Header.")
        );
        render();
        drawSel();
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "nullen",
      title: "Warum so viele Nullen?",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.fitView([-0.45, 0.35], [1.0, -0.75]);
        robot.showFrames(["1", "2", "3", "E"]);
        robot.setJoints([0.3, 0.4, -0.5]);

        let zLines = [];
        const zToggle = ui.toggle({
          label: "Gelenkachsen ($z$-Achsen) als lange Linien zeigen",
          onChange: (on) => {
            zLines.forEach((h) => h.remove());
            zLines = [];
            if (on) {
              robot.setCamera("iso");
              for (const f of ["1", "2", "3", "E"])
                zLines.push(
                  robot.addPath({
                    points: (q) => {
                      const T = kin.framePoses(q)[f];
                      return [[T[0][3], T[1][3], -0.3], [T[0][3], T[1][3], 0.3]];
                    },
                    color: C.axisZ,
                    dashed: true,
                    width: 2,
                  })
                );
            } else robot.setCamera("front");
          },
        });

        // thought experiment: frame 0 moved to the left by s (same orientation)
        let s = 0;
        const F0 = makeFrame(robot, C, { name: "0", length: 0.13, width: 0.75, frame: "sheet" });
        const aArrow = robot.addArrow({ from: [0, 0], vec: [0, 0], color: X_GRP, width: 1, label: " ", frame: "sheet" });
        const row1 = ui.tex("", { display: true });
        const M = ui.matrix({ name: "{}^0_1T", values: kin.identity(4), width: 3.2 });
        M.highlight([[0, 3]], HL);
        function update(q) {
          F0.set([[1, 0, 0, -s], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]);
          aArrow.set({ from: [-s, 0], vec: [s, 0], label: s > 0.005 ? "a_0" : " " });
          M.set(kin.dhTransform(0, s, 0, q[0]));
          row1.set("\\text{Zeile 1: } (\\alpha_0,\\ a_0,\\ d_1,\\ \\theta_1) = (0,\\ " + ui.num(s) + ",\\ 0,\\ q_1) \\quad q_1 = " + ui.num(q[0]));
        }
        const sS = ui.slider({ label: "s", min: 0, max: 0.3, step: 0.01, value: 0, unit: "m", color: X_GRP, onInput: (v) => ((s = v), update(robot.getJoints())) });
        const sliders = ui.jointSliders(robot, { onChange: update });

        ctx.text.append(
          ui.p("In der Tabelle sind $\\alpha$ und $d$ in jeder Zeile 0, und $a_0$ auch. Warum?"),
          zToggle,
          ui.p("<b>$\\alpha = 0$:</b> Der Arm ist eben (planar), alle Gelenkachsen sind parallel. Der Winkel zwischen zwei $z$-Achsen ist also 0. <b>$d = 0$:</b> Alle Frames liegen in einer Ebene, es gibt keine Verschiebung entlang $z$."),
          ui.p("<b>Gedankenexperiment (nicht im Blatt):</b> Schieb Frame 0 nach links weg. Was passiert mit Zeile 1?"),
          sS,
          sliders,
          ui.quiz({
            question: "Warum ist $\\alpha_{i-1} = 0$ in jeder Zeile?",
            options: ["Alle Gelenkachsen ($z$-Achsen) sind parallel, der Arm ist eben", "Weil alle Gelenke Drehgelenke sind", "Weil Frame 0 auf Frame 1 liegt"],
            correct: 0,
            hints: ["", "Die Gelenkart sagt nur, wo $q_i$ steht ($\\theta$ oder $d$).", "Das erklärt nur $a_0 = 0$, nicht die anderen Zeilen."],
            explain: "$\\alpha$ ist der Winkel zwischen zwei aufeinanderfolgenden $z$-Achsen. Sind alle parallel, ist er überall 0 (Bericht, Task 1).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Zeile 1, wenn Frame 0 um $s$ nach links rückt" }, row1, M),
          ui.callout("merke", "Frame 0 legt man so, dass er mit Frame 1 zusammenfällt (Tutorial T2, Schritt 7): gleicher Ursprung, gleiche $z$-Achse. Dann sind $\\alpha_0 = a_0 = d_1 = 0$, also möglichst viele Nullen, und ${}^0_1T$ ist eine reine Drehung um $q_1$. Faustregel des Tutorials: so viele Nullen wie möglich, das vereinfacht die Multiplikation."),
          ui.callout("bericht", "Task 1: „The robot is planar, so all joint axes ($z$ axes) are parallel. That is why $\\alpha_{i-1} = 0$ in every row. All frames are in the same plane. There is no shift along $z$, so $d_i = 0$ in every row.“ Und: „Frame 0 and frame 1 are at the same point, so $a_0 = 0$.“")
        );
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "minus-pi-halbe",
      title: "Das −π/2 in Zeile 2",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.fitView([-0.3, 0.35], [1.0, -0.75]);
        robot.showFrames(["1", "2"]);
        const OFF = { minus: -Math.PI / 2, zero: 0, plus: Math.PI / 2 };
        const NAME = { minus: "q_2 - \\frac{\\pi}{2}", zero: "q_2", plus: "q_2 + \\frac{\\pi}{2}" };
        let mode = "minus";

        // arc from x1 to x2 (as given by the chosen table) around joint 2
        const theta2 = (q) => q[1] + OFF[mode];
        const sweep = (q) => {
          const o = kin.jointPoints(q)[1];
          const pts = [];
          for (let k = 0; k <= 32; k++) {
            const a = q[0] + (theta2(q) * k) / 32;
            pts.push([o[0] + 0.11 * Math.cos(a), o[1] + 0.11 * Math.sin(a)]);
          }
          return pts;
        };
        const arcPath = robot.addPath({ points: sweep, color: Z_GRP, width: 3.5 });
        robot.addPath({
          points: (q) => {
            const o = kin.jointPoints(q)[1];
            return [o, [o[0] + 0.18 * Math.cos(q[0]), o[1] + 0.18 * Math.sin(q[0])]];
          },
          color: C.axisX,
          dashed: true,
          width: 2,
        });
        const lab = robot.addMarker({ at: (q) => sweep(q)[16], label: " ", color: Z_GRP, size: 0.5 });

        const hand = ui.valueTable({
          head: ["Tabelle", "$\\theta_2$", "Hand $x$", "Hand $y$"],
          rows: [["Bericht: $q_2 - \\frac{\\pi}{2}$", 0, 0, 0], ["gewählt", 0, 0, 0]],
        });
        function rowsFor(q, off) {
          const r = kin.dhTable(q);
          r[1][3] = q[1] + off;
          return r;
        }
        function update(q) {
          const ref = chain(kin, rowsFor(q, -Math.PI / 2));
          const sel = chain(kin, rowsFor(q, OFF[mode]));
          hand.setCell(0, 1, q[1] - Math.PI / 2).setCell(0, 2, ref[0][3]).setCell(0, 3, ref[1][3]);
          hand.setCell(1, 0, "gewählt: $" + NAME[mode] + "$").setCell(1, 1, theta2(q)).setCell(1, 2, sel[0][3]).setCell(1, 3, sel[1][3]);
          lab.set({ label: "θ_2 = " + ui.fmt(theta2(q)) });
          arcPath.set({});
          robot.setGhost(mode === "minus" ? null : [q[0], q[1] + OFF[mode] + Math.PI / 2, q[2]], { color: C.warn, opacity: 0.35 });
        }
        const seg = ui.segmented({
          options: [
            { value: "minus", label: "$q_2 - \\frac{\\pi}{2}$" },
            { value: "zero", label: "$q_2$ (ohne Versatz)" },
            { value: "plus", label: "$q_2 + \\frac{\\pi}{2}$" },
          ],
          value: mode,
          onChange: (v) => {
            mode = v;
            seg.value = v;
            update(robot.getJoints());
          },
        });
        const sliders = ui.jointSliders(robot, { presets: [{ label: "Nullstellung", q: [0, 0, 0] }], onChange: update });

        ctx.text.append(
          ui.p("$\\theta_2$ ist der Winkel von $x_1$ nach $x_2$ um $z_2$. In der Nullstellung zeigt $x_1$ nach rechts (gestrichelt), $x_2$ aber nach oben. Die Frames sind also schon bei $q_2 = 0$ gegeneinander verdreht."),
          ui.predict({
            question: "Welchen festen Versatz braucht $\\theta_2$, damit $q = 0$ genau Fig. 1 ergibt?",
            options: ["$+\\frac{\\pi}{2}$", "$-\\frac{\\pi}{2}$", "keinen"],
            correct: 1,
            answer: "$-\\frac{\\pi}{2}$. $y_0$ zeigt nach unten, also zeigt $z$ in die Seite hinein, und positive Winkel gehen im Bild <b>im Uhrzeigersinn</b>. Von „rechts“ nach „oben“ dreht man gegen den Uhrzeigersinn, das ist negativ.",
            onReveal: () => robot.setJoints([0, 0, 0], { animate: true }),
          }),
          ui.p("Jetzt das Experiment: Wähle eine andere Tabelle. Der rote Geist-Arm zeigt, was diese Tabelle bei denselben $q$ ausrechnet."),
          seg,
          sliders,
          ui.quiz({
            question: "Mit $\\theta_2 = q_2$ (ohne Versatz): Wo wäre die Hand bei $q = 0$?",
            options: ["bei $(0.90,\\ 0)$, der Arm läge gestreckt nach rechts", "bei $(0.41,\\ -0.49)$ wie in Fig. 1", "bei $(0.41,\\ 0.49)$, Glied 2 und 3 nach unten"],
            correct: 0,
            hints: ["", "Das ist das Ergebnis mit $-\\frac{\\pi}{2}$. Wähl „ohne Versatz“ und schau auf den Geist-Arm.", "Das passiert mit $+\\frac{\\pi}{2}$."],
            explain: "Ohne Versatz zeigt $x_2$ bei $q_2 = 0$ in dieselbe Richtung wie $x_1$, der Arm wäre gestreckt. Das ist gerade die Stellung $q = (0, \\frac{\\pi}{2}, 0)$ des richtigen Modells: $(L_1 + L_2 + L_3,\\ 0) = (0.90,\\ 0)$ (Bericht, Check in Task 2).",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "Hand im Frame 0, gerechnet mit der allgemeinen DH-Matrix" }, hand),
          ui.callout("merke", "Prüfen kann man das Vorzeichen an $q = 0$: Mit $-\\frac{\\pi}{2}$ kommt $(0.41, -0.49)$ heraus, die Hand ist oben, wie in Fig. 1. Zwischen $x_2$ und $x_3$ (beide oben) gibt es keinen Versatz."),
          ui.callout("bericht", "Task 1: „In the zero configuration $x_1$ points to the right but $x_2$ points up. … From ‚right‘ to ‚up‘ is counter-clockwise, so the offset is negative.“ Derselbe Versatz taucht in $\\alpha = q_1 + q_2 + q_3 - \\frac{\\pi}{2}$ wieder auf (Task 3)."),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "//row vector: frame 2", lines: 5, mark: ["DH[1][3] = angles[1] - HALF_PI;"], title: "computeDH, Zeile 2" })
        );
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "nicht-eindeutig",
      title: "Ist die DH-Tabelle eindeutig?",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        const C = ui.COLORS;
        robot.fitView([-0.3, 0.35], [1.0, -0.75]);
        robot.setJoints([0.3, 0.4, -0.5]);
        const NAMES = ["0", "1", "2", "3", "E"];
        const FLIP = [[1, 0, 0, 0], [0, -1, 0, 0], [0, 0, -1, 0], [0, 0, 0, 1]];
        let mode = "fig1";
        let s = 0.12;
        let custom = [];

        const tableEl = ui.valueTable({ head: ["$i$", "$\\alpha_{i-1}$", "$a_{i-1}$", "$d_i$", "$\\theta_i$"], rows: [] });
        const handEl = ui.tex("", { display: true });

        function rows(q) {
          const r = kin.dhTable(q);
          if (mode === "zflip") r.forEach((row) => (row[3] = -row[3]));
          if (mode === "dshift") {
            r[1][2] = s;
            r[2][2] = -s;
          }
          return r;
        }
        const TEXROWS = {
          fig1: [["0", "0", "0", "q_1"], ["0", "L_1", "0", "q_2 - \\frac{\\pi}{2}"], ["0", "L_2", "0", "q_3"], ["0", "L_3", "0", "0"]],
          zflip: [["0", "0", "0", "-q_1"], ["0", "L_1", "0", "-q_2 + \\frac{\\pi}{2}"], ["0", "L_2", "0", "-q_3"], ["0", "L_3", "0", "0"]],
          dshift: [["0", "0", "0", "q_1"], ["0", "L_1", "s", "q_2 - \\frac{\\pi}{2}"], ["0", "L_2", "-s", "q_3"], ["0", "L_3", "0", "0"]],
        };
        function rebuildFrames() {
          custom.forEach((f) => f.remove());
          custom = [];
          robot.hideFrames();
          if (mode === "fig1") robot.showFrames(NAMES);
          else if (mode === "zflip") custom = NAMES.map((n) => makeFrame(robot, C, { name: n + "'", length: 0.12, width: 0.75, frame: "sheet" }));
          else {
            robot.showFrames(["0", "1", "3", "E"]);
            custom = [makeFrame(robot, C, { name: "2'", length: 0.13, width: 0.85, frame: "sheet" })];
          }
          robot.setCamera(mode === "fig1" ? "front" : "iso");
        }
        function update(q) {
          const P = kin.framePoses(q);
          if (mode === "zflip") custom.forEach((f, i) => f.set(kin.matMul(P[NAMES[i]], FLIP)));
          if (mode === "dshift") {
            const T = P["2"].map((r) => r.slice());
            T[0][3] += s * T[0][2];
            T[1][3] += s * T[1][2];
            T[2][3] += s * T[2][2];
            custom[0].set(T);
          }
          const tex = TEXROWS[mode];
          const r = rows(q);
          tableEl.setRows(
            ["1", "2", "3", "4(E)"].map((n, i) => [n].concat(tex[i].map((t, j) => "$" + t + "$" + (t !== "0" && (j === 3 || t === "s" || t === "-s") ? " <span style='color:var(--muted);font-size:12px'>= " + ui.fmt(r[i][j]) + "</span>" : ""))))
          );
          const T = chain(kin, r);
          const F = kin.F(q);
          const frameName = mode === "zflip" ? "0'" : "0";
          handEl.set("\\begin{aligned} &\\text{Hand im Frame } " + frameName + ": && (" + ui.num(T[0][3]) + ",\\ " + ui.num(T[1][3]) + ",\\ " + ui.num(T[2][3]) + ") \\\\ &\\text{Bericht, } F(q) \\text{ im Frame 0}: && (" + ui.num(F[0]) + ",\\ " + ui.num(F[1]) + ",\\ 0) \\end{aligned}");
        }
        const sS = ui.slider({ label: "s", min: -0.2, max: 0.2, step: 0.01, value: s, unit: "m", color: Z_GRP, onInput: (v) => ((s = v), update(robot.getJoints())) });
        sS.hidden = true;
        const seg = ui.segmented({
          options: [
            { value: "fig1", label: "Frames aus Fig. 1" },
            { value: "zflip", label: "alle $z$ umgedreht" },
            { value: "dshift", label: "Frame 2 entlang $z_2$ verschoben" },
          ],
          value: mode,
          onChange: (v) => {
            mode = v;
            seg.value = v;
            sS.hidden = v !== "dshift";
            rebuildFrames();
            update(robot.getJoints());
          },
        });
        const sliders = ui.jointSliders(robot, { onChange: update });

        ctx.text.append(
          ui.p("Dieselbe Kinematik kann verschiedene, gleichwertige DH-Tabellen haben (Tutorial T2). Die Freiheiten: $z_i$ darf in beide Richtungen entlang der Achse zeigen; bei parallelen Achsen ist der Ursprung entlang der Achse frei; schneiden sich zwei Achsen, gibt es zwei Richtungen für $x_i$."),
          ui.p("Probier zwei andere Wahlen aus und vergleiche Tabelle und Hand:"),
          seg,
          sS,
          sliders,
          ui.quiz({
            question: "Welche Freiheiten hat man beim Festlegen der DH-Frames (Tutorial T2)?",
            options: ["die Richtung von $z_i$ entlang der Gelenkachse", "den Ursprung entlang paralleler Achsen", "zwei Richtungen für $x_i$, wenn sich zwei Achsen schneiden", "die Gliedlängen $a_{i-1}$"],
            correct: [0, 1, 2],
            hints: ["", "", "", "Die Abstände der Gelenkachsen sind durch den Roboter festgelegt."],
            explain: "Darum ist die Tabelle allgemein nicht eindeutig. Fig. 1 legt die Frames aber fest, und für diese Frames ist die Tabelle eindeutig. Man wählt meist so, dass möglichst viele Einträge 0 werden, z. B. $d_i = 0$.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          ui.card({ title: "DH-Tabelle dieser Wahl (live)" }, tableEl, handEl),
          ui.callout("beobachtung", "Die beiden anderen Tabellen haben wir selbst aus den Definitionen abgeleitet, sie stehen nicht im Blatt. Mit umgedrehtem $z$ wird jeder Winkel um die andere Richtung gemessen, also $\\theta_i' = -\\theta_i$, und $y'$ zeigt nach oben: Die Hand hat dann $y' = -y$. Wird Frame 2 um $s$ entlang $z_2$ verschoben, gleichen sich $d_2 = s$ und $d_3 = -s$ aus, die Hand bleibt gleich."),
          ui.callout("bericht", "Für die Präsentation reicht: allgemein nicht eindeutig, aber Fig. 1 legt die Frames fest, und dafür ist die Tabelle eindeutig.")
        );
        rebuildFrames();
        update(robot.getJoints());
      },
    },

    // -----------------------------------------------------------------------
    {
      id: "code",
      title: "computeDH im Code",
      mount(ctx) {
        const { ui, kin, robot } = ctx;
        robot.fitView([-0.3, 0.35], [1.0, -0.75]);
        robot.showFrames(["0", "1", "2", "3", "E"]);
        const ROWS = ["1", "2", "3", "E"];
        let row = 1;
        const codeHost = ui.h("div");
        function showCode() {
          const i = row;
          const anchor = "//row vector: frame " + ROWS[i];
          codeHost.textContent = "";
          codeHost.appendChild(
            ctx.code.show({
              file: "forwardkinematics.cpp",
              from: "void ForwardKinematicsPuma2D::computeDH()",
              mark: [anchor, "DH[" + i + "][0]", "DH[" + i + "][1]", "DH[" + i + "][2]", "DH[" + i + "][3]"],
              title: "computeDH, Zeile " + (i === 3 ? "4(E)" : i + 1) + " der Tabelle",
              maxHeight: 340,
            })
          );
        }
        const numTable = ui.valueTable({
          head: ["Array", "<code>[0]</code> $\\alpha_{i-1}$", "<code>[1]</code> $a_{i-1}$", "<code>[2]</code> $d_i$", "<code>[3]</code> $\\theta_i$"],
          rows: [0, 1, 2, 3].map((i) => ["<code>DH[" + i + "]</code>", 0, 0, 0, 0]),
        });
        function markRow() {
          Array.from(numTable.tBodies[0].rows).forEach((tr, i) => (tr.style.background = i === row ? HL : ""));
        }
        const seg = ui.segmented({
          options: ROWS.map((n, i) => ({ value: i, label: "Frame " + n })),
          value: row,
          onChange: (v) => {
            row = v;
            seg.value = v;
            showCode();
            markRow();
          },
        });
        const sliders = ui.jointSliders(robot, {
          onChange: (q) => kin.dhTable(q).forEach((r, i) => r.forEach((v, j) => numTable.setCell(i, j + 1, v))),
        });

        ctx.text.append(
          ui.p("<code>computeDH()</code> füllt das Array <code>DH</code> genau wie die Tabelle: eine Zeile pro Frame (1, 2, 3, E), in der Reihenfolge $(\\alpha_{i-1}, a_{i-1}, d_i, \\theta_i)$. Das Blatt sagt dazu: „We will use these parameters to test your solutions“."),
          ui.p("Wähl eine Zeile. Rechts wird sie im Code markiert, darunter stehen die Zahlen für die aktuelle Stellung."),
          seg,
          sliders,
          ui.p("<code>setJoints</code> ruft <code>computeDH()</code> als Erstes auf, weil die $\\theta$-Spalte von den Gelenkwinkeln abhängt (in Radiant)."),
          ui.quiz({
            question: "In welchem Eintrag steht der Versatz $-\\frac{\\pi}{2}$?",
            options: ["<code>DH[1][3]</code>", "<code>DH[2][3]</code>", "<code>DH[1][1]</code>", "<code>DH[0][3]</code>"],
            correct: 0,
            hints: ["", "Arrays beginnen bei 0: <code>DH[2]</code> ist Frame 3.", "Spalte 1 ist $a$, dort steht <code>l1</code>.", "<code>DH[0]</code> ist Frame 1, dort steht nur $q_1$."],
            explain: "Zeile 2 der Tabelle (Frame 2) ist <code>DH[1]</code>, Spalte 3 ist $\\theta$: <code>DH[1][3] = angles[1] - HALF_PI</code>. <code>HALF_PI</code> ist eine eigene Konstante, weil wir keine weiteren Includes benutzen dürfen.",
            onSolved: ctx.done,
          })
        );
        ctx.board.append(
          codeHost,
          ui.card({ title: "Das Array DH für die aktuelle Stellung (rad, m)" }, numTable),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "const float HALF_PI", lines: 1, mark: ["const float HALF_PI"], title: "eigene Konstante" }),
          ctx.code.show({ file: "forwardkinematics.cpp", from: "void ForwardKinematicsPuma2D::setJoints", mark: ["computeDH();"], title: "setJoints rechnet DH zuerst" }),
          ui.presentation({
            items: [
              {
                q: { de: "Was beschreiben die vier DH-Parameter?", en: "What do the four DH parameters describe?" },
                a: {
                  de: "Die DH-Konvention (Tutorial, Craig) beschreibt die Transformation zwischen zwei Frames mit nur vier Zahlen. $\\alpha_{i-1}$ und $a_{i-1}$ gehören zur $x$-Achse (Winkel und Abstand zwischen zwei $z$-Achsen), $d_i$ und $\\theta_i$ zur $z$-Achse (Abstand und Winkel zwischen zwei $x$-Achsen). Bei einem Drehgelenk steckt $q_i$ in $\\theta_i$.",
                  en: "The DH convention (tutorial, Craig) describes the transformation between two frames with only four numbers. $\\alpha_{i-1}$ and $a_{i-1}$ belong to the $x$ axis (angle and distance between two $z$ axes), $d_i$ and $\\theta_i$ to the $z$ axis (distance and angle between two $x$ axes). For a revolute joint $q_i$ is in $\\theta_i$.",
                },
              },
              {
                q: { de: "Warum sind $\\alpha$ und $d$ überall null?", en: "Why are $\\alpha$ and $d$ zero everywhere?" },
                a: {
                  de: "Der Arm ist eben, alle $z$-Achsen sind parallel, also $\\alpha = 0$. Alle Frames liegen in einer Ebene, keine Verschiebung entlang $z$, also $d = 0$. Es bleiben die Gliedlängen in $a$ und die Gelenkwinkel in $\\theta$, plus ein fester Versatz von $-\\frac{\\pi}{2}$ an Gelenk 2.",
                  en: "The arm is planar, all $z$ axes are parallel, so $\\alpha = 0$. All frames are in one plane, no shift along $z$, so $d = 0$. What is left are the link lengths in $a$ and the joint angles in $\\theta$, plus a fixed offset of $-\\frac{\\pi}{2}$ at joint 2.",
                },
              },
              {
                q: { de: "Warum $-\\frac{\\pi}{2}$ und nicht $+\\frac{\\pi}{2}$?", en: "Why $-\\frac{\\pi}{2}$ and not $+\\frac{\\pi}{2}$?" },
                a: {
                  de: "$y_0$ zeigt nach unten, $z$ also in die Seite hinein, und positive Winkel gehen im Uhrzeigersinn. Von $x_1$ (rechts) nach $x_2$ (oben) dreht man gegen den Uhrzeigersinn, das ist negativ. Prüfen kann man es an $q = 0$: Dann kommt $(0.41, -0.49)$ heraus, die Hand ist oben, wie in Fig. 1.",
                  en: "$y_0$ points down, so $z$ points into the page, and positive angles are clockwise. From $x_1$ (right) to $x_2$ (up) is a counter-clockwise turn, which is negative. You can check it with $q = 0$: the result is $(0.41, -0.49)$, the end effector is at the top, as in Fig. 1.",
                },
              },
              {
                q: { de: "Ist die DH-Tabelle eindeutig?", en: "Is the DH table unique?" },
                a: {
                  de: "Allgemein nicht (Tutorial): Die Richtung von $z$ ist frei, bei parallelen Achsen ist der Ursprung entlang der Achse frei, bei sich schneidenden Achsen gibt es zwei Richtungen für $x$. Hier legt Fig. 1 die Frames aber fest, und für diese Frames ist die Tabelle eindeutig.",
                  en: "Not in general (tutorial): the direction of $z$ is free, for parallel axes the origin along the axis is free, and for intersecting axes there are two directions for $x$. Here Fig. 1 fixes the frames, and for these frames the table is unique.",
                },
              },
              {
                q: { de: "Warum fällt Frame 0 mit Frame 1 zusammen?", en: "Why does frame 0 coincide with frame 1?" },
                a: {
                  de: "So legt man Frame 0 nach der Konvention (Tutorial, Schritt 7): gleicher Ursprung, gleiche $z$-Achse. Dann sind $\\alpha_0 = a_0 = d_1 = 0$, also möglichst viele Nullen, und ${}^0_1T$ ist eine reine Drehung um $q_1$. In Fig. 1 steht deshalb $x_{0,1}$, $y_{0,1}$.",
                  en: "That is how frame 0 is placed by convention (tutorial, step 7): same origin, same $z$ axis. Then $\\alpha_0 = a_0 = d_1 = 0$, so as many zeros as possible, and ${}^0_1T$ is a pure rotation by $q_1$. That is why Fig. 1 says $x_{0,1}$, $y_{0,1}$.",
                },
              },
            ],
          })
        );
        showCode();
        markRow();
      },
    },
  ],
};
