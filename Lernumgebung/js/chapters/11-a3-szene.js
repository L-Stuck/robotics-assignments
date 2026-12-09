// Chapter 11: drawing helpers (camera image, top view of the scene) and the simplified closed loop.
import * as V from "../core/vision.js";
import { themeColors, themed } from "../core/colors.js";
import { chapters as META } from "./index.js";

// chapter title from js/chapters/index.js (soft hyphens removed), label and jump button
export function chTitle(id) {
  const m = META.find((c) => c.id === id);
  return m ? m.title.replace(/­/g, "") : id;
}
export const chLabel = (id) => "Kap. " + id.slice(1);
export function jumpButton(ctx, id, variant = "small") {
  return ctx.ui.button(`Kapitel ${id.slice(1)}: ${chTitle(id)}`, () => ctx.app.go(id, 0), { variant });
}

// plane sliders (x sideways, y distance, z height) bound to state.plane; .sync() after outside changes
export function planeSliders(ui, state, onChange) {
  const C = ui.COLORS;
  const mk = (i, label, min, max, color) =>
    ui.slider({ label, labelTex: false, min, max, step: 0.01, value: state.plane[i], unit: "m", color, onInput: (v) => { state.plane[i] = v; onChange(); } });
  const s = [mk(0, "x", -0.45, 0.45, C.axisX), mk(1, "y", -1.7, -0.85, C.axisY), mk(2, "z", -0.3, 0.3, C.axisZ)];
  s.sync = () => s.forEach((sl, i) => sl.set(state.plane[i]));
  return s;
}

export const TEX_BLUE = "#1414f0";      // circle of the texture
export const DETECT_GREEN = "#00c000";  // detected circle

// two boxes for camera image and top view: side by side on wide stages, stacked otherwise
export function splitBoxes(w, h, gap = 10) {
  if (w / h > 1.25) {
    const wa = Math.round((w - gap) * 0.55);
    return [{ x: 0, y: 0, w: wa, h }, { x: wa + gap, y: 0, w: w - wa - gap, h }];
  }
  const ha = Math.round((h - gap) * 0.5);
  return [{ x: 0, y: 0, w, h: ha }, { x: 0, y: ha + gap, w, h: h - ha - gap }];
}

// fit the 320 x 240 camera image into a box (leaves 18 px for a caption)
export function fitImage(box, cam = V.CAM) {
  const hh = Math.max(20, box.h - 18);
  const s = Math.min(box.w / cam.width, hh / cam.height);
  return { s, ox: box.x + (box.w - cam.width * s) / 2, oy: box.y + 18 + (hh - cam.height * s) / 2, w: cam.width * s, h: cam.height * s };
}

// caption above a box
export function caption(g, box, text) {
  const T = themeColors();
  g.save();
  g.fillStyle = T.muted;
  g.font = "600 12px system-ui, sans-serif";
  g.textBaseline = "top";
  g.fillText(text, box.x + 2, box.y + 1);
  g.restore();
}

// camera image (model of the simulator scene) in a box; opts go to vision.drawCameraView
export function drawCamera(g, box, opts, title = "Kamerabild (320 × 240 px)") {
  const f = fitImage(box);
  caption(g, box, title);
  g.save();
  g.translate(f.ox, f.oy);
  g.scale(f.s, f.s);
  V.drawCameraView(g, opts);
  g.restore();
  g.save();
  g.strokeStyle = themeColors().frame;
  g.lineWidth = 1;
  g.strokeRect(f.ox - 0.5, f.oy - 0.5, f.w + 1, f.h + 1);
  g.restore();
  return f;
}

// image pixel (OpenCV frame) -> canvas point, and back
export const imgToCanvas = (f, u, v) => [f.ox + u * f.s, f.oy + v * f.s];
export const canvasToImg = (f, x, y) => [(x - f.ox) / f.s, (y - f.oy) / f.s];

// --- top view (x to the right, y up on the screen, seen from +z) --------------------------------

// mapping for the region { x0, x1, y0, y1 } [m] into the box
export function topMap(box, region) {
  const top = box.y + 18;
  const hh = Math.max(20, box.h - 18);
  const s = Math.min(box.w / (region.x1 - region.x0), hh / (region.y1 - region.y0));
  const cx = box.x + box.w / 2, cy = top + hh / 2;
  const xm = (region.x0 + region.x1) / 2, ym = (region.y0 + region.y1) / 2;
  return {
    s,
    to: (x, y) => [cx + (x - xm) * s, cy - (y - ym) * s],
    from: (px, py) => [xm + (px - cx) / s, ym - (py - cy) / s],
  };
}

