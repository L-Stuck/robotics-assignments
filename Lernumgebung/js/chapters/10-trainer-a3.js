// Assignment 3 part of the presentation trainer (chapter 10): tasks, assignment filter,
// a small picture on the stage for A3 questions and the analysis of cv_control.cpp excerpts.
import * as ui from "../core/ui.js";
import * as vision from "../core/vision.js";

const h = ui.h;

// ---------------------------------------------------------------------------
// tasks of Assignment 3 (keys never collide with the A2 keys "A1" … "C5", "Allgemein")
// ---------------------------------------------------------------------------
export const TASKS3 = ["3Aa", "3Ab", "3Ac", "3Ad", "3B1", "3B2", "3B3", "3B4", "3B5", "3Allg"];
export const TASK_TITLES3 = {
  "3Aa": "Eigenfrequenz und Dämpfung",
  "3Ab": "PD-Regler",
  "3Ac": "Partitionierung mit Coulomb-Reibung",
  "3Ad": "Bleibender Fehler",
  "3B1": "Bildmerkmale",
  "3B2": "Kreis finden",
  "3B3": "Tiefe, Brennweite, Bild-Jacobi",
  "3B4": "Geschwindigkeit transformieren",
  "3B5": "Arbeitsraumgrenze und Regelkreis",
  "3Allg": "Allgemeine Fragen",
};
export const TASK_LABELS3 = { "3Aa": "A (a)", "3Ab": "A (b)", "3Ac": "A (c)", "3Ad": "A (d)", "3B1": "B1", "3B2": "B2", "3B3": "B3", "3B4": "B4", "3B5": "B5", "3Allg": "Allg." };
export const CHAPTER_OF3 = { "3Aa": "k12", "3Ab": "k13", "3Ac": "k13", "3Ad": "k13", "3B1": "k14", "3B2": "k15", "3B3": "k16", "3B4": "k18", "3B5": "k19", "3Allg": "k11" };

// questions without the field "assignment" belong to Assignment 2
export const asgOf = (e) => (e && e.assignment === 3 ? 3 : 2);
export const isTask3 = (t) => Object.prototype.hasOwnProperty.call(TASK_TITLES3, t);

export const ASSIGNMENT_OPTIONS = [
  { value: "2", label: "Assignment 2" },
  { value: "3", label: "Assignment 3" },
  { value: "beide", label: "beide" },
];
export function normAsg(v) {
  return v === "2" || v === "3" || v === "beide" ? v : "3";
}
export function inAssignment(sel) {
  if (sel === "beide") return () => true;
  if (sel === "2") return (e) => asgOf(e) === 2;
  return (e) => asgOf(e) === 3;
}
export const asgName = (n) => "Assignment " + n;

// ---------------------------------------------------------------------------
// stage picture for A3 questions (the 3D arm of Assignment 2 does not fit there)
// ---------------------------------------------------------------------------
export const DEFAULT_VIEW = { "3Aa": "spring", "3Ab": "spring", "3Ac": "spring", "3Ad": "spring", "3B1": "camera", "3B2": "mask", "3B3": "camera", "3B4": "frames", "3B5": "limit", "3Allg": "camera" };
const CAPTIONS = {
  spring: "Feder-Masse-Dämpfer aus Fig. 1 des Blatts: $16\\ddot x + 16\\dot x + 4x = f$.",
  camera: "Kamerabild im Soll-Zustand: Kreis in der Mitte, $d = 55$ px (simulierte Kamera, Kameramodell der Lernumgebung).",
  mask: "Links das Kamerabild, rechts die Maske, auf der <code>HoughCircles</code> sucht. Dreieck und Balken haben dieselbe Farbe wie der Kreis.",
  image: "OpenCV-Frame (Ursprung oben links) und Feature-Frame (Ursprung in der Bildmitte): nur verschoben, die Achsen zeigen gleich.",
  frames: "Schema zu Fig. 2: $Z_c = Z_{EE}$, $X_c = Y_{EE}$, $Y_c = -X_{EE}$, also ${}^{EE}v = (-v_y,\\ v_x,\\ v_z)$.",
  limit: "Skizze mit dem vereinfachten Kameramodell der Lernumgebung: Ebene 0.6 m weiter weg, das Ziel liegt außerhalb der Kugel und wird auf $0.85$ m zurückgezogen. Der Kreis bleibt nicht ganz mittig.",
};

