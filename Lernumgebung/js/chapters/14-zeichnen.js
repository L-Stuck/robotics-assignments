// Drawing helpers for chapter 14: a 320 x 240 camera image with point features and arrows.
import * as S from "./14-szene.js";

const { CAM, project } = S;

export const POINT_COLORS = ["#2a78d6", "#eb6834", "#1f9d55", "#8e44ad"];

// fit the image into a box of w x h; px(u, v) maps feature-frame pixels to canvas units
export function imageFrame(w, h, pad = 8) {
  const s = Math.max(0.1, Math.min((w - 2 * pad) / CAM.width, (h - 2 * pad) / CAM.height));
  const ox = (w - CAM.width * s) / 2;
  const oy = (h - CAM.height * s) / 2;
  return { s, ox, oy, px: (u, v) => [ox + (u + CAM.width / 2) * s, oy + (v + CAM.height / 2) * s] };
}

export function drawArrow(g, x0, y0, x1, y1, color, { width = 2, dash = null, head = 8 } = {}) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 0.5) return;
  g.save();
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = width;
  if (dash) g.setLineDash(dash);
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.setLineDash([]);
  const a = Math.atan2(y1 - y0, x1 - x0);
  const hl = Math.min(head, len * 0.6);
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x1 - hl * Math.cos(a - 0.4), y1 - hl * Math.sin(a - 0.4));
  g.lineTo(x1 - hl * Math.cos(a + 0.4), y1 - hl * Math.sin(a + 0.4));
  g.closePath();
  g.fill();
  g.restore();
}

// Draws the image frame with the feature-frame axes and the given features.
// opts: { points: [[x, y, z]] in the camera frame, arrows: [[du, dv]] in image px (per point),
//         ghostArrows: same, drawn dashed, trails: [[[u, v], ..]] per point, polygon: true,
//         line: [i, j] (dashed line through two points), circle: { u, v, d }, note: "text" }
export function drawImage(g, w, h, ui, opts = {}) {
  const T = ui.themeColors();
  const fr = imageFrame(w, h);
  const { s, ox, oy, px } = fr;
  g.fillStyle = T.bg;
  g.fillRect(ox, oy, CAM.width * s, CAM.height * s);
  g.strokeStyle = T.frame;
  g.lineWidth = 1;
  g.strokeRect(ox + 0.5, oy + 0.5, CAM.width * s - 1, CAM.height * s - 1);
  g.save();
  g.beginPath();
  g.rect(ox, oy, CAM.width * s, CAM.height * s);
  g.clip();

  // feature frame: origin in the image centre, u to the right, v down
  const [cx, cy] = px(0, 0);
  g.strokeStyle = T.zero;
  g.setLineDash([4, 4]);
  g.beginPath();
  g.moveTo(ox, cy); g.lineTo(ox + CAM.width * s, cy);
  g.moveTo(cx, oy); g.lineTo(cx, oy + CAM.height * s);
  g.stroke();
  g.setLineDash([]);
  const axisLen = 26;
  drawArrow(g, cx, cy, cx + axisLen, cy, T.axisX, { width: 1.5, head: 6 });
  drawArrow(g, cx, cy, cx, cy + axisLen, T.axisY, { width: 1.5, head: 6 });
  g.font = "12px sans-serif";
  g.fillStyle = T.axisX;
  g.fillText("u", cx + axisLen + 3, cy + 4);
  g.fillStyle = T.axisY;
  g.fillText("v", cx + 4, cy + axisLen + 10);

  if (opts.circle) {
    const [u0, v0] = px(opts.circle.u, opts.circle.v);
    g.beginPath();
    g.arc(u0, v0, Math.max(1, (opts.circle.d / 2) * s), 0, 2 * Math.PI);
    g.fillStyle = ui.themed("#1414f0");
    g.globalAlpha = 0.75;
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = ui.themed("#ff0000");
    g.beginPath();
    g.arc(u0, v0, 3, 0, 2 * Math.PI);
    g.fill();
  }

  const pts = (opts.points || []).map((q) => project(q));
  const colors = (opts.colors || POINT_COLORS).map((c) => ui.themed(c));
  if (opts.line) {
    const [a, b] = opts.line.map((i) => px(...pts[i]));
    const dx = b[0] - a[0], dy = b[1] - a[1];
    g.strokeStyle = T.muted;
    g.setLineDash([6, 5]);
    g.beginPath();
    g.moveTo(a[0] - dx * 3, a[1] - dy * 3);
    g.lineTo(b[0] + dx * 3, b[1] + dy * 3);
    g.stroke();
    g.setLineDash([]);
  }
  if (opts.polygon && pts.length > 2) {
    g.strokeStyle = T.muted;
    g.lineWidth = 1.2;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...px(...p)) : g.moveTo(...px(...p))));
    g.closePath();
    g.stroke();
  }
  (opts.trails || []).forEach((trail, i) => {
    if (!trail || trail.length < 2) return;
    g.strokeStyle = colors[i % colors.length];
    g.globalAlpha = 0.55;
    g.lineWidth = 2;
    g.beginPath();
    trail.forEach((p, k) => (k ? g.lineTo(...px(...p)) : g.moveTo(...px(...p))));
    g.stroke();
    g.globalAlpha = 1;
  });
  pts.forEach((p, i) => {
    const [x, y] = px(...p);
    const col = colors[i % colors.length];
    const ghost = opts.ghostArrows && opts.ghostArrows[i];
    if (ghost) drawArrow(g, x, y, x + ghost[0] * s, y + ghost[1] * s, T.desired, { width: 2, dash: [5, 4] });
    const a = opts.arrows && opts.arrows[i];
    if (a) drawArrow(g, x, y, x + a[0] * s, y + a[1] * s, col, { width: 2.5 });
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, 5, 0, 2 * Math.PI);
    g.fill();
    if (pts.length > 1 || opts.labelSingle) {
      g.font = "bold 12px sans-serif";
      g.fillText("P" + (i + 1), x + 7, y - 7);
    }
  });
  g.restore();
  if (opts.note) {
    g.font = "12px sans-serif";
    g.fillStyle = T.muted;
    g.fillText(opts.note, ox + 6, oy + 16);
  }
  return fr;
}

