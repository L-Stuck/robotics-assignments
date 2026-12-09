// Chapter 14, last steps: our circle feature (3 x 3) and the table of the report.
import { drawImage, imageStage, POINT_COLORS } from "./14-zeichnen.js";
import { TABLE_ROWS, TABLE_HEAD, PRESENTATION } from "./14-merkmale-tabelle.js";

// four panels: one point, three points, four points, our circle, each with its equation count
const SUMMARY = [
  { de: "Ein Punkt", en: "One point", pts: [[0.45, 0.4]], eq: 2, unk: 6, de2: "unterbestimmt", en2: "underconstrained" },
  { de: "Drei Punkte", en: "Three points", pts: [[0.25, 0.65], [0.75, 0.6], [0.45, 0.25]], eq: 6, unk: 6, de2: "wohlgeformt", en2: "well-formed" },
  { de: "Vier Punkte", en: "Four points", pts: [[0.28, 0.7], [0.72, 0.68], [0.7, 0.28], [0.3, 0.3]], eq: 8, unk: 6, de2: "überbestimmt", en2: "overconstrained" },
  { de: "Unser Kreis (nur Position)", en: "Our circle (position only)", circle: true, eq: 3, unk: 3, de2: "wohlgeformt", en2: "well-formed" },
];
function drawSummary(g, w, h, ui, lang) {
  const T = ui.themeColors();
  const cols = w / h > 1.6 ? 4 : 2;
  const rows = 4 / cols;
  const cw = w / cols, ch = h / rows;
  SUMMARY.forEach((it, k) => {
    const x0 = (k % cols) * cw, y0 = Math.floor(k / cols) * ch;
    const fw = Math.min(cw - 24, ((ch - 76) * 4) / 3), fh = (fw * 3) / 4;
    if (fw < 20) return;
    const fx = x0 + (cw - fw) / 2, fy = y0 + 24;
    g.fillStyle = T.text;
    g.font = "bold 13px sans-serif";
    g.textAlign = "center";
    g.fillText(lang === "de" ? it.de : it.en, x0 + cw / 2, y0 + 16);
    g.fillStyle = T.bg;
    g.fillRect(fx, fy, fw, fh);
    g.strokeStyle = T.frame;
    g.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
    if (it.circle) {
      g.fillStyle = ui.themed("#1414f0");
      g.beginPath();
      g.arc(fx + fw / 2, fy + fh / 2, fh * 0.23, 0, 2 * Math.PI);
      g.fill();
    } else {
      g.strokeStyle = T.muted;
      g.beginPath();
      it.pts.forEach(([px, py], i) => (i ? g.lineTo(fx + px * fw, fy + py * fh) : g.moveTo(fx + px * fw, fy + py * fh)));
      if (it.pts.length > 2) g.closePath();
      g.stroke();
      it.pts.forEach(([px, py], i) => {
        g.fillStyle = ui.themed(POINT_COLORS[i]);
        g.beginPath();
        g.arc(fx + px * fw, fy + py * fh, 4, 0, 2 * Math.PI);
        g.fill();
      });
    }
    const rel = it.eq < it.unk ? "<" : it.eq > it.unk ? ">" : "=";
    g.font = "13px sans-serif";
    g.fillStyle = it.eq < it.unk ? T.warn : T.text;
    g.fillText(`${it.eq} ${rel} ${it.unk}: ${lang === "de" ? it.de2 : it.en2}`, x0 + cw / 2, fy + fh + 18);
    g.fillStyle = T.muted;
    g.fillText(`${lang === "de" ? "Bild-Jacobi" : "image Jacobian"}: ${it.eq} × ${it.unk}`, x0 + cw / 2, fy + fh + 36);
    g.textAlign = "left";
  });
}

