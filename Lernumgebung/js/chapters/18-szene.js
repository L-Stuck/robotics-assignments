// Shared drawing helpers for chapters 18 and 19: a small 3D sketch (orthographic, orbit by dragging)
// of the visual servoing scene on a ui.canvas, plus formatting helpers.
// Base frame of the Puma: z points up, the textured plane stands at y = -1 m (see ARCHITEKTUR.md).

export const AXIS_NAMES = {
  base: ["x₀", "y₀", "z₀"],
  ee: ["x_EE", "y_EE", "z_EE"],
  cam: ["X_c", "Y_c", "Z_c"],
};

// TeX of a vector as a column, e.g. vecTex(ui, [1, 2, 3]) -> \begin{pmatrix}1.00\\2.00\\3.00\end{pmatrix}
export function vecTex(ui, v, digits = 2) {
  return "\\begin{pmatrix}" + v.map((x) => ui.num(x, digits)).join("\\\\") + "\\end{pmatrix}";
}
// TeX of a 3x3 matrix
export function matTex(ui, M, digits = 2) {
  return "\\begin{pmatrix}" + M.map((r) => r.map((x) => ui.num(x, digits)).join(" & ")).join("\\\\") + "\\end{pmatrix}";
}
// plain text (u, v, w) with real minus signs
export function vecText(ui, v, digits = 2) {
  return "(" + v.map((x) => ui.fmt(x, digits)).join(", ") + ")";
}
export const column = (M, j) => [M[0][j], M[1][j], M[2][j]];

// ui.button with $TeX$ in the label
export function texButton(ui, label, onClick, opts = { variant: "small" }) {
  const b = ui.button("", onClick, opts);
  b.innerHTML = ui.rich(label);
  return b;
}

// Canvas text with one subscript: "x_EE" draws x with a small EE. Vertically centred at y.
// opts: { color, halo (outline colour or null), size = 12, align = "left" | "right" | "center", bold }
export function subText(g, text, x, y, { color = "#000", halo = null, size = 12, align = "left", bold = false } = {}) {
  // "x_EE rest": main "x", subscript "EE" (up to the first space), then " rest" in normal size
  const k = text.indexOf("_");
  const main = k < 0 ? text : text.slice(0, k);
  const sp = k < 0 ? -1 : text.indexOf(" ", k);
  const sub = k < 0 ? "" : sp < 0 ? text.slice(k + 1) : text.slice(k + 1, sp);
  const tail = sp < 0 ? "" : text.slice(sp);
  const f1 = (bold ? "bold " : "") + size + "px sans-serif";
  const f2 = (bold ? "bold " : "") + Math.round(size * 0.75) + "px sans-serif";
  g.save();
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = f1;
  const w1 = g.measureText(main).width;
  g.font = f2;
  const w2 = sub ? g.measureText(sub).width + 1 : 0;
  g.font = f1;
  const w3 = tail ? g.measureText(tail).width : 0;
  let x0 = x;
  if (align === "right") x0 = x - w1 - w2 - w3;
  else if (align === "center") x0 = x - (w1 + w2 + w3) / 2;
  const parts = [[main, f1, x0, y], [sub, f2, x0 + w1 + 1, y + size * 0.3], [tail, f1, x0 + w1 + w2 + 1, y]];
  for (const [t, f, px, py] of parts) {
    if (!t) continue;
    g.font = f;
    if (halo) {
      g.lineWidth = 3;
      g.strokeStyle = halo;
      g.lineJoin = "round";
      g.strokeText(t, px, py);
    }
    g.fillStyle = color;
    g.fillText(t, px, py);
  }
  g.restore();
}

