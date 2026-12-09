// Tests for js/core/vision.js. Run: node tools/test_vision.mjs
// The strongest check: controlStep must reproduce the commands that the C++ code sent in the simulator.
import { readFileSync } from "node:fs";
import * as V from "../js/core/vision.js";

let failed = 0, count = 0;
function check(name, value, limit) {
  count++;
  const ok = Math.abs(value) <= limit;
  if (!ok) failed++;
  if (!ok || process.argv.includes("-v")) console.log((ok ? "ok   " : "FAIL ") + name + "  " + value.toExponential(3) + " (limit " + limit + ")");
}

// inverse
{
  const J = V.imageJacobian(40, -25, 0.7);
  const P = V.matmul3(J, V.inv3(J));
  let e = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) e = Math.max(e, Math.abs(P[i][j] - (i === j ? 1 : 0)));
  check("J * inv(J) = I", e, 1e-12);
}
// Jacobian against a numeric derivative (camera moves by h -> point moves by -h)
for (const p of [[0, 0, 0.6], [0.15, -0.1, 0.8], [-0.2, 0.12, 1.1]]) {
  const s0 = V.circleFeature(p);
  const J = V.imageJacobian(s0[0], s0[1], p[2]);
  const h = 1e-6;
  let e = 0;
  for (let c = 0; c < 3; c++) {
    const a = p.slice(), b = p.slice();
    a[c] -= h; b[c] += h;
    const sa = V.circleFeature(a), sb = V.circleFeature(b);
    for (let r = 0; r < 3; r++) e = Math.max(e, Math.abs((sa[r] - sb[r]) / (2 * h) - J[r][c]) / (1 + Math.abs(J[r][c])));
  }
  check("Jacobian numeric at " + p, e, 1e-6);
}
// frames
{
  const z = V.eeToBase(V.WALL_QUAT, [0, 0, 1]);
  check("wall pose: Z_ee = -y", Math.abs(z[0]) + Math.abs(z[1] + 1) + Math.abs(z[2]), 1e-12);
  const xc = V.eeToBase(V.WALL_QUAT, V.cameraToEE([1, 0, 0]));
  check("wall pose: X_cam = -x base", Math.abs(xc[0] + 1) + Math.abs(xc[1]) + Math.abs(xc[2]), 1e-12);
  const yc = V.eeToBase(V.WALL_QUAT, V.cameraToEE([0, 1, 0]));
  check("wall pose: Y_cam = -z base", Math.abs(yc[0]) + Math.abs(yc[1]) + Math.abs(yc[2] + 1), 1e-12);
  const q = V.quatFromAxisAngle([0, 0, 1], Math.PI / 2);
  const r = V.eeToBase(q, [1, 0, 0]);
  check("axis-angle: 90 deg about z turns x into y", Math.abs(r[0]) + Math.abs(r[1] - 1) + Math.abs(r[2]), 1e-12);
  check("depth 55 px", V.depthFromDiameter(55) - 0.625, 1e-9);
  check("depth 0 px", V.depthFromDiameter(0), 0);
  const lim = V.limitToSphere([0.3, -0.9, 0.2]);
  check("limit: on the sphere", V.norm(lim.p) - 0.85, 1e-12);
}

// recording: reproduce the commands of the C++ code
const raw = JSON.parse(readFileSync(new URL("../data/a3_servo.json", import.meta.url), "utf8"));
let worstCmd = 0, sumCmd = 0, worstObs = 0, nCmd = 0, nObs = 0, nLimited = 0;
const planeAt = (t) => {
  let p = raw.events[0].plane;
  for (const e of raw.events) if (e.t <= t) p = e.plane;
  return p;
};
for (let i = 0; i < raw.n; i++) {
  if (!raw.found[i]) continue;
  const x = [raw.x[0][i], raw.x[1][i], raw.x[2][i]];
  const quat = [raw.quat[0][i], raw.quat[1][i], raw.quat[2][i], raw.quat[3][i]];
  const r = V.controlStep({ circle: { u: raw.u[i], v: raw.v[i], d: raw.d[i] }, x, quat });
  const tgt = [raw.target[0][i], raw.target[1][i], raw.target[2][i]];
  const e = Math.max(...r.target.map((v, k) => Math.abs(v - tgt[k])));
  worstCmd = Math.max(worstCmd, e);
  sumCmd += e;
  nCmd++;
  if (r.limited) nLimited++;
  if (r.limited !== !!raw.limited[i] && Math.abs(V.norm(tgt) - 0.85) > 2e-4) check("limited flag at image " + i, 1, 0);
  // world model: only where the scene is at rest (2 s after a plane step)
  const t = raw.t[i];
  const sinceStep = Math.min(...raw.events.map((ev) => (t >= ev.t ? t - ev.t : Infinity)));
  if (sinceStep > 2.5) {
    const o = V.observeCircle(x, quat, planeAt(t));
    worstObs = Math.max(worstObs, Math.abs(o.u - raw.u[i]), Math.abs(o.v - raw.v[i]), Math.abs(o.d - raw.d[i]));
    nObs++;
  }
}
// log values are rounded (u, v, r to 0.1 px, x to 0.1 mm). For a small circle 0.1 px in the radius
// already changes the step by more than 1 mm, so the worst case is larger than the mean.
check("commands of the recording reproduced (" + nCmd + " images), worst [m]", worstCmd, 2.5e-3);
check("commands of the recording reproduced, mean [m]", sumCmd / nCmd, 3e-4);
check("world model against the recording (" + nObs + " images at rest) [px]", worstObs, 6);
console.log("worst command difference: " + (worstCmd * 1000).toFixed(2) + " mm, worst model difference: " + worstObs.toFixed(1) + " px, limited images: " + nLimited);

// closed loop with the ideal robot converges to the ideal position
{
  const sim = V.simulate({ duration: 6 });
  const last = sim.t.length - 1;
  check("simulate: u -> 160", sim.u[last] - 160, 0.5);
  check("simulate: v -> 120", sim.v[last] - 120, 0.5);
  check("simulate: d -> 55", sim.d[last] - 55, 0.5);
  const ideal = V.idealPosition();
  check("simulate: position -> idealPosition", V.norm(V.sub(sim.x[last], ideal)), 2e-3);
  const far = V.simulate({ duration: 8, plane: [0.2, -2.0, 0.2] });
  check("simulate: far plane stays inside the sphere", Math.max(...far.distance) - 0.85, 1e-9);
}

console.log(failed ? failed + " of " + count + " checks FAILED" : "all " + count + " checks passed");
process.exit(failed ? 1 : 0);