const stepKreis = {
  id: "kreis",
  title: "Unser Kreis: drei Zahlen, drei Freiheitsgrade",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const C = ui.COLORS;
    const cam = V.CAM;
    const pos = [0.05, -0.03, 0.62];
    const feature = () => V.circleFeature(pos, cam);
    const view = imageStage(ctx, (g, w, h) => {
      const [u, v, d] = feature();
      drawImage(g, w, h, ui, { circle: { u, v, d }, note: "Kreis im Bild (Feature-Frame)" });
    });
    const sTex = ui.tex("", { display: true });
    const Jm = ui.matrix({ name: "J_I", values: V.imageJacobian(0, 0, 0.6, cam), digits: 1, colLabels: ["$v_x$", "$v_y$", "$v_z$"], rowLabels: ["$\\dot u$", "$\\dot v$", "$\\dot d$"] });
    const detTex = ui.tex("", { display: true });
    const update = () => {
      const [u, v, d] = feature();
      const z = pos[2];
      sTex.set(`s = (u,\\ v,\\ d) = (${ui.num(u, 1)},\\ ${ui.num(v, 1)},\\ ${ui.num(d, 1)})\\ \\text{px}`);
      const J = V.imageJacobian(u, v, z, cam);
      Jm.set(J);
      const det = V.det3(J);
      const ex = Math.floor(Math.log10(det));
      detTex.set(`\\det J_I = \\left(-\\frac{f}{z}\\right)^2 \\cdot \\frac{fD}{z^2} = \\frac{f^3 D}{z^4} = ${ui.num(det / 10 ** ex)} \\cdot 10^{${ex}} \\ne 0`);
      view.redraw();
    };
    const sl = (k, label, min, max) =>
      ui.slider({ label, min, max, step: 0.005, value: pos[k], unit: "m", digits: 3, color: [C.axisX, C.axisY, C.axisZ][k], onInput: (x) => { pos[k] = x; update(); } });
    ctx.text.append(
      ui.p("In Assignment 3 regeln wir nur die <b>Position</b> der Kamera, die Orientierung bleibt fest. Unbekannt sind also nur $v_x, v_y, v_z$. Das Merkmal ist der Kreis: Mittelpunkt $u$, $v$ und Durchmesser $d$. Das sind 3 Gleichungen für 3 Unbekannte."),
      ui.p("Verschieb den Kreis vor der Kamera (Mittelpunkt $X$, $Y$, Tiefe $z$) und beobachte $J_I$ und seine Determinante."),
      sl(0, "X", -0.15, 0.15),
      sl(1, "Y", -0.1, 0.1),
      sl(2, "z", 0.3, 1.5),
      ui.quiz({
        question: "Wann wird unser $3 \\times 3$-$J_I$ singulär?",
        options: ["Nie, solange der Kreis in endlicher Tiefe $z > 0$ liegt", "Wenn der Kreis genau in der Bildmitte ist", "Wenn $d$ dem Sollwert 55 px entspricht"],
        correct: 0,
        hints: ["", "In der Mitte sind $u = v = 0$; die Diagonale $-f/z$, $-f/z$, $fD/z^2$ bleibt trotzdem ungleich null.", "Der Sollwert spielt für $J_I$ keine Rolle."],
        explain: "$J_I$ ist eine obere Dreiecksmatrix. Die Determinante ist das Produkt der Diagonale, $f^3 D / z^4$, und das ist für jedes endliche $z$ positiv. Der Kreis ist also ein wohlgeformtes Merkmal für 3 DoF, und $J_I^{-1}$ gibt es immer.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Kreis: 3 Werte, 3 Kamerageschwindigkeiten" }, sTex, Jm, detTex),
      ui.callout("merke", "Ein Kreis liefert mit $d$ auch die Tiefe: $z = fD/d$ (Kapitel 16). Bei einem einzelnen Punkt fehlt genau diese Information. Die Herleitung von $J_I$ steht in Kapitel 17."),
      ui.callout("bericht", "Bericht A3, Teil B, Task 3 (c): $J_I$ mit den Zeilen $(-f/z,\\ 0,\\ u/z)$, $(0,\\ -f/z,\\ v/z)$, $(0,\\ 0,\\ fD/z^2)$. Im Regler wird es invertiert: $\\dot p_c = J_I^{-1}\\dot s$."),
      ctx.code.show({ file: "cv_control.cpp", from: "void getImageJacobianCFToFF", mark: ["Jv[2][2] ="], title: "getImageJacobianCFToFF" })
    );
    update();
  },
};

