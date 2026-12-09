// Helpers for chapter 7 (operational space control, C1-C3). Only used by 07-arbeitsraum.js.

// Colours in addition to ui.COLORS: the two parts of the force (P part light, D part dark violet)
export const FORCE_P = "#b784d1";
export const FORCE_D = "#5b2c6f";

// One colour per kp of the sweep (light to dark)
export const SWEEP = [
  { name: "sweep_kp1000", kp: 1000, color: "#e0a030" },
  { name: "sweep_kp2000", kp: 2000, color: "#d0602a" },
  { name: "sweep_kp4000", kp: 4000, color: "#1f9d55" },
  { name: "sweep_kp8000", kp: 8000, color: "#2a78d6" },
  { name: "sweep_kp12000", kp: 12000, color: "#6c3483" },
];

// Points of the circle of proj2 (simulator frame)
export function circlePoints(kin, n = 160) {
  const pts = [];
  for (let k = 0; k < n; k++) pts.push(kin.circleTarget((2 * Math.PI * k) / n).xd.slice(0, 2));
  return pts;
}

// "8000/8000/200" -> [8000, 8000, 200]
export function gainsOf(run) {
  const split = (s) => String(s).split("/").map(Number);
  return { kp: split(run.kp), kv: split(run.kv) };
}

// Desired velocity used by the controller at sample i. The recording has no dxd, so it is computed with
// the formula of setCircleTarget() from the circle angle of the recorded xd (constant dbeta of proj2).
export function desiredVelocity(kin, run, i) {
  const ex = run.errorVec(i);
  if (Number.isNaN(ex[0])) return [NaN, NaN, NaN];
  const { center } = kin.CIRCLE;
  const beta = Math.atan2(run.xd[1][i] - center[1], run.xd[0][i] - center[0]);
  return kin.circleTarget(beta, kin.CIRCLE.omega).dxd;
}

// P part, D part and total force of operationalSpaceControl() at sample i, from the recorded values
// F = -kp (x - xd) - kv (dx - dxd). NaN before the start (the controller was not running yet).
export function forceParts(kin, run, i, gains = gainsOf(run)) {
  const e = run.errorVec(i);
  if (Number.isNaN(e[0])) {
    const nan = [NaN, NaN, NaN];
    return { FP: nan, FD: nan, F: nan, dxd: nan };
  }
  const dxd = desiredVelocity(kin, run, i);
  const FP = [0, 1, 2].map((r) => -gains.kp[r] * e[r]);
  const FD = [0, 1, 2].map((r) => -gains.kv[r] * (run.dx[r][i] - dxd[r]));
  return { FP, FD, F: FP.map((v, r) => v + FD[r]), dxd };
}

// Statistics of one recording in a time window (default: one circle, 0 ... 5 s)
export function runStats(run, from = 0, to = 5) {
  const err = run.errorStats(from, to);
  let alphaMax = 0;
  for (let i = 0; i < run.n; i++) {
    if (run.t[i] < from || run.t[i] > to) continue;
    const e = run.errorVec(i)[2];
    if (!Number.isNaN(e)) alphaMax = Math.max(alphaMax, Math.abs(e));
  }
  return {
    rms: err.rms,
    max: err.max,
    alphaMax,
    tauMax: [0, 1, 2].map((j) => run.maxTorque(j, from, to)),
  };
}

// time of the largest |x - xd| in a window
export function timeOfMaxError(run, from = 0, to = 5) {
  let best = 0, tBest = NaN;
  for (let i = 0; i < run.n; i++) {
    if (run.t[i] < from || run.t[i] > to) continue;
    const e = run.error(i);
    if (e > best) (best = e), (tBest = run.t[i]);
  }
  return tBest;
}

// Path [x, y] of the actual position in a time window
export function actualPath(run, from = 0, to = 5) {
  const pts = [];
  for (let i = 0; i < run.n; i++) if (run.t[i] >= from && run.t[i] <= to) pts.push([run.x[0][i], run.x[1][i]]);
  return pts;
}

