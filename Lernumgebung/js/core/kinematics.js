// Kinematics of the 3-DOF planar Puma (assignment 2). Pure functions, no DOM.
//
// Two models:
//   "sheet": Fig. 1 of the sheet, frame 0 with x right, y DOWN, z into the page.
//   "sim"  : the simulator (gv.x), x right, y UP, alpha = 0 means upright.
// Angles in rad, lengths in m. Vectors are plain arrays, matrices arrays of rows.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const L1 = 0.4318 - 0.0203; // 0.4115 m, forwardkinematics.hpp
export const L2 = 0.4331;
export const L3 = 0.055;

// Lengths used by the simulator (observation: least-squares fit to proj1/2/3,
// largest deviation 0.014 mm; with tool = 0.1601 it would be about 0.1 mm)
export const SIM = {
  upper: 0.4318,  // link 1 of the real Puma
  offset: 0.0203, // small offset at the elbow
  fore: 0.4331,   // link 2
  tool: 0.16,     // distance wrist -> point reported in gv.x
};

export const TAU_MAX = [156.4, 89.4, 20.1]; // Nm, 3-DOF mode
export const DQ_MAX = Math.PI / 4;          // rad/s, gv.dqmax (all joints)
export const DDQ_MAX = Math.PI / 3;         // rad/s^2, gv.ddqmax (all joints)

// proj1 goal: toRad(5.5), toRad(55.4), toRad(-60.8) in initProj1Control
export const PROJ1_GOAL = [5.5, 55.4, -60.8].map(deg2rad);

// Circle of proj2/proj3 (simulator frame), constants of control.cpp
export const CIRCLE = {
  center: [0.6, 0.35],
  radius: 0.2,
  omega: (2 * Math.PI) / 5,          // CIRCLE_ANGULAR_VELOCITY
  acc: (2 * Math.PI) / 25,           // CIRCLE_ANGULAR_ACCELERATION
  totalAngle: 3 * 2 * Math.PI,       // CIRCLE_TOTAL_ANGLE
};

// B1 of the sheet: via point task
export const B1 = {
  qa: [0, 0, 0],
  qb: [-Math.PI / 4, Math.PI / 2, 0],
  qc: [-Math.PI / 2, Math.PI / 4, 0],
  T: 2.5,
};

export function deg2rad(d) { return (d * Math.PI) / 180; }
export function rad2deg(r) { return (r * 180) / Math.PI; }

// ---------------------------------------------------------------------------
// Small matrix helpers (4x4 and 3x3, arrays of rows)
// ---------------------------------------------------------------------------

export function identity(n = 4) {
  const M = [];
  for (let i = 0; i < n; i++) {
    M.push([]);
    for (let j = 0; j < n; j++) M[i].push(i === j ? 1 : 0);
  }
  return M;
}

export function matMul(A, B) {
  const n = A.length, m = B[0].length, k = B.length;
  const C = [];
  for (let i = 0; i < n; i++) {
    C.push(new Array(m).fill(0));
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let r = 0; r < k; r++) s += A[i][r] * B[r][j];
      C[i][j] = s;
    }
  }
  return C;
}

export function matVec(A, v) {
  return A.map((row) => row.reduce((s, a, j) => s + a * v[j], 0));
}

export function transpose(A) {
  return A[0].map((_, j) => A.map((row) => row[j]));
}

export function det3(M) {
  return (
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
    M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
    M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
  );
}

// column j of a matrix as a vector
export function column(M, j) {
  return M.map((row) => row[j]);
}

// ---------------------------------------------------------------------------
// Sheet model (Fig. 1): DH, transforms, F, J
// ---------------------------------------------------------------------------

// Rows (alpha_{i-1}, a_{i-1}, d_i, theta_i) for frames 1, 2, 3, E, like DH[i][0..3] in the code
export function dhTable(q) {
  return [
    [0, 0, 0, q[0]],
    [0, L1, 0, q[1] - Math.PI / 2],
    [0, L2, 0, q[2]],
    [0, L3, 0, 0],
  ];
}