// ---------------------------------------------------------------------------
// shared parts of the steps
// ---------------------------------------------------------------------------
export const SCENE_OPTIONS = [
  { value: "one", label: "Ein Punkt" },
  { value: "three", label: "Drei Punkte" },
  { value: "four", label: "Vier Punkte" },
];
export const DOF_COLORS = ["#d9363e", "#2e9e4f", "#2f6fd0", "#d9363e", "#2e9e4f", "#2f6fd0"];
export const ARROW_TIME = 1.0; // arrows show the image motion of the next second

// own stage with one canvas; destroyed when the step is left
export function imageStage(ctx, draw) {
  const stage = ctx.stage.custom();
  const view = ctx.ui.canvas({ fill: true, draw });
  stage.append(view);
  ctx.onLeave(() => view.destroy());
  return view;
}

// requestAnimationFrame loop; tick(dt) returns false to stop. Stopped when the step is left.
export function animator(ctx, tick) {
  let id = 0;
  let last = 0;
  const loop = (t) => {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    if (tick(dt) === false) {
      id = 0;
      return;
    }
    id = requestAnimationFrame(loop);
  };
  const api = {
    start() {
      if (!id) {
        last = 0;
        id = requestAnimationFrame(loop);
      }
    },
    stop() {
      if (id) cancelAnimationFrame(id);
      id = 0;
    },
    get running() {
      return id !== 0;
    },
  };
  ctx.onLeave(api.stop);
  return api;
}

// six velocity sliders (v in m/s, w in rad/s)
export function velocitySliders(ui, values, onInput) {
  return S.DOF_NAMES.map((name, k) =>
    ui.slider({
      label: name,
      min: k < 3 ? -0.2 : -0.5,
      max: k < 3 ? 0.2 : 0.5,
      step: 0.01,
      value: values[k],
      unit: k < 3 ? "m/s" : "rad/s",
      color: DOF_COLORS[k],
      onInput: (v) => {
        values[k] = v;
        onInput();
      },
    })
  );
}

export const featureTex = (pts, ui) =>
  "s = (" + pts.map((q, i) => S.project(q).map((x) => ui.num(x, 0)).join(",\\ ")).join(",\\ ") + ")^T";
