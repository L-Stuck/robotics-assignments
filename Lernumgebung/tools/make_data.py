"""Converts the simulator recordings of assignment 2 into compact JSON files for the browser.

Run from this folder:  python make_data.py
Input : ../../Assignment2/build/*.mat  (columns: time q(3) dq(3) qd(3) tau(3) x(3) dx(3) xd(3))
Output: ../data/<name>.json and ../data/index.json
"""
import json
import os

import numpy as np

SRC = os.path.join("..", "..", "Assignment2", "build")
DST = os.path.join("..", "data")
STEP = 5          # keep every 5th sample: 500 Hz -> 100 Hz
PRE = 0.5         # seconds kept before the start of the motion

RUNS = [
    # name, file, kind, title, gains (kp, kv), note
    ("proj1", "proj1_final.mat", "joint", "proj1: Spline zum Kreisstart", "3000/1350/300", "245/70/21", ""),
    ("proj2", "proj2_final.mat", "task", "proj2: Kreis, konstante Geschwindigkeit", "8000/8000/200", "280/280/10", ""),
    ("proj3", "proj3_final.mat", "task", "proj3: drei Kreise mit Parabolic Blends", "8000/8000/200", "280/280/10", ""),
    ("sweep_kp1000", "sweep_proj2/proj2_S1.mat", "task", "proj2 mit kp = 1000", "1000/1000/200", "100/100/10", "sweep"),
    ("sweep_kp2000", "sweep_proj2/proj2_S2.mat", "task", "proj2 mit kp = 2000", "2000/2000/200", "140/140/10", "sweep"),
    ("sweep_kp4000", "sweep_proj2/proj2_S3.mat", "task", "proj2 mit kp = 4000", "4000/4000/200", "200/200/10", "sweep"),
    ("sweep_kp8000", "sweep_proj2/proj2_S4.mat", "task", "proj2 mit kp = 8000", "8000/8000/200", "280/280/10", "sweep"),
    ("sweep_kp12000", "sweep_proj2/proj2_S6.mat", "task", "proj2 mit kp = 12000", "12000/12000/200", "350/350/10", "sweep"),
    ("bonus_line", "bonus/c5_line.mat", "task", "Bonus: Linie hin und zurueck", "8000/8000/200", "280/280/10", "bonus"),
    ("bonus_square", "bonus/c5_square.mat", "task", "Bonus: Quadrat", "8000/8000/200", "280/280/10", "bonus"),
    ("bonus_noise", "bonus/c5_noise.mat", "task", "Bonus: Kreis mit Drehmomentrauschen", "8000/8000/200", "280/280/10", "bonus"),
    ("bonus_gravity80", "bonus/c5_gravity80.mat", "task", "Bonus: Kreis mit 80 % von G", "8000/8000/200", "280/280/10", "bonus"),
]


def columns(a, digits):
    return [[round(float(v), digits) for v in a[:, k]] for k in range(a.shape[1])]


index = []
for name, fname, kind, title, kp, kv, group in RUNS:
    d = np.loadtxt(os.path.join(SRC, fname))
    t, q, dq, qd, tau, x, dx, xd = d[:, 0], d[:, 1:4], d[:, 4:7], d[:, 7:10], d[:, 10:13], d[:, 13:16], d[:, 16:19], d[:, 19:22]
    if kind == "task":
        # the motion starts with the first sample in which the desired position is set
        i0 = int(np.where(np.linalg.norm(xd[:, :2], axis=1) > 1e-6)[0][0])
    else:
        i0 = int(np.where(np.any(np.abs(np.diff(qd, axis=0)) > 1e-9, axis=1))[0][0])
    first = max(0, i0 - int(PRE / (t[1] - t[0])))
    sel = slice(first, None, STEP)
    tt = t[sel] - t[i0]
    out = {
        "name": name, "title": title, "kind": kind, "group": group, "kp": kp, "kv": kv,
        "dt": round(float(tt[1] - tt[0]), 4), "n": int(len(tt)),
        "note": "t = 0 ist der Start der Bewegung. Winkel in rad, Momente in Nm, x = (x, y, alpha) im Simulatorframe in m und rad. "
                "xd ist vor dem Start 0 (noch nicht gesetzt).",
        "t": [round(float(v), 3) for v in tt],
        "q": columns(q[sel], 5), "dq": columns(dq[sel], 4), "qd": columns(qd[sel], 5),
        "tau": columns(tau[sel], 2), "x": columns(x[sel], 5), "dx": columns(dx[sel], 4), "xd": columns(xd[sel], 5),
    }
    path = os.path.join(DST, name + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    index.append({k: out[k] for k in ("name", "title", "kind", "group", "kp", "kv", "dt", "n")} | {"tEnd": out["t"][-1], "file": name + ".json"})
    print("%-16s %5d Werte, t = %.2f ... %.2f s, %4d kB" % (name, out["n"], out["t"][0], out["t"][-1], os.path.getsize(path) // 1024))

with open(os.path.join(DST, "index.json"), "w", encoding="utf-8") as f:
    json.dump({"runs": index, "signals": {
        "t": "Zeit [s]", "q": "Gelenkwinkel [rad], 3 Reihen", "dq": "Gelenkgeschwindigkeit [rad/s]", "qd": "Soll-Gelenkwinkel [rad]",
        "tau": "Drehmoment [Nm]", "x": "Ist-Position (x, y, alpha)", "dx": "Ist-Geschwindigkeit", "xd": "Soll-Position (x, y, alpha)"}}, f, indent=1)
print("index.json geschrieben")
