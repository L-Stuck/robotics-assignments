// Helpers for chapter 17 (image Jacobian): camera image with motion arrows, numeric derivative.
import { arrow, drawCameraBox, eeForCircle } from "./16-kamera-helfer.js";

// colours inside the camera image (the image itself is always light grey, so fixed light-theme colours)
export const IMG = { motion: "#8e44ad", field: "#4a4a4a", desired: "#555555", error: "#c0392b", wrong: "#c0392b" };
export const SHOW_T = 0.5;   // arrows show the motion of the feature during 0.5 s

// feature (u, v, d) in the feature frame for the circle centre qc in the camera frame
export function feature(V, qc) {
  return V.circleFeature(qc);
}

// feature velocity for a camera velocity vc (m/s) with the image Jacobian
export function featureVelocity(V, qc, vc) {
  const [u, v] = V.project(qc);
  return V.mul3(V.imageJacobian(u, v, qc[2]), vc);
}

// numeric column: camera moves by h along direction e (so the circle moves by -h e), central difference
export function numericJacobian(V, qc, h = 1e-5) {
  const cols = [0, 1, 2].map((j) => {
    const e = [0, 0, 0];
    e[j] = h;
    const sPlus = feature(V, V.sub(qc, e));
    const sMinus = feature(V, V.add(qc, e));
    return V.scale(V.sub(sPlus, sMinus), 1 / (2 * h));
  });
  return [0, 1, 2].map((r) => cols.map((c) => c[r]));
}

// motion field: arrows for points on a grid of the plane at depth z (plane parallel to the image)
// rate(u, v) -> [du, dv] in px/s (feature frame); drawn in image pixels (OpenCV frame)
export function drawField(g, s, rate, step = 40) {
  for (let y = step / 2; y < 240; y += step) {
    for (let x = step / 2; x < 320; x += step) {
      const [du, dv] = rate(x - 160, y - 120);
      g.fillStyle = IMG.field;
      g.beginPath();
      g.arc(x, y, 1.4 / s, 0, 2 * Math.PI);
      g.fill();
      arrow(g, x, y, x + du * SHOW_T, y + dv * SHOW_T, IMG.field, 1 / s, 5 / s);
    }
  }
}

// camera image of the scene with the circle at qc; extra(g, s, sCv) draws in image pixels.
// Returns the mapper of drawCameraBox.
export function drawScene(g, V, ui, box, qc, { title = "Kamerabild", extra = null, detected = true } = {}) {
  const s = V.featureToOpencv(feature(V, qc));
  const opts = { eePos: eeForCircle(V, qc) };
  if (detected) opts.detected = { u: s[0], v: s[1], d: s[2] };
  return drawCameraBox(g, V, ui, box, opts, extra ? (g2, sc) => extra(g2, sc, s) : null, title);
}

// arrow of the circle centre and dashed circle of the new diameter after SHOW_T
export function drawFeatureMotion(g, sc, sCv, rate, color = IMG.motion) {
  arrow(g, sCv[0], sCv[1], sCv[0] + rate[0] * SHOW_T, sCv[1] + rate[1] * SHOW_T, color, 2.5 / sc, 9 / sc);
  const r = Math.max(1, (sCv[2] + rate[2] * SHOW_T) / 2);
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 1.5 / sc;
  g.setLineDash([5 / sc, 4 / sc]);
  g.beginPath();
  g.arc(sCv[0] + rate[0] * SHOW_T, sCv[1] + rate[1] * SHOW_T, r, 0, 2 * Math.PI);
  g.stroke();
  g.restore();
}

// "1.2e-8" style for tiny numbers
export function sci(x) {
  if (x === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / Math.pow(10, e);
  return `${m.toFixed(1)} \\cdot 10^{${e}}`;
}

// TeX pmatrix from a 2D array of strings
export function pmatrix(rows) {
  return "\\begin{pmatrix}" + rows.map((r) => r.join(" & ")).join(" \\\\ ") + "\\end{pmatrix}";
}
