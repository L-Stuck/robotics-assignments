// Chapter 11: one round of the vision loop as a clickable flow diagram (blocks, layout, drawing).
import { themeColors, themed } from "../core/colors.js";
import { arrow } from "./11-a3-szene.js";

// vector as TeX text, e.g. (1.00,\ -2.00)
const tv = (a, d = 2) => "(" + a.map((v) => (Number.isFinite(v) ? v.toFixed(d) : "-")).join(",\\ ") + ")";

// key, title, sub (function or "Vorlage"), ch (chapter id), mine (our code), code anchor, text(r) -> HTML with $TeX$
export const BLOCKS = [
  {
    key: "bild", title: "Kamerabild", sub: "cv_main.cpp (Vorlage)", ch: null, mine: false,
    text: () => "Die Bildschleife der Vorlage holt alle $\\Delta t = 0.1$ s ein Bild mit $320 \\times 240$ px. Dieser Teil ist nicht unser Code.",
  },
  {
    key: "rueck", title: "Rückprojektion", sub: "cv_main.cpp (Vorlage)", ch: "k15", mine: false,
    text: () => "Die Vorlage macht aus dem Bild <code>backproject</code>: hell, wo die gewählte Farbe ist. Dazu Schwelle 200, Maske, Closing 9×9 und Gauß-Filter 13×13.",
  },
  {
    key: "kreis", title: "Kreis finden", sub: "findCircleFeature", ch: "k15", mine: true,
    code: { from: "bool findCircleFeature", mark: ["HoughCircles(backproject"] },
    text: (r) => `Hough-Transformation (Hough transform) auf <code>backproject</code>, danach die Prüfung des Kreises. Ergebnis im OpenCV-Frame: $s = ${tv(r.sCurrentCv, 1)}$ px. Kein gültiger Kreis → kein Befehl.`,
  },
  {
    key: "fehler", title: "Fehler im Feature-Frame", sub: "transformFromOpenCVFToFF", ch: "k15", mine: true,
    code: { from: "void controlRobot", lines: 18, mark: ["transformFromOpenCVFToFF(current_s_opencvf", "PrVector3 error_s_ff"] },
    text: (r) => `Ursprung in die Bildmitte schieben, dann $e = s_d - s = ${tv(r.sDesired, 1)} - ${tv(r.sCurrent, 1)} = ${tv(r.error, 1)}$ px.`,
  },
  {
    key: "tiefe", title: "Tiefe z", sub: "estimateCircleDepth", ch: "k16", mine: true,
    code: { from: "float estimateCircleDepth", mark: ["return f * diameter / diameter_px;"] },
    text: (r, cam) => `Ähnliche Dreiecke der Lochkamera: $z = \\dfrac{fD}{d} = \\dfrac{${cam.f} \\cdot ${cam.D.toFixed(3)}}{${r.sCurrentCv[2].toFixed(1)}} = ${r.z.toFixed(2)}$ m.`,
  },
  {
    key: "jacobi", title: "Bild-Jacobi und Inverse", sub: "getImageJacobianCFToFF", ch: "k17", mine: true,
    code: { from: "void getImageJacobianCFToFF", mark: ["Jv[2][2] = f * diameter / (z * z);"] },
    text: (r) => `Gewünschte Merkmalsgeschwindigkeit $\\dot s = e / t_0 = ${tv(r.vFeature, 0)}$ px/s. Kamerageschwindigkeit $\\dot p_c = J_I^{-1} \\dot s = ${tv(r.vCam, 3)}$ m/s.`,
  },
  {
    key: "frames", title: "Kamera → Hand → Basis", sub: "transformVelocity…", ch: "k18", mine: true,
    code: { from: "void transformVelocityFromCFToEEF", mark: ["vector_eef[0] = -vector_cf[1];"] },
    text: (r) => `Erst die feste Drehung aus Fig. 2: ${"$"}{}^{EE}v = ${tv(r.vEE, 3)}${"$"}, dann mit dem Quaternion in die Basis: ${"$"}{}^{0}v = ${tv(r.vBase, 3)}${"$"} m/s.`,
  },
  {
    key: "schritt", title: "Schritt und Grenze", sub: "controlRobot", ch: "k19", mine: true,
    code: { from: "PrVector3 step_ee_bf", lines: 20, mark: ["if (distance_to_base > WORKSPACE_RADIUS)"] },
    text: (r) => `Schritt $\\dot p\\,\\Delta t = ${tv(r.step, 3)}$ m. Ziel = Position + Schritt, Abstand zur Basis $${r.distance.toFixed(3)}$ m` + (r.limited ? " > 0.85 m: zurück auf die Kugel." : " ≤ 0.85 m: keine Begrenzung."),
  },
  {
    key: "goto", title: "Roboter fährt", sub: "goto → control.cpp (Vorlage)", ch: "k19", mine: false,
    text: (r) => `Der Befehl <code>${r.cmd}</code> geht an den Regler des Roboters. Der ist vorgegeben (<code>gotoControl</code> in der <code>control.cpp</code> der Vorlage). Danach kommt das nächste Bild.`,
  },
];

