// Checks js/core/kinematics.js against the facts of ARCHITEKTUR.md and the report.
// Run from the folder Lernumgebung:  node tools/test_kinematics.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const kin = await import(pathToFileURL(path.join(root, "js", "core", "kinematics.js")).href);

let failed = 0, passed = 0;
function check(name, ok, info = "") {
  if (ok) passed++;
  else failed++;
  console.log((ok ? "  ok   " : "  FAIL ") + name + (info ? "  (" + info + ")" : ""));
}
const close = (a, b, tol) => Math.abs(a - b) <= tol;
const vecClose = (a, b, tol) => a.length === b.length && a.every((v, i) => close(v, b[i], tol));
const matClose = (A, B, tol) => A.every((row, i) => vecClose(row, B[i], tol));
const r2 = (v) => v.map((x) => Math.round(x * 100) / 100);
const PI = Math.PI;

console.log("Control values of the sheet model");
check("L1 = 0.4115", close(kin.L1, 0.4115, 1e-12));
check("F(0,0,0) = (0.41, -0.49, -1.57)", vecClose(r2(kin.F([0, 0, 0])), [0.41, -0.49, -1.57], 1e-9), r2(kin.F([0, 0, 0])).join(", "));
check("F(0,pi/2,0) = (0.90, 0, 0)", vecClose(r2(kin.F([0, PI / 2, 0])), [0.9, 0, 0], 1e-9), r2(kin.F([0, PI / 2, 0])).join(", "));
check("F(pi/4,-pi/4,pi/4) = (0.33, -0.18, -0.79)", vecClose(r2(kin.F([PI / 4, -PI / 4, PI / 4])), [0.33, -0.18, -0.79], 1e-9));
check("F(0,pi/4,0) = (0.76, -0.35, -0.79) (report A3)", vecClose(r2(kin.F([0, PI / 4, 0])), [0.76, -0.35, -0.79], 1e-9));
check("J(0,0,0) = [[0.49,0.49,0.06],[0.41,0,0],[1,1,1]]", matClose(kin.J([0, 0, 0]).map(r2), [[0.49, 0.49, 0.06], [0.41, 0, 0], [1, 1, 1]], 1e-9));

console.log("Transforms");
const samples = [
  [0, 0, 0], [0.3, -0.7, 1.1], [-PI / 2, PI / 2, 0.1], [PI / 4, -PI / 4, PI / 4], [1.2, 0.4, -2.0], [-2.5, 2.2, 0.9],
];
for (const q of samples) {
  const dh = kin.dhTable(q);
  const general = dh.map((row) => kin.dhTransform(row[0], row[1], row[2], row[3]));
  const closed = kin.linkTransforms(q);
  check(`DH formula = closed forms, q = ${q.map((v) => v.toFixed(2))}`, general.every((T, i) => matClose(T, closed[i], 1e-12)));
  const prod = closed.reduce((A, B) => kin.matMul(A, B));
  check(`T01*T12*T23*T3E = T0E`, matClose(prod, kin.T0E(q), 1e-12));
  const T = kin.T0E(q), Fq = kin.F(q);
  const alpha = Math.atan2(T[1][0], T[0][0]);
  check(`F = position and angle of T0E`, close(T[0][3], Fq[0], 1e-12) && close(T[1][3], Fq[1], 1e-12) && close(kin.wrapAngle(alpha - Fq[2]), 0, 1e-12));
  const pts = kin.jointPoints(q);
  check(`jointPoints end = F`, vecClose(pts[3], Fq.slice(0, 2), 1e-12));
  const poses = kin.framePoses(q);
  check(`framePoses: origin of frame 3 = p3`, close(poses[3][0][3], pts[2][0], 1e-12) && close(poses[3][1][3], pts[2][1], 1e-12));
}

