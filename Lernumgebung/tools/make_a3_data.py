"""Builds data/a3_servo.json from the simulator log of Assignment 3.

Source: ../Assignment3/plotting/data/servo_cv.log (one line per image of the vision loop, 10 Hz)
Run:    python tools/make_a3_data.py
"""
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "Assignment3", "plotting", "data", "servo_cv.log")
OUT = os.path.join(HERE, "..", "data", "a3_servo.json")

# times (simulator clock) at which the plane was moved, and its centre in metres
PLANE_STEPS = [
    (None, [-0.10, -1.00, 0.00], "Farbe gewählt", "colour selected"),
    (38.304, [0.20, -1.00, 0.00], "Ebene 0,3 m zur Seite", "plane 0.3 m to the side"),
    (44.301, [0.20, -1.00, 0.20], "Ebene 0,2 m nach oben", "plane 0.2 m up"),
    (50.298, [0.20, -1.40, 0.20], "Ebene 0,4 m weiter weg", "plane 0.4 m further away"),
    (57.294, [0.20, -2.00, 0.20], "Ebene 1,0 m weiter weg", "plane 1.0 m further away"),
    (64.290, [0.20, -1.00, 0.20], "Ebene zurück", "plane back"),
]

pattern = re.compile(
    r"w=[\d.]+ ([\d.]+) found=(\d) u=([\d.-]+) v=([\d.-]+) r=([\d.-]+) dof=7 x=((?:[\d.-]+ ){7})(?:cmd=goto ((?:[\d.-]+ ?){7}))?")

rows = []
for line in open(SRC, encoding="utf-8"):
    m = pattern.match(line)
    if not m:
        continue
    t, found, u, v, r = float(m.group(1)), int(m.group(2)), float(m.group(3)), float(m.group(4)), float(m.group(5))
    x = [float(a) for a in m.group(6).split()]
    cmd = [float(a) for a in m.group(7).split()] if m.group(7) else None
    rows.append((t, found, u, v, r, x, cmd))

t_start = rows[0][0]
data = {
    "name": "a3_servo",
    "title": "Visual Servoing im Simulator (Ebene wird fünfmal verschoben)",
    "dt": 0.1,
    "n": len(rows),
    "desired": {"u": 160, "v": 120, "d": 55},
    "workspaceRadius": 0.85,
    "t": [], "found": [], "u": [], "v": [], "d": [],
    "x": [[], [], []], "quat": [[], [], [], []], "target": [[], [], []],
    "limited": [], "distance": [], "events": [],
}
for t, found, u, v, r, x, cmd in rows:
    data["t"].append(round(t - t_start, 3))
    data["found"].append(found)
    data["u"].append(u if found else None)
    data["v"].append(v if found else None)
    data["d"].append(round(2 * r, 2) if found else None)
    for k in range(3):
        data["x"][k].append(x[k])
        data["target"][k].append(cmd[k] if cmd else x[k])
    for k in range(4):
        data["quat"][k].append(x[3 + k])
    target = cmd[:3] if cmd else x[:3]
    data["limited"].append(1 if cmd and math.sqrt(sum(a * a for a in target)) > 0.8499 else 0)
    data["distance"].append(round(math.sqrt(sum(a * a for a in x[:3])), 4))
for t, plane, de, en in PLANE_STEPS:
    data["events"].append({"t": 0.0 if t is None else round(t - t_start, 2), "plane": plane, "de": de, "en": en})

with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
print("written", os.path.normpath(OUT), "images:", len(rows), "found:", sum(data["found"]),
      "limited:", sum(data["limited"]), "duration: %.1f s" % data["t"][-1], "size: %d kB" % (os.path.getsize(OUT) // 1024))