const views = new WeakMap(); // ctx -> { box, view, caption, state }

export function showA3Scene(ctx, mode) {
  let s = views.get(ctx);
  if (!s || !s.view.isConnected) {
    const box = ctx.stage.custom({ padding: "8px 10px" });
    const state = { mode };
    const view = ui.canvas({ fill: true, draw: (g, w, hh) => drawScene(g, w, hh, state.mode) });
    const caption = h("div", { style: { fontSize: "12.5px", color: "var(--muted)", lineHeight: "1.4", flex: "none" } });
    box.append(view, caption);
    s = { box, view, caption, state };
    views.set(ctx, s);
    ctx.onLeave(() => view.destroy());
  }
  s.state.mode = CAPTIONS[mode] ? mode : "camera";
  s.caption.innerHTML = ui.rich(CAPTIONS[s.state.mode]);
  s.view.redraw();
}

// back to the 3D arm (an A2 question follows an A3 question in the same step)
export function hideA3Scene(ctx) {
  const s = views.get(ctx);
  if (!s) return;
  views.delete(ctx);
  s.view.destroy();
  s.box.textContent = "";
  s.box.hidden = true;
  s.box.removeAttribute("style");
}

function drawScene(g, w, hh, mode) {
  if (mode === "spring") return drawSpring(g, w, hh);
  if (mode === "frames") return drawFrames(g, w, hh);
  if (mode === "mask") {
    const side = w / hh > 1.5;
    const a = side ? [0, 0, w / 2 - 4, hh] : [0, 0, w, hh / 2 - 4];
    const b = side ? [w / 2 + 4, 0, w / 2 - 4, hh] : [0, hh / 2 + 4, w, hh / 2 - 4];
    drawCamera(g, a, { mode: "camera" });
    drawCamera(g, b, { mode: "mask" });
    return;
  }
  if (mode === "limit") {
    const plane = [vision.PLANE_DEFAULT[0], vision.PLANE_DEFAULT[1] - 0.6, vision.PLANE_DEFAULT[2]];
    const lim = vision.limitToSphere(vision.idealPosition(plane));
    drawCamera(g, [0, 0, w, hh], { eePos: lim.p, plane, extra: [{ text: "workspace limit", color: "#e00000" }] });
    return;
  }
  drawCamera(g, [0, 0, w, hh], { axes: mode === "image" });
}

// camera image (320 x 240 image pixels) fitted into the rectangle r = [x, y, w, h]
function drawCamera(g, r, { mode = "camera", eePos = null, plane = vision.PLANE_DEFAULT, axes = false, extra = [] } = {}) {
  const cam = vision.CAM;
  const s = Math.min(r[2] / cam.width, r[3] / cam.height);
  if (!(s > 0)) return;
  const pos = eePos || vision.idealPosition(plane);
  const obs = vision.observeCircle(pos, vision.WALL_QUAT, plane);
  const det = obs.visible ? { u: obs.u, v: obs.v, d: obs.d } : null;
  g.save();
  g.translate(r[0] + (r[2] - cam.width * s) / 2, r[1] + (r[3] - cam.height * s) / 2);
  g.scale(s, s);
  const text = det ? [`u=${Math.round(det.u)} v=${Math.round(det.v)} d=${Math.round(det.d)}`, ...extra] : extra;
  vision.drawCameraView(g, { eePos: pos, quat: vision.WALL_QUAT, plane, mode, cross: !axes, detected: mode === "mask" ? null : det, text: axes ? [] : text });
  if (axes) {
    arrow(g, 4, 4, 70, 4, "#d9363e", "u (OpenCV)", 1 / s, [12, 16]);
    arrow(g, 4, 4, 4, 70, "#2e9e4f", "v", 1 / s, [8, 62]);
    arrow(g, cam.width / 2, cam.height / 2, cam.width / 2 + 60, cam.height / 2, "#d9363e", "u (Feature)", 1 / s);
    arrow(g, cam.width / 2, cam.height / 2, cam.width / 2, cam.height / 2 + 60, "#2e9e4f", "v", 1 / s);
  }
  g.restore();
}

