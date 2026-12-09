// 3D view of the planar 3-DOF Puma (one shared instance, see API.md "RobotView").
// All public coordinates are in the frame of a model ("sheet" = Fig. 1, y down; "sim" = simulator, y up).
// Rendering happens on demand: nothing is drawn while nothing changes.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import * as kin from "./kinematics.js";
import { COLORS, themed, themeColors, onThemeChange, currentTheme } from "./colors.js";

// Segments of the drawn arm: [from point, to point, link index 0..2] (indices into MODELS[m].points(q))
const SEGMENTS = {
  sheet: [[0, 1, 0], [1, 2, 1], [2, 3, 2]],
  sim: [[0, 1, 0], [1, 2, 1], [2, 3, 1], [3, 4, 2]],
};

const SIZE = {
  jointRadius: 0.036,
  jointDepth: 0.085,
  linkRadius: 0.021,
  eeRadius: 0.02,
  axisLength: 0.13,
  arrowShaft: 0.0055,
  arrowHead: 0.017,
  arrowHeadLength: 0.042,
  marker: 0.014,
};

const GROUND_Y = -0.62;

// the area shown by the camera presets (simulator frame, y up)
const DEFAULT_BOX = { min: [-0.45, -0.66], max: [1.05, 1.0], frame: "sim" };

function lighten(hex, amount) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color("#ffffff"), amount);
  return c;
}

// Theme: every material keeps the colour the chapter asked for (light theme value) in userData.src
// and shows themed(src); neutral parts keep a token of themeColors() in userData.themeToken.
// _applyTheme() repaints all of them when the theme changes.
function paint(material, src) {
  material.userData.src = src;
  material.color.set(themed(src));
  return material;
}
function paintToken(material, token) {
  material.userData.themeToken = token;
  material.color.set(themeColors()[token]);
  return material;
}

function v3(a) {
  return new THREE.Vector3(a[0], a[1], a[2]);
}

function easeInOut(x) {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

// "x_0" -> x<sub>0</sub>, "J_1" -> J<sub>1</sub>; other text is escaped
export function labelHtml(text) {
  const s = escapeHtml(text);
  return s.replace(/_\{([^}]*)\}|_(\w+)/g, (_, a, b) => "<sub>" + (a !== undefined ? a : b) + "</sub>");
}

// ---------------------------------------------------------------------------
// HTML labels on top of the canvas
// ---------------------------------------------------------------------------
class LabelLayer {
  constructor(parent) {
    this.root = document.createElement("div");
    this.root.className = "rv-labels";
    parent.appendChild(this.root);
    this.items = new Set();
  }

  add(text, { color = COLORS.text, offset = [6, -6], className = "", html = false } = {}) {
    const el = document.createElement("div");
    el.className = "rv-label " + className;
    el.innerHTML = html ? text : labelHtml(text);
    this.root.appendChild(el);
    const item = { el, pos: new THREE.Vector3(), offset, visible: true, src: color };
    this.setColor(item, color);
    this.items.add(item);
    return item;
  }

  setColor(item, color) {
    item.src = color;
    item.el.style.color = themed(color);
  }

  recolor() {
    for (const it of this.items) it.el.style.color = themed(it.src);
  }

  remove(item) {
    if (!item) return;
    item.el.remove();
    this.items.delete(item);
  }