console.log("Jacobian against numeric derivative, det J = -L1 L2 c2");
const h = 1e-6;
for (const q of samples) {
  const Jn = [[], [], []];
  for (let j = 0; j < 3; j++) {
    const qp = q.slice(), qm = q.slice();
    qp[j] += h; qm[j] -= h;
    const Fp = kin.F(qp), Fm = kin.F(qm);
    for (let i = 0; i < 3; i++) Jn[i][j] = (Fp[i] - Fm[i]) / (2 * h);
  }
  check(`J = dF/dq, q = ${q.map((v) => v.toFixed(2))}`, matClose(kin.J(q), Jn, 1e-7));
  check(`det J = -L1 L2 c2`, close(kin.detJ(q), -kin.L1 * kin.L2 * Math.cos(q[1]), 1e-12));
  const Jsn = [[], [], []];
  for (let j = 0; j < 3; j++) {
    const qp = q.slice(), qm = q.slice();
    qp[j] += h; qm[j] -= h;
    const Fp = kin.simF(qp), Fm = kin.simF(qm);
    for (let i = 0; i < 3; i++) Jsn[i][j] = (Fp[i] - Fm[i]) / (2 * h);
  }
  check(`simJ = d simF/dq`, matClose(kin.simJ(q), Jsn, 1e-7));
  const sp = kin.simJointPoints(q), sF = kin.simF(q);
  check(`simJointPoints end = simF`, vecClose(sp[4], sF.slice(0, 2), 1e-12));
}

console.log("Simulator model");
check("simF(0) = (0.41, 0.59, 0)", vecClose(r2(kin.simF([0, 0, 0])), [0.41, 0.59, 0], 1e-9), kin.simF([0, 0, 0]).map((v) => v.toFixed(4)).join(", "));
const run = JSON.parse(readFileSync(path.join(root, "data", "proj2.json"), "utf8"));
let worst = 0;
const idx = [0, 50, 100, 200, 300, 400, 500, 600, 700, run.n - 1];
for (const i of idx) {
  const q = [run.q[0][i], run.q[1][i], run.q[2][i]];
  const x = [run.x[0][i], run.x[1][i]];
  const m = kin.simF(q);
  worst = Math.max(worst, Math.hypot(m[0] - x[0], m[1] - x[1]));
  check(`proj2 sample ${i}: model x within 0.1 mm`, Math.hypot(m[0] - x[0], m[1] - x[1]) < 1e-4, (Math.hypot(m[0] - x[0], m[1] - x[1]) * 1000).toFixed(3) + " mm");
  check(`proj2 sample ${i}: alpha = q1+q2+q3`, close(m[2], run.x[2][i], 1e-4));
}
console.log("  largest deviation " + (worst * 1000).toFixed(3) + " mm");
check("sheetToSim flips y", vecClose(kin.sheetToSim([0.41, -0.49]), [0.41, 0.49], 1e-12));
check("sheetToSim(F(0)) alpha = 0 (upright)", close(kin.sheetToSim(kin.F([0, 0, 0]))[2], 0, 1e-12));
check("toScene sheet and sim agree for the same point", vecClose(kin.toScene("sheet", [0.3, -0.2]), kin.toScene("sim", kin.sheetToSim([0.3, -0.2])), 1e-12));

console.log("Part B");
const tf = kin.computeTf([0, 0, 0], kin.PROJ1_GOAL);
check("proj1 tf from q = 0 is 2.47 s", close(Math.round(tf * 100) / 100, 2.47, 1e-9), tf.toFixed(4) + " s");
const per = kin.tfPerJoint([0, 0, 0], kin.PROJ1_GOAL);
check("tf table: velocity 0.18 / 1.85 / 2.03", vecClose(r2(per.map((p) => p.tfVelocity)), [0.18, 1.85, 2.03], 1e-9), r2(per.map((p) => p.tfVelocity)).join(" / "));
check("tf table: acceleration 0.74 / 2.35 / 2.47", vecClose(r2(per.map((p) => p.tfAcceleration)), [0.74, 2.35, 2.47], 1e-9), r2(per.map((p) => p.tfAcceleration)).join(" / "));
const traj = kin.jointTrajectory([0, 0, 0], kin.PROJ1_GOAL);
const end = traj.at(traj.tf), mid = traj.at(traj.tf / 2), start = traj.at(0);
check("spline reaches goal at tf with dq = 0", vecClose(end.qd, kin.PROJ1_GOAL, 1e-12) && vecClose(end.dqd, [0, 0, 0], 1e-12));
check("spline starts at rest", vecClose(start.dqd, [0, 0, 0], 1e-12));
check("max velocity <= dqmax, max acceleration <= ddqmax",
  mid.dqd.every((v) => Math.abs(v) <= kin.DQ_MAX + 1e-12) && start.ddqd.every((a) => Math.abs(a) <= kin.DDQ_MAX + 1e-12));