// snake layout: row 0 left to right, row 1 right to left, row 2 left to right
function cellOf(i) {
  const row = Math.floor(i / 3);
  return { row, col: row % 2 === 0 ? i % 3 : 2 - (i % 3) };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// text wrapped into maxW, at most `lines` lines; returns the y below the text
function wrap(g, text, x, y, maxW, lh, lines = 2) {
  const words = text.split(" ");
  let line = "", count = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + " " + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y);
      y += lh;
      line = words[i];
      if (++count >= lines - 1) {
        line = words.slice(i).join(" ");
        break;
      }
    } else line = test;
  }
  while (line && g.measureText(line).width > maxW && line.length > 2) line = line.slice(0, -2) + "…";
  g.fillText(line, x, y);
  return y + lh;
}

// Draws the nine blocks; returns their rectangles [{ i, x, y, w, h }] for hit tests.
// titles: chapter id -> "Kap. 15"; selected: index or -1
export function drawFlow(g, w, h, selected, chapterLabel) {
  const T = themeColors();
  const mx = 26, my = 8, gapX = Math.max(18, w * 0.05), gapY = Math.max(16, h * 0.07), bottom = 32;
  const bw = (w - mx - 8 - 2 * gapX) / 3;
  const bh = Math.min(96, (h - my - bottom - 2 * gapY) / 3);
  const oy = my + Math.max(0, (h - my - bottom - 3 * bh - 2 * gapY) / 2);
  const small = bw < 125;
  const rects = BLOCKS.map((b, i) => {
    const c = cellOf(i);
    return { i, x: mx + c.col * (bw + gapX), y: oy + c.row * (bh + gapY), w: bw, h: bh };
  });
  // arrows between consecutive blocks
  for (let i = 0; i < rects.length - 1; i++) {
    const a = rects[i], b = rects[i + 1];
    if (a.y === b.y) {
      const right = b.x > a.x;
      arrow(g, [right ? a.x + a.w + 2 : a.x - 2, a.y + a.h / 2], [right ? b.x - 3 : b.x + b.w + 3, b.y + b.h / 2], T.muted, 1.6, 7);
    } else arrow(g, [a.x + a.w / 2, a.y + a.h + 2], [b.x + b.w / 2, b.y - 3], T.muted, 1.6, 7);
  }
  // back to the first block: the next image
  const last = rects[8], first = rects[0];
  const yb = last.y + last.h + 10;
  g.strokeStyle = T.desired;
  g.lineWidth = 1.4;
  g.setLineDash([5, 4]);
  g.beginPath();
  g.moveTo(last.x + last.w / 2, last.y + last.h + 2);
  g.lineTo(last.x + last.w / 2, yb);
  g.lineTo(10, yb);
  g.lineTo(10, first.y + first.h / 2);
  g.stroke();
  g.setLineDash([]);
  arrow(g, [10, first.y + first.h / 2], [first.x - 3, first.y + first.h / 2], T.desired, 1.4, 7);
  g.fillStyle = T.muted;
  g.font = "11.5px system-ui, sans-serif";
  g.textBaseline = "top";
  g.fillText("nächstes Bild, 0.1 s später", 16, yb + 4);
  // blocks
  rects.forEach((r) => {
    const b = BLOCKS[r.i];
    const sel = r.i === selected;
    roundRect(g, r.x, r.y, r.w, r.h, 8);
    g.fillStyle = sel ? themed("#e6f0fb", "bg") : b.mine ? T.panel : T.bg;
    g.fill();
    g.strokeStyle = sel ? T.actual : b.mine ? themed("#8fb6e6", "border") : T.frame;
    g.lineWidth = sel ? 2.5 : 1.2;
    if (!b.mine) g.setLineDash([4, 3]);
    g.stroke();
    g.setLineDash([]);
    const pad = 8, lh = small ? 13 : 15;
    g.textBaseline = "top";
    g.fillStyle = T.text;
    g.font = `600 ${small ? 11.5 : 13}px system-ui, sans-serif`;
    let y = wrap(g, `${r.i + 1}. ${b.title}`, r.x + pad, r.y + pad, r.w - 2 * pad, lh, 2);
    g.font = `${small ? 10 : 11}px ${"Consolas, monospace"}`;
    g.fillStyle = T.muted;
    if (r.h - (y - r.y) > 2 * lh) y = wrap(g, b.sub, r.x + pad, y + 2, r.w - 2 * pad, lh - 2, 1);
    const tag = b.mine ? chapterLabel(b.ch) : "Vorlage" + (b.ch ? " · " + chapterLabel(b.ch) : "");
    g.font = `600 ${small ? 10 : 11}px system-ui, sans-serif`;
    g.fillStyle = b.mine ? T.actual : T.muted;
    g.textBaseline = "bottom";
    g.fillText(tag, r.x + pad, r.y + r.h - 6);
  });
  return rects;
}