function arrow(g, x0, y0, x1, y1, color, label, px = 1, at = null) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const head = 7 * Math.max(px, 0.6);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 2 * Math.max(px, 0.6);
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x1 - head * Math.cos(a - 0.4), y1 - head * Math.sin(a - 0.4));
  g.lineTo(x1 - head * Math.cos(a + 0.4), y1 - head * Math.sin(a + 0.4));
  g.closePath();
  g.fill();
  if (label) {
    // label beyond the arrow head: right of it, left of it, or above/below it
    const c = Math.cos(a), sn = Math.sin(a), gap = 6 * Math.max(px, 0.6);
    g.font = `${Math.round(12 * Math.max(px, 0.6))}px sans-serif`;
    g.textAlign = c > 0.5 ? "left" : c < -0.5 ? "right" : "center";
    g.textBaseline = sn > 0.5 ? "top" : sn < -0.5 ? "bottom" : "middle";
    if (at) {
      g.textAlign = "left";
      g.textBaseline = "top";
      g.fillText(label, at[0], at[1]);
    } else g.fillText(label, x1 + gap * c, y1 + gap * sn);
    g.textAlign = "left";
  }
}

// spring-mass-damper of Fig. 1 (sheet), with f and f_dist acting in the same direction
function drawSpring(g, w, hh) {
  const T = ui.themeColors();
  const s = Math.min(w / 420, hh / 220);
  g.save();
  g.translate((w - 420 * s) / 2, (hh - 220 * s) / 2);
  g.scale(s, s);
  g.lineWidth = 2;
  g.strokeStyle = T.text;
  g.fillStyle = T.text;
  g.font = "14px sans-serif";
  g.textBaseline = "middle";
  // wall and floor
  g.beginPath();
  g.moveTo(40, 30); g.lineTo(40, 170); g.lineTo(400, 170);
  g.stroke();
  for (let y = 40; y <= 165; y += 15) { g.beginPath(); g.moveTo(40, y); g.lineTo(30, y + 10); g.stroke(); }
  // spring (top)
  g.beginPath();
  g.moveTo(40, 80);
  for (let i = 0; i <= 8; i++) g.lineTo(70 + i * 12, i % 2 ? 68 : 92);
  g.lineTo(200, 80);
  g.stroke();
  g.fillText("k = 4", 95, 52);
  // damper (bottom)
  g.beginPath();
  g.moveTo(40, 135); g.lineTo(110, 135);
  g.moveTo(110, 122); g.lineTo(150, 122); g.moveTo(110, 148); g.lineTo(150, 148); g.moveTo(110, 122); g.lineTo(110, 148);
  g.moveTo(135, 127); g.lineTo(135, 143); g.moveTo(135, 135); g.lineTo(200, 135);
  g.stroke();
  g.fillText("b = 16", 105, 160);
  // mass
  g.fillStyle = ui.themed("#dfe6ee", "bg");
  g.fillRect(200, 60, 90, 110);
  g.strokeRect(200, 60, 90, 110);
  g.fillStyle = T.text;
  g.fillText("m = 16", 220, 115);
  // forces and x
  arrow(g, 290, 85, 370, 85, ui.themed("#8e44ad"), "f");
  arrow(g, 290, 140, 370, 140, ui.themed("#c0392b"), "f_dist");
  arrow(g, 245, 200, 320, 200, T.text, "x");
  g.beginPath(); g.moveTo(245, 192); g.lineTo(245, 208); g.stroke();
  g.restore();
}

