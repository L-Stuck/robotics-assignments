// Shared drawing helpers for chapters 16 and 17: pinhole side view, camera image, arrows.

export const SHAPE = "#1414f0";      // colour of the circle in the texture
export const IMAGE_COL = "#c9820a";  // image of an object on the image plane

// Focal length of the "unknown camera" in the measuring experiment (chapter 16).
// Chosen once per page load, so the learner has to find it.
export const HIDDEN_F = 270 + Math.floor(Math.random() * 181);

// normal distributed random number (Box-Muller)
export function gauss() {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Two boxes for one canvas: side by side on wide canvases, stacked otherwise.
export function splitBoxes(w, h, ratio = 0.5) {
  if (w / Math.max(1, h) > 1.45) {
    const wa = Math.round(w * ratio);
    return [{ x: 0, y: 0, w: wa, h }, { x: wa, y: 0, w: w - wa, h }];
  }
  const ha = Math.round(h * ratio);
  return [{ x: 0, y: 0, w, h: ha }, { x: 0, y: ha, w, h: h - ha }];
}

export function caption(g, ui, box, text) {
  const T = ui.themeColors();
  g.save();
  g.font = "600 12px system-ui, sans-serif";
  g.fillStyle = T.muted;
  g.textBaseline = "top";
  g.fillText(text, box.x + 8, box.y + 4);
  g.restore();
}

// arrow from (x0, y0) to (x1, y1); lw and head in the current units
export function arrow(g, x0, y0, x1, y1, color, lw = 2, head = 8) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  const hd = Math.min(head, len * 0.6);
  const ux = dx / len, uy = dy / len;
  g.save();
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = lw;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1 - ux * hd * 0.7, y1 - uy * hd * 0.7);
  g.stroke();
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x1 - ux * hd - uy * hd * 0.45, y1 - uy * hd + ux * hd * 0.45);
  g.lineTo(x1 - ux * hd + uy * hd * 0.45, y1 - uy * hd - ux * hd * 0.45);
  g.closePath();
  g.fill();
  g.restore();
}

