// Scenes of chapter 15: what the simulated camera sees from a given end-effector position,
// with all processing steps cached (mask, closing, blurred "backproject", edges, true circle).
import * as V from "../core/vision.js";
import * as B from "./15-bild.js";
import { edgePoints } from "./15-hough.js";

// camera position at which the circle is centred with the desired diameter of 55 px
export const IDEAL = Object.freeze(V.idealPosition(V.PLANE_DEFAULT));
export const offsetPose = (dx = 0, dBack = 0, dz = 0) => [IDEAL[0] + dx, IDEAL[1] + dBack, IDEAL[2] + dz];

const cache = new Map();
export function scene(eePos = IDEAL, { holes = 0 } = {}) {
  const key = eePos.map((v) => v.toFixed(4)).join(",") + "|" + holes;
  if (cache.has(key)) return cache.get(key);
  const mask = B.renderMask({ eePos });
  const noisy = holes ? B.holes(mask, holes) : mask;
  const closed = B.closing(noisy);
  const back = B.gaussBlur(closed);
  const s = { eePos, mask, noisy, closed, back, circle: B.trueCircle({ eePos }) };
  Object.defineProperty(s, "edges", { get: () => s._edges || (s._edges = edgePoints(back)) });
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(key, s);
  return s;
}

// centre of a shape of the texture in the image (OpenCV frame)
export function shapeCentre(which, eePos = IDEAL) {
  const T = V.TEXTURE;
  if (which === "triangle") {
    const t = T.triangle;
    return B.textureToImage((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, { eePos });
  }
  if (which === "barEnd") return B.textureToImage(T.bar.x1 - 15, (T.bar.y0 + T.bar.y1) / 2, { eePos });
  return B.textureToImage(T.circle.cx, T.circle.cy, { eePos });
}