function arrow(g, a, b, color, width = 2, head = 8) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0] - Math.cos(ang) * head * 0.6, b[1] - Math.sin(ang) * head * 0.6);
  g.stroke();
  g.beginPath();
  g.moveTo(b[0], b[1]);
  g.lineTo(b[0] - head * Math.cos(ang - 0.4), b[1] - head * Math.sin(ang - 0.4));
  g.lineTo(b[0] - head * Math.cos(ang + 0.4), b[1] - head * Math.sin(ang + 0.4));
  g.closePath();
  g.fill();
}
export { arrow };

function label(g, text, p, color, align = "left", dy = 0) {
  g.fillStyle = color;
  g.font = "12px system-ui, sans-serif";
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillText(text, p[0], p[1] + dy);
  g.textAlign = "left";
}
export { label };

// Top view of the scene: base, 0.85-m sphere, plane, hand (gv.x), camera with its field of view,
// optional commanded target. opts: { region, x, plane, quat, target, limited, title, sphere, cone }
export function drawTopView(g, box, opts) {
  const T = themeColors();
  const region = opts.region || { x0: -0.95, x1: 0.95, y0: -1.75, y1: 0.15 };
  const M = topMap(box, region);
  const quat = opts.quat || V.WALL_QUAT;
  caption(g, box, opts.title || "Draufsicht (von oben, Basis oben)");
  g.save();
  g.beginPath();
  g.rect(box.x, box.y + 18, box.w, box.h - 18);
  g.clip();
  // grid every 0.25 m
  g.strokeStyle = T.grid;
  g.lineWidth = 1;
  for (let gx = Math.ceil(region.x0 / 0.25) * 0.25; gx <= region.x1; gx += 0.25) {
    const a = M.to(gx, region.y0), b = M.to(gx, region.y1);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  for (let gy = Math.ceil(region.y0 / 0.25) * 0.25; gy <= region.y1; gy += 0.25) {
    const a = M.to(region.x0, gy), b = M.to(region.x1, gy);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  const o = M.to(0, 0);
  // workspace sphere (cut at the height of the base)
  if (opts.sphere !== false) {
    g.strokeStyle = opts.limited ? T.warn : themed("#c0392b80");
    g.lineWidth = opts.limited ? 2.5 : 1.5;
    g.setLineDash([6, 5]);
    g.beginPath();
    g.arc(o[0], o[1], V.WORKSPACE_RADIUS * M.s, 0, 2 * Math.PI);
    g.stroke();
    // legend in the lower left corner
    const ly = box.y + box.h - 9;
    g.beginPath(); g.moveTo(box.x + 4, ly); g.lineTo(box.x + 26, ly); g.stroke();
    g.setLineDash([]);
    label(g, "Grenze 0.85 m", [box.x + 30, ly], T.warn, "left");
  }
  // base with x and y axes
  arrow(g, o, M.to(0.15, 0), T.axisX, 2, 7);
  arrow(g, o, M.to(0, 0.15), T.axisY, 2, 7);
  label(g, "x", M.to(0.17, 0), T.axisX, "left");
  label(g, "y", M.to(0, 0.17), T.axisY, "center", -4);
  g.fillStyle = T.ee;
  g.fillRect(o[0] - 6, o[1] - 6, 12, 12);
  label(g, "Basis", M.to(-0.05, 0), T.text, "right");
  // plane (seen from above: a line), circle centre marked
  const pl = opts.plane;
  if (pl) {
    const a = M.to(pl[0] - V.TEXTURE.planeSize / 2, pl[1]), b = M.to(pl[0] + V.TEXTURE.planeSize / 2, pl[1]);
    g.strokeStyle = themed(TEX_BLUE);
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    const c = V.circleCenterWorld(pl);
    const cp = M.to(c[0], c[1]);
    g.fillStyle = T.panel;
    g.beginPath(); g.arc(cp[0], cp[1], 2.5, 0, 2 * Math.PI); g.fill();
    label(g, "Ebene mit Kreis", [b[0] + 8, b[1]], T.text, "left");
  }
  // camera: field of view, pinhole, hand
  const x = opts.x;
  if (x) {
    const pose = V.cameraPose(x, quat);
    const Z = [pose.R[0][2], pose.R[1][2]], X = [pose.R[0][0], pose.R[1][0]];
    const half = (V.CAM.width / 2) / V.CAM.f;
    const cp = M.to(pose.pos[0], pose.pos[1]);
    if (opts.cone !== false && pl) {
      const ray = (sgn) => {
        const d = [Z[0] + sgn * half * X[0], Z[1] + sgn * half * X[1]];
        const t = Math.abs(d[1]) > 1e-6 ? (pl[1] - pose.pos[1]) / d[1] : 1;
        const tt = t > 0 ? Math.min(t, 3) : 0.3;
        return M.to(pose.pos[0] + d[0] * tt, pose.pos[1] + d[1] * tt);
      };
      const r1 = ray(1), r2 = ray(-1);
      g.fillStyle = themed("#2a78d61f", "bg");
      g.strokeStyle = themed("#2a78d680");
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(cp[0], cp[1]); g.lineTo(r1[0], r1[1]); g.lineTo(r2[0], r2[1]); g.closePath();
      g.fill(); g.stroke();
    }
    const hp = M.to(x[0], x[1]);
    g.strokeStyle = T.ee;
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(cp[0], cp[1]); g.lineTo(hp[0], hp[1]); g.stroke();
    g.fillStyle = T.actual;
    g.beginPath(); g.arc(cp[0], cp[1], 5, 0, 2 * Math.PI); g.fill();
    label(g, "Kamera", [cp[0] + 9, cp[1]], T.actual, "left");
    g.fillStyle = T.ee;
    g.beginPath(); g.arc(hp[0], hp[1], 4, 0, 2 * Math.PI); g.fill();
    label(g, "Hand (gv.x)", [hp[0] - 9, hp[1]], T.text, "right");
    if (opts.target) {
      const tp = M.to(opts.target[0], opts.target[1]);
      g.strokeStyle = T.desired;
      g.lineWidth = 1.5;
      g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(hp[0], hp[1]); g.lineTo(tp[0], tp[1]); g.stroke();
      g.setLineDash([]);
      g.beginPath(); g.arc(tp[0], tp[1], 5, 0, 2 * Math.PI); g.stroke();
    }
  }
  g.restore();
  return M;
}

// --- simplified closed loop (observation: ideal camera, ideal robot) ------------------------------

// One round of the vision loop: measure the circle with the scene model, run controlRobot
// (vision.controlStep), then the robot covers the fraction `follow` of the way to the target.
export function servoRound(state, follow = 0.85) {
  const obs = V.observeCircle(state.x, V.WALL_QUAT, state.plane);
  if (!obs.visible) {
    state.target = null;
    state.limited = false;
    return { obs, r: null };
  }
  const r = V.controlStep({ circle: obs, x: state.x });
  state.target = r.target;
  state.limited = r.limited;
  state.x = V.add(state.x, V.scale(V.sub(r.target, state.x), follow));
  return { obs, r };
}

// end-effector position (wall orientation) at which the circle appears at (u, v, d), OpenCV frame
export function poseForFeature(u, v, d, plane = V.PLANE_DEFAULT, cam = V.CAM) {
  const z = V.depthFromDiameter(d, cam);
  const pc = [((u - cam.width / 2) * z) / cam.f, ((v - cam.height / 2) * z) / cam.f, z];
  const R = V.cameraPose([0, 0, 0], V.WALL_QUAT).R;
  const camPos = V.sub(V.circleCenterWorld(plane), V.mul3(R, pc));
  const zAxis = [R[0][2], R[1][2], R[2][2]];
  return V.add(camPos, V.scale(zAxis, V.CAMERA_OFFSET));
}

// text lines for the camera image, like findCircleFeature / controlRobot print them
export function imageText(obs, limited) {
  if (!obs || !obs.visible) return [{ text: "no circle", color: "#e00000" }];
  const lines = [`u=${obs.u.toFixed(0)} v=${obs.v.toFixed(0)} d=${obs.d.toFixed(0)}`];
  if (limited) lines.push({ text: "workspace limit", color: "#e00000" });
  return lines;
}