const stepTabelle = {
  id: "tabelle",
  title: "Die drei Merkmale im Vergleich",
  mount(ctx) {
    const { ui } = ctx;
    const state = { lang: "de" };
    const view = imageStage(ctx, (g, w, h) => drawSummary(g, w, h, ui, state.lang));
    const wrap = ui.h("div", { style: { overflowX: "auto", maxWidth: "100%" } });
    const cellStyle = { textAlign: "left", verticalAlign: "top", padding: "6px 8px", borderBottom: "1px solid var(--line)", fontSize: "13px", lineHeight: "1.35" };
    const render = () => {
      const L = state.lang === "de" ? 0 : 1;
      const head = ui.h("tr", {}, ui.h("th", { style: cellStyle }), TABLE_HEAD.map((c) => ui.h("th", { style: Object.assign({}, cellStyle, { color: "var(--text)" }), html: ui.rich(c[L]) })));
      const body = TABLE_ROWS.map((r) =>
        ui.h("tr", {}, ui.h("th", { style: Object.assign({}, cellStyle, { color: "var(--muted)", fontWeight: "600", minWidth: "90px" }), html: ui.rich(r.label[L]) }), r.cells.map((c) => ui.h("td", { style: Object.assign({}, cellStyle, { minWidth: "110px" }), html: ui.rich(c[L]) })))
      );
      wrap.replaceChildren(ui.h("table", { style: { borderCollapse: "collapse", width: "100%" } }, ui.h("thead", {}, head), ui.h("tbody", {}, body)));
      view.redraw();
    };
    ctx.text.append(
      ui.p("Oben siehst du die vier Merkmale dieses Kapitels mit ihrem Zähler (Gleichungen gegen Unbekannte), darunter auf der Tafel die Tabelle aus dem Bericht. Die Sprache kannst du umschalten, damit du die englischen Begriffe für die Präsentation siehst."),
      ui.segmented({ options: [{ value: "de", label: "Deutsch" }, { value: "en", label: "English" }], value: "de", onChange: (v) => { state.lang = v; render(); } }),
      ui.quiz({
        question: "Welche Zuordnung stimmt?",
        options: [
          "1 Punkt: unterbestimmt, 3 Punkte: wohlgeformt, 4 Punkte: überbestimmt",
          "1 Punkt: wohlgeformt, 3 Punkte: überbestimmt, 4 Punkte: unterbestimmt",
          "alle drei sind wohlgeformt, weil die Kamera 6 DoF hat",
        ],
        correct: 0,
        hints: ["", "Zähl Gleichungen ($2n$) gegen Unbekannte (6).", "Nur wenn Gleichungen und Unbekannte gleich viele sind, ist $J_I$ quadratisch."],
        explain: "$2n$ Gleichungen gegen 6 Unbekannte: $2 < 6$, $6 = 6$, $8 > 6$. Unser Kreis hat 3 Gleichungen für 3 Unbekannte (nur Position) und ist damit ebenfalls wohlgeformt.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ui.card({ title: "Tabelle aus dem Bericht" }, wrap),
      ui.callout("bericht", "Bericht A3, Teil B, Task 1, Tabelle „Three example features for visual servoing“ und der Satz danach: In allen drei Fällen braucht man die Tiefe der Punkte, weil sie in $J_I$ vorkommt."),
      ui.presentation({ items: PRESENTATION })
    );
    render();
  },
};

export const STEPS_D = [stepKreis, stepTabelle];