// Creates the 3D sketch. opts:
//   ui, fit: [[x, y, z], ...] points that must stay visible (static, defines the zoom)
//   view: { az, el } start view in rad, draw(S): draws the scene with the helper S (see below)
//   handles(): [{ id, p }] draggable points, onDrag(id, p): new position (in the screen plane)
// Returns the ui.canvas element with .setView(az, el) and .redraw(); call .destroy() on leave.
export function scene3d({ ui, fit, view = { az: Math.PI - 1.05, el: 0.38 }, draw, handles = null, onDrag = null }) {
  const st = { az: view.az, el: view.el };
  let cache = null; // { scale, cx, cy } of the last frame, for picking
  const centre = fit.reduce((a, p) => [a[0] + p[0] / fit.length, a[1] + p[1] / fit.length, a[2] + p[2] / fit.length], [0, 0, 0]);
  const radius = Math.max(0.05, ...fit.map((p) => Math.hypot(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2])));

  const basis = () => {
    const ca = Math.cos(st.az), sa = Math.sin(st.az), ce = Math.cos(st.el), se = Math.sin(st.el);
    return {
      right: [ca, sa, 0],
      up: [-sa * se, ca * se, ce],
      depth: [-sa * ce, ca * ce, -se], // points away from the viewer
    };
  };

  const el = ui.canvas({
    fill: true,
    draw(g, w, h) {
      const B = basis();
      const scale = (0.5 * Math.min(w, h)) / (radius * 0.92);
      const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const cx = w / 2 - scale * d3(centre, B.right);
      const cy = h / 2 + scale * d3(centre, B.up);
      cache = { scale, cx, cy, B };
      const P = (p) => [cx + scale * d3(p, B.right), cy - scale * d3(p, B.up)];
      const depth = (p) => d3(p, B.depth);
      const S = makePainter(ui, g, P, depth, scale, B);
      draw(S, w, h);
      // hint for orbiting
      const T = ui.themeColors();
      g.font = "11px sans-serif";
      g.textBaseline = "bottom";
      g.textAlign = "right";
      g.fillStyle = T.muted;
      g.fillText(handles ? "Ziehen: Ansicht drehen · Punkt ziehen: verschieben" : "Ziehen: Ansicht drehen", w - 6, h - 4);
      g.textAlign = "left";
    },
  });

  // pointer: drag a handle or orbit the view
  let drag = null;
  const cv = el.canvas;
  const pick = (pt) => {
    if (!handles || !cache) return null;
    const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let best = null, bestD = 14;
    for (const hd of handles()) {
      const sx = cache.cx + cache.scale * d3(hd.p, cache.B.right);
      const sy = cache.cy - cache.scale * d3(hd.p, cache.B.up);
      const dd = Math.hypot(sx - pt[0], sy - pt[1]);
      if (dd < bestD) { best = hd; bestD = dd; }
    }
    return best;
  };
  const onDown = (ev) => {
    const pt = el.toLocal(ev);
    const hd = pick(pt);
    drag = { pt, handle: hd ? hd.id : null, p0: hd ? hd.p.slice() : null };
    cv.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  };
  const onMove = (ev) => {
    const pt = el.toLocal(ev);
    if (!drag) {
      cv.style.cursor = pick(pt) ? "grab" : "move";
      return;
    }
    const dx = pt[0] - drag.pt[0], dy = pt[1] - drag.pt[1];
    if (drag.handle !== null && cache && onDrag) {
      const s = 1 / cache.scale;
      const { right, up } = cache.B;
      const p = drag.p0.map((v, i) => v + s * (dx * right[i] - dy * up[i]));
      onDrag(drag.handle, p);
    } else {
      st.az -= dx * 0.01;
      st.el = Math.max(-1.3, Math.min(1.5, st.el + dy * 0.01));
      drag.pt = pt;
    }
    el.redraw();
  };
  const onUp = () => (drag = null);
  cv.addEventListener("pointerdown", onDown);
  cv.addEventListener("pointermove", onMove);
  cv.addEventListener("pointerup", onUp);
  cv.addEventListener("pointercancel", onUp);
  el.setView = (az, e) => {
    st.az = az;
    st.el = e;
    el.redraw();
  };
  return el;
}

