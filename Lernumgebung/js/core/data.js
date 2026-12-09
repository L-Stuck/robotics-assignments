// Loads the simulator recordings from data/ (see ARCHITEKTUR.md "Daten" and API.md "data").
import { fetchRetry } from "./net.js";

const cache = new Map();
let indexPromise = null;

const BASE = new URL("../../data/", import.meta.url);

// List of all recordings: [{ name, title, kind, group, kp, kv, dt, n, tEnd, file }]
export function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetchRetry(new URL("index.json", BASE)).then((r) => {
      if (!r.ok) throw new Error("data/index.json: HTTP " + r.status);
      return r.json();
    });
    indexPromise.catch(() => (indexPromise = null));
  }
  return indexPromise.then((d) => d.runs);
}

// loadRun("proj2") -> Promise<Run>, cached
export function loadRun(name) {
  if (!cache.has(name)) {
    const p = fetchRetry(new URL(name + ".json", BASE))
      .then((r) => {
        if (!r.ok) throw new Error("data/" + name + ".json: HTTP " + r.status);
        return r.json();
      })
      .then((raw) => makeRun(raw));
    p.catch(() => cache.delete(name));
    cache.set(name, p);
  }
  return cache.get(name);
}

const SIGNALS = ["q", "dq", "qd", "tau", "x", "dx", "xd"];

function makeRun(raw) {
  const t = raw.t;
  const n = t.length;
  // t = 0 is the start of the motion; xd is 0 before (not set yet)
  const xdValid = (i) => !(raw.xd[0][i] === 0 && raw.xd[1][i] === 0);

  const run = Object.assign({}, raw, {
    tStart: t[0],
    tEnd: t[n - 1],

    // index of the last sample with t[i] <= time (clamped)
    indexAt(time) {
      if (time <= t[0]) return 0;
      if (time >= t[n - 1]) return n - 1;
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (t[mid] <= time) lo = mid;
        else hi = mid;
      }
      return lo;
    },

    // index of the sample closest to time
    nearestIndex(time) {
      const i = run.indexAt(time);
      if (i < n - 1 && Math.abs(t[i + 1] - time) < Math.abs(t[i] - time)) return i + 1;
      return i;
    },

    // all signals at sample i: { t, q: [3], dq, qd, tau, x, dx, xd }
    at(i) {
      const s = { t: t[i], i };
      for (const k of SIGNALS) s[k] = [raw[k][0][i], raw[k][1][i], raw[k][2][i]];
      return s;
    },

    // all signals at time `time`, linearly interpolated
    sample(time) {
      const i = run.indexAt(time);
      const j = Math.min(i + 1, n - 1);
      const w = j === i ? 0 : Math.min(1, Math.max(0, (time - t[i]) / (t[j] - t[i])));
      const s = { t: Math.min(Math.max(time, t[0]), t[n - 1]), i };
      for (const k of SIGNALS) s[k] = [0, 1, 2].map((r) => raw[k][r][i] * (1 - w) + raw[k][r][j] * w);
      if (!xdValid(i) || !xdValid(j)) s.xd = [NaN, NaN, NaN];
      return s;
    },

    // position error |x - xd| (x and y only) in m at sample i, NaN before the start
    error(i) {
      if (!xdValid(i)) return NaN;
      return Math.hypot(raw.x[0][i] - raw.xd[0][i], raw.x[1][i] - raw.xd[1][i]);
    },

    // error components x - xd at sample i: [ex, ey, ealpha], NaN before the start
    errorVec(i) {
      if (!xdValid(i)) return [NaN, NaN, NaN];
      return [0, 1, 2].map((r) => raw.x[r][i] - raw.xd[r][i]);
    },

    // whole error curve |x - xd| as an array (for plots)
    errorSeries() {
      const e = new Array(n);
      for (let i = 0; i < n; i++) e[i] = run.error(i);
      return e;
    },

    // joint error q - qd of joint j (0..2) as an array
    jointErrorSeries(j) {
      return raw.q[j].map((v, i) => v - raw.qd[j][i]);
    },

    // row r of a signal, e.g. run.series("tau", 0); with { from, to } only that time window
    series(signal, r, { from = -Infinity, to = Infinity } = {}) {
      const ys = raw[signal][r];
      if (from === -Infinity && to === Infinity) return { x: t, y: ys };
      const i0 = run.indexAt(from), i1 = run.indexAt(to);
      return { x: t.slice(i0, i1 + 1), y: ys.slice(i0, i1 + 1) };
    },

    // joint angles at time `time` (interpolated), for robot.setJoints
    qAt(time) {
      return run.sample(time).q;
    },

    // RMS and max of |x - xd| for t in [from, to]
    errorStats(from = 0, to = Infinity) {
      let sum = 0, max = 0, count = 0;
      for (let i = 0; i < n; i++) {
        if (t[i] < from || t[i] > to) continue;
        const e = run.error(i);
        if (Number.isNaN(e)) continue;
        sum += e * e;
        max = Math.max(max, e);
        count++;
      }
      return { rms: count ? Math.sqrt(sum / count) : NaN, max, count };
    },

    // largest |tau_j| for t in [from, to]
    maxTorque(j, from = -Infinity, to = Infinity) {
      let m = 0;
      for (let i = 0; i < n; i++) if (t[i] >= from && t[i] <= to) m = Math.max(m, Math.abs(raw.tau[j][i]));
      return m;
    },
  });
  return run;
}
