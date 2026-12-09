// Maths for Assignment 3 (visual servoing), written to match code/cv_control.cpp.
// See API.md "vision". All lengths in metres, image values in pixels, quaternions as (w, x, y, z).
import { fetchRetry } from "./net.js";

// ---------------------------------------------------------------------------
// constants (cv_main.cpp, simulated camera) and facts measured in the simulator
// ---------------------------------------------------------------------------
export const CAM = Object.freeze({
  f: 320,                       // focal length [px]
  width: 320, height: 240,      // image size [px]
  D: (0.25 * 110) / 256,        // real diameter of the circle [m] = 0.1074
  dDesired: 55,                 // desired diameter in the image [px]
  dt: 0.1,                      // period of the vision loop [s]
  t0: 0.3,                      // time constant: error -> velocity [s]
});
export const REAL_CAM = Object.freeze({ f: 355, width: 320, height: 240, D: 0.15, dDesired: 65, dt: 0.1, t0: 0.3 });

export const WORKSPACE_RADIUS = 0.85;                       // [m] sphere around the base frame
export const WALL_QUAT = Object.freeze([0.5, 0.5, -0.5, 0.5]);   // end effector looks at the wall (-y of the base)
export const WALL_POSE = Object.freeze([-0.1526, -0.7549, -0.0163]);   // position after "jgoto 90 -135 0 0 45 0"
export const CAMERA_OFFSET = 0.16;                          // pinhole lies this far behind the point gv.x (observation)

// texture of the simulator (texture.png, 256 x 256 px, plane is 0.25 m wide), pixel coordinates
export const TEXTURE = Object.freeze({
  size: 256,
  planeSize: 0.25,
  circle: Object.freeze({ cx: 131, cy: 134, r: 54.5 }),
  triangle: Object.freeze([[18, 19], [18, 103], [103, 60]]),
  bar: Object.freeze({ x0: 24, y0: 215, x1: 240, y1: 244 }),
});
export const PLANE_DEFAULT = Object.freeze([-0.1, -1.0, 0.0]);   // centre of the textured plane [m] (GUI default)

// ---------------------------------------------------------------------------
// small linear algebra
// ---------------------------------------------------------------------------
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const scale = (a, s) => a.map((v) => v * s);
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const norm = (a) => Math.sqrt(dot(a, a));
export const mul3 = (M, v) => M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
export const transpose3 = (M) => [0, 1, 2].map((i) => [M[0][i], M[1][i], M[2][i]]);
export const matmul3 = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
export function det3(M) {
  return M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
}
export function inv3(M) {
  const d = det3(M);
  if (!isFinite(d) || Math.abs(d) < 1e-12) return null;
  const c = (a, b, e, f) => M[a][b] * M[e][f] - M[a][f] * M[e][b];
  return [
    [c(1, 1, 2, 2) / d, -c(0, 1, 2, 2) / d, c(0, 1, 1, 2) / d],
    [-c(1, 0, 2, 2) / d, c(0, 0, 2, 2) / d, -c(0, 0, 1, 2) / d],
    [c(1, 0, 2, 1) / d, -c(0, 0, 2, 1) / d, c(0, 0, 1, 1) / d],
  ];
}

// ---------------------------------------------------------------------------
// camera model (pinhole) and the functions of cv_control.cpp
// ---------------------------------------------------------------------------

// estimateCircleDepth: z = f D / d (0 if the diameter is 0)
export function depthFromDiameter(d, cam = CAM) {
  return d > 0 ? (cam.f * cam.D) / d : 0;
}
export function diameterFromDepth(z, cam = CAM) {
  return (cam.f * cam.D) / z;
}

// point in the camera frame [X, Y, Z] -> feature frame (origin in the image centre) [u, v]
export function project(pc, cam = CAM) {
  return [(cam.f * pc[0]) / pc[2], (cam.f * pc[1]) / pc[2]];
}

// circle centre in the camera frame -> feature (u, v, d) in the feature frame
export function circleFeature(centerCam, cam = CAM) {
  const [u, v] = project(centerCam, cam);
  return [u, v, diameterFromDepth(centerCam[2], cam)];
}

