// Hough transform for circles (simplified demonstration) and the plausibility check of
// cv_control.cpp (isPlausibleCircle), both on images of 320 x 240 pixels.
import { W, H } from "./15-bild.js";

// edge pixels of an image: above the threshold, with at least one 4-neighbour below it
export function edgePoints(img, threshold = 127) {
  const pts = [];
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && img[y * W + x] > threshold;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (on(x, y) && (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1))) {
        // only edges inside the image (the image border is no edge of a shape)
        if (x > 0 && y > 0 && x < W - 1 && y < H - 1) pts.push([x, y]);
      }
  return pts;
}

// offsets of all pixels at distance r (rounded), each cell once
const ringCache = new Map();
export function ring(r) {
  const key = Math.round(r * 4) / 4;
  if (ringCache.has(key)) return ringCache.get(key);
  const seen = new Set();
  const out = [];
  const n = Math.max(16, Math.ceil(2 * Math.PI * key * 1.5));
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    const dx = Math.round(key * Math.cos(a)), dy = Math.round(key * Math.sin(a));
    const id = (dy + 512) * 1024 + dx + 512;
    if (!seen.has(id)) {
      seen.add(id);
      out.push([dx, dy]);
    }
  }
  ringCache.set(key, out);
  return out;
}

// classic Hough for one radius: every edge point votes for all centres at distance r.
// upto: only the first `upto` edge points vote (for the animation)
export function houghFixed(edges, r, upto = edges.length) {
  const acc = new Uint16Array(W * H);
  const offs = ring(r);
  for (let i = 0; i < Math.min(upto, edges.length); i++) {
    const [x, y] = edges[i];
    for (const [dx, dy] of offs) {
      const cx = x + dx, cy = y + dy;
      if (cx >= 0 && cy >= 0 && cx < W && cy < H) acc[cy * W + cx]++;
    }
  }
  return acc;
}

export function accMax(acc) {
  let best = 0, at = 0;
  for (let i = 0; i < acc.length; i++) if (acc[i] > best) { best = acc[i]; at = i; }
  return { votes: best, x: at % W, y: Math.floor(at / W) };
}

// best circle per radius (for the plot "votes over radius")
export function votesOverRadius(edges, rMin, rMax, step = 1) {
  const r = [], votes = [], at = [];
  for (let k = rMin; k <= rMax + 1e-9; k += step) {
    const m = accMax(houghFixed(edges, k));
    r.push(k); votes.push(m.votes); at.push([m.x, m.y]);
  }
  return { r, votes, at };
}

// Candidates for several radii: for every radius the local maxima above a vote threshold
// (votes relative to the circumference, so small and large circles are comparable),
// sorted by that ratio; then the minimum distance between two centres is enforced.
export function findCandidates(edges, { rMin, rMax, rStep = 1, minRatio = 0.35, minDist = 2000, max = 8 } = {}) {
  const raw = [];
  for (let r = rMin; r <= rMax; r += rStep) {
    const acc = houghFixed(edges, r);
    const need = Math.max(8, minRatio * 2 * Math.PI * r);
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const v = acc[y * W + x];
        if (v < need) continue;
        let isMax = true;
        for (let dy = -1; dy <= 1 && isMax; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && acc[(y + dy) * W + x + dx] > v) { isMax = false; break; }
        if (isMax) raw.push({ u: x, v: y, r, votes: v, ratio: v / (2 * Math.PI * r) });
      }
  }
  raw.sort((a, b) => b.ratio - a.ratio || b.votes - a.votes);
  const out = [];
  for (const c of raw) {
    if (out.every((o) => Math.hypot(o.u - c.u, o.v - c.v) >= minDist)) out.push(c);
    if (out.length >= max) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// isPlausibleCircle, same constants and the same steps as in cv_control.cpp
// ---------------------------------------------------------------------------
export const CHECK = Object.freeze({ directions: 72, inner: 0.7, outer: 1.3, colour: 127, minVisible: 0.3, minInner: 0.6, minOuter: 0.65 });

// img: blurred backprojection (0..255), crcl: { u, v, r } in the OpenCV frame
export function plausibility(img, crcl, check = CHECK) {
  const rays = [];
  let visible = 0, inner = 0, outer = 0;
  const has = (x, y) => img[y * W + x] > check.colour;
  for (let i = 0; i < check.directions; i++) {
    const a = (2 * Math.PI * i) / check.directions;
    const dx = Math.cos(a), dy = Math.sin(a);
    const ix = Math.round(crcl.u + check.inner * crcl.r * dx), iy = Math.round(crcl.v + check.inner * crcl.r * dy);
    const ox = Math.round(crcl.u + check.outer * crcl.r * dx), oy = Math.round(crcl.v + check.outer * crcl.r * dy);
    const inImg = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
    const seen = inImg(ix, iy) && inImg(ox, oy);
    const ray = { a, ix, iy, ox, oy, seen, innerOk: false, outerOk: false };
    if (seen) {
      visible++;
      ray.innerOk = has(ix, iy);
      ray.outerOk = !has(ox, oy);
      if (ray.innerOk) inner++;
      if (ray.outerOk) outer++;
    }
    rays.push(ray);
  }
  const visibleOk = visible >= check.minVisible * check.directions;
  const innerFrac = visible ? inner / visible : 0;
  const outerFrac = visible ? outer / visible : 0;
  const innerOk = inner >= check.minInner * visible;
  const outerOk = outer >= check.minOuter * visible;
  return { rays, visible, inner, outer, visibleFrac: visible / check.directions, innerFrac, outerFrac, visibleOk, innerOk, outerOk, valid: visibleOk && innerOk && outerOk };
}

// low-pass filter and restart logic of findCircleFeature (60 % new, 40 % old, restart after 5 misses)
export function makeFilter({ weight = 0.6, maxMisses = 5 } = {}) {
  let prev = null, valid = false, misses = 0;
  return {
    step(measured) {
      if (!measured) {
        misses++;
        if (misses > maxMisses) valid = false;
        return { out: null, misses, valid };
      }
      misses = 0;
      const out = valid ? measured.map((m, i) => weight * m + (1 - weight) * prev[i]) : measured.slice();
      prev = out;
      valid = true;
      return { out, misses, valid };
    },
  };
}
