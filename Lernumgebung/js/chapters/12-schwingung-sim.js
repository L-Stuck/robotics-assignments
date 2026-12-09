// Shared parts of chapters 12 and 13: spring-mass-damper simulation, the drawing of Fig. 1 and a
// small "lab" (stage canvas with draggable mass, animation loop, x(t) plot).

// numbers of the sheet (Part A): 16 x'' + 16 x' + 4 x = f, Coulomb friction 30 sign(x'), f_dist = 8
export const SHEET = { m: 16, b: 16, k: 4, fc: 30, fdist: 8 };

// colours of the drawing (light values, adapted with ui.themed)
export const COL = {
  spring: "#eb6834",
  damper: "#1f9d55",
  force: "#8e44ad",
  dist: "#7a7a7a",
  desired: "#7a7a7a",
  actual: "#2a78d6",
  warn: "#c0392b",
};

const H = 0.002; // integration step [s]

export const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

// sign with a small dead band, used when the controller cancels the friction exactly (fcCancel):
// both the friction and its compensation in beta use it, so they still cancel, and a mass at rest
// shows 0 instead of +-30
export const sgnCancel = (v) => (Math.abs(v) < 5e-3 ? 0 : sgn(v));

// model: { m, k, b, fc, fcCancel, control(t, x, v) -> f, fdist: number | (t) -> number }
// b is linear friction (b x'), fc the size of the Coulomb friction (fc sign(x')).
// fcCancel = true: the controller cancels the friction exactly at every moment (assumption of the
// report for beta); then the friction is fc sign(x') without static friction (0 at x' = 0).
export function makeModel(patch = {}) {
  return Object.assign({ m: SHEET.m, k: SHEET.k, b: SHEET.b, fc: 0, fcCancel: false, control: null, fdist: 0 }, patch);
}

// all forces on the mass at (t, x, v); friction is the Coulomb force that acts right now
export function forcesAt(model, t, x, v, stuck = false) {
  const f = model.control ? model.control(t, x, v) : 0;
  const fd = typeof model.fdist === "function" ? model.fdist(t) : model.fdist || 0;
  const spring = -model.k * x;
  const damper = -model.b * v;
  const other = spring + damper + f + fd;
  let coulomb = 0;
  if (model.fc > 0) {
    if (model.fcCancel) coulomb = -model.fc * sgnCancel(v);
    else if (v !== 0) coulomb = -model.fc * sgn(v);
    else if (stuck || Math.abs(other) <= model.fc) coulomb = -other; // static friction holds the mass
    else coulomb = -model.fc * sgn(other);
  }
  return { f, fd, spring, damper, coulomb, other, total: other + coulomb };
}

// State of one run. Semi-implicit Euler with step H.
// Coulomb friction: when x' changes its sign inside a step, x' is set to 0 and the next step decides
// whether the static friction holds (|other forces| <= fc) or the mass slides on. No chattering.
export class Sim {
  constructor(model) {
    this.model = model;
    this.reset(0, 0);
  }
  reset(x0 = 0, v0 = 0) {
    this.t = 0;
    this.x = x0;
    this.v = v0;
    this.a = 0;
    this.stuck = false;
  }
  substep(h) {
    const m = this.model;
    const F = forcesAt(m, this.t, this.x, this.v);
    let a;
    const sticky = m.fc > 0 && !m.fcCancel;
    if (sticky && this.v === 0) {
      if (Math.abs(F.other) <= m.fc) {
        a = 0;
        this.stuck = true;
      } else {
        a = (F.other - m.fc * sgn(F.other)) / m.m;
        this.stuck = false;
      }
    } else {
      a = F.total / m.m;
      this.stuck = false;
    }
    let vNew = this.v + a * h;
    if (sticky && this.v !== 0 && sgn(vNew) !== sgn(this.v)) vNew = 0;
    this.v = vNew;
    this.x += vNew * h;
    this.a = a;
    this.t += h;
  }
  advance(duration) {
    const n = Math.max(1, Math.round(duration / H));
    for (let i = 0; i < n; i++) this.substep(duration / n);
  }
  forces() {
    return forcesAt(this.model, this.t, this.x, this.v, this.stuck);
  }
}