// transformFromOpenCVFToFF and back: only the origin moves, the diameter stays
export function opencvToFeature(s, cam = CAM) {
  return [s[0] - cam.width / 2, s[1] - cam.height / 2, s[2]];
}
export function featureToOpencv(s, cam = CAM) {
  return [s[0] + cam.width / 2, s[1] + cam.height / 2, s[2]];
}

// getImageJacobianCFToFF: ds/dt = J * (vx, vy, vz), u and v in the feature frame
export function imageJacobian(u, v, z, cam = CAM) {
  return [
    [-cam.f / z, 0, u / z],
    [0, -cam.f / z, v / z],
    [0, 0, (cam.f * cam.D) / (z * z)],
  ];
}

// transformVelocityFromCFToEEF: rotation matrix with the camera axes as columns (Fig. 2 of the sheet)
export const R_EE_CAM = Object.freeze([Object.freeze([0, -1, 0]), Object.freeze([1, 0, 0]), Object.freeze([0, 0, 1])]);
export function cameraToEE(v) {
  return [-v[1], v[0], v[2]];
}

// quaternion (w, x, y, z) -> rotation matrix of the end effector in the base frame (normalised first)
export function quatToR(q) {
  let [w, x, y, z] = q;
  const n = Math.sqrt(w * w + x * x + y * y + z * z);
  if (n > 0) {
    w /= n; x /= n; y /= n; z /= n;
  }
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}
// rotation about a unit axis by an angle [rad] -> quaternion (w, x, y, z)
export function quatFromAxisAngle(axis, angle) {
  const n = norm(axis) || 1;
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), (axis[0] / n) * s, (axis[1] / n) * s, (axis[2] / n) * s];
}
export function quatMul(a, b) {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
}
// transformVelocityFromEEFToBF
export function eeToBase(quat, v) {
  return mul3(quatToR(quat), v);
}

// workspace limit of controlRobot: scale the position back onto the sphere
export function limitToSphere(p, radius = WORKSPACE_RADIUS) {
  const dist = norm(p);
  if (dist <= radius) return { p: p.slice(), limited: false, distance: dist };
  return { p: scale(p, radius / dist), limited: true, distance: dist };
}

// One pass through controlRobot with every intermediate result.
// circle: { u, v, d } in the OpenCV frame (origin top left), x: end-effector position, quat: (w, x, y, z)
export function controlStep({ circle, x, quat = WALL_QUAT, cam = CAM, desired = null, radius = WORKSPACE_RADIUS }) {
  const sDesiredCv = desired || [cam.width / 2, cam.height / 2, cam.dDesired];
  const sCurrentCv = [circle.u, circle.v, circle.d];
  const sDesired = opencvToFeature(sDesiredCv, cam);
  const sCurrent = opencvToFeature(sCurrentCv, cam);
  const error = sub(sDesired, sCurrent);
  const z = depthFromDiameter(circle.d, cam);
  const J = imageJacobian(sCurrent[0], sCurrent[1], z, cam);
  const Jinv = inv3(J);
  const vFeature = scale(error, 1 / cam.t0);
  const vCam = Jinv ? mul3(Jinv, vFeature) : [0, 0, 0];
  const vEE = cameraToEE(vCam);
  const vBase = eeToBase(quat, vEE);
  const step = scale(vBase, cam.dt);
  const wanted = add(x, step);
  const lim = limitToSphere(wanted, radius);
  const cmd = "goto " + lim.p.map((v) => v.toFixed(4)).join(" ") + " 0.5000 0.5000 -0.5000 0.5000";
  return { sDesiredCv, sCurrentCv, sDesired, sCurrent, error, z, J, Jinv, vFeature, vCam, vEE, vBase, step, wanted, target: lim.p, limited: lim.limited, distance: lim.distance, cmd };
}

// ---------------------------------------------------------------------------
// simple world model of the simulator scene (observation, fitted to the recording)
// ---------------------------------------------------------------------------

