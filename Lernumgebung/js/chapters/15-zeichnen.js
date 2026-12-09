// Drawing helpers for chapter 15: several 320 x 240 images on one canvas (camera image, mask,
// accumulator), circles and rays in image coordinates.
import * as V from "../core/vision.js";
import { W, H } from "./15-bild.js";

export { imageStage, animator } from "./14-zeichnen.js";

// n images side by side (wide box) or below each other (tall box); room for a caption above each
export function layoutImages(w, h, n, { gap = 10, caption = 18 } = {}) {
  const fit = (cols, rows) => Math.min((w - gap * (cols + 1)) / cols / W, (h - rows * (caption + gap) - gap) / rows / H);
  let best = { cols: 1, rows: n, s: fit(1, n) };
  for (let cols = 2; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const s = fit(cols, rows);
    if (s > best.s) best = { cols, rows, s };
  }
  const s = Math.max(0.1, best.s);
  const totalW = best.cols * W * s + (best.cols - 1) * gap;
  const totalH = best.rows * (H * s + caption) + (best.rows - 1) * gap;
  const x0 = (w - totalW) / 2, y0 = Math.max(4, (h - totalH) / 2);
  return Array.from({ length: n }, (_, i) => {
    const c = i % best.cols, r = Math.floor(i / best.cols);
    return { x: x0 + c * (W * s + gap), y: y0 + r * (H * s + caption + gap) + caption, s, w: W * s, h: H * s };
  });
}

// run fn with the context transformed so that 1 unit = 1 image pixel, clipped to the image
export function inImage(g, rect, fn) {
  g.save();
  g.translate(rect.x, rect.y);
  g.scale(rect.s, rect.s);
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  fn(g);
  g.restore();
}

export function caption(g, rect, text, color) {
  g.save();
  g.font = "13px sans-serif";
  g.fillStyle = color;
  g.textBaseline = "bottom";
  g.fillText(text, rect.x, rect.y - 4);
  g.restore();
}

export function frame(g, rect, color) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.strokeRect(rect.x - 0.5, rect.y - 0.5, rect.w + 1, rect.h + 1);
  g.restore();
}

// grey image (Uint8Array W * H) or heat map ({ data, max }) through an offscreen canvas
let offscreen = null;
function toCanvas(fill) {
  if (!offscreen) {
    offscreen = document.createElement("canvas");
    offscreen.width = W;
    offscreen.height = H;
  }
  const c2 = offscreen.getContext("2d");
  const imgData = c2.createImageData(W, H);
  fill(imgData.data);
  c2.putImageData(imgData, 0, 0);
  return offscreen;
}
export function drawGray(g, rect, img) {
  const cv = toCanvas((d) => {
    for (let i = 0; i < W * H; i++) {
      d[4 * i] = d[4 * i + 1] = d[4 * i + 2] = img[i];
      d[4 * i + 3] = 255;
    }
  });
  g.save();
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, rect.x, rect.y, rect.w, rect.h);
  g.restore();
}
// accumulator: black -> red -> yellow -> white
export function drawHeat(g, rect, acc, max) {
  const m = Math.max(1, max);
  const cv = toCanvas((d) => {
    for (let i = 0; i < W * H; i++) {
      const t = Math.min(1, acc[i] / m);
      d[4 * i] = Math.min(255, 3 * 255 * t);
      d[4 * i + 1] = Math.min(255, Math.max(0, 3 * 255 * t - 255));
      d[4 * i + 2] = Math.min(255, Math.max(0, 3 * 255 * t - 510));
      d[4 * i + 3] = 255;
    }
  });
  g.save();
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, rect.x, rect.y, rect.w, rect.h);
  g.restore();
}

// camera image of the simulator into a rect (opts as vision.drawCameraView)
export function drawCamera(g, rect, opts) {
  inImage(g, rect, (gg) => V.drawCameraView(gg, opts));
}

// circle in image coordinates (inside inImage)
export function circle(g, u, v, r, color, { width = 1.5, dash = null, fill = null } = {}) {
  g.beginPath();
  g.arc(u, v, Math.max(0.5, r), 0, 2 * Math.PI);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  g.strokeStyle = color;
  g.lineWidth = width;
  g.setLineDash(dash || []);
  g.stroke();
  g.setLineDash([]);
}
export function dot(g, u, v, r, color) {
  g.beginPath();
  g.arc(u, v, r, 0, 2 * Math.PI);
  g.fillStyle = color;
  g.fill();
}

// rays of isPlausibleCircle: inner and outer points, green = as expected, red = not, grey = outside
export function drawRays(g, check, ok = "#00c000", bad = "#ff3030") {
  for (const ray of check.rays) {
    if (!ray.seen) continue;
    g.strokeStyle = "rgba(150,150,150,0.35)";
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(ray.ix, ray.iy);
    g.lineTo(ray.ox, ray.oy);
    g.stroke();
  }
  for (const ray of check.rays) {
    if (!ray.seen) continue;
    dot(g, ray.ix, ray.iy, 1.7, ray.innerOk ? ok : bad);
    dot(g, ray.ox, ray.oy, 1.7, ray.outerOk ? ok : bad);
  }
}

// image coordinates of a pointer event (or null outside the image)
export function eventToImage(view, rect, ev) {
  const [x, y] = view.toLocal(ev);
  const u = (x - rect.x) / rect.s, v = (y - rect.y) / rect.s;
  return u >= 0 && v >= 0 && u <= W && v <= H ? [u, v] : null;
}