// Whole run without drawing: { t: [], x: [], v: [] }, one sample every `every` seconds.
export function simulate(model, { x0 = 1, v0 = 0, T = 30, every = 0.05 } = {}) {
  const sim = new Sim(model);
  sim.reset(x0, v0);
  const out = { t: [0], x: [x0], v: [v0] };
  const n = Math.round(T / every);
  for (let i = 1; i <= n; i++) {
    sim.advance(every);
    out.t.push(i * every);
    out.x.push(sim.x);
    out.v.push(sim.v);
  }
  return out;
}

// First time after which |x - target| stays below band (NaN if never)
export function settleTime(t, x, band, target = 0) {
  for (let i = x.length - 1; i >= 0; i--) {
    if (Math.abs(x[i] - target) > band) return i + 1 < t.length ? t[i + 1] : NaN;
  }
  return 0;
}

// Overshoot of a run from x0 towards 0: largest swing past 0, relative to |x0|
export function overshoot(x) {
  const s = sgn(x[0]);
  let worst = 0;
  for (const v of x) worst = Math.max(worst, -s * v);
  return Math.abs(x[0]) > 0 ? worst / Math.abs(x[0]) : 0;
}

// Times where x crosses 0 from above (for the period of an undamped run)
export function downCrossings(t, x) {
  const out = [];
  for (let i = 1; i < x.length; i++) {
    if (x[i - 1] > 0 && x[i] <= 0) out.push(t[i - 1] + ((t[i] - t[i - 1]) * x[i - 1]) / (x[i - 1] - x[i]));
  }
  return out;
}

// x(t) of the critically damped unit system (zeta = 1, omega_n = w) from rest at x0
export function criticalCurve(w, x0, T = 30, every = 0.05) {
  const t = [], x = [];
  for (let i = 0; i <= Math.round(T / every); i++) {
    const s = i * every;
    t.push(s);
    x.push(x0 * (1 + w * s) * Math.exp(-w * s));
  }
  return { t, x };
}

// ---------------------------------------------------------------------------
// drawing of Fig. 1: wall on the right, spring, mass on a friction pad, forces from the left
// ---------------------------------------------------------------------------

// geometry in CSS pixels for a canvas of w x h showing x in [-range, range]
export function layout(w, h, range) {
  const pad = 14;
  const wallX = w - 26;
  const massW = Math.max(46, Math.min(88, w * 0.13));
  const arrowRoom = Math.max(56, Math.min(120, w * 0.18));
  const span = wallX - 34 - massW / 2 - (pad + arrowRoom + massW / 2);
  const scale = span / (2 * range);
  const X0 = pad + arrowRoom + massW / 2 + range * scale;
  const floorY = Math.round(Math.min(h - 54, h * 0.55 + 46));
  const padH = 10;
  const massH = Math.max(28, Math.min(massW * 0.7, floorY - padH - 96));
  return { pad, wallX, massW, massH, padH, arrowRoom, scale, X0, floorY, range };
}

// pixel x of the mass centre
export const massCenterX = (L, x) => L.X0 + x * L.scale;

function arrow(g, x0, y, x1, color, width = 2.5) {
  const dir = Math.sign(x1 - x0) || 1;
  const head = Math.min(9, Math.abs(x1 - x0));
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x0, y);
  g.lineTo(x1 - dir * head * 0.8, y);
  g.stroke();
  g.beginPath();
  g.moveTo(x1, y);
  g.lineTo(x1 - dir * head, y - head * 0.55);
  g.lineTo(x1 - dir * head, y + head * 0.55);
  g.closePath();
  g.fill();
}

function hatch(g, x0, y0, x1, y1, step, color) {
  g.save();
  g.beginPath();
  g.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  g.clip();
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.beginPath();
  const hgt = Math.abs(y1 - y0);
  for (let x = Math.min(x0, x1) - hgt; x < Math.max(x0, x1) + hgt; x += step) {
    g.moveTo(x, Math.max(y0, y1));
    g.lineTo(x + hgt, Math.min(y0, y1));
  }
  g.stroke();
  g.restore();
}

