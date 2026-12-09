// Small canvas line plot (HiDPI) with legend, limit lines, markers and a movable time cursor.
// See API.md "plot". Usage: const p = plot.create({...}); board.appendChild(p.el);
// Colours follow the theme: series colours are passed through themed() at draw time, so the light
// values of COLORS (or any chapter colour) work in both themes; every plot redraws on "themechange".
import { COLORS, themed, themeColors, onThemeChange, canvasFont } from "./colors.js";

const FONT_PX = 12;
const PAD = { left: 54, right: 14, top: 10, bottom: 36 };

// redraw functions of all plots that may still be on the page (weak, so removed plots can be collected)
const livePlots = new Set();
let themeHooked = false;
function registerForTheme(redraw) {
  if (typeof WeakRef === "undefined") return;
  livePlots.add(new WeakRef(redraw));
  if (themeHooked) return;
  themeHooked = true;
  onThemeChange(() => {
    for (const ref of Array.from(livePlots)) {
      const fn = ref.deref();
      if (!fn) livePlots.delete(ref);
      else fn();
    }
  });
}

function niceStep(range, target) {
  const raw = range / Math.max(1, target);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  const f = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
  return f * mag;
}

function fmtTick(v, step) {
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  let s = v.toFixed(Math.min(6, digits));
  if (/^-0\.?0*$/.test(s)) s = s.slice(1);
  return s.replace("-", "−");
}

function fmtVal(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return "–";
  const a = Math.abs(v);
  const d = a >= 100 ? 1 : a >= 1 ? 2 : 3;
  return v.toFixed(d).replace("-", "−");
}

// value of a series at x (linear interpolation, x must be increasing)
function valueAt(xs, ys, x) {
  const n = xs.length;
  if (!n || x < xs[0] || x > xs[n - 1]) return null;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const x0 = xs[lo], x1 = xs[hi];
  if (x1 === x0) return ys[lo];
  return ys[lo] + ((ys[hi] - ys[lo]) * (x - x0)) / (x1 - x0);
}