// end-effector frame and camera frame (schematic, Fig. 2): both z axes out of the screen
function drawFrames(g, w, hh) {
  const T = ui.themeColors();
  const s = Math.min(w / 420, hh / 230);
  g.save();
  g.translate((w - 420 * s) / 2, (hh - 230 * s) / 2);
  g.scale(s, s);
  const X = ui.themed("#d9363e"), Y = ui.themed("#2e9e4f"), Z = ui.themed("#2f6fd0");
  const frame = (cx, cy, title, axes, zLabel) => {
    g.fillStyle = T.text;
    g.font = "bold 14px sans-serif";
    g.textAlign = "center";
    g.fillText(title, cx, 22);
    g.textAlign = "left";
    for (const [dx, dy, col, lab] of axes) arrow(g, cx, cy, cx + dx, cy + dy, col, lab);
    g.strokeStyle = Z;
    g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, 8, 0, 2 * Math.PI); g.stroke();
    g.fillStyle = Z;
    g.beginPath(); g.arc(cx, cy, 3, 0, 2 * Math.PI); g.fill();
    g.font = "13px sans-serif";
    g.fillText(zLabel, cx + 10, cy + 18);
  };
  frame(95, 140, "Endeffektor", [[80, 0, X, "X_EE"], [0, -80, Y, "Y_EE"]], "Z_EE");
  frame(330, 140, "Kamera", [[0, -80, X, "X_c"], [-80, 0, Y, "Y_c"]], "Z_c");
  g.fillStyle = T.muted;
  g.font = "12px sans-serif";
  g.textAlign = "center";
  g.fillText("Z zeigt bei beiden aus dem Bildschirm heraus", 210, 215);
  g.textAlign = "left";
  g.restore();
}

// ---------------------------------------------------------------------------
// analysis of an excerpt of cv_control.cpp (there are no gv variables in this file)
// ---------------------------------------------------------------------------
const CV_GLOBALS = ["f", "img_width", "img_height", "diameter_real", "diameter_desired_px", "dt", "t0", "hcd_min_distance", "desired_s_opencvf", "previous_circle_valid", "previous_circle", "images_without_circle"];
const CV_SKIP = new Set("if for while switch return sizeof sin cos sqrt CV_RGB Point sprintf empty".split(" "));
const CV_LIB_CONST = new Set(["CV_PI", "CV_RGB", "HOUGH_GRADIENT", "FONT_HERSHEY_SIMPLEX"]);
export const CV_ENTRY = { findCircleFeature: true, controlRobot: true, initVisualServoing: true };

export function analyseCvCode(lines) {
  const body = lines.map((l) => l.replace(/\/\/.*$/, "").replace(/"[^"]*"/g, '""'));
  const head = /^\s*[A-Za-z][\w\s:&*<>]*?\b(\w+)\s*\(([^)]*)\)\s*$/.exec(body[0] || "");
  const name = head ? head[1] : "";
  const params = head ? head[2].split(",").map((p) => (/(\w+)\s*$/.exec(p.trim()) || [])[1]).filter(Boolean) : [];
  const rest = body.slice(head ? 1 : 0).join("\n");
  const has = (id) => new RegExp("\\b" + id + "\\b").test(rest);
  const globals = CV_GLOBALS.filter((v) => !params.includes(v) && has(v));
  const shadowed = CV_GLOBALS.filter((v) => params.includes(v));
  const consts = [...new Set(rest.match(/\b[A-Z][A-Z0-9_]{2,}\b/g) || [])].filter((c) => !CV_LIB_CONST.has(c));
  const calls = new Set();
  const re = /\b([A-Za-z_]\w*)\s*\(/g;
  let m;
  while ((m = re.exec(rest))) if (!CV_SKIP.has(m[1]) && m[1] !== name && !/^(float|int|double|bool)$/.test(m[1])) calls.add(m[1]);
  return { name, params, globals, shadowed, consts, calls: [...calls] };
}

// callers of `name` in cv_control.cpp: [{ fn, line }]. Unlike findCallers (A2) a line like
// "float z = estimateCircleDepth(...)" counts as a call, only the definition itself is skipped.
export function findCvCallers(allLines, name, defLine) {
  const out = [];
  const seen = new Set();
  allLines.forEach((raw, i) => {
    const ln = i + 1;
    if (ln === defLine || /^\s*(\*|\/\*|\/\/)/.test(raw)) return;
    if (!new RegExp("\\b" + name + "\\s*\\(").test(raw.replace(/\/\/.*$/, ""))) return;
    for (let k = i - 1; k >= 0; k--) {
      const m = /^[A-Za-z][\w\s:&*]*?\b(\w+)\s*\([^;]*\)\s*$/.exec(allLines[k]);
      if (m) {
        if (!seen.has(m[1])) {
          seen.add(m[1]);
          out.push({ fn: m[1], line: ln });
        }
        break;
      }
    }
  });
  return out;
}
