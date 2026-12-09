// "Lab" for chapters 12 and 13: the spring-mass scene as own stage, a draggable mass, an animation
// loop with selectable speed and a live x(t) (or e(t)) plot for the board.
import { Sim, drawScene, layout, hitMass, COL } from "./12-schwingung-sim.js";

const EVERY = 0.05; // sample interval of the plot [s]

// opts: { model, x0 = 1, range = 1.6, T = 30, speed = 2, autoRelease = true,
//         xd: (t) => number (desired position, optional), signal: "x" | "e",
//         plot: { yLabel, yRange, height, title } | false,
//         view(sim) -> extra fields for drawScene (forcesLeft, forcesOn, frictionLabel, ...),
//         onFrame(sim) (about 10 times per second), onRelease(), restartLabel }
export function createLab(ctx, opts) {
  const { ui } = ctx;
  const o = Object.assign({ x0: 1, range: 1.6, T: 30, speed: 2, autoRelease: true, signal: "x", plot: {} }, opts);
  const model = o.model;
  const sim = new Sim(model);
  let x0 = o.x0;
  let running = false, dragging = false, grab = 0, raf = 0, last = 0, lastUi = 0, nextRec = EVERY;
  const trace = { t: [], y: [], xd: [] };

  const xdAt = (t) => (o.xd ? o.xd(t) : null);
  const signalOf = () => (o.signal === "e" ? sim.x - (xdAt(sim.t) || 0) : sim.x);

  // --- stage: toolbar and canvas ---
  const stage = ctx.stage.custom();
  const restartBtn = ui.button(o.restartLabel || `Loslassen bei x = ${ui.fmt(x0, Number.isInteger(x0) ? 0 : 2)}`, () => release(x0), { variant: "primary" });
  const pauseBtn = ui.button("Pause", () => (running ? pause() : resume()));
  const speedSel = ui.segmented({
    options: [1, 2, 4, 8].map((s) => ({ value: String(s), label: s + "×" })),
    value: String(o.speed),
    onChange: (v) => (o.speed = Number(v)),
  });
  const toolbar = ui.h(
    "div",
    { style: { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" } },
    restartBtn,
    pauseBtn,
    ui.h("span", { style: { color: "var(--muted)", fontSize: "13px" } }, "Tempo"),
    speedSel
  );
  const view = ui.canvas({
    fill: true,
    draw(g, w, h) {
      const extra = o.view ? o.view(sim) : {};
      drawScene(
        g,
        w,
        h,
        Object.assign(
          {
            x: sim.x,
            range: o.range,
            xd: xdAt(sim.t),
            dragging,
            readout: [`t = ${ui.fmt(sim.t, 1)} s`, `x = ${ui.fmt(sim.x)}`, `ẋ = ${ui.fmt(sim.v)}`],
            hint: dragging ? "loslassen startet" : "Masse mit der Maus ziehen",
          },
          extra
        ),
        ui
      );
    },
  });
  view.style.minHeight = "170px";
  stage.append(toolbar, view);

  // --- plot ---
  let plot = null;
  if (o.plot) {
    const P = o.plot;
    const series = [{ id: "y", label: P.label || (o.signal === "e" ? "e = x − x_d" : "x (Simulation)"), color: COL.actual, x: [], y: [] }];
    if (o.xd && o.signal === "x") series.push({ id: "xd", label: "x_d", color: COL.desired, dash: [6, 4], x: [], y: [] });
    plot = ctx.plot.create({
      height: P.height || 190,
      title: P.title || "",
      xLabel: "t [s]",
      yLabel: P.yLabel || (o.signal === "e" ? "e" : "x"),
      xRange: [0, o.T],
      yRange: P.yRange || [-o.range, o.range],
      series,
      hLines: P.hLines || [],
      legendValues: false,
    });
  }

  function record() {
    trace.t.push(sim.t);
    trace.y.push(signalOf());
    trace.xd.push(xdAt(sim.t));
  }
  function pushPlot() {
    if (!plot) return;
    plot.setData("y", trace.t, trace.y);
    if (o.xd && o.signal === "x") plot.setData("xd", trace.t, trace.xd);
  }
  function advance(dur) {
    const target = sim.t + dur;
    while (sim.t < target - 1e-9) {
      const step = Math.min(nextRec - sim.t, target - sim.t);
      if (step > 1e-9) sim.advance(step);
      if (sim.t >= nextRec - 1e-9) {
        if (sim.t <= o.T + 1e-9) record();
        nextRec += EVERY;
      }
    }
  }
  function ui10(now, force = false) {
    if (o.onFrame && (force || now - lastUi > 100)) {
      lastUi = now;
      o.onFrame(sim);
    }
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !dragging) {
      advance(dt * o.speed);
      pushPlot();
      if (sim.t >= o.T) pause();
    }
    view.redraw();
    ui10(now);
    if (running || dragging) raf = requestAnimationFrame(frame);
  }
  function loop() {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  function pause() {
    running = false;
    pauseBtn.textContent = "Fortsetzen";
    ui10(performance.now(), true);
  }
  function resume() {
    if (sim.t >= o.T) return release(x0);
    running = true;
    pauseBtn.textContent = "Pause";
    loop();
  }
  function release(x = x0, v = 0) {
    sim.reset(x, v);
    trace.t.length = trace.y.length = trace.xd.length = 0;
    record();
    nextRec = EVERY;
    pushPlot();
    running = true;
    pauseBtn.textContent = "Pause";
    o.onRelease && o.onRelease(sim);
    ui10(performance.now(), true);
    view.redraw();
    loop();
  }

  // --- dragging the mass ---
  const geom = () => {
    const [w, h] = view.size();
    return layout(w, h, o.range);
  };
  const clampX = (x) => Math.max(-o.range, Math.min(o.range, x));
  const cv = view.canvas;
  cv.addEventListener("pointerdown", (ev) => {
    const L = geom();
    const [px, py] = view.toLocal(ev);
    if (!hitMass(L, sim.x, px, py)) return;
    dragging = true;
    grab = px - (L.X0 + sim.x * L.scale);
    cv.setPointerCapture(ev.pointerId);
    cv.style.cursor = "grabbing";
    loop();
  });
  cv.addEventListener("pointermove", (ev) => {
    const L = geom();
    const [px, py] = view.toLocal(ev);
    if (!dragging) {
      cv.style.cursor = hitMass(L, sim.x, px, py) ? "grab" : "default";
      return;
    }
    sim.reset(clampX((px - grab - L.X0) / L.scale), 0);
    trace.t.length = trace.y.length = trace.xd.length = 0;
    pushPlot();
  });
  const drop = () => {
    if (!dragging) return;
    dragging = false;
    cv.style.cursor = "grab";
    release(sim.x);
  };
  cv.addEventListener("pointerup", drop);
  cv.addEventListener("pointercancel", drop);

  ctx.onLeave(() => {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    view.destroy();
  });

  const lab = {
    sim,
    model,
    view,
    plot,
    toolbar,
    trace,
    release,
    pause,
    resume,
    redraw: () => view.redraw(),
    restart: () => release(x0),
    setX0(v) {
      x0 = v;
      restartBtn.textContent = o.restartLabel || `Loslassen bei x = ${ui.fmt(x0, Number.isInteger(x0) ? 0 : 2)}`;
    },
    // change model parameters; restart = true starts a new run
    setModel(patch, restart = false) {
      Object.assign(model, patch);
      if (restart) release(x0);
      else {
        view.redraw();
        ui10(performance.now(), true);
      }
    },
    get running() {
      return running;
    },
  };
  if (o.autoRelease) setTimeout(() => ctx.active && release(x0), 0);
  else {
    sim.reset(x0, 0);
    record();
    pushPlot();
    pauseBtn.textContent = "Fortsetzen";
    setTimeout(() => ctx.active && ui10(performance.now(), true), 0);
  }
  return lab;
}