// create({
//   height = 220, xLabel, yLabel, xRange: [a, b] | null, yRange: [a, b] | null, equalAspect = false,
//   series: [{ id, label, color, dash: [6, 4], width = 2, x: [...], y: [...] }],
//   hLines: [{ y, label, color, dash }], vMarkers: [{ x, label, color }],
//   points: [{ id, x, y, color, label }],
//   cursor: false | true, onCursor(x, source), onHover(x | null), legend = true, legendValues = true
// })
export function create(opts = {}) {
  const o = Object.assign(
    { height: 220, xLabel: "", yLabel: "", xRange: null, yRange: null, equalAspect: false, series: [], hLines: [], vMarkers: [], points: [], cursor: false, onCursor: null, onHover: null, legend: true, legendValues: true, title: "" },
    opts
  );
  const el = document.createElement("div");
  el.className = "plot";
  if (o.title) {
    const t = document.createElement("div");
    t.className = "plot-title";
    t.textContent = o.title;
    el.appendChild(t);
  }
  const legend = document.createElement("div");
  legend.className = "plot-legend";
  if (o.legend) el.appendChild(legend);
  const wrap = document.createElement("div");
  wrap.className = "plot-canvas-wrap";
  wrap.style.height = o.height + "px";
  const base = document.createElement("canvas");
  const over = document.createElement("canvas");
  base.className = "plot-base";
  over.className = "plot-overlay";
  wrap.append(base, over);
  el.appendChild(wrap);

  const state = {
    series: new Map(),
    hLines: o.hLines.slice(),
    vMarkers: o.vMarkers.slice(),
    points: new Map(),
    cursorX: null,
    hoverX: null,
    w: 0,
    h: 0,
    dpr: 1,
    x0: 0, x1: 1, y0: 0, y1: 1,
  };
  const legendItems = new Map();

  function addSeriesInternal(s) {
    const entry = Object.assign({ width: 2, dash: null, color: COLORS.actual, label: s.id, visible: true }, s);
    entry.x = s.x || [];
    entry.y = s.y || [];
    state.series.set(s.id, entry);
    if (o.legend && entry.label) {
      const item = document.createElement("span");
      item.className = "plot-legend-item";
      const sw = document.createElement("span");
      sw.className = "plot-swatch" + (entry.dash ? " dashed" : "");
      sw.style.setProperty("--c", entry.color);
      const lab = document.createElement("span");
      lab.textContent = entry.label;
      const val = document.createElement("span");
      val.className = "plot-legend-value";
      item.append(sw, lab, val);
      legend.appendChild(item);
      legendItems.set(s.id, { item, val, lab, sw });
    }
  }
  o.series.forEach(addSeriesInternal);
  o.points.forEach((pt) => state.points.set(pt.id, Object.assign({ color: COLORS.text }, pt)));

  // --- ranges and transforms ---
  function computeRanges() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of state.series.values()) {
      if (!s.visible) continue;
      for (let i = 0; i < s.x.length; i++) {
        const xv = s.x[i], yv = s.y[i];
        if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
        if (xv < x0) x0 = xv;
        if (xv > x1) x1 = xv;
        if (yv < y0) y0 = yv;
        if (yv > y1) y1 = yv;
      }
    }
    for (const l of state.hLines) {
      y0 = Math.min(y0, l.y);
      y1 = Math.max(y1, l.y);
    }
    if (!Number.isFinite(x0)) (x0 = 0), (x1 = 1);
    if (!Number.isFinite(y0)) (y0 = 0), (y1 = 1);
    if (o.xRange) [x0, x1] = o.xRange;
    if (o.yRange) [y0, y1] = o.yRange;
    else {
      const pad = (y1 - y0) * 0.08 || Math.abs(y0) * 0.1 || 1;
      y0 -= pad;
      y1 += pad;
    }
    if (x1 === x0) x1 = x0 + 1;
    if (o.equalAspect) {
      const pw = state.w - PAD.left - PAD.right, ph = state.h - PAD.top - PAD.bottom;
      const sx = (x1 - x0) / pw, sy = (y1 - y0) / ph;
      if (sx > sy) {
        const c = (y0 + y1) / 2, half = (sx * ph) / 2;
        y0 = c - half;
        y1 = c + half;
      } else {
        const c = (x0 + x1) / 2, half = (sy * pw) / 2;
        x0 = c - half;
        x1 = c + half;
      }
    }
    Object.assign(state, { x0, x1, y0, y1 });
  }
  const X = (x) => PAD.left + ((x - state.x0) / (state.x1 - state.x0)) * (state.w - PAD.left - PAD.right);
  const Y = (y) => PAD.top + (1 - (y - state.y0) / (state.y1 - state.y0)) * (state.h - PAD.top - PAD.bottom);
  const invX = (px) => state.x0 + ((px - PAD.left) / (state.w - PAD.left - PAD.right)) * (state.x1 - state.x0);

  // --- drawing ---
  function setupCanvas(c) {
    c.width = Math.round(state.w * state.dpr);
    c.height = Math.round(state.h * state.dpr);
    c.style.width = state.w + "px";
    c.style.height = state.h + "px";
    const ctx = c.getContext("2d");
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    return ctx;
  }

  function drawBase() {
    if (state.w < 10) return;
    computeRanges();
    const ctx = setupCanvas(base);
    ctx.clearRect(0, 0, state.w, state.h);
    const pl = PAD.left, pr = state.w - PAD.right, pt = PAD.top, pb = state.h - PAD.bottom;
    const T = themeColors();
    ctx.font = canvasFont(FONT_PX);
    // grid + ticks
    const xs = niceStep(state.x1 - state.x0, Math.max(3, Math.floor((pr - pl) / 80)));
    const ys = niceStep(state.y1 - state.y0, Math.max(3, Math.floor((pb - pt) / 45)));
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = T.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let v = Math.ceil(state.x0 / xs) * xs; v <= state.x1 + xs * 1e-6; v += xs) {
      const x = Math.round(X(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, pt);
      ctx.lineTo(x, pb);
      ctx.stroke();
      ctx.fillText(fmtTick(v, xs), x, pb + 5);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let v = Math.ceil(state.y0 / ys) * ys; v <= state.y1 + ys * 1e-6; v += ys) {
      const y = Math.round(Y(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pl, y);
      ctx.lineTo(pr, y);
      ctx.stroke();
      ctx.fillText(fmtTick(v, ys), pl - 6, y);
    }
    // zero line
    if (state.y0 < 0 && state.y1 > 0) {
      ctx.strokeStyle = T.zero;
      ctx.beginPath();
      ctx.moveTo(pl, Math.round(Y(0)) + 0.5);
      ctx.lineTo(pr, Math.round(Y(0)) + 0.5);
      ctx.stroke();
    }
    // frame
    ctx.strokeStyle = T.frame;
    ctx.strokeRect(pl + 0.5, pt + 0.5, pr - pl - 1, pb - pt - 1);
    // axis labels
    ctx.fillStyle = T.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    if (o.xLabel) ctx.fillText(o.xLabel, (pl + pr) / 2, state.h - 2);
    if (o.yLabel) {
      ctx.save();
      ctx.translate(12, (pt + pb) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = "middle";
      ctx.fillText(o.yLabel, 0, 0);
      ctx.restore();
    }
    // clip to plot area
    ctx.save();
    ctx.beginPath();
    ctx.rect(pl, pt, pr - pl, pb - pt);
    ctx.clip();
    // limit lines
    for (const l of state.hLines) {
      const lc = themed(l.color || COLORS.warn);
      ctx.strokeStyle = lc;
      ctx.lineWidth = 1.2;
      ctx.setLineDash(l.dash || [5, 4]);
      ctx.beginPath();
      ctx.moveTo(pl, Y(l.y));
      ctx.lineTo(pr, Y(l.y));
      ctx.stroke();
      ctx.setLineDash([]);
      if (l.label) {
        ctx.fillStyle = lc;
        ctx.textAlign = "right";
        ctx.textBaseline = l.y >= (state.y0 + state.y1) / 2 ? "top" : "bottom";
        ctx.fillText(l.label, pr - 4, Y(l.y) + (ctx.textBaseline === "top" ? 3 : -3));
      }
    }
    // vertical markers
    for (const m of state.vMarkers) {
      const x = X(m.x);
      const mc = themed(m.color || COLORS.muted);
      ctx.strokeStyle = mc;
      ctx.lineWidth = 1;
      ctx.setLineDash(m.dash || [3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, pt);
      ctx.lineTo(x, pb);
      ctx.stroke();
      ctx.setLineDash([]);
      if (m.label) {
        ctx.fillStyle = mc;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(m.label, x + 4, pt + 3);
      }
    }
    // series
    for (const s of state.series.values()) {
      if (!s.visible || s.x.length < 1) continue;
      ctx.strokeStyle = themed(s.color);
      ctx.lineWidth = s.width;
      ctx.lineJoin = "round";
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < s.x.length; i++) {
        const xv = s.x[i], yv = s.y[i];
        if (!Number.isFinite(xv) || !Number.isFinite(yv)) {
          pen = false;
          continue;
        }
        const px = X(xv), py = Y(yv);
        if (pen) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        pen = true;
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
    drawOverlay();
  }

  function drawOverlay() {
    if (state.w < 10) return;
    const ctx = setupCanvas(over);
    ctx.clearRect(0, 0, state.w, state.h);
    const pt = PAD.top, pb = state.h - PAD.bottom;
    const T = themeColors();
    const drawLine = (x, color, width) => {
      if (x === null || x < state.x0 || x > state.x1) return;
      const px = Math.round(X(x)) + 0.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(px, pt);
      ctx.lineTo(px, pb);
      ctx.stroke();
    };
    if (o.cursor) {
      if (state.hoverX !== null && state.hoverX !== state.cursorX) drawLine(state.hoverX, T.hover, 1);
      drawLine(state.cursorX, T.text, 1.5);
      if (state.cursorX !== null) {
        for (const s of state.series.values()) {
          if (!s.visible) continue;
          const v = valueAt(s.x, s.y, state.cursorX);
          if (v === null) continue;
          ctx.fillStyle = T.panel;
          ctx.strokeStyle = themed(s.color);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(X(state.cursorX), Y(v), 3.5, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    for (const ptn of state.points.values()) {
      if (ptn.x === null || ptn.x === undefined) continue;
      const pc = themed(ptn.color);
      ctx.fillStyle = pc;
      ctx.strokeStyle = T.panel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(X(ptn.x), Y(ptn.y), ptn.radius || 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      if (ptn.label) {
        ctx.font = canvasFont(FONT_PX);
        ctx.fillStyle = pc;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(ptn.label, X(ptn.x) + 7, Y(ptn.y) - 4);
      }
    }
    updateLegendValues();
  }

  function updateLegendValues() {
    if (!o.legend || !o.legendValues) return;
    const x = state.cursorX !== null ? state.cursorX : null;
    for (const [id, li] of legendItems) {
      const s = state.series.get(id);
      const v = x === null ? null : valueAt(s.x, s.y, x);
      li.val.textContent = v === null ? "" : fmtVal(v);
      li.item.classList.toggle("off", !s.visible);
    }
  }

  // --- size ---
  function resize() {
    const r = wrap.getBoundingClientRect();
    const w = Math.floor(r.width), hh = Math.floor(r.height);
    const dpr = window.devicePixelRatio || 1;
    if (w === state.w && hh === state.h && dpr === state.dpr) return;
    state.w = w;
    state.h = hh;
    state.dpr = dpr;
    drawBase();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);
  registerForTheme(drawBase);

  // --- pointer ---
  const xFromEvent = (e) => {
    const r = over.getBoundingClientRect();
    return Math.min(state.x1, Math.max(state.x0, invX(e.clientX - r.left)));
  };
  let dragging = false;
  over.addEventListener("pointerdown", (e) => {
    if (!o.cursor) return;
    dragging = true;
    over.setPointerCapture(e.pointerId);
    const x = xFromEvent(e);
    state.cursorX = x;
    drawOverlay();
    o.onCursor && o.onCursor(x, "drag");
  });
  over.addEventListener("pointermove", (e) => {
    if (!o.cursor) return;
    const x = xFromEvent(e);
    if (dragging) {
      state.cursorX = x;
      o.onCursor && o.onCursor(x, "drag");
    }
    state.hoverX = x;
    drawOverlay();
    o.onHover && o.onHover(x);
  });
  const stop = () => (dragging = false);
  over.addEventListener("pointerup", stop);
  over.addEventListener("pointercancel", stop);
  over.addEventListener("pointerleave", () => {
    state.hoverX = null;
    drawOverlay();
    o.onHover && o.onHover(null);
  });
  if (o.cursor) over.style.cursor = "ew-resize";

  // --- public API ---
  const api = {
    el,
    // replace the data of a series (arrays or typed arrays)
    setData(id, x, y) {
      const s = state.series.get(id);
      if (!s) throw new Error("plot.setData: unknown series " + id);
      s.x = x;
      s.y = y;
      drawBase();
      return api;
    },
    addSeries(s) {
      addSeriesInternal(s);
      drawBase();
      return api;
    },
    removeSeries(id) {
      state.series.delete(id);
      const li = legendItems.get(id);
      if (li) li.item.remove();
      legendItems.delete(id);
      drawBase();
      return api;
    },
    setVisible(id, on) {
      const s = state.series.get(id);
      if (s) s.visible = !!on;
      drawBase();
      return api;
    },
    // position of the time cursor (no callback)
    setCursor(x) {
      state.cursorX = x;
      drawOverlay();
      return api;
    },
    getCursor: () => state.cursorX,
    setPoint(id, x, y, extra = {}) {
      const p = state.points.get(id) || { id, color: COLORS.text };
      Object.assign(p, extra, { x, y });
      state.points.set(id, p);
      drawOverlay();
      return api;
    },
    setHLines(lines) {
      state.hLines = lines.slice();
      drawBase();
      return api;
    },
    setVMarkers(markers) {
      state.vMarkers = markers.slice();
      drawBase();
      return api;
    },
    setXRange(r) {
      o.xRange = r;
      drawBase();
      return api;
    },
    setYRange(r) {
      o.yRange = r;
      drawBase();
      return api;
    },
    redraw: drawBase,
    dispose() {
      ro.disconnect();
    },
  };
  return api;
}

// Helper: one row of a recording as plot data, e.g. seriesFrom(run.t, run.q[0])
export function seriesFrom(x, y, step = 1) {
  if (step === 1) return { x, y };
  const xs = [], ys = [];
  for (let i = 0; i < x.length; i += step) {
    xs.push(x[i]);
    ys.push(y[i]);
  }
  return { x: xs, y: ys };
}