  update(camera, width, height) {
    const p = new THREE.Vector3();
    for (const it of this.items) {
      p.copy(it.pos).project(camera);
      const show = it.visible && p.z < 1 && p.z > -1;
      it.el.style.display = show ? "" : "none";
      if (!show) continue;
      const x = (p.x * 0.5 + 0.5) * width + it.offset[0];
      const y = (-p.y * 0.5 + 0.5) * height + it.offset[1];
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(0, -100%)`;
    }
  }
}

// ---------------------------------------------------------------------------
// RobotView
// ---------------------------------------------------------------------------
export class RobotView {
  constructor(container, { toolbar = true } = {}) {
    this.container = container;
    container.classList.add("rv-root");

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(themeColors().bg);
    this.canvas = this.renderer.domElement;
    this.canvas.className = "rv-canvas";
    container.appendChild(this.canvas);

    this.labels = new LabelLayer(container);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 60);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = false;
    this.controls.zoomSpeed = 0.8;
    this.controls.addEventListener("change", () => this.requestRender());

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa3ad, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(1.5, 2.5, 3.5);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.6);
    fill.position.set(-2, 0.5, -1.5);
    this.scene.add(fill);

    this.staticGroup = new THREE.Group();
    this.armGroup = new THREE.Group();
    this.ghostGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.frameGroup = new THREE.Group();
    this.scene.add(this.staticGroup, this.armGroup, this.ghostGroup, this.overlayGroup, this.frameGroup);

    this._lineMaterials = new Set();
    this._items = new Set();      // overlay items (arrows, paths, markers, arcs)
    this._listeners = new Set();
    this._frames = new Map();     // name -> { group, labels }
    this._model = "sheet";
    this._q = [0, 0, 0];
    this._anim = null;
    this._renderPending = false;
    this._highlight = null;
    this._ghost = null;
    this._trace = null;
    this._drag = null;
    this._dragEnabled = false;
    this._box = DEFAULT_BOX;
    this._view = "front";
    this._width = 1;
    this._height = 1;

    this._buildStatic();
    this._buildArm();
    if (toolbar) this._buildToolbar();
    this._setupDrag();

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(container);
    this._resize();
    this.setCamera("front");
    this._offTheme = onThemeChange(() => this._applyTheme());
  }

  // repaint background, grid, static parts, arm, overlays and labels for the current theme
  _applyTheme() {
    const T = themeColors();
    this.renderer.setClearColor(T.bg);
    this._buildGrid();
    this.scene.traverse((o) => {
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        if (m.userData.themeToken) m.color.set(T[m.userData.themeToken]);
        else if (m.userData.src !== undefined) {
          m.color.set(themed(m.userData.src));
          if (m.userData.baseColor) m.userData.baseColor = m.color.clone();
        }
      }
    });
    this.labels.recolor();
    if (this._highlight) this.highlight(this._highlight);
    this.render();
  }

  // -------------------------------------------------------------------------
  // basic state
  // -------------------------------------------------------------------------

  get model() {
    return this._model;
  }

  setModel(model) {
    if (!kin.MODELS[model]) throw new Error("RobotView.setModel: unknown model " + model);
    if (model === this._model) return;
    this._model = model;
    this._buildArm();
    if (this._ghost) this.setGhost(this._ghost.q, this._ghost.opts);
    this._updateBadge();
    this._updateDynamic();
    this.requestRender();
  }

  getJoints() {
    return this._q.slice();
  }

  // End effector pose (x, y, alpha) in the frame of the active model
  getEE() {
    return kin.MODELS[this._model].F(this._q);
  }

  // q in rad. { animate: true | false, duration: ms }. Returns a Promise that resolves when done.
  setJoints(q, { animate = false, duration = 600 } = {}) {
    const target = [q[0], q[1], q[2]].map(Number);
    if (this._anim) {
      this._anim.resolve();
      this._anim = null;
    }
    if (!animate) {
      this._applyJoints(target, "set");
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const from = this._q.slice();
      const start = performance.now();
      const anim = { resolve };
      this._anim = anim;
      const step = (now) => {
        if (this._anim !== anim) return;
        const x = Math.min(1, (now - start) / Math.max(1, duration));
        const e = easeInOut(x);
        this._applyJoints(from.map((a, i) => a + (target[i] - a) * e), "animate");
        if (x < 1) requestAnimationFrame(step);
        else {
          this._anim = null;
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  // cb(q, source) with source "set" | "animate" | "drag". Returns a function that removes the listener.
  // All listeners are removed by reset().
  onChange(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _applyJoints(q, source) {
    this._q = q.slice();
    this._updateArm();
    this._updateTrace();
    this._updateDynamic();
    this.requestRender();
    for (const cb of Array.from(this._listeners)) {
      try {
        cb(this._q.slice(), source);
      } catch (err) {
        console.error(err);
      }
    }
  }

  // Back to the defined default state (called by the app before every step):
  // model "sheet", q = 0, front view, no frames, no overlays, no ghost, no trace,
  // no highlight, dragging off, grid on, all onChange listeners removed.
  reset() {
    if (this._anim) {
      this._anim.resolve();
      this._anim = null;
    }
    this._listeners.clear();
    this.clearOverlays();
    this.setGhost(null);
    this.setTrace(false);
    this.highlight(null);
    this.hideFrames();
    this.enableDrag(false);
    this.setGrid(true);
    this._model = null;
    this.setModel("sheet");
    this._q = [0, 0, 0];
    this._updateArm();
    this._box = DEFAULT_BOX;
    this.setCamera("front");
    this.requestRender();
  }

  // -------------------------------------------------------------------------
  // rendering
  // -------------------------------------------------------------------------

  requestRender() {
    if (this._renderPending) return;
    this._renderPending = true;
    requestAnimationFrame(() => {
      this._renderPending = false;
      this.render();
    });
  }

  render() {
    if (this._width < 2 || this._height < 2) return;
    this.renderer.render(this.scene, this.camera);
    this.labels.update(this.camera, this._width, this._height);
  }

  _resize() {
    const r = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    if (w === this._width && h === this._height) return;
    this._width = w;
    this._height = h;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const m of this._lineMaterials) m.resolution.set(w, h);
    if (!this._userMovedCamera) this.setCamera(this._view);
    // setSize clears the canvas: draw now (ResizeObserver runs before paint), so dragging a divider does not flicker
    this._renderPending = false;
    this.render();
  }

  // -------------------------------------------------------------------------
  // camera
  // -------------------------------------------------------------------------

  // "front": looking straight at the plane like Fig. 1; "iso": from the front right above
  setCamera(name = "front") {
    this._view = name;
    const min = kin.toScene(this._box.frame, this._box.min);
    const max = kin.toScene(this._box.frame, this._box.max);
    const x0 = Math.min(min[0], max[0]), x1 = Math.max(min[0], max[0]);
    const y0 = Math.min(min[1], max[1]), y1 = Math.max(min[1], max[1]);
    const center = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const halfH = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / this.camera.aspect) * 1.06;
    const dist = halfH / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dir = name === "iso" ? new THREE.Vector3(0.62, 0.42, 1).normalize() : new THREE.Vector3(0, 0, 1);
    this.camera.position.copy(center).addScaledVector(dir, dist * (name === "iso" ? 1.08 : 1));
    this.camera.up.set(0, 1, 0);
    this.controls.target.copy(center);
    this.camera.lookAt(center);
    this.controls.update();
    this._userMovedCamera = false;
    this.requestRender();
  }

  // Show a rectangular area (model coordinates of the active model), e.g. the circle of part C.
  // fitView() without arguments goes back to the default area.
  fitView(min, max, view = this._view) {
    this._box = min && max ? { min, max, frame: this._model } : DEFAULT_BOX;
    this.setCamera(view);
  }

  // -------------------------------------------------------------------------
  // static scene and arm
  // -------------------------------------------------------------------------

  // grid in the plane of the arm (0.1 m cells), slightly behind the arm; rebuilt when the theme changes
  _buildGrid() {
    const T = themeColors();
    const old = this.grid;
    const grid = new THREE.GridHelper(3.2, 32, T.grid3dMajor, T.grid3dMinor);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(0.2, 0.2, -0.065);
    grid.material.transparent = true;
    grid.material.opacity = 0.75;
    grid.material.depthWrite = false;
    if (old) {
      grid.visible = old.visible;
      this.staticGroup.remove(old);
      old.geometry.dispose();
      old.material.dispose();
    }
    this.grid = grid;
    this.staticGroup.add(grid);
  }

  _buildStatic() {
    const g = this.staticGroup;
    this._buildGrid();

    const mat = paintToken(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 }), "metal");
    const darker = paintToken(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15 }), "metalDark");
    // pedestal behind joint 1
    const colH = -0.06 - GROUND_Y;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, colH, 40), mat);
    column.position.set(0, GROUND_Y + colH / 2, -0.13);
    g.add(column);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.04, 48), darker);
    foot.position.set(0, GROUND_Y + 0.02, -0.13);
    g.add(foot);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.11, 40), mat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0, -0.1);
    g.add(head);
    // ground plate
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 64),
      paintToken(new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.8 }), "ground")
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, GROUND_Y, -0.13);
    g.add(ground);
  }

  // builds meshes for one arm; returns { joints[3], segments[], ee, materials[] }
  _makeArm(group, { ghost = false, color = null, opacity = 1 } = {}) {
    disposeChildren(group);
    const model = this._model;
    const mk = (hex, light) => {
      const m = new THREE.MeshStandardMaterial({
        roughness: 0.45,
        metalness: 0.08,
        transparent: ghost,
        opacity: ghost ? opacity : 1,
        depthWrite: !ghost,
      });
      const src = ghost ? color || COLORS.desired : light !== undefined ? "#" + lighten(hex, light).getHexString() : hex;
      paint(m, typeof src === "string" ? src : "#" + new THREE.Color(src).getHexString());
      m.userData.baseColor = m.color.clone();
      return m;
    };
    const joints = [0, 1, 2].map((i) => {
      const geo = new THREE.CylinderGeometry(SIZE.jointRadius, SIZE.jointRadius, SIZE.jointDepth, 40);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mk(COLORS.joint[i]));
      mesh.userData.joint = i;
      mesh.userData.kind = "joint";
      group.add(mesh);
      return mesh;
    });
    const segments = SEGMENTS[model].map(([a, b, link]) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(SIZE.linkRadius, SIZE.linkRadius, 1, 24), mk(COLORS.joint[link], 0.55));
      mesh.userData = { kind: "link", joint: link, a, b };
      group.add(mesh);
      return mesh;
    });
    // round knuckles where two segments of the same link meet (elbow offset of the simulator model)
    const m = kin.MODELS[model];
    const knuckles = [];
    for (let i = 1; i < m.eeIndex; i++) {
      if (m.jointIndex.includes(i)) continue;
      const link = SEGMENTS[model].find((s) => s[1] === i)[2];
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(SIZE.linkRadius, 20, 14), mk(COLORS.joint[link], 0.55));
      mesh.userData = { kind: "link", joint: link, point: i };
      group.add(mesh);
      knuckles.push(mesh);
    }
    const ee = new THREE.Mesh(new THREE.SphereGeometry(SIZE.eeRadius, 24, 16), mk(COLORS.ee));
    ee.userData = { kind: "ee", joint: 2 };
    group.add(ee);
    return { joints, segments: segments.concat(knuckles), ee, model };
  }

  _buildArm() {
    this.arm = this._makeArm(this.armGroup);
    this._updateArm();
    if (this._highlight) this.highlight(this._highlight);
  }

  _poseArm(arm, q) {
    const m = kin.MODELS[arm.model];
    const pts = m.points(q).map((p) => kin.toScene(arm.model, p));
    m.jointIndex.forEach((pi, i) => arm.joints[i].position.set(pts[pi][0], pts[pi][1], 0));
    for (const seg of arm.segments) {
      if (seg.userData.point !== undefined) {
        const P = pts[seg.userData.point];
        seg.position.set(P[0], P[1], 0);
        continue;
      }
      const A = pts[seg.userData.a], B = pts[seg.userData.b];
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const len = Math.hypot(dx, dy);
      seg.position.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0);
      seg.rotation.set(0, 0, Math.atan2(dy, dx) - Math.PI / 2);
      seg.scale.set(1, Math.max(len, 1e-4), 1);
    }
    const E = pts[m.eeIndex];
    arm.ee.position.set(E[0], E[1], 0);
  }

  _updateArm() {
    if (this.arm) this._poseArm(this.arm, this._q);
  }

  // -------------------------------------------------------------------------
  // toolbar and badge
  // -------------------------------------------------------------------------

  _buildToolbar() {
    const bar = document.createElement("div");
    bar.className = "rv-toolbar";
    const add = (label, title, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.title = title;
      b.addEventListener("click", fn);
      bar.appendChild(b);
      return b;
    };
    add("Vorne", "Ansicht wie Fig. 1: gerade auf die Ebene des Arms", () => this.setCamera("front"));
    add("Schräg", "Schräge Ansicht, zeigt auch die z-Achsen", () => this.setCamera("iso"));
    this.container.appendChild(bar);
    this.badge = document.createElement("div");
    this.badge.className = "rv-badge";
    this.container.appendChild(this.badge);
    this.controls.addEventListener("start", () => (this._userMovedCamera = true));
    this._updateBadge();
  }

  _updateBadge() {
    if (!this.badge) return;
    this.badge.textContent =
      this._model === "sim" ? "Modell: Simulator (y nach oben)" : "Modell: Aufgabenblatt, Fig. 1 (y nach unten)";
  }

  setGrid(on) {
    this.grid.visible = !!on;
    this.requestRender();
  }

  // -------------------------------------------------------------------------
  // frames
  // -------------------------------------------------------------------------

  // name: "world" (frame of the active model), "sim" (simulator frame), "0", "1", "2", "3", "E" (DH frames of Fig. 1)
  // The DH frames always use the sheet model; with setModel("sim") they do not sit on the drawn arm.
  showFrame(name, on = true, { length = SIZE.axisLength, showZ = true } = {}) {
    const key = name === "world" ? (this._model === "sim" ? "sim" : "0") : String(name);
    if (!["sim", "0", "1", "2", "3", "E"].includes(key)) throw new Error("RobotView.showFrame: unknown frame " + name);
    const old = this._frames.get(key);
    if (old) {
      this._disposeFrame(old);
      this._frames.delete(key);
    }
    if (on) {
      const f = this._makeFrame(key, { length, showZ });
      this._frames.set(key, f);
      this._updateFrames();
    }
    this.requestRender();
  }

  // several at once, e.g. showFrames(["0", "1", "2", "3", "E"])
  showFrames(names, on = true) {
    for (const n of names) this.showFrame(n, on);
  }

  hideFrames() {
    for (const f of this._frames.values()) this._disposeFrame(f);
    this._frames.clear();
    this.requestRender();
  }

  _makeFrame(key, { length, showZ }) {
    const group = new THREE.Group();
    const sub = key === "sim" ? "sim" : key;
    const axes = [
      { name: "x", color: COLORS.axisX },
      { name: "y", color: COLORS.axisY },
    ];
    if (showZ) axes.push({ name: "z", color: COLORS.axisZ });
    const parts = axes.map((a) => {
      const arrow = makeArrowMesh(a.color, 0.75);
      group.add(arrow);
      const label = this.labels.add(a.name + "_{" + sub + "}", { color: a.color, offset: [4, -2], className: "rv-axis-label" });
      return { arrow, label, axis: a.name };
    });
    this.frameGroup.add(group);
    return { key, group, parts, length };
  }

  _disposeFrame(f) {
    this.frameGroup.remove(f.group);
    f.group.traverse((o) => {
      o.geometry && o.geometry.dispose();
      o.material && o.material.dispose();
    });
    for (const p of f.parts) this.labels.remove(p.label);
  }

  _updateFrames() {
    if (!this._frames.size) return;
    const poses = kin.framePoses(this._q);
    for (const f of this._frames.values()) {
      let origin, cols;
      if (f.key === "sim") {
        origin = [0, 0, 0];
        cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      } else {
        const T = poses[f.key];
        origin = kin.toScene("sheet", [T[0][3], T[1][3], T[2][3]]);
        cols = [0, 1, 2].map((j) => kin.toScene("sheet", [T[0][j], T[1][j], T[2][j]]));
      }
      f.parts.forEach((p, i) => {
        const dir = v3(cols[i]);
        setArrowMesh(p.arrow, v3(origin), dir.multiplyScalar(f.length), 0.75);
        p.label.pos.copy(v3(origin)).add(v3(cols[i]).multiplyScalar(f.length * 1.08));
      });
    }
  }

  // -------------------------------------------------------------------------
  // overlays: arrows, paths, markers, arcs
  // -------------------------------------------------------------------------
  // Coordinates are in `frame` ("sheet" or "sim"); default: the model active when the item is created.
  // Any coordinate option may be a function (q) => value; it is evaluated again after every joint change.

  _resolve(value, q) {
    return typeof value === "function" ? value(q) : value;
  }

  // scene position of a point option: "ee" = end effector of the drawn arm, else coordinates in o.frame
  _scenePoint(o, value, q) {
    if (value === "ee") return kin.toScene(this._model, kin.eePosition(this._model, q));
    const p = this._resolve(value, q);
    return p ? kin.toScene(o.frame, p) : null;
  }

  // update() of an item switches its object on again; keep it off while the chapter has hidden it
  _updateItem(item) {
    item.update(this._q);
    if (item.hidden) {
      item.object.visible = false;
      if (item.labels) item.labels.forEach((l) => (l.visible = false));
    }
  }

  _register(item) {
    this._items.add(item);
    this._updateItem(item);
    this.requestRender();
    const handle = {
      set: (opts) => {
        Object.assign(item.opts, opts);
        item.applyStyle && item.applyStyle();
        this._updateItem(item);
        this.requestRender();
        return handle;
      },
      setVisible: (on) => {
        item.hidden = !on;
        if (on) {
          item.object.visible = true;
          if (item.labels) item.labels.forEach((l) => (l.visible = true));
          item.update(this._q);
        } else {
          item.object.visible = false;
          if (item.labels) item.labels.forEach((l) => (l.visible = false));
        }
        this.requestRender();
        return handle;
      },
      remove: () => this._removeItem(item),
      get object() {
        return item.object;
      },
    };
    item.handle = handle;
    return handle;
  }

  _removeItem(item) {
    if (!this._items.has(item)) return;
    this._items.delete(item);
    this.overlayGroup.remove(item.object);
    item.object.traverse((o) => {
      o.geometry && o.geometry.dispose();
      if (o.material) {
        this._lineMaterials.delete(o.material);
        o.material.dispose();
      }
    });
    if (item.labels) item.labels.forEach((l) => this.labels.remove(l));
    this.requestRender();
  }

  _updateDynamic() {
    for (const item of this._items) this._updateItem(item);
    this._updateFrames();
  }

  // removes arrows, paths, markers and arcs (not frames, ghost, trace)
  clearOverlays() {
    for (const item of Array.from(this._items)) this._removeItem(item);
  }

  // { from, vec | to, color, label, scale = 1, frame }
  // from: [x, y] or "ee" (end effector of the active model); vec: [dx, dy] (drawn as vec * scale)
  addArrow(opts) {
    const o = Object.assign({ color: COLORS.force, label: "", scale: 1, from: "ee", frame: this._model, width: 1 }, opts);
    const object = makeArrowMesh(o.color, o.width);
    this.overlayGroup.add(object);
    const label = o.label ? this.labels.add(o.label, { color: o.color }) : null;
    const item = {
      opts: o,
      object,
      labels: label ? [label] : [],
      applyStyle: () => {
        object.children.forEach((c) => paint(c.material, o.color));
        if (label) {
          label.el.innerHTML = labelHtml(o.label || "");
          this.labels.setColor(label, o.color);
        }
      },
      update: (q) => {
        const from = this._scenePoint(o, o.from, q);
        if (!from) return;
        const A = v3(from);
        let V;
        if (o.to !== undefined) {
          V = v3(this._scenePoint(o, o.to, q)).sub(A);
        } else {
          const vec = this._resolve(o.vec, q) || [0, 0];
          const s = o.scale;
          V = v3(kin.toScene(o.frame, [vec[0] * s, vec[1] * s, (vec[2] || 0) * s]));
        }
        setArrowMesh(object, A, V, o.width);
        if (label) {
          label.pos.copy(A).add(V);
          label.visible = object.visible && V.length() > 1e-6;
        }
      },
    };
    return this._register(item);
  }

  // { points: [[x, y], ...] | (q) => points, color, width = 2.5 (px), dashed = false, closed = false, frame, opacity }
  addPath(opts) {
    const o = Object.assign({ color: COLORS.actual, width: 2.5, dashed: false, closed: false, frame: this._model, opacity: 1 }, opts);
    const line = this._makeLine(o);
    this.overlayGroup.add(line);
    const item = {
      opts: o,
      object: line,
      applyStyle: () => {
        paint(line.material, o.color);
        line.material.linewidth = o.width;
        line.material.opacity = o.opacity;
      },
      update: (q) => {
        const pts = this._resolve(o.points, q) || [];
        this._setLinePoints(line, pts.map((p) => kin.toScene(o.frame, p)), o.closed);
      },
    };
    const handle = this._register(item);
    handle.setPoints = (points) => handle.set({ points });
    return handle;
  }

  // { at: [x, y] | "ee" | (q) => [x, y], label, color, size, frame }
  addMarker(opts) {
    const o = Object.assign({ color: COLORS.text, label: "", size: 1, frame: this._model }, opts);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(SIZE.marker * o.size, 20, 14),
      paint(new THREE.MeshStandardMaterial({ roughness: 0.5 }), o.color)
    );
    this.overlayGroup.add(mesh);
    const label = o.label ? this.labels.add(o.label, { color: o.color }) : null;
    const item = {
      opts: o,
      object: mesh,
      labels: label ? [label] : [],
      applyStyle: () => {
        paint(mesh.material, o.color);
        if (label) {
          label.el.innerHTML = labelHtml(o.label || "");
          this.labels.setColor(label, o.color);
        }
      },
      update: (q) => {
        const P = this._scenePoint(o, o.at, q);
        if (!P) return;
        mesh.position.set(P[0], P[1], P[2]);
        if (label) label.pos.set(P[0], P[1], P[2]);
      },
    };
    return this._register(item);
  }

  // Circle around joint `joint` (1, 2, 3) through the end effector of the active model.
  // { joint, color, width, dashed = true, label }
  addArc(opts) {
    const o = Object.assign({ joint: 1, color: null, width: 2, dashed: true, label: "" }, opts);
    if (!o.color) o.color = COLORS.joint[o.joint - 1];
    const line = this._makeLine(o);
    this.overlayGroup.add(line);
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(SIZE.marker * 0.6, 12, 8),
      paint(new THREE.MeshBasicMaterial(), o.color)
    );
    line.add(center);
    const label = o.label ? this.labels.add(o.label, { color: o.color }) : null;
    const item = {
      opts: o,
      object: line,
      labels: label ? [label] : [],
      update: (q) => {
        const model = this._model;
        const c = kin.toScene(model, kin.jointPosition(model, q, o.joint));
        const e = kin.toScene(model, kin.jointPosition(model, q, "E"));
        const r = Math.hypot(e[0] - c[0], e[1] - c[1]);
        const pts = [];
        const n = 128;
        for (let k = 0; k < n; k++) {
          const a = (2 * Math.PI * k) / n;
          pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), 0]);
        }
        this._setLinePoints(line, pts, true);
        center.position.set(c[0], c[1], 0);
        if (label) label.pos.set(c[0] + r * Math.cos(-0.6), c[1] + r * Math.sin(-0.6), 0);
      },
    };
    return this._register(item);
  }

  _makeLine(o) {
    const mat = new LineMaterial({
      linewidth: o.width,
      dashed: !!o.dashed,
      dashSize: 0.025,
      gapSize: 0.018,
      transparent: o.opacity !== undefined && o.opacity < 1,
      opacity: o.opacity !== undefined ? o.opacity : 1,
      worldUnits: false,
    });
    paint(mat, o.color);
    mat.resolution.set(this._width, this._height);
    this._lineMaterials.add(mat);
    const line = new Line2(new LineGeometry(), mat);
    line.userData.count = -1;
    line.renderOrder = 2;
    return line;
  }

  // LineGeometry keeps its first instance count, so a new geometry is made when the count changes
  _setLinePoints(line, scenePts, closed) {
    const pts = closed && scenePts.length > 1 ? scenePts.concat([scenePts[0]]) : scenePts;
    if (pts.length < 2) {
      line.visible = false;
      return;
    }
    line.visible = true;
    const flat = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => {
      flat[3 * i] = p[0];
      flat[3 * i + 1] = p[1];
      flat[3 * i + 2] = p[2] || 0;
    });
    if (line.userData.count !== pts.length) {
      line.geometry.dispose();
      line.geometry = new LineGeometry();
      line.userData.count = pts.length;
    }
    line.geometry.setPositions(flat);
    if (line.material.dashed) line.computeLineDistances();
  }

  // -------------------------------------------------------------------------
  // ghost arm, trace, highlight
  // -------------------------------------------------------------------------

  // Second, semi-transparent arm at q (same model). setGhost(null) removes it.
  // opts: { color = grey, opacity = 0.3 }
  // Moves an existing ghost arm without rebuilding it (cheap, for replays). Creates it if there is none.
  setGhostJoints(q) {
    if (!this.ghost) return this.setGhost(q);
    this._ghost.q = [q[0], q[1], q[2]];
    this._poseArm(this.ghost, q);
    this.requestRender();
  }

  setGhost(q, opts = {}) {
    if (!q) {
      disposeChildren(this.ghostGroup);
      this.ghost = null;
      this._ghost = null;
      this.requestRender();
      return;
    }
    const o = Object.assign({ color: COLORS.desired, opacity: 0.3 }, opts);
    this._ghost = { q: q.slice(), opts: o };
    this.ghost = this._makeArm(this.ghostGroup, { ghost: true, color: o.color, opacity: o.opacity });
    this._poseArm(this.ghost, q);
    this.requestRender();
  }

  // Trace of the end effector: setTrace(true, { color, width, max }) / setTrace(false)
  setTrace(on, opts = {}) {
    if (this._trace) {
      this.overlayGroup.remove(this._trace.line);
      this._lineMaterials.delete(this._trace.line.material);
      this._trace.line.geometry.dispose();
      this._trace.line.material.dispose();
      this._trace = null;
    }
    if (on) {
      const o = Object.assign({ color: COLORS.actual, width: 2, max: 4000 }, opts);
      const line = this._makeLine(o);
      this.overlayGroup.add(line);
      this._trace = { line, pts: [], opts: o };
      this._updateTrace();
    }
    this.requestRender();
  }

  clearTrace() {
    if (!this._trace) return;
    this._trace.pts = [];
    this._updateTrace();
    this.requestRender();
  }

  _updateTrace() {
    const tr = this._trace;
    if (!tr) return;
    const p = kin.toScene(this._model, kin.eePosition(this._model, this._q));
    const last = tr.pts[tr.pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.0015) {
      tr.pts.push(p);
      if (tr.pts.length > tr.opts.max) tr.pts.shift();
    }
    this._setLinePoints(tr.line, tr.pts, false);
  }

  // highlight({ joint: 1..3 }) or highlight({ link: 1..3 }) or highlight(null).
  // The other parts are drawn faded.
  highlight(what) {
    this._highlight = what || null;
    if (!this.arm) return;
    const parts = [...this.arm.joints, ...this.arm.segments, this.arm.ee];
    for (const mesh of parts) {
      const m = mesh.material;
      let on = true;
      if (what) {
        if (what.joint) on = mesh.userData.kind === "joint" && mesh.userData.joint === what.joint - 1;
        if (what.link) on = mesh.userData.kind === "link" && mesh.userData.joint === what.link - 1;
      }
      m.transparent = !on;
      m.opacity = on ? 1 : currentTheme() === "dark" ? 0.4 : 0.28; // faded parts stay visible on the dark background
      m.depthWrite = on;
      m.emissive = new THREE.Color(what && on ? m.userData.baseColor || m.color : "#000000");
      m.emissiveIntensity = what && on ? 0.35 : 0;
      m.needsUpdate = true;
    }
    this.requestRender();
  }

  // -------------------------------------------------------------------------
  // dragging joints with the mouse
  // -------------------------------------------------------------------------

  enableDrag(on) {
    this._dragEnabled = !!on;
    this.container.classList.toggle("rv-drag-on", this._dragEnabled);
    if (!on) this.canvas.style.cursor = "";
  }

  _setupDrag() {
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const ndc = new THREE.Vector2();
    const toNdc = (e) => {
      const r = this.canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
    };
    const pick = () => {
      if (!this.arm) return null;
      const hits = ray.intersectObjects([...this.arm.joints, ...this.arm.segments, this.arm.ee], false);
      return hits.length ? hits[0].object.userData.joint : null;
    };
    const planePoint = () => {
      const p = new THREE.Vector3();
      return ray.ray.intersectPlane(plane, p) ? p : null;
    };
    const jointScene = (j) => kin.toScene(this._model, kin.jointPosition(this._model, this._q, j + 1));

    this.canvas.addEventListener("pointerdown", (e) => {
      if (!this._dragEnabled || e.button !== 0) return;
      toNdc(e);
      const j = pick();
      if (j === null) return;
      const p = planePoint();
      if (!p) return;
      const c = jointScene(j);
      this._drag = { joint: j, angle: Math.atan2(p.y - c[1], p.x - c[0]), id: e.pointerId };
      this.controls.enabled = false;
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = "grabbing";
      e.preventDefault();
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this._dragEnabled) return;
      toNdc(e);
      if (!this._drag) {
        this.canvas.style.cursor = pick() !== null ? "grab" : "";
        return;
      }
      const p = planePoint();
      if (!p) return;
      const d = this._drag;
      const c = jointScene(d.joint);
      const a = Math.atan2(p.y - c[1], p.x - c[0]);
      const delta = kin.wrapAngle(a - d.angle);
      d.angle = a;
      const q = this._q.slice();
      q[d.joint] -= delta; // positive q turns clockwise when seen from the front
      this._applyJoints(q, "drag");
    });
    const end = (e) => {
      if (!this._drag) return;
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch (_) {
        /* ignore */
      }
      this._drag = null;
      this.controls.enabled = true;
      this.canvas.style.cursor = "";
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);
  }
}

function disposeChildren(group) {
  while (group.children.length) {
    const c = group.children.pop();
    c.traverse((o) => {
      o.geometry && o.geometry.dispose();
      o.material && o.material.dispose();
    });
  }
}

// ---------------------------------------------------------------------------
// arrow mesh helpers (shaft + head, pointing along +Y before rotation)
// ---------------------------------------------------------------------------
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function makeArrowMesh(color, width = 1) {
  const g = new THREE.Group();
  const mat = () => paint(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 }), color);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14), mat());
  const head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 20), mat());
  g.add(shaft, head);
  g.userData.width = width;
  return g;
}

function setArrowMesh(g, from, vec, width = 1) {
  const len = vec.length();
  if (len < 1e-6) {
    g.visible = false;
    return;
  }
  g.visible = true;
  const [shaft, head] = g.children;
  const headLen = Math.min(SIZE.arrowHeadLength * Math.max(1, width), len * 0.45);
  const shaftLen = len - headLen;
  const rs = SIZE.arrowShaft * width, rh = SIZE.arrowHead * width;
  shaft.scale.set(rs, Math.max(shaftLen, 1e-5), rs);
  shaft.position.set(0, shaftLen / 2, 0);
  head.scale.set(rh, headLen, rh);
  head.position.set(0, shaftLen + headLen / 2, 0);
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(Y_AXIS, vec.clone().normalize());
}