// camera pose from the end-effector pose: same axes as R_base_ee * R_ee_cam, pinhole behind gv.x
export function cameraPose(eePos, quat = WALL_QUAT) {
  const Ree = quatToR(quat);
  const R = matmul3(Ree, R_EE_CAM);                 // columns: camera axes in the base frame
  const zAxis = [Ree[0][2], Ree[1][2], Ree[2][2]];
  return { pos: sub(eePos, scale(zAxis, CAMERA_OFFSET)), R };
}
export function worldToCamera(pose, pw) {
  return mul3(transpose3(pose.R), sub(pw, pose.pos));
}
// texture pixel -> point in the base frame (plane faces +y; the camera sees the texture mirrored)
export function textureToWorld(plane, tx, ty) {
  const s = TEXTURE.planeSize / TEXTURE.size;
  return [plane[0] + (tx - TEXTURE.size / 2) * s, plane[1], plane[2] - (ty - TEXTURE.size / 2) * s];
}
export function circleCenterWorld(plane = PLANE_DEFAULT) {
  return textureToWorld(plane, TEXTURE.circle.cx, TEXTURE.circle.cy);
}
// ideal measurement of the circle: { u, v, d } in the OpenCV frame, z = depth, visible = centre in the image
export function observeCircle(eePos, quat = WALL_QUAT, plane = PLANE_DEFAULT, cam = CAM) {
  const pc = worldToCamera(cameraPose(eePos, quat), circleCenterWorld(plane));
  if (pc[2] <= 0.01) return { u: NaN, v: NaN, d: 0, z: pc[2], visible: false };
  const s = featureToOpencv(circleFeature(pc, cam), cam);
  const visible = s[0] >= 0 && s[0] <= cam.width && s[1] >= 0 && s[1] <= cam.height;
  return { u: s[0], v: s[1], d: s[2], z: pc[2], visible };
}
// end-effector position at which the circle is centred with the desired diameter (wall orientation)
export function idealPosition(plane = PLANE_DEFAULT, cam = CAM) {
  const c = circleCenterWorld(plane);
  const z = depthFromDiameter(cam.dDesired, cam);
  return [c[0], c[1] + z - CAMERA_OFFSET, c[2]];
}

// Closed loop with an ideal robot: every period it moves the fraction `follow` of the way to the target.
// plane: [x, y, z] or function (t) -> [x, y, z]. Returns arrays over time.
export function simulate({ x0 = WALL_POSE, quat = WALL_QUAT, plane = PLANE_DEFAULT, cam = CAM, duration = 6, follow = 0.85, radius = WORKSPACE_RADIUS, gainScale = 1 } = {}) {
  const n = Math.round(duration / cam.dt);
  const out = { t: [], x: [], u: [], v: [], d: [], target: [], limited: [], found: [], distance: [] };
  let x = x0.slice();
  for (let i = 0; i <= n; i++) {
    const t = i * cam.dt;
    const pl = typeof plane === "function" ? plane(t) : plane;
    const obs = observeCircle(x, quat, pl, cam);
    let target = x.slice();
    let limited = false;
    if (obs.visible) {
      const camUsed = gainScale === 1 ? cam : Object.assign({}, cam, { t0: cam.t0 / gainScale });
      const r = controlStep({ circle: obs, x, quat, cam: camUsed, radius });
      target = r.target;
      limited = r.limited;
    }
    out.t.push(t); out.x.push(x.slice()); out.u.push(obs.u); out.v.push(obs.v); out.d.push(obs.d);
    out.target.push(target); out.limited.push(limited); out.found.push(obs.visible); out.distance.push(norm(x));
    x = add(x, scale(sub(target, x), follow));
  }
  return out;
}