// Drawing helper handed to draw(S). Colours: light values, mapped to the theme here.
function makePainter(ui, g, P, depth, scale, B) {
  const T = ui.themeColors();
  const col = (c) => ui.themed(c);
  const S = { g, P, depth, scale, T, B, ui };

  S.line = (a, b, color, { width = 1.5, dash = null, alpha = 1 } = {}) => {
    const p = P(a), q = P(b);
    g.save();
    g.globalAlpha = alpha;
    g.strokeStyle = col(color);
    g.lineWidth = width;
    if (dash) g.setLineDash(dash);
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.lineTo(q[0], q[1]);
    g.stroke();
    g.restore();
  };

  S.label = (p, text, color, { dx = 4, dy = -4, size = 12, align = "left" } = {}) => {
    const s = P(p);
    subText(g, text, s[0] + dx, s[1] + dy, { color: col(color), halo: T.halo, size, align });
  };

  // arrow from a 3D point along a 3D vector (already in metres)
  S.arrow = (from, vec, color, label = "", { width = 2.2, head = 9 } = {}) => {
    const to = [from[0] + vec[0], from[1] + vec[1], from[2] + vec[2]];
    const p = P(from), q = P(to);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    g.save();
    g.strokeStyle = g.fillStyle = col(color);
    g.lineWidth = width;
    if (len > 1) {
      const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
      const hl = Math.min(head, len * 0.6);
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0] - ux * hl * 0.6, q[1] - uy * hl * 0.6);
      g.stroke();
      g.beginPath();
      g.moveTo(q[0], q[1]);
      g.lineTo(q[0] - ux * hl - uy * hl * 0.45, q[1] - uy * hl + ux * hl * 0.45);
      g.lineTo(q[0] - ux * hl + uy * hl * 0.45, q[1] - uy * hl - ux * hl * 0.45);
      g.closePath();
      g.fill();
    } else {
      g.beginPath();
      g.arc(q[0], q[1], 2.5, 0, 2 * Math.PI);
      g.fill();
    }
    g.restore();
    if (label) S.label(to, label, color, { dx: 5, dy: -6 });
  };

  // frame: origin and rotation matrix (columns = axes), names e.g. AXIS_NAMES.cam
  S.frame = (origin, R, length, names, { alpha = 1, width = 2 } = {}) => {
    const cols = [ui.COLORS.axisX, ui.COLORS.axisY, ui.COLORS.axisZ];
    const order = [0, 1, 2].sort((a, b) => depth([R[0][b], R[1][b], R[2][b]]) - depth([R[0][a], R[1][a], R[2][a]]));
    g.save();
    g.globalAlpha = alpha;
    for (const j of order) {
      const v = [R[0][j] * length, R[1][j] * length, R[2][j] * length];
      S.arrow(origin, v, cols[j], names ? names[j] : "", { width, head: 8 });
    }
    g.restore();
  };

  S.point = (p, color, label = "", r = 4) => {
    const s = P(p);
    g.save();
    g.fillStyle = col(color);
    g.strokeStyle = T.halo;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(s[0], s[1], r, 0, 2 * Math.PI);
    g.fill();
    g.stroke();
    g.restore();
    if (label) S.label(p, label, color, { dx: 7, dy: 0 });
  };

  S.poly = (pts, fill, stroke = null, { alpha = 1, width = 1 } = {}) => {
    const q = pts.map(P);
    g.save();
    g.globalAlpha = alpha;
    g.beginPath();
    q.forEach((s, i) => (i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1])));
    g.closePath();
    if (fill) {
      g.fillStyle = ui.themed(fill, "bg");
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = col(stroke);
      g.lineWidth = width;
      g.stroke();
    }
    g.restore();
  };

  return S;
}

// ---------------------------------------------------------------------------
// parts of the scene (S from scene3d, V = ctx.vision)
// ---------------------------------------------------------------------------

const ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// base frame at the origin
export function drawBase(S, length = 0.22) {
  S.point([0, 0, 0], "#1f2933", "", 3.5);
  S.frame([0, 0, 0], ID, length, AXIS_NAMES.base);
  S.label([0, 0, 0], "Basis", "#6b7785", { dx: 0, dy: 16, align: "center" });
}

