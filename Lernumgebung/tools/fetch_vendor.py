"""Downloads three.js and KaTeX once into ../vendor, so that the learning environment works offline.

Run from this folder:  python fetch_vendor.py
Source: cdn.jsdelivr.net, fixed versions three@0.160.0 and katex@0.16.9.
"""
import os
import posixpath
import re
import urllib.request

CDN = "https://cdn.jsdelivr.net/npm/"
VENDOR = os.path.join("..", "vendor")
THREE = "three@0.160.0/"
KATEX = "katex@0.16.9/dist/"
total = 0


def fetch(url_path, local_path):
    """Downloads CDN/url_path to vendor/local_path (once) and returns the bytes."""
    global total
    target = os.path.join(VENDOR, *local_path.split("/"))
    if os.path.exists(target):
        return open(target, "rb").read()
    with urllib.request.urlopen(CDN + url_path, timeout=60) as response:
        data = response.read()
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "wb") as f:
        f.write(data)
    total += len(data)
    print("%9d Bytes  vendor/%s" % (len(data), local_path))
    return data


# three.js core and the add-ons used by js/core/robot3d.js, including the files they import themselves
fetch(THREE + "build/three.module.js", "three/build/three.module.js")
todo = ["examples/jsm/controls/OrbitControls.js", "examples/jsm/lines/Line2.js",
        "examples/jsm/lines/LineMaterial.js", "examples/jsm/lines/LineGeometry.js"]
done = set()
while todo:
    path = todo.pop()
    if path in done:
        continue
    done.add(path)
    source = fetch(THREE + path, "three/" + path).decode("utf-8")
    for relative in re.findall(r"""from\s+['"](\.{1,2}/[^'"]+)['"]""", source):
        todo.append(posixpath.normpath(posixpath.join(posixpath.dirname(path), relative)))

# KaTeX: module, style sheet and the woff2 fonts the style sheet refers to
fetch(KATEX + "katex.mjs", "katex/katex.mjs")
css = fetch(KATEX + "katex.min.css", "katex/katex.min.css").decode("utf-8")
for font in sorted(set(re.findall(r"url\((fonts/[^)]+\.woff2)\)", css))):
    fetch(KATEX + font, "katex/" + font)

print("neu geladen: %.2f MB" % (total / 1e6))