// ---------------------------------------------------------------------------
// drawing the camera image on a 2D canvas (frontal view, as in the simulator)
// ---------------------------------------------------------------------------
// g: CanvasRenderingContext2D, already scaled so that 1 unit = 1 image pixel (320 x 240).
// opts: { eePos, quat, plane, cam, mode: "camera" | "mask", cross: true, detected: {u, v, d} | null,
//         text: [..] lines for the top left corner, colors: { background, paper, shape, cross } }
export function drawCameraView(g, opts = {}) {
  const cam = opts.cam || CAM;
  const plane = opts.plane || PLANE_DEFAULT;
  const pose = cameraPose(opts.eePos || WALL_POSE, opts.quat || WALL_QUAT);
  const mask = opts.mode === "mask";
  const col = Object.assign({ background: "#cccccc", paper: "#efebf0", shape: "#1414f0", cross: "#0a0a0a" }, opts.colors || {});
  const toImage = (tx, ty) => {
    const pc = worldToCamera(pose, textureToWorld(plane, tx, ty));
    if (pc[2] <= 0.01) return null;
    const [u, v] = project(pc, cam);
    return [u + cam.width / 2, v + cam.height / 2, pc[2]];
  };
  g.save();
  g.beginPath();
  g.rect(0, 0, cam.width, cam.height);
  g.clip();
  g.fillStyle = mask ? "#000000" : col.background;
  g.fillRect(0, 0, cam.width, cam.height);
  const poly = (pts, fill) => {
    const q = pts.map(([tx, ty]) => toImage(tx, ty));
    if (q.some((p) => !p)) return;
    g.beginPath();
    q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const S = TEXTURE.size;
  if (!mask) poly([[0, 0], [S, 0], [S, S], [0, S]], col.paper);
  const shape = mask ? "#ffffff" : col.shape;
  poly(TEXTURE.triangle, shape);
  const b = TEXTURE.bar;
  poly([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], shape);
  const c = toImage(TEXTURE.circle.cx, TEXTURE.circle.cy);
  if (c && opts.hideCircle !== true) {
    g.beginPath();
    g.arc(c[0], c[1], (TEXTURE.circle.r * (TEXTURE.planeSize / S) * cam.f) / c[2], 0, 2 * Math.PI);
    g.fillStyle = shape;
    g.fill();
  }
  if (!mask && opts.cross !== false) {
    g.strokeStyle = col.cross;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cam.width / 2, 0); g.lineTo(cam.width / 2, cam.height);
    g.moveTo(0, cam.height / 2); g.lineTo(cam.width, cam.height / 2);
    g.stroke();
  }
  const det = opts.detected;
  if (!mask && det && det.d > 0 && isFinite(det.u)) {
    g.strokeStyle = "#00e000";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(det.u, det.v, det.d / 2, 0, 2 * Math.PI);
    g.stroke();
    g.fillStyle = "#ff0000";
    g.beginPath();
    g.arc(det.u, det.v, 2, 0, 2 * Math.PI);
    g.fill();
  }
  if (!mask && opts.text && opts.text.length) {
    g.font = "9px sans-serif";
    g.textBaseline = "top";
    opts.text.forEach((line, i) => {
      g.fillStyle = typeof line === "object" ? line.color : "#00c000";
      g.fillText(typeof line === "object" ? line.text : line, 4, 4 + i * 11);
    });
  }
  g.restore();
}

// ---------------------------------------------------------------------------
// recording of the simulator (data/a3_servo.json, see ARCHITEKTUR.md "Daten Assignment 3")
// ---------------------------------------------------------------------------
let servoPromise = null;
export function loadServoRun() {
  if (!servoPromise) {
    servoPromise = fetchRetry(new URL("../../data/a3_servo.json", import.meta.url))
      .then((r) => {
        if (!r.ok) throw new Error("data/a3_servo.json: HTTP " + r.status);
        return r.json();
      })
      .then((raw) => makeServoRun(raw))
      .catch((err) => {
        servoPromise = null;
        throw err;
      });
  }
  return servoPromise;
}
function makeServoRun(raw) {
  const run = Object.assign({}, raw);
  run.tStart = raw.t[0];
  run.tEnd = raw.t[raw.t.length - 1];
  run.indexAt = (t) => {
    let lo = 0, hi = raw.t.length - 1;
    if (t <= raw.t[0]) return 0;
    if (t >= raw.t[hi]) return hi;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (raw.t[mid] <= t) lo = mid; else hi = mid;
    }
    return lo;
  };
  run.planeAt = (t) => {
    let p = raw.events[0].plane;
    for (const e of raw.events) if (e.t <= t) p = e.plane;
    return p.slice();
  };
  run.at = (i) => ({
    i, t: raw.t[i], found: !!raw.found[i],
    u: raw.u[i], v: raw.v[i], d: raw.d[i],
    x: [raw.x[0][i], raw.x[1][i], raw.x[2][i]],
    quat: [raw.quat[0][i], raw.quat[1][i], raw.quat[2][i], raw.quat[3][i]],
    target: [raw.target[0][i], raw.target[1][i], raw.target[2][i]],
    limited: !!raw.limited[i],
    distance: raw.distance[i],
    plane: run.planeAt(raw.t[i]),
  });
  run.sample = (t) => run.at(run.indexAt(t));
  return run;
}