// view: { x, range, forcesLeft: [{ value, color, label }], forcesOn: [{ value, color, label }],
//         xd (number | null), frictionLabel, massLabel, readout: [text], hint, warnText, forceScale }
export function drawScene(g, w, h, view, ui) {
  const T = ui.themeColors();
  const L = layout(w, h, view.range);
  const cx = massCenterX(L, view.x);
  const top = L.floorY - L.padH - L.massH;
  const left = cx - L.massW / 2;
  const right = cx + L.massW / 2;
  const fs = view.forceScale || 3;
  g.font = "13px system-ui, sans-serif";
  g.textBaseline = "middle";

  // floor and wall
  g.strokeStyle = T.text;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(L.pad, L.floorY);
  g.lineTo(L.wallX, L.floorY);
  g.lineTo(L.wallX, L.floorY - L.massH * 1.9 - L.padH);
  g.stroke();
  hatch(g, L.pad, L.floorY, L.wallX + 14, L.floorY + 9, 9, T.muted);
  hatch(g, L.wallX, L.floorY - L.massH * 1.9 - L.padH, L.wallX + 14, L.floorY + 9, 9, T.muted);

  // ruler with x = 0 at the rest position of the mass
  const ry = L.floorY + 26;
  g.strokeStyle = T.muted;
  g.fillStyle = T.muted;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(massCenterX(L, -view.range), ry);
  g.lineTo(massCenterX(L, view.range) + 10, ry);
  g.stroke();
  g.textAlign = "center";
  const stepTick = view.range > 2 ? 1 : 0.5;
  for (let v = -Math.floor(view.range / stepTick) * stepTick; v <= view.range + 1e-9; v += stepTick) {
    const px = massCenterX(L, v);
    const major = Math.abs(v - Math.round(v)) < 1e-9;
    g.beginPath();
    g.moveTo(px, ry - (major ? 5 : 3));
    g.lineTo(px, ry + (major ? 5 : 3));
    g.stroke();
    if (major) g.fillText(ui.fmt(v, 0), px, ry + 14);
  }
  g.textAlign = "left";
  g.fillText("x", massCenterX(L, view.range) + 14, ry);

  // desired position: grey dashed line
  if (view.xd !== null && view.xd !== undefined && Number.isFinite(view.xd)) {
    const px = massCenterX(L, Math.max(-view.range, Math.min(view.range, view.xd)));
    g.strokeStyle = ui.themed(COL.desired);
    g.setLineDash([5, 4]);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px, ry + 4);
    const yTop = top - 6 - (view.forcesOn || []).length * 18;
    g.lineTo(px, yTop);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = ui.themed(COL.desired);
    g.textAlign = "center";
    g.fillText("x_d", px, yTop - 9);
  }

  // spring from the mass to the wall (zigzag)
  const sy = top + L.massH / 2;
  const lead = 10;
  const n = 12;
  const amp = Math.max(5, L.massH * 0.22);
  const s0 = right + lead, s1 = L.wallX - lead;
  g.strokeStyle = view.springColor ? ui.themed(view.springColor) : T.text;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(right, sy);
  g.lineTo(s0, sy);
  for (let i = 1; i < n; i++) g.lineTo(s0 + ((s1 - s0) * i) / n, sy + (i % 2 ? -amp : amp));
  g.lineTo(s1, sy);
  g.lineTo(L.wallX, sy);
  g.stroke();
  g.fillStyle = T.text;
  g.textAlign = "center";
  g.fillText(view.springLabel || "k", (s0 + s1) / 2, sy - amp - 10);

  // friction pad under the mass (crosses as in Fig. 1)
  g.strokeStyle = T.muted;
  g.lineWidth = 1;
  g.beginPath();
  const cells = 4;
  for (let i = 0; i < cells; i++) {
    const a = left + 4 + ((L.massW - 8) * i) / cells, b = left + 4 + ((L.massW - 8) * (i + 1)) / cells;
    g.moveTo(a, L.floorY);
    g.lineTo(b, L.floorY - L.padH);
    g.moveTo(a, L.floorY - L.padH);
    g.lineTo(b, L.floorY);
  }
  g.stroke();
  g.fillStyle = T.text;
  g.textAlign = "left";
  g.fillText(view.frictionLabel || "b", right + 6, L.floorY - L.padH / 2 - 2);

  // mass
  g.fillStyle = view.dragging ? ui.themed("#e6f0fb", "bg") : T.panel;
  g.strokeStyle = T.text;
  g.lineWidth = view.dragging ? 2.5 : 1.8;
  g.fillRect(left, top, L.massW, L.massH);
  g.strokeRect(left, top, L.massW, L.massH);
  g.fillStyle = T.text;
  g.textAlign = "center";
  g.font = "italic 15px Georgia, serif";
  g.fillText(view.massLabel || "m", cx, sy);
  g.font = "13px system-ui, sans-serif";

  // forces from the left (f, f_dist), anchored at the left face; positive = to the right
  const maxLeft = Math.max(20, left - L.pad - 4);
  (view.forcesLeft || []).forEach((F, i) => {
    if (!F || !Number.isFinite(F.value) || Math.abs(F.value) < 1e-6) return;
    const len = Math.min(maxLeft, Math.abs(F.value) * fs);
    const y = top + L.massH * (i === 0 ? 0.32 : 0.78);
    const c = ui.themed(F.color);
    if (F.value > 0) arrow(g, left - len, y, left, c);
    else arrow(g, left, y, left - len, c);
    g.fillStyle = c;
    g.textAlign = "right";
    g.fillText(F.label, left - Math.min(len, 18) - 4, y - 10);
  });

  // forces acting on the mass, drawn in lanes above it, starting at the centre
  // the label goes to the free side of the start point if it fits there, else behind the tip
  (view.forcesOn || []).forEach((F, i) => {
    if (!F || !Number.isFinite(F.value)) return;
    const y = top - 14 - i * 18;
    const c = ui.themed(F.color);
    const dir = F.value >= 0 ? 1 : -1;
    const tw = g.measureText(F.label).width + 8;
    const roomTip = dir > 0 ? L.wallX - 6 - cx : cx - L.pad;
    const roomBack = dir > 0 ? cx - L.pad : L.wallX - 6 - cx;
    const behind = roomBack >= tw;
    const len = Math.max(0, Math.min(w * 0.3, Math.abs(F.value) * fs, roomTip - (behind ? 0 : tw)));
    g.fillStyle = c;
    g.beginPath();
    g.arc(cx, y, 2.5, 0, 2 * Math.PI);
    g.fill();
    if (len > 1) arrow(g, cx, y, cx + dir * len, c, 2);
    g.fillStyle = c;
    if (behind) {
      g.textAlign = dir > 0 ? "right" : "left";
      g.fillText(F.label, cx - dir * 6, y);
    } else {
      g.textAlign = dir > 0 ? "left" : "right";
      g.fillText(F.label, cx + dir * (len + 6), y);
    }
  });

  // texts
  g.textAlign = "left";
  g.fillStyle = T.text;
  (view.readout || []).forEach((line, i) => g.fillText(line, L.pad, 14 + i * 17));
  if (view.warnText) {
    g.fillStyle = ui.themed(COL.warn);
    g.textAlign = "right";
    g.fillText(view.warnText, w - 8, 32);
  }
  if (view.hint) {
    g.fillStyle = T.muted;
    g.textAlign = "right";
    g.fillText(view.hint, w - 8, 14);
  }
  return L;
}

// true if the canvas point (px, py) is on the mass (with a little margin)
export function hitMass(L, x, px, py) {
  const cx = massCenterX(L, x);
  const top = L.floorY - L.padH - L.massH;
  return Math.abs(px - cx) <= L.massW / 2 + 10 && py >= top - 10 && py <= L.floorY + 4;
}