// Loads several recordings. Shows a red box in `target` and returns null if that fails.
export async function loadRuns(ctx, names, target = ctx.text) {
  const msg = ctx.ui.p("Lade die Aufnahmen …");
  target.append(msg);
  try {
    const runs = await Promise.all(names.map((n) => ctx.data.loadRun(n)));
    msg.remove();
    return runs;
  } catch (err) {
    msg.remove();
    if (ctx.active) {
      target.append(
        ctx.ui.callout("achtung", `Die Aufnahme konnte nicht geladen werden (${String(err.message || err)}). Läuft der Server (<code>python server.py</code>)?`, { title: "Fehler" })
      );
    }
    console.error(err);
    return null;
  }
}

// Horizontal torque bars with the limits of the 3-DOF mode: 0 in the middle, the ends are -tau_max and +tau_max.
// .set([tau1, tau2, tau3])
export function torqueBars(ui, { limits, colors, title = "" }) {
  const rows = [0, 1, 2].map((j) => {
    const bar = ui.h("div", { style: { position: "absolute", top: "3px", bottom: "3px", background: colors[j], borderRadius: "3px" } });
    const track = ui.h(
      "div",
      { style: { position: "relative", height: "22px", background: "var(--chip-bg)", borderRadius: "4px", border: "1px solid var(--line-strong)", overflow: "hidden" } },
      ui.h("div", { style: { position: "absolute", left: "50%", top: 0, bottom: 0, width: "1px", background: "var(--muted)" } }),
      bar
    );
    const val = ui.h("div", { style: { fontVariantNumeric: "tabular-nums", fontSize: "13.5px", textAlign: "right", whiteSpace: "nowrap" } });
    const label = ui.h("div", { style: { color: colors[j], fontWeight: 600 }, html: ui.rich(`$\\tau_${j + 1}$`) });
    const el = ui.h("div", { style: { display: "grid", gridTemplateColumns: "30px 1fr 150px", gap: "10px", alignItems: "center", margin: "6px 0" } }, label, track, val);
    return { el, bar, val, track };
  });
  const scale = ui.h(
    "div",
    { style: { display: "grid", gridTemplateColumns: "30px 1fr 150px", gap: "10px", fontSize: "12px", color: "var(--muted)" } },
    ui.h("div"),
    ui.h("div", { style: { display: "flex", justifyContent: "space-between" } }, ui.h("span", {}, "−τmax"), ui.h("span", {}, "0"), ui.h("span", {}, "+τmax")),
    ui.h("div")
  );
  const el = ui.h("div", {}, title ? ui.h("div", { class: "ui-card-title", html: ui.rich(title) }) : null, rows.map((r) => r.el), scale);
  el.set = (tau) => {
    rows.forEach((r, j) => {
      const ratio = tau[j] / limits[j];
      const over = Math.abs(ratio) > 1;
      const w = Math.min(1, Math.abs(ratio)) * 50;
      r.bar.style.width = w + "%";
      r.bar.style.left = ratio >= 0 ? "50%" : 50 - w + "%";
      r.bar.style.background = over ? ui.COLORS.warn : colors[j];
      r.track.style.borderColor = over ? "var(--warn)" : "var(--line-strong)";
      r.val.textContent = `${ui.fmt(tau[j], 2)} Nm (${ui.fmt(Math.abs(ratio) * 100, 0)} %)`;
      r.val.style.color = over ? "var(--warn)" : "";
    });
    return el;
  };
  el.set([0, 0, 0]);
  return el;
}