check("after tf qd and dqd hold the end", vecClose(traj.at(traj.tf + 3).qd, kin.PROJ1_GOAL, 1e-12) && traj.at(traj.tf + 3).floating);

const b1 = kin.viaPointSplines();
check("B1 v1 = (-0.31, 0.63, 0), v2 = (-0.31, -0.31, 0)", vecClose(r2(b1.v1), [-0.31, 0.63, 0], 1e-9) && vecClose(r2(b1.v2), [-0.31, -0.31, 0], 1e-9));
check("B1 via velocity = (-0.31, 0, 0)", vecClose(r2(b1.dqb), [-0.31, 0, 0], 1e-9));
const table = [
  [[0.0, 0.0, -0.25, 0.05], [-0.79, -0.31, -0.13, 0.05]],
  [[0.0, 0.0, 0.75, -0.2], [1.57, 0.0, -0.38, 0.1]],
  [[0, 0, 0, 0], [0, 0, 0, 0]],
];
for (let j = 0; j < 3; j++) {
  for (let s = 0; s < 2; s++) {
    const got = r2(b1.joints[j][s]).map((v) => (Object.is(v, -0) ? 0 : v));
    check(`B1 joint ${j + 1} segment ${s + 1}: ${table[j][s].join(", ")}`, vecClose(got, table[j][s], 1e-9), got.join(", "));
  }
}
const atVia = b1.at(2.5), atEnd = b1.at(5);
check("B1 passes qb at 2.5 s and qc at 5 s", vecClose(atVia.q, kin.B1.qb, 1e-12) && vecClose(atEnd.q, kin.B1.qc, 1e-12));
const before = b1.at(2.5 - 1e-9), after = b1.at(2.5 + 1e-9);
check("B1 velocity continuous at the via point", vecClose(before.dq, after.dq, 1e-6));

console.log("Part C");
const bt = kin.blendTimes();
check("t_b = 5 s", close(bt.tb, 5, 1e-12), bt.tb.toFixed(4));
check("t_f = 20 s", close(bt.tf, 20, 1e-12), bt.tf.toFixed(4));
check("blend angle = pi", close(bt.blendAngle, PI, 1e-12));
check("beta(t_f) = 6 pi, dbeta = 0", close(kin.blendProfile(20).beta, 6 * PI, 1e-12) && kin.blendProfile(20).dbeta === 0);
check("beta continuous at t_b and t_f - t_b",
  close(kin.blendProfile(5 - 1e-9).beta, kin.blendProfile(5 + 1e-9).beta, 1e-6) &&
  close(kin.blendProfile(15 - 1e-9).beta, kin.blendProfile(15 + 1e-9).beta, 1e-6));
check("dbeta continuous at t_b and t_f - t_b",
  close(kin.blendProfile(5 - 1e-9).dbeta, kin.blendProfile(5 + 1e-9).dbeta, 1e-6) &&
  close(kin.blendProfile(15 - 1e-9).dbeta, kin.blendProfile(15 + 1e-9).dbeta, 1e-6));
const c0 = kin.circleTarget(0, kin.CIRCLE.omega);
check("circle start (0.8, 0.35), start velocity (0, 0.25)", vecClose(c0.xd, [0.8, 0.35, 0], 1e-12) && vecClose(r2(c0.dxd), [0, 0.25, 0], 1e-9));
const cq = kin.circleTarget(PI / 2, 1);
check("beta = pi/2 is on top of the circle (counter-clockwise on screen)", vecClose(cq.xd, [0.6, 0.55, 0], 1e-12));
// recorded xd of proj2 must match the circle
let worstXd = 0;
for (const i of idx) {
  if (run.t[i] < 0.02) continue;
  const target = kin.circleTarget(kin.CIRCLE.omega * run.t[i]).xd;
  worstXd = Math.max(worstXd, Math.hypot(target[0] - run.xd[0][i], target[1] - run.xd[1][i]));
}
check("proj2 recorded xd follows circleTarget (within 1 mm, t rounded)", worstXd < 1e-3, (worstXd * 1000).toFixed(3) + " mm");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
