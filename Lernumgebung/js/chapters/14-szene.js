// Point features for chapter 14 (task B1): pinhole projection, point Jacobian of the tutorial,
// camera motion and the small linear algebra that is needed for 6 x 6 and 8 x 6 systems.
// Camera frame as in the tutorial: x right, y down, z along the optical axis. Image values in the
// feature frame (origin in the image centre), lengths in metres.

export const CAM = Object.freeze({ f: 320, width: 320, height: 240 });

// example scenes (points on a plane 0.5 m in front of the camera). In the triangle P3 lies above the
// line P1-P2 and the optical axis below it, so det J only becomes 0 when P3 reaches the line.
export const SCENES = Object.freeze({
  one: [[0.04, -0.03, 0.5]],
  three: [[-0.08, -0.02, 0.5], [0.08, -0.02, 0.5], [0.0, -0.1, 0.5]],
  four: [[-0.05, -0.05, 0.5], [0.05, -0.05, 0.5], [0.05, 0.05, 0.5], [-0.05, 0.05, 0.5]],
});
export const DOF_NAMES = ["v_x", "v_y", "v_z", "\\omega_x", "\\omega_y", "\\omega_z"];
export const DOF_PLAIN = ["vₓ", "v_y", "v_z", "ωₓ", "ω_y", "ω_z"];

export const clonePoints = (pts) => pts.map((p) => p.slice());

// s_u = f q_x / q_z, s_v = f q_y / q_z
export function project(q, f = CAM.f) {
  return [(f * q[0]) / q[2], (f * q[1]) / q[2]];
}

// two rows of the point Jacobian (tutorial), columns (v_x, v_y, v_z, w_x, w_y, w_z)
export function pointJacobian(q, f = CAM.f) {
  const [su, sv] = project(q, f);
  const z = q[2];
  return [
    [-f / z, 0, su / z, (su * sv) / f, -(f * f + su * su) / f, sv],
    [0, -f / z, sv / z, (f * f + sv * sv) / f, -(su * sv) / f, -su],
  ];
}

// n points -> 2n x 6
export function stackJacobian(points, f = CAM.f) {
  return points.flatMap((q) => pointJacobian(q, f));
}

// the camera moves with p = (v, w) for dt: every point moves with q' = -w x q - v (tutorial)
export function moveCamera(points, p, dt) {
  const [vx, vy, vz, wx, wy, wz] = p;
  return points.map(([x, y, z]) => [
    x + dt * (-(wy * z - wz * y) - vx),
    y + dt * (-(wz * x - wx * z) - vy),
    z + dt * (-(wx * y - wy * x) - vz),
  ]);
}

// ---------------------------------------------------------------------------
// linear algebra
// ---------------------------------------------------------------------------
export const matVec = (A, x) => A.map((row) => row.reduce((s, a, j) => s + a * x[j], 0));
export const transpose = (A) => A[0].map((_, j) => A.map((row) => row[j]));
export const matMul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
export const vnorm = (v) => Math.sqrt(v.reduce((s, a) => s + a * a, 0));

// determinant of a square matrix (Gaussian elimination with partial pivoting)
export function det(A) {
  const M = A.map((r) => r.slice());
  const n = M.length;
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (M[p][c] === 0) return 0;
    if (p !== c) {
      [M[p], M[c]] = [M[c], M[p]];
      d = -d;
    }
    d *= M[c][c];
    for (let r = c + 1; r < n; r++) {
      const k = M[r][c] / M[c][c];
      for (let j = c; j < n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return d;
}

// solve A x = b for a square A; null if A is (numerically) singular
export function solve(A, b) {
  const n = A.length;
  const M = A.map((r, i) => [...r, b[i]]);
  const scaleRef = Math.max(...A.map((r) => Math.max(...r.map(Math.abs)))) || 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12 * scaleRef) return null;
    [M[p], M[c]] = [M[c], M[p]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// least squares with the pseudoinverse J+ = (J^T J)^-1 J^T (normal equations)
export function leastSquares(J, s) {
  const Jt = transpose(J);
  return solve(matMul(Jt, J), matVec(Jt, s));
}

// Gaussian random numbers from a seeded generator (repeatable demonstrations)
export function makeRandom(seed = 1) {
  let state = seed >>> 0 || 1;
  const uniform = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}
