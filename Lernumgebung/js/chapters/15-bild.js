// Image processing for chapter 15 (task B2), rebuilt in a simplified form for the browser:
// mask of the texture seen by the simulated camera, closing, Gaussian blur, edges, a Hough
// transform for circles and the plausibility check of cv_control.cpp (isPlausibleCircle).
import * as V from "../core/vision.js";

export const W = V.CAM.width;
export const H = V.CAM.height;

// ---------------------------------------------------------------------------
// mask: 255 where the camera sees a shape of the tracked colour (ray cast into the texture)
// ---------------------------------------------------------------------------
function insideTriangle(px, py, t) {
  const s = (a, b) => (px - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (py - b[1]);
  const d1 = s(t[0], t[1]), d2 = s(t[1], t[2]), d3 = s(t[2], t[0]);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
export function textureHasColour(tx, ty, { hideCircle = false } = {}) {
  const T = V.TEXTURE;
  if (tx < 0 || ty < 0 || tx > T.size || ty > T.size) return false;
  const c = T.circle;
  if (!hideCircle && (tx - c.cx) ** 2 + (ty - c.cy) ** 2 <= c.r * c.r) return true;
  const b = T.bar;
  if (tx >= b.x0 && tx <= b.x1 && ty >= b.y0 && ty <= b.y1) return true;
  return insideTriangle(tx, ty, T.triangle);
}

// eePos, quat, plane as in vision.js; returns Uint8Array(W * H) with 0 / 255
export function renderMask({ eePos = V.WALL_POSE, quat = V.WALL_QUAT, plane = V.PLANE_DEFAULT, cam = V.CAM, hideCircle = false } = {}) {
  const pose = V.cameraPose(eePos, quat);
  const R = pose.R;
  const out = new Uint8Array(W * H);
  const s = V.TEXTURE.planeSize / V.TEXTURE.size;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const dc = [(px + 0.5 - W / 2) / cam.f, (py + 0.5 - H / 2) / cam.f, 1];
      const dy = R[1][0] * dc[0] + R[1][1] * dc[1] + R[1][2] * dc[2];
      if (Math.abs(dy) < 1e-9) continue;
      const t = (plane[1] - pose.pos[1]) / dy;
      if (t <= 0) continue;
      const wx = pose.pos[0] + t * (R[0][0] * dc[0] + R[0][1] * dc[1] + R[0][2] * dc[2]);
      const wz = pose.pos[2] + t * (R[2][0] * dc[0] + R[2][1] * dc[1] + R[2][2] * dc[2]);
      const tx = (wx - plane[0]) / s + V.TEXTURE.size / 2;
      const ty = V.TEXTURE.size / 2 - (wz - plane[2]) / s;
      if (textureHasColour(tx, ty, { hideCircle })) out[py * W + px] = 255;
    }
  }
  return out;
}

// the true circle in the image (OpenCV frame): { u, v, r }
export function trueCircle({ eePos = V.WALL_POSE, quat = V.WALL_QUAT, plane = V.PLANE_DEFAULT, cam = V.CAM } = {}) {
  const o = V.observeCircle(eePos, quat, plane, cam);
  return { u: o.u, v: o.v, r: o.d / 2 };
}

// clear a rectangle (something in front of the circle)
export function occlude(mask, rect) {
  const m = mask.slice();
  for (let y = Math.max(0, Math.round(rect.y0)); y < Math.min(H, Math.round(rect.y1)); y++)
    for (let x = Math.max(0, Math.round(rect.x0)); x < Math.min(W, Math.round(rect.x1)); x++) m[y * W + x] = 0;
  return m;
}
// holes inside the shapes (for example reflections that do not have the colour)
export function holes(mask, count, seed = 3) {
  const m = mask.slice();
  let state = seed;
  const rnd = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0, tries = 0; k < count && tries < count * 50; tries++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H), r = 1 + Math.floor(rnd() * 2);
    if (!mask[y * W + x]) continue;
    k++;
    const val = 0;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && dx * dx + dy * dy <= r * r) m[yy * W + xx] = val;
      }
  }
  return m;
}

// ---------------------------------------------------------------------------
// morphology and blur as in cv_main.cpp (closing 9 x 9 ellipse, Gaussian 13 x 13 with sigma 4)
// ---------------------------------------------------------------------------
// half width of the elliptic 9 x 9 kernel in every row dy = -4 .. 4
const HALF_WIDTH = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((dy) => Math.floor(Math.sqrt(Math.max(0, 20.25 - dy * dy))));

// binary dilation with the elliptic kernel (pixels outside the image count as empty)
function dilate(mask) {
  const rows = new Map();
  for (const w of new Set(HALF_WIDTH)) {
    const out = new Uint8Array(W * H);
    const prefix = new Int32Array(W + 1);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) prefix[x + 1] = prefix[x] + (mask[y * W + x] ? 1 : 0);
      for (let x = 0; x < W; x++) out[y * W + x] = prefix[Math.min(W - 1, x + w) + 1] - prefix[Math.max(0, x - w)] > 0 ? 1 : 0;
    }
    rows.set(w, out);
  }
  const byRow = HALF_WIDTH.map((w) => rows.get(w));
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let k = 0; k < 9; k++) {
        const yy = y + k - 4;
        if (yy >= 0 && yy < H && byRow[k][yy * W + x]) {
          out[y * W + x] = 255;
          break;
        }
      }
  return out;
}
const invert = (m) => m.map((v) => (v ? 0 : 255));
// closing = dilation, then erosion (erosion = inverted dilation of the inverted image)
export const closing = (mask) => invert(dilate(invert(dilate(mask))));

export function gaussBlur(img, ksize = 13, sigma = 4) {
  const half = (ksize - 1) / 2;
  const w = [];
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    w.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
    sum += w[w.length - 1];
  }
  const k = w.map((x) => x / sum);
  // border "reflect 101" as in OpenCV, as index tables
  const refl = (i, n) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);
  const xi = Int32Array.from({ length: W + 2 * half }, (_, i) => refl(i - half, W));
  const yi = Int32Array.from({ length: H + 2 * half }, (_, i) => refl(i - half, H) * W);
  const tmp = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      let a = 0;
      for (let i = 0; i < ksize; i++) a += k[i] * img[row + xi[x + i]];
      tmp[row + x] = a;
    }
  }
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let a = 0;
      for (let i = 0; i < ksize; i++) a += k[i] * tmp[yi[y + i] + x];
      out[y * W + x] = Math.round(a);
    }
  return out;
}

// whole preprocessing of the binary mask: closing, then blur -> "backproject" of findCircleFeature
export const preprocess = (mask) => gaussBlur(closing(mask));

// texture pixel -> image point in the OpenCV frame (null if behind the camera)
export function textureToImage(tx, ty, { eePos = V.WALL_POSE, quat = V.WALL_QUAT, plane = V.PLANE_DEFAULT, cam = V.CAM } = {}) {
  const pc = V.worldToCamera(V.cameraPose(eePos, quat), V.textureToWorld(plane, tx, ty));
  if (pc[2] <= 0.01) return null;
  const [u, v] = V.project(pc, cam);
  return [u + cam.width / 2, v + cam.height / 2];
}