// Small block diagram: one row per path, every row a chain of boxes with arrows.
// rows: [{ id, label, boxes: [text], crossed }] ; .select(id) highlights one row
export function flowRows(ui, rows) {
  const items = rows.map((r) => {
    const chain = [];
    r.boxes.forEach((b, k) => {
      if (k) chain.push(ui.h("span", { style: { color: "var(--muted)", fontSize: "18px", padding: "0 2px" } }, "→"));
      chain.push(
        ui.h("span", {
          style: {
            display: "inline-block",
            border: "1px solid var(--line-strong)",
            borderRadius: "8px",
            padding: "3px 8px",
            background: "var(--panel)",
            margin: "3px 0",
            textDecoration: r.crossed ? "line-through" : "none",
          },
          html: ui.rich(b),
        })
      );
    });
    const el = ui.h(
      "div",
      { style: { padding: "8px 10px", borderRadius: "10px", border: "1px solid transparent", transition: "opacity 0.2s" } },
      ui.h("div", { style: { fontWeight: 600, fontSize: "13.5px", marginBottom: "2px" }, html: ui.rich(r.label) }),
      ui.h("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px" } }, chain)
    );
    return { id: r.id, el };
  });
  const el = ui.h("div", {}, items.map((i) => i.el));
  el.select = (id) => {
    items.forEach((i) => {
      const on = i.id === id;
      i.el.style.opacity = on ? "1" : "0.38";
      i.el.style.borderColor = on ? "var(--accent)" : "transparent";
      i.el.style.background = on ? "var(--accent-soft)" : "transparent";
    });
    return el;
  };
  return el;
}