export const DH_ROW_NAMES = ["1", "2", "3", "E"];

// General DH transform (Craig): from frame i-1 to frame i
export function dhTransform(alpha, a, d, theta) {
  const ct = Math.cos(theta), st = Math.sin(theta);
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  return [
    [ct, -st, 0, a],
    [st * ca, ct * ca, -sa, -sa * d],
    [st * sa, ct * sa, ca, ca * d],
    [0, 0, 0, 1],
  ];
}

// Simplified closed forms, same as computeT0_1 ... computeT0_E
export function T01(q) {
  const c1 = Math.cos(q[0]), s1 = Math.sin(q[0]);
  return [
    [c1, -s1, 0, 0],
    [s1, c1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

export function T12(q) {
  const c2 = Math.cos(q[1]), s2 = Math.sin(q[1]);
  return [
    [s2, c2, 0, L1],
    [-c2, s2, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

export function T23(q) {
  const c3 = Math.cos(q[2]), s3 = Math.sin(q[2]);
  return [
    [c3, -s3, 0, L2],
    [s3, c3, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

export function T3E() {
  return [
    [1, 0, 0, L3],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

export function T0E(q) {
  const t = trig(q);
  return [
    [t.s123, t.c123, 0, L1 * t.c1 + L2 * t.s12 + L3 * t.s123],
    [-t.c123, t.s123, 0, L1 * t.s1 - L2 * t.c12 - L3 * t.c123],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

// The four link transforms [T01, T12, T23, T3E]
export function linkTransforms(q) {
  return [T01(q), T12(q), T23(q), T3E()];
}

// Pose of every DH frame in frame 0: { "0": I, "1": T01, "2": T02, "3": T03, E: T0E }
export function framePoses(q) {
  const [A, B, C, D] = linkTransforms(q);
  const T02 = matMul(A, B);
  const T03 = matMul(T02, C);
  return { 0: identity(4), 1: A, 2: T02, 3: T03, E: matMul(T03, D) };
}

// Sines and cosines with the abbreviations of the report (s1, c12, s123, ...)
export function trig(q) {
  const q12 = q[0] + q[1], q123 = q12 + q[2];
  return {
    s1: Math.sin(q[0]), c1: Math.cos(q[0]),
    s2: Math.sin(q[1]), c2: Math.cos(q[1]),
    s3: Math.sin(q[2]), c3: Math.cos(q[2]),
    s12: Math.sin(q12), c12: Math.cos(q12),
    s123: Math.sin(q123), c123: Math.cos(q123),
  };
}

// F(q) = (x, y, alpha) in frame 0 of Fig. 1
export function F(q) {
  const t = trig(q);
  return [
    L1 * t.c1 + L2 * t.s12 + L3 * t.s123,
    L1 * t.s1 - L2 * t.c12 - L3 * t.c123,
    q[0] + q[1] + q[2] - Math.PI / 2,
  ];
}

// J(q) = dF/dq (3x3), rows x, y, alpha, columns joints 1, 2, 3
export function J(q) {
  const t = trig(q);
  return [
    [-L1 * t.s1 + L2 * t.c12 + L3 * t.c123, L2 * t.c12 + L3 * t.c123, L3 * t.c123],
    [L1 * t.c1 + L2 * t.s12 + L3 * t.s123, L2 * t.s12 + L3 * t.s123, L3 * t.s123],
    [1, 1, 1],
  ];
}

// det J = -L1 * L2 * c2 (computed from the matrix, equal to the closed form)
export function detJ(q) {
  return det3(J(q));
}

// Joint positions in frame 0: [p1, p2, p3, pE], each [x, y]
export function jointPoints(q) {
  const t = trig(q);
  const p1 = [0, 0];
  const p2 = [L1 * t.c1, L1 * t.s1];
  const p3 = [p2[0] + L2 * t.s12, p2[1] - L2 * t.c12];
  const pE = [p3[0] + L3 * t.s123, p3[1] - L3 * t.c123];
  return [p1, p2, p3, pE];
}

// ---------------------------------------------------------------------------
// Simulator model (observation from the recordings)
// ---------------------------------------------------------------------------

// gv.x = (x, y, alpha) in the simulator frame
export function simF(q) {
  const t = trig(q);
  const { upper: a, offset: o, fore: b, tool: c } = SIM;
  return [
    a * t.c1 - o * t.c12 + b * t.s12 + c * t.s123,
    -a * t.s1 + o * t.s12 + b * t.c12 + c * t.c123,
    q[0] + q[1] + q[2],
  ];
}

// Jacobian of simF (analytic derivative)
export function simJ(q) {
  const t = trig(q);
  const { upper: a, offset: o, fore: b, tool: c } = SIM;
  return [
    [-a * t.s1 + o * t.s12 + b * t.c12 + c * t.c123, o * t.s12 + b * t.c12 + c * t.c123, c * t.c123],
    [-a * t.c1 + o * t.c12 - b * t.s12 - c * t.s123, o * t.c12 - b * t.s12 - c * t.s123, -c * t.s123],
    [1, 1, 1],
  ];
}

// Joint positions in the simulator frame: [p1, p2, p2b, p3, pE]
// p2b is the end of the small elbow offset.
export function simJointPoints(q) {
  const t = trig(q);
  const { upper: a, offset: o, fore: b, tool: c } = SIM;
  const p1 = [0, 0];
  const p2 = [a * t.c1, -a * t.s1];
  const p2b = [p2[0] - o * t.c12, p2[1] + o * t.s12];
  const p3 = [p2b[0] + b * t.s12, p2b[1] + b * t.c12];
  const pE = [p3[0] + c * t.s123, p3[1] + c * t.c123];
  return [p1, p2, p2b, p3, pE];
}

// ---------------------------------------------------------------------------
// Models and frames
// ---------------------------------------------------------------------------

// Uniform access for both models
export const MODELS = {
  sheet: {
    name: "sheet",
    label: "Modell des Aufgabenblatts (Fig. 1)",
    F,
    J,
    // points along the arm: joint 1, joint 2, joint 3, end effector
    points: (q) => jointPoints(q),
    // index of joint 1, 2, 3 and of the end effector inside points()
    jointIndex: [0, 1, 2],
    eeIndex: 3,
  },
  sim: {
    name: "sim",
    label: "Modell des Simulators",
    F: simF,
    J: simJ,
    points: (q) => simJointPoints(q),
    jointIndex: [0, 1, 3],
    eeIndex: 4,
  },
};

// End effector position [x, y] of a model
export function eePosition(model, q) {
  const pts = MODELS[model].points(q);
  return pts[MODELS[model].eeIndex];
}

// Joint position [x, y] of joint i (1, 2, 3) or "E" in a model
export function jointPosition(model, q, joint) {
  const m = MODELS[model];
  const pts = m.points(q);
  return joint === "E" ? pts[m.eeIndex] : pts[m.jointIndex[joint - 1]];
}

// Points: frame 0 of Fig. 1 (y down) <-> simulator frame (y up). Same origin.
// A vector of length 3 is treated as a pose (x, y, alpha):
// alpha_sim = alpha_sheet + pi/2 (both grow with a positive joint rotation).
export function sheetToSim(v) {
  if (v.length === 3) return [v[0], -v[1], v[2] + Math.PI / 2];
  return [v[0], -v[1]];
}

export function simToSheet(v) {
  if (v.length === 3) return [v[0], -v[1], v[2] - Math.PI / 2];
  return [v[0], -v[1]];
}

// Model coordinates -> three.js scene (X right, Y up, Z towards the viewer)
//   sim  : (x, y, z) -> (x, y, z)
//   sheet: (x0, y0, z0) -> (x0, -y0, -z0)
export function toScene(model, p) {
  const z = p.length > 2 ? p[2] : 0;
  if (model === "sheet") return [p[0], -p[1], -z];
  return [p[0], p[1], z];
}

export function fromScene(model, P) {
  if (model === "sheet") return [P[0], -P[1], -P[2]];
  return [P[0], P[1], P[2]];
}

// Direction vectors convert like points (the frames share their origin)
export const vecToScene = toScene;

// ---------------------------------------------------------------------------
// Cubic splines (part B)
// ---------------------------------------------------------------------------
// Coefficients c = [c0, c1, c2, c3] with q(t) = c0 + c1 t + c2 t^2 + c3 t^3, t from the segment start.
// Report B1 calls them a1..a4, control.cpp calls them a0..a3.

// Start and end angle and velocity given (tutorial / report B1)
export function splineCoeffs(qs, qe, T, dqs = 0, dqe = 0) {
  return [
    qs,
    dqs,
    (3 / (T * T)) * (qe - qs) - (2 / T) * dqs - (1 / T) * dqe,
    (-2 / (T * T * T)) * (qe - qs) + (1 / (T * T)) * (dqs + dqe),
  ];
}

// Rest to rest, like computeSpline() in control.cpp
export function splineRestToRest(qs, qe, tf) {
  if (tf <= 0) return [qs, 0, 0, 0];
  return [qs, 0, (3 * (qe - qs)) / (tf * tf), (-2 * (qe - qs)) / (tf * tf * tf)];
}

// Value, first and second derivative at time t (t from the segment start)
export function evalSpline(c, t) {
  return {
    q: c[0] + c[1] * t + c[2] * t * t + c[3] * t * t * t,
    dq: c[1] + 2 * c[2] * t + 3 * c[3] * t * t,
    ddq: 2 * c[2] + 6 * c[3] * t,
  };
}

// Heuristic of the sheet for the velocity at a via point:
// 0 if the direction changes (or a segment does not move), else the average
export function viaVelocity(v1, v2) {
  if (v1 * v2 <= 0) return 0;
  return 0.5 * (v1 + v2);
}

// B1: two segments per joint through qa, qb, qc. Returns
// { dqb: [..], v1: [..], v2: [..], joints: [ [coeffs seg1, coeffs seg2], ... ], at(t) }
export function viaPointSplines(qa = B1.qa, qb = B1.qb, qc = B1.qc, T = B1.T) {
  const v1 = qa.map((_, i) => (qb[i] - qa[i]) / T);
  const v2 = qa.map((_, i) => (qc[i] - qb[i]) / T);
  const dqb = v1.map((v, i) => viaVelocity(v, v2[i]));
  const joints = qa.map((_, i) => [
    splineCoeffs(qa[i], qb[i], T, 0, dqb[i]),
    splineCoeffs(qb[i], qc[i], T, dqb[i], 0),
  ]);
  const at = (t) => {
    const tc = Math.min(Math.max(t, 0), 2 * T);
    const seg = tc < T ? 0 : 1;
    const local = tc - seg * T;
    const r = joints.map((s) => evalSpline(s[seg], local));
    return { q: r.map((e) => e.q), dq: r.map((e) => e.dq), ddq: r.map((e) => e.ddq), segment: seg };
  };
  return { v1, v2, dqb, joints, T, at };
}

// tf per joint, like computeTf(): from the velocity and the acceleration limit
export function tfPerJoint(q, qd, dqmax = DQ_MAX, ddqmax = DDQ_MAX) {
  return q.map((_, i) => {
    const distance = Math.abs(qd[i] - q[i]);
    const vmax = Array.isArray(dqmax) ? dqmax[i] : dqmax;
    const amax = Array.isArray(ddqmax) ? ddqmax[i] : ddqmax;
    const tfVelocity = (1.5 * distance) / vmax;
    const tfAcceleration = Math.sqrt((6 * distance) / amax);
    return { distance, tfVelocity, tfAcceleration, tf: Math.max(tfVelocity, tfAcceleration) };
  });
}

// computeTf() of control.cpp: largest value over all joints
export function computeTf(q, qd, dqmax = DQ_MAX, ddqmax = DDQ_MAX) {
  return tfPerJoint(q, qd, dqmax, ddqmax).reduce((m, j) => Math.max(m, j.tf), 0);
}

// computeSpline() + followSpline(): rest to rest from q0 to qd.
// at(t) clamps t to [0, tf] like followSpline (qd and dqd hold the end after tf).
export function jointTrajectory(q0, qd, dqmax = DQ_MAX, ddqmax = DDQ_MAX) {
  const tf = computeTf(q0, qd, dqmax, ddqmax);
  const coeffs = q0.map((_, i) => splineRestToRest(q0[i], qd[i], tf));
  const at = (t) => {
    const tc = Math.min(Math.max(t, 0), tf);
    const r = coeffs.map((c) => evalSpline(c, tc));
    return {
      qd: r.map((e) => e.q),
      dqd: r.map((e) => e.dq),
      ddqd: r.map((e) => (t > tf ? 0 : e.ddq)),
      floating: t > tf,
    };
  };
  return { tf, coeffs, at };
}

// ---------------------------------------------------------------------------
// Circle and parabolic blends (part C), simulator frame
// ---------------------------------------------------------------------------

// setCircleTarget(): desired pose and velocity for circle angle beta
export function circleTarget(beta, dbeta = 0) {
  const { center, radius: r } = CIRCLE;
  return {
    xd: [center[0] + r * Math.cos(beta), center[1] + r * Math.sin(beta), 0],
    dxd: [-r * dbeta * Math.sin(beta), r * dbeta * Math.cos(beta), 0],
  };
}

// proj2: constant angular velocity
export function constantProfile(t, omega = CIRCLE.omega) {
  return { beta: omega * t, dbeta: omega, ddbeta: 0, phase: "linear" };
}

// Blend time and total time of proj3: tb = omega / acc, tf = total / omega + tb
export function blendTimes(omega = CIRCLE.omega, acc = CIRCLE.acc, total = CIRCLE.totalAngle) {
  const tb = omega / acc;
  return { tb, tf: total / omega + tb, blendAngle: 0.5 * acc * tb * tb };
}

// proj3Control(): beta(t), dbeta(t), ddbeta(t) with parabolic blends
// phase: "blend1" | "linear" | "blend2" | "hold"
export function blendProfile(t, omega = CIRCLE.omega, acc = CIRCLE.acc, total = CIRCLE.totalAngle) {
  const { tb, tf } = blendTimes(omega, acc, total);
  if (t < 0) return { beta: 0, dbeta: 0, ddbeta: 0, phase: "before" };
  if (t < tb) return { beta: 0.5 * acc * t * t, dbeta: acc * t, ddbeta: acc, phase: "blend1" };
  if (t < tf - tb) return { beta: 0.5 * acc * tb * tb + omega * (t - tb), dbeta: omega, ddbeta: 0, phase: "linear" };
  if (t < tf) {
    const left = tf - t;
    return { beta: total - 0.5 * acc * left * left, dbeta: acc * left, ddbeta: -acc, phase: "blend2" };
  }
  return { beta: total, dbeta: 0, ddbeta: 0, phase: "hold" };
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------

// wrap an angle to (-pi, pi]
export function wrapAngle(a) {
  let r = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  if (r === -Math.PI) r = Math.PI;
  return r;
}

export function norm(v) {
  return Math.sqrt(v.reduce((s, a) => s + a * a, 0));
}