// text with a background halo so it stays readable on lines
export function label(g, ui, text, x, y, color, { align = "left", base = "middle", size = 12, bold = false } = {}) {
  const T = ui.themeColors();
  g.save();
  g.font = `${bold ? "600 " : ""}${size}px system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = base;
  // background box behind the text, so lines below do not cut through it
  const tw = g.measureText(text).width;
  const x0 = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x;
  const y0 = base === "top" ? y : base === "bottom" ? y - size : y - size / 2;
  g.fillStyle = T.panel;
  g.globalAlpha = 0.85;
  g.fillRect(x0 - 2, y0 - 1, tw + 4, size + 3);
  g.globalAlpha = 1;
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.restore();
}

// End-effector position (wall orientation) for which the circle centre lies at qc in the camera frame.
export function eeForCircle(V, qc, plane = V.PLANE_DEFAULT) {
  const pose0 = V.cameraPose([0, 0, 0], V.WALL_QUAT);
  const c = V.circleCenterWorld(plane);
  return V.sub(V.sub(c, V.mul3(pose0.R, qc)), pose0.pos);
}

// Circle centre in the camera frame for a feature (u, v, d) in the OpenCV frame.
export function circleFromFeature(V, s, cam) {
  const c = cam || V.CAM;
  const z = V.depthFromDiameter(s[2], c);
  return [((s[0] - c.width / 2) * z) / c.f, ((s[1] - c.height / 2) * z) / c.f, z];
}

// Draws the camera image into a box (with a caption line on top).
// opts: options of vision.drawCameraView; overlay(g, s) draws in image pixels (s = scale).
// Returns { s, ox, oy, toImage(x, y) } to map canvas points to image pixels.
export function drawCameraBox(g, V, ui, box, opts = {}, overlay = null, title = "Kamerabild") {
  const cam = opts.cam || V.CAM;
  const top = title ? 20 : 4;
  const s = Math.max(0.05, Math.min((box.w - 12) / cam.width, (box.h - top - 6) / cam.height));
  const ox = box.x + (box.w - cam.width * s) / 2;
  const oy = box.y + top + (box.h - top - 6 - cam.height * s) / 2;
  if (title) caption(g, ui, box, title);
  g.save();
  g.translate(ox, oy);
  g.scale(s, s);
  if (opts.blank) {
    // empty image (light grey) with the cross in the centre, for single points or own shapes
    g.fillStyle = "#d4d4d4";
    g.fillRect(0, 0, cam.width, cam.height);
    g.strokeStyle = "#0a0a0a";
    g.lineWidth = 1 / s;
    g.beginPath();
    g.moveTo(cam.width / 2, 0); g.lineTo(cam.width / 2, cam.height);
    g.moveTo(0, cam.height / 2); g.lineTo(cam.width, cam.height / 2);
    g.stroke();
  } else V.drawCameraView(g, opts);
  if (overlay) {
    g.save();
    g.beginPath();
    g.rect(0, 0, cam.width, cam.height);
    g.clip();
    overlay(g, s);
    g.restore();
  }
  g.restore();
  return { s, ox, oy, toImage: (x, y) => [(x - ox) / s, (y - oy) / s], toCanvas: (x, y) => [ox + x * s, oy + y * s] };
}

// Pinhole camera seen from the side (or from above). Depth z to the right, lateral axis downwards.
// opts: { zMax, yMax, fDraw (drawing distance of the image plane, in metres of the drawing),
//         objects: [{ a: [z, y], b: [z, y], color, label }], points: [{ p: [z, y], color, label }],
//         triangles: false, dims: true, axis: "Y_c", imageText: [..] }
// The image plane is drawn in front of the pinhole (no upside-down image). The lateral axis may be
// stretched; straight lines and ratios (similar triangles) stay correct.
export function drawPinhole(g, ui, box, opts) {
  const T = ui.themeColors();
  const { zMax = 1.6, yMax = 0.25, fDraw = 0.25, objects = [], points = [], triangles = false, dims = true, axis = "Y_c" } = opts;
  const L = 52, R = 26, TOP = 40, BOT = 30;
  const px0 = box.x + L;
  const py0 = box.y + TOP + (box.h - TOP - BOT) / 2;
  const sx = (box.w - L - R) / zMax;
  const sy = (box.h - TOP - BOT) / 2 / yMax;
  const P = (z, y) => [px0 + z * sx, py0 + y * sy];
  const onPlane = (q) => P(fDraw, (q[1] * fDraw) / q[0]);
  const imgCol = ui.themed(IMAGE_COL);
  g.save();
  g.lineCap = "round";
  // optical axis
  g.strokeStyle = T.muted;
  g.lineWidth = 1;
  g.setLineDash([5, 4]);
  g.beginPath();
  g.moveTo(px0 - 30, py0);
  g.lineTo(box.x + box.w - 8, py0);
  g.stroke();
  g.setLineDash([]);
  arrow(g, box.x + box.w - 30, py0, box.x + box.w - 8, py0, T.axisZ, 1.6, 7);
  label(g, ui, "Z_c", box.x + box.w - 10, py0 - 12, T.axisZ, { align: "right", size: 11 });
  const axCol = axis === "X_c" ? T.axisX : T.axisY;
  arrow(g, box.x + 12, box.y + 24, box.x + 12, box.y + 48, axCol, 1.6, 7);
  label(g, ui, axis, box.x + 18, box.y + 40, axCol, { size: 11 });
  // camera body and pinhole
  g.strokeStyle = T.text;
  g.lineWidth = 1.5;
  g.strokeRect(px0 - 30, py0 - 14, 26, 28);
  g.fillStyle = T.text;
  g.beginPath();
  g.arc(px0, py0, 3, 0, 2 * Math.PI);
  g.fill();
  // image plane
  const yPlane = yMax * sy * 0.92;
  g.strokeStyle = T.muted;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(px0 + fDraw * sx, py0 - yPlane);
  g.lineTo(px0 + fDraw * sx, py0 + yPlane);
  g.stroke();
  label(g, ui, "Bildebene", px0 + fDraw * sx, py0 - yPlane - 9, T.muted, { align: "center", size: 11 });
  for (const ob of objects) {
    const col = ui.themed(ob.color || SHAPE);
    const A = P(ob.a[0], ob.a[1]), B = P(ob.b[0], ob.b[1]);
    const iA = onPlane(ob.a), iB = onPlane(ob.b);
    if (triangles) {
      g.fillStyle = col;
      g.globalAlpha = 0.12;
      g.beginPath(); g.moveTo(px0, py0); g.lineTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.closePath(); g.fill();
      g.fillStyle = imgCol;
      g.globalAlpha = 0.35;
      g.beginPath(); g.moveTo(px0, py0); g.lineTo(iA[0], iA[1]); g.lineTo(iB[0], iB[1]); g.closePath(); g.fill();
      g.globalAlpha = 1;
    }
    g.strokeStyle = col;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(A[0], A[1]); g.lineTo(px0, py0);
    g.moveTo(B[0], B[1]); g.lineTo(px0, py0);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    g.strokeStyle = imgCol;
    g.beginPath(); g.moveTo(iA[0], iA[1]); g.lineTo(iB[0], iB[1]); g.stroke();
    if (ob.label) label(g, ui, ob.label, Math.max(A[0], B[0]) + 8, (A[1] + B[1]) / 2, col, { bold: true });
    if (ob.imageLabel) label(g, ui, ob.imageLabel, iA[0] + 7, Math.min(iA[1], iB[1]) - 9, imgCol, { bold: true });
  }
  for (const pt of points) {
    const col = ui.themed(pt.color || SHAPE);
    const A = P(pt.p[0], pt.p[1]), iA = onPlane(pt.p);
    g.strokeStyle = col;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(px0, py0); g.stroke();
    g.fillStyle = col;
    g.beginPath(); g.arc(A[0], A[1], 5, 0, 2 * Math.PI); g.fill();
    g.fillStyle = imgCol;
    g.beginPath(); g.arc(iA[0], iA[1], 4, 0, 2 * Math.PI); g.fill();
    if (pt.label) label(g, ui, pt.label, A[0] + 9, A[1], col, { bold: true });
    if (pt.imageLabel) label(g, ui, pt.imageLabel, iA[0] + 7, iA[1] - 10, imgCol, { bold: true });
  }
  if (dims && (objects.length || points.length)) {
    const ref = objects.length ? (objects[0].a[0] + objects[0].b[0]) / 2 : points[0].p[0];
    const yd = py0 + yMax * sy + 14;
    arrow(g, px0, yd, px0 + ref * sx, yd, T.text, 1.2, 6);
    arrow(g, px0 + ref * sx, yd, px0, yd, T.text, 1.2, 6);
    label(g, ui, "z = " + ui.fmt(ref) + " m", px0 + (ref * sx) / 2, yd, T.text, { align: "center", size: 11 });
    label(g, ui, "f", px0 + (fDraw * sx) / 2, py0 + 12, T.muted, { align: "center", size: 11, bold: true });
  }
  g.restore();
  return { P, px0, py0, sx, sy };
}

// Animation over `ms` milliseconds: fn(k) with k from 0 to 1. Returns a cancel function;
// the animation also stops when the step is left.
export function animate(ctx, ms, fn, done = null) {
  let raf = 0;
  const start = performance.now();
  const tick = (now) => {
    if (!ctx.active) return;
    const k = Math.min(1, (now - start) / ms);
    fn(k);
    if (k < 1) raf = requestAnimationFrame(tick);
    else if (done) done();
  };
  raf = requestAnimationFrame(tick);
  const cancel = () => cancelAnimationFrame(raf);
  ctx.onLeave(cancel);
  return cancel;
}

// Own stage with one canvas that fills it. draw(g, w, h) as in ui.canvas.
export function stageCanvas(ctx, draw) {
  const stage = ctx.stage.custom();
  const view = ctx.ui.canvas({ fill: true, draw });
  stage.append(view);
  ctx.onLeave(() => view.destroy());
  return view;
}

// Simple number field (the core ui has none). onEnter(value) on Enter or button click.
export function numberField(ui, { labelText, placeholder = "", button = "Prüfen", onEnter }) {
  const input = ui.h("input", { type: "number", step: "any", placeholder });
  Object.assign(input.style, {
    width: "7.5em", padding: "5px 8px", borderRadius: "6px", font: "inherit",
    background: "var(--panel)", color: "var(--text)", border: "1px solid var(--line-strong)",
  });
  const go = () => onEnter && onEnter(Number(String(input.value).replace(",", ".")));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") go();
  });
  const el = ui.h("div", { style: { display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", margin: "6px 0" } },
    ui.h("span", { html: ui.rich(labelText) }), input, ui.button(button, go, { variant: "primary" }));
  el.input = input;
  return el;
}