// Looks at the scene from behind, i.e. INTO the positive z direction of the simulator frame.
// The core only has "front" and "iso", so the camera of the shared view is moved directly.
// robot.reset() (next step) puts the camera back to "front".
export function viewFromBehind(robot) {
  try {
    const cam = robot.camera, ctl = robot.controls;
    const target = ctl.target.clone();
    const dist = cam.position.distanceTo(target);
    cam.position.set(target.x, target.y, target.z - dist);
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    ctl.update();
    robot._userMovedCamera = true; // keeps the view when the window is resized
    robot.requestRender();
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}

// Questions for the end of the chapter (cheat sheets A2_Spickzettel.tex / A2_CheatSheet_EN.tex, C1-C3 and general)
export function presentationItems() {
  const tag = (t) => `<b style="color:var(--bericht-title)">${t}</b> · `;
  return [
    // ---------------------------------------------------------------- C1
    {
      q: { de: tag("C1") + "Wie habt ihr die Kreisbahn beschrieben?", en: tag("C1") + "How did you describe the circle?" },
      a: {
        de: "Über einen Winkel $\\beta$, gemessen am Mittelpunkt $(0.6,\\ 0.35)$ m ab dem Startpunkt: $x_d = (0.6 + r\\cos\\beta,\\ 0.35 + r\\sin\\beta,\\ 0)$ mit $r = 0.2$ m, Orientierung 0. $\\beta$ wächst linear mit der Zeit, $\\beta(t) = \\dot\\beta\\,(t - t_{start})$ mit $\\dot\\beta = \\frac{2\\pi}{5}$ rad/s. Durch Ableiten (Kettenregel) folgt $\\dot x_d = r\\dot\\beta\\,(-\\sin\\beta,\\ \\cos\\beta,\\ 0)$. Checks: $\\beta = 0$ gibt $(0.8,\\ 0.35)$, eine Runde dauert 5 s, die Bahngeschwindigkeit ist 0.25 m/s.",
        en: "With an angle $\\beta$, measured at the center $(0.6,\\ 0.35)$ m from the start point: $x_d = (0.6 + r\\cos\\beta,\\ 0.35 + r\\sin\\beta,\\ 0)$ with $r = 0.2$ m, orientation 0. $\\beta$ grows linearly with time, $\\beta(t) = \\dot\\beta\\,(t - t_{start})$ with $\\dot\\beta = \\frac{2\\pi}{5}$ rad/s. Taking the derivative (chain rule) gives $\\dot x_d = r\\dot\\beta\\,(-\\sin\\beta,\\ \\cos\\beta,\\ 0)$. Checks: $\\beta = 0$ gives $(0.8,\\ 0.35)$, one circle takes 5 s, the path speed is 0.25 m/s.",
      },
    },
    {
      q: { de: tag("C1") + "In welche Richtung läuft der Kreis?", en: tag("C1") + "In which direction does the circle go?" },
      a: {
        de: "Positives $\\beta$ dreht um die $z$-Achse des Simulators, $z$ zeigt aus dem Bildschirm heraus. Auf dem Bildschirm also <b>gegen den Uhrzeigersinn</b>, vom Startpunkt rechts erst nach oben (wie der Pfeil in Fig. 3). Schaut man in die positive $z$-Richtung, ist es im Uhrzeigersinn, so steht es im Blatt.",
        en: "A positive $\\beta$ turns about the $z$ axis of the simulator, $z$ points out of the screen. So on the screen it is <b>counter-clockwise</b>, from the start point on the right first upwards (like the arrow in Fig. 3). Looking into the positive $z$ direction it is clockwise, which is how the sheet says it.",
      },
    },
    {
      q: { de: tag("C1") + "Warum gebt ihr auch $\\dot x_d$ vor?", en: tag("C1") + "Why do you also give $\\dot x_d$?" },
      a: {
        de: "Der Regler hat einen D-Term auf $\\dot x - \\dot x_d$. Ohne $\\dot x_d$ würde er die Bewegung entlang des Kreises bremsen.",
        en: "The controller has a D term on $\\dot x - \\dot x_d$. Without $\\dot x_d$ it would brake the motion along the circle.",
      },
    },
    {
      q: { de: tag("C1") + "Wie kommt der Arm zum Startpunkt?", en: tag("C1") + "How does the arm get to the start point?" },
      a: {
        de: "Mit <code>proj1</code>. Dessen Zielwinkel liegen genau am Kreisstart (beobachtet: $x \\approx (0.80,\\ 0.35,\\ 0)$ nach proj1). Die Aufnahme haben wir erst danach gestartet, wie im Blatt verlangt.",
        en: "With <code>proj1</code>. Its goal angles are exactly at the circle start (observed: $x \\approx (0.80,\\ 0.35,\\ 0)$ after proj1). We started the recording only after that, as the sheet asks.",
      },
    },
    // ---------------------------------------------------------------- C2
    {
      q: { de: tag("C2") + "Erklär euren Regler in zwei Sätzen.", en: tag("C2") + "Explain your controller in two sentences." },
      a: {
        de: "$F = -k_p(x - x_d) - k_v(\\dot x - \\dot x_d)$ ist eine Kraft an der Hand, wie eine Feder und ein Dämpfer zwischen $x$ und $x_d$; die dritte Komponente ist ein Moment für die Orientierung. Mit $\\tau = J^T(q)\\,F + G(q)$ wird daraus ein Drehmoment für jedes Gelenk, plus Schwerkraftkompensation (Vorlesung).",
        en: "$F = -k_p(x - x_d) - k_v(\\dot x - \\dot x_d)$ is a force at the end effector, like a spring and a damper between $x$ and $x_d$; the third entry is a torque for the orientation. With $\\tau = J^T(q)\\,F + G(q)$ it becomes a torque for every joint, plus gravity compensation (lecture).",
      },
    },
    {
      q: { de: tag("C2") + "Warum braucht ihr keine inverse Kinematik?", en: tag("C2") + "Why do you not need inverse kinematics?" },
      a: {
        de: "Wir brauchen nie $q_d$. Der Fehler wird im Arbeitsraum gerechnet und über $J^T$ direkt in Drehmomente umgerechnet. Das Blatt sagt selbst, dass man damit die inverse Kinematik umgeht.",
        en: "We never need $q_d$. The error is computed in operational space and turned into torques directly with $J^T$. The sheet itself says that this avoids the inverse kinematics.",
      },
    },
    {
      q: { de: tag("C2") + "Was macht $J^T$?", en: tag("C2") + "What does $J^T$ do?" },
      a: {
        de: "Es rechnet eine Kraft (und ein Moment) an der Hand in Gelenkmomente um. Zeile $j$ von $J^T$ ist Spalte $j$ von $J$, also die Richtung, in die Gelenk $j$ die Hand bewegt. Jedes Gelenk bekommt den Anteil der Kraft, der in seine Bewegungsrichtung zeigt.",
        en: "It turns a force (and a torque) at the end effector into joint torques. Row $j$ of $J^T$ is column $j$ of $J$, so the direction in which joint $j$ moves the end effector. Every joint gets the part of the force that points in its direction of motion.",
      },
    },
    {
      q: { de: tag("C2") + "Warum die Jacobi-Matrix des Simulators und nicht eure aus Teil A?", en: tag("C2") + "Why the Jacobian of the simulator and not your own from part A?" },
      a: {
        de: "Das Blatt verlangt es, sie ist im Simulatorframe (wie <code>gv.x</code>), und wir dürfen nur <code>control.cpp</code> abgeben. Unsere aus Teil A ist im Frame von Fig. 1.",
        en: "The sheet asks for it, it is in the simulator frame (like <code>gv.x</code>), and we may only hand in <code>control.cpp</code>. Ours from part A is in the frame of Fig. 1.",
      },
    },
    {
      q: { de: tag("C2") + "Was bedeutet <code>*</code> in <code>gv.kp * (gv.x - gv.xd)</code> und in <code>gv.Jtranspose * F</code>?", en: tag("C2") + "What does <code>*</code> mean in <code>gv.kp * (gv.x - gv.xd)</code> and in <code>gv.Jtranspose * F</code>?" },
      a: {
        de: "Zwischen zwei <code>PrVector</code>n wird Komponente für Komponente multipliziert, also hat jede Richtung ihren eigenen Gain ($8000$ für $x$ und $y$, $200$ für $\\alpha$). <code>gv.Jtranspose * F</code> ist ein Matrix-mal-Vektor-Produkt ($3 \\times 3$ mal 3). Im Blatt heißt die Variable <code>gv.Jtransposed</code>, im Header <code>gv.Jtranspose</code>.",
        en: "Between two <code>PrVector</code>s the product is taken entry by entry, so every direction has its own gain ($8000$ for $x$ and $y$, $200$ for $\\alpha$). <code>gv.Jtranspose * F</code> is a matrix-vector product ($3 \\times 3$ times 3). The sheet calls the variable <code>gv.Jtransposed</code>, in the header it is <code>gv.Jtranspose</code>.",
      },
    },
    // ---------------------------------------------------------------- C3
    {
      q: { de: tag("C3") + "Welche Gains habt ihr gewählt, und was kam heraus?", en: tag("C3") + "Which gains did you choose, and what was the result?" },
      a: {
        de: "$k_p = 8000/8000/200$, $k_v = 280/280/10$ für $(x, y, \\alpha)$. Positionsfehler immer unter 11 mm, Orientierung unter 0.03 rad. Spitzen $116 / 38 / 1$ Nm bei den Grenzen $156.4 / 89.4 / 20.1$ Nm.",
        en: "$k_p = 8000/8000/200$, $k_v = 280/280/10$ for $(x, y, \\alpha)$. Position error always below 11 mm, orientation below 0.03 rad. Peaks $116 / 38 / 1$ Nm with the limits $156.4 / 89.4 / 20.1$ Nm.",
      },
    },
    {
      q: { de: tag("C3") + "Wie ändert sich der Fehler mit $k_p$?", en: tag("C3") + "How does the error change with $k_p$?" },
      a: {
        de: "Ungefähr $\\propto 1/k_p$: $47 \\to 26 \\to 14 \\to 7$ mm (RMS) bei $k_p = 1000 \\to 8000$. Die Form bleibt, die Kurve wird nur kleiner. Unsere Erklärung: Der Regler ist eine Feder zwischen $x$ und $x_d$. Für die Bewegung auf dem Kreis braucht der Arm eine bestimmte Kraft, und eine Feder mit Steifigkeit $k_p$ muss dafür um $e = F/k_p$ gedehnt werden.",
        en: "Roughly $\\propto 1/k_p$: $47 \\to 26 \\to 14 \\to 7$ mm (RMS) for $k_p = 1000 \\to 8000$. The shape stays, the curve only gets smaller. Our explanation: the controller is a spring between $x$ and $x_d$. To move along the circle the arm needs a certain force, and a spring with stiffness $k_p$ has to be stretched by $e = F/k_p$ to give this force.",
      },
    },
    {
      q: { de: tag("C3") + "Was begrenzt $k_p$ und $k_v$?", en: tag("C3") + "What limits $k_p$ and $k_v$?" },
      a: {
        de: "Die Drehmomentgrenzen, vor allem an Gelenk 1: $k_p = 12000$ gibt 5 mm, aber 146 Nm, zu knapp an 156.4 Nm. $k_v$ haben wir mit $k_p$ erhöht, damit nichts schwingt; zu kleines $k_v$ lässt die Hand schwingen. Viel größeres $k_v$ geht auch nicht: $k_v = 500$ gibt durch den Geschwindigkeitssprung 168 Nm.",
        en: "The torque limits, mainly at joint 1: $k_p = 12000$ gives 5 mm, but 146 Nm, too close to 156.4 Nm. We increased $k_v$ together with $k_p$ so that nothing oscillates; a $k_v$ that is too small makes the end effector oscillate. A much larger $k_v$ does not work either: $k_v = 500$ gives 168 Nm because of the velocity jump.",
      },
    },
    {
      q: { de: tag("C3") + "Warum ist die größte Spitze genau am Start?", en: tag("C3") + "Why is the largest peak right at the start?" },
      a: {
        de: "Die Soll-Geschwindigkeit springt von 0 auf $r\\dot\\beta = 0.25$ m/s, der Arm steht noch. Der D-Term sieht einen großen Fehler $\\dot x - \\dot x_d$ und erzeugt eine große Kraft. Das behebt C4 (Parabolic Blends).",
        en: "The desired velocity jumps from 0 to $r\\dot\\beta = 0.25$ m/s while the arm still stands. The D term sees a large error $\\dot x - \\dot x_d$ and produces a large force. C4 (parabolic blends) fixes this.",
      },
    },
    // ---------------------------------------------------------------- general
    {
      q: { de: tag("Allgemein") + "Gelenkraum oder Arbeitsraum – Vor- und Nachteile?", en: tag("General") + "Joint space or operational space – pros and cons?" },
      a: {
        de: "Gelenkraum (Teil B): einfach, keine Probleme mit Singularitäten, aber die Hand fährt keine vorgegebene Form. Arbeitsraum (Teil C): man kann Formen wie einen Kreis fahren, aber es gibt Probleme nahe Singularitäten (Tutorial T5).",
        en: "Joint space (part B): simple, no problems with singularities, but the end effector does not follow a given shape. Operational space (part C): you can follow shapes like a circle, but there are problems close to singularities (tutorial T5).",
      },
    },
    {
      q: { de: tag("Allgemein") + "Wo stehen die Gains?", en: tag("General") + "Where are the gains?" },
      a: {
        de: "Nie im Code, immer <code>gv.kp</code>/<code>gv.kv</code>. Gespeichert mit „Store gains“ in <code>gains_1.txt</code> (<code>_1</code> = 3-DOF-Modus), pro Regler ein Block: Anzahl Gelenke, $k_p$-Zeile, $k_v$-Zeile.",
        en: "Never in the code, always <code>gv.kp</code>/<code>gv.kv</code>. Saved with “Store gains” in <code>gains_1.txt</code> (<code>_1</code> = 3-DOF mode), one block per controller: number of joints, $k_p$ row, $k_v$ row.",
      },
    },
    {
      q: { de: tag("Allgemein") + "Begrenzt ihr das Drehmoment im Code?", en: tag("General") + "Do you limit the torque in the code?" },
      a: {
        de: "Nein, das verbietet das Blatt. Wir haben mit ausgeschalteten „torque limits“ getestet und die Gains so gewählt, dass die Spitzen unter $\\tau_{\\max}$ bleiben (proj1 55.5, proj2 116, proj3 68 Nm an Gelenk 1).",
        en: "No, the sheet does not allow it. We tested with “torque limits” switched off and chose the gains so that the peaks stay below $\\tau_{\\max}$ (proj1 55.5, proj2 116, proj3 68 Nm at joint 1).",
      },
    },
    {
      q: { de: tag("Allgemein") + "Woher kommt $G$ in A2?", en: tag("General") + "Where does $G$ come from in A2?" },
      a: {
        de: "Aus dem Simulator (<code>gv.G</code>), wie im Blatt verlangt. <code>PreprocessControl</code> rechnet unser Modell aus A1 nicht mehr.",
        en: "From the simulator (<code>gv.G</code>), as the sheet asks. <code>PreprocessControl</code> no longer computes our model from A1.",
      },
    },
    {
      q: { de: tag("Allgemein") + "Warum C++98, kein <code>new</code>, nur statischer Speicher?", en: tag("General") + "Why C++98, no <code>new</code>, only static memory?" },
      a: {
        de: "Steht in den Coding-Regeln: Der Code soll auch auf dem echten Puma laufen, auf einem Echtzeit-PC mit QNX und 500 Hz Regeltakt. Deshalb z. B. die globalen Variablen <code>spline</code> und <code>circle_start_time</code> statt dynamischem Speicher.",
        en: "It is in the coding rules: the code should also run on the real Puma, on a real-time PC with QNX and a 500 Hz control loop. That is why we use e.g. the global variables <code>spline</code> and <code>circle_start_time</code> instead of dynamic memory.",
      },
    },
    {
      q: { de: tag("Allgemein") + "Warum keine Ausgaben (<code>printf</code>/<code>cout</code>)?", en: tag("General") + "Why no output (<code>printf</code>/<code>cout</code>)?" },
      a: {
        de: "Ausgaben dauern zu lange und würden den Regeltakt stören. <code>PrintDebug</code> der Vorlage bleibt unverändert, es läuft nur auf den Befehl <code>pdebug</code>.",
        en: "Output takes too long and would disturb the control loop. <code>PrintDebug</code> of the template stays unchanged, it only runs on the command <code>pdebug</code>.",
      },
    },
    // ---------------------------------------------------------------- background (observation)
    {
      q: { de: tag("Nur falls nachgefragt") + "Warum zeigt <code>gv.x</code> bei $q = 0$ den Wert $(0.41,\\ 0.59,\\ 0)$ und nicht euer $F$ aus Teil A?", en: tag("Only if asked") + "Why does <code>gv.x</code> show $(0.41,\\ 0.59,\\ 0)$ at $q = 0$ and not your $F$ from part A?" },
      a: {
        de: "Beobachtung, nicht im Bericht: Der Simulator rechnet mit den Maßen des echten Puma. Oberarm 0.4318 m mit einem Versatz von 0.0203 m am Ellbogen, und der Punkt in <code>gv.x</code> liegt 0.16 m hinter dem Handgelenk statt $L_3 = 0.055$ m. Außerdem zeigt $y$ nach oben und $\\alpha = 0$ heißt aufrecht. Deshalb vergleichen wir $F$ aus Teil A nie direkt mit <code>gv.x</code>. Für den Regler ist das egal, weil <code>gv.x</code>, <code>gv.Jtranspose</code> und <code>gv.G</code> alle aus demselben Simulatormodell kommen.",
        en: "Observation, not in the report: the simulator uses the dimensions of the real Puma. Upper arm 0.4318 m with an offset of 0.0203 m at the elbow, and the point in <code>gv.x</code> lies 0.16 m beyond the wrist instead of $L_3 = 0.055$ m. Also $y$ points up and $\\alpha = 0$ means upright. That is why we never compare $F$ from part A directly with <code>gv.x</code>. For the controller it does not matter, because <code>gv.x</code>, <code>gv.Jtranspose</code> and <code>gv.G</code> all come from the same simulator model.",
      },
    },
  ];
}