// sphere of the workspace limit: outline (an orthographic sphere is a circle) and the equator
export function drawSphere(S, R, color = "#c0392b") {
  const g = S.g;
  const c = S.P([0, 0, 0]);
  g.save();
  g.fillStyle = S.g.strokeStyle = colorOf(S, color);
  g.globalAlpha = 0.05;
  g.beginPath();
  g.arc(c[0], c[1], R * S.scale, 0, 2 * Math.PI);
  g.fill();
  g.globalAlpha = 0.8;
  g.lineWidth = 1.4;
  g.stroke();
  g.restore();
  const eq = [];
  for (let k = 0; k <= 64; k++) eq.push([R * Math.cos((k / 64) * 2 * Math.PI), R * Math.sin((k / 64) * 2 * Math.PI), 0]);
  for (let k = 0; k < 64; k++) S.line(eq[k], eq[k + 1], color, { width: 1, dash: [4, 4], alpha: 0.6 });
}
function colorOf(S, c) {
  return S.ui.themed(c);
}

// textured plane (paper, triangle, bar, circle) with its centre `plane`
export function drawPlane(S, V, plane) {
  const tw = (tx, ty) => V.textureToWorld(plane, tx, ty);
  const N = V.TEXTURE.size;
  S.poly([tw(0, 0), tw(N, 0), tw(N, N), tw(0, N)], "#efebf0", "#8c96a1", { width: 1 });
  const blue = "#1414f0";
  S.poly(V.TEXTURE.triangle.map(([x, y]) => tw(x, y)), blue);
  const b = V.TEXTURE.bar;
  S.poly([tw(b.x0, b.y0), tw(b.x1, b.y0), tw(b.x1, b.y1), tw(b.x0, b.y1)], blue);
  const c = V.TEXTURE.circle;
  const pts = [];
  for (let k = 0; k < 40; k++) pts.push(tw(c.cx + c.r * Math.cos((k / 40) * 2 * Math.PI), c.cy + c.r * Math.sin((k / 40) * 2 * Math.PI)));
  S.poly(pts, blue);
}

// camera at the end effector: small box, view cone (f = 320 px, 320 x 240), optional frames
// opts: { cone = 0.2 (length in m, 0 = none), camFrame, eeFrame, axisLength }
export function drawCamera(S, V, eePos, quat, opts = {}) {
  const pose = V.cameraPose(eePos, quat);
  const R = pose.R;
  const at = (lx, ly, lz) => [0, 1, 2].map((i) => pose.pos[i] + R[i][0] * lx + R[i][1] * ly + R[i][2] * lz);
  const L = opts.cone === undefined ? 0.2 : opts.cone;
  if (L > 0) {
    const hx = (0.5 * V.CAM.width * L) / V.CAM.f, hy = (0.5 * V.CAM.height * L) / V.CAM.f;
    const corners = [at(-hx, -hy, L), at(hx, -hy, L), at(hx, hy, L), at(-hx, hy, L)];
    const cc = "#7a7a7a";
    S.poly(corners, "#d8dde3", cc, { alpha: 0.35, width: 1 });
    for (const c of corners) S.line(pose.pos, c, cc, { width: 1, alpha: 0.7 });
  }
  // box behind the pinhole, faces sorted far to near
  const bx = 0.03, by = 0.025, bz = 0.07;
  const v = [];
  for (const z of [-bz, 0]) for (const y of [-by, by]) for (const x of [-bx, bx]) v.push(at(x, y, z));
  const faces = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
  const avg = (f) => f.reduce((s, i) => s + S.depth(v[i]), 0) / 4;
  faces.sort((a, b) => avg(b) - avg(a)).forEach((f) => S.poly(f.map((i) => v[i]), "#aab3bd", "#55606b", { width: 1 }));
  // hand: line from the camera to the point gv.x
  S.line(pose.pos, eePos, "#34495e", { width: 3 });
  S.point(eePos, "#34495e", "", 3.5);
  const len = opts.axisLength || 0.12;
  if (opts.eeFrame) S.frame(eePos, V.quatToR(quat), len, AXIS_NAMES.ee);
  if (opts.camFrame) S.frame(pose.pos, R, len, AXIS_NAMES.cam);
  return pose;
}
