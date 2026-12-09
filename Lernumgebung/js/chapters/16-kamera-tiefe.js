// Chapter 16: pinhole camera, depth of the circle and focal length (Assignment 3, B3 (a) and (b)).
import { lochkamera, projektion, durchmesser } from "./16-schritte-a.js";
import { codeTiefe, schraeg } from "./16-schritte-b.js";
import { brennweite, zweiPositionen } from "./16-schritte-c.js";
import { splitBoxes, caption, drawPinhole, drawCameraBox, eeForCircle, stageCanvas } from "./16-kamera-helfer.js";

const zusammenfassung = {
  id: "zusammenfassung",
  title: "Zusammenfassung und Präsentation",
  mount(ctx) {
    const { ui, vision: V } = ctx;
    const { D } = V.CAM;
    const z = V.depthFromDiameter(55);
    stageCanvas(ctx, (g, w, h) => {
      const [a, b] = splitBoxes(w, h, 0.55);
      caption(g, ui, a, "Ähnliche Dreiecke: d / f = D / z");
      drawPinhole(g, ui, a, { axis: "X_c", triangles: true, objects: [{ a: [z, -D / 2], b: [z, D / 2], label: "D", imageLabel: "d = 55 px" }] });
      const c = V.featureToOpencv([0, 0, 55]);
      drawCameraBox(g, V, ui, b, { eePos: eeForCircle(V, [0, 0, z]), detected: { u: c[0], v: c[1], d: 55 }, text: ["u=160 v=120 d=55"] }, null, "Soll: Kreis mittig, d = 55 px");
    });
    ctx.text.append(
      ui.p("Das Wichtigste aus B3 (a) und (b) auf einen Blick:"),
      ui.tex("s_u = f\\,\\frac{q_x}{q_z}, \\quad s_v = f\\,\\frac{q_y}{q_z} \\qquad d = \\frac{f\\,D}{z} \\;\\Rightarrow\\; z = \\frac{f\\,D}{d}", { display: true }),
      ui.tex("f = \\frac{d\\,z}{D} \\qquad f = \\frac{\\Delta z}{D\\left(\\frac{1}{d_1} - \\frac{1}{d_2}\\right)}", { display: true }),
      ui.quiz({
        question: "Welche Annahme steckt in $z = fD/d$?",
        options: ["Der Kreis steht parallel zur Bildebene", "Der Kreis ist in der Bildmitte", "Die Brennweite ist 320 px"],
        correct: 0,
        hints: ["", "Auch ein Kreis am Bildrand hat $d = fD/z$, solange er parallel steht.", "Die Formel gilt für jedes $f$; 320 px ist nur der Wert der simulierten Kamera."],
        explain: "Nur dann haben alle Punkte des Kreises dieselbe Tiefe $z$, und die ähnlichen Dreiecke gelten.",
        onSolved: ctx.done,
      })
    );
    ctx.board.append(
      ctx.code.show({ file: "cv_control.cpp", from: "float estimateCircleDepth", mark: ["return f * diameter / diameter_px;"], title: "estimateCircleDepth" }),
      ui.presentation({
        items: [
          {
            q: { de: "Wie schätzt ihr die Tiefe des Kreises?", en: "How do you estimate the depth of the circle?" },
            a: {
              de: "Mit der Lochkamera: Der Kreis steht parallel zur Bildebene, also haben alle Punkte dieselbe Tiefe $z$. Die zwei Randpunkte liegen $D$ auseinander, im Bild $d$. Ähnliche Dreiecke: $d/f = D/z$, also $z = fD/d$. Im Code ist $d$ zweimal der erkannte Radius.",
              en: "With the pinhole model: the circle is parallel to the image plane, so all its points have the same depth $z$. The two border points are $D$ apart, in the image $d$. Similar triangles: $d/f = D/z$, so $z = fD/d$. In the code $d$ is two times the detected radius.",
            },
          },
          {
            q: { de: "Was passiert bei Radius 0?", en: "What happens if the radius is 0?" },
            a: {
              de: "<code>estimateCircleDepth</code> gibt 0 zurück, damit nie durch null geteilt wird. <code>controlRobot</code> schickt bei Radius 0 nur <code>float</code>.",
              en: "<code>estimateCircleDepth</code> returns 0, so we never divide by zero. <code>controlRobot</code> only sends <code>float</code> if the radius is 0.",
            },
          },
          {
            q: { de: "Wie würdet ihr die Brennweite messen?", en: "How would you measure the focal length?" },
            a: {
              de: "Kreis mit bekanntem $D$ parallel zur Kamera in bekanntem Abstand $z$ aufstellen, $d$ im Bild messen, $f = d\\,z/D$ rechnen, für mehrere Abstände wiederholen und mitteln. Das Ergebnis ist in Pixeln.",
              en: "Put a circle with known $D$ parallel to the camera at a known distance $z$, measure $d$ in the image, compute $f = d\\,z/D$, repeat for several distances and take the mean. The result is in pixels.",
            },
          },
          {
            q: { de: "Und wenn man nicht weiß, wo die Lochblende in der Kamera liegt?", en: "And if you do not know where the pinhole is inside the camera?" },
            a: {
              de: "Zwei Positionen nehmen und nur die Strecke $\\Delta z$ messen, die die Kamera gefahren ist (der Roboter kennt sie). $\\Delta z = fD(1/d_1 - 1/d_2)$, also $f = \\Delta z / (D(1/d_1 - 1/d_2))$. Im Simulator kam so etwa 315 px heraus, eingestellt sind 320 px.",
              en: "Use two positions and only measure the distance $\\Delta z$ the camera moved (the robot knows it). $\\Delta z = fD(1/d_1 - 1/d_2)$, so $f = \\Delta z / (D(1/d_1 - 1/d_2))$. In the simulator this gave about 315 px, the set value is 320 px.",
            },
          },
          {
            q: { de: "Wie weit ist der Kreis beim Soll-Durchmesser weg?", en: "How far away is the circle at the desired diameter?" },
            a: {
              de: "Simulator: $z = 320 \\cdot 0.107 / 55 \\approx 0.62$ m. Echte Kamera: $z = 355 \\cdot 0.15 / 65 \\approx 0.82$ m.",
              en: "Simulator: $z = 320 \\cdot 0.107 / 55 \\approx 0.62$ m. Real camera: $z = 355 \\cdot 0.15 / 65 \\approx 0.82$ m.",
            },
          },
        ],
      })
    );
  },
};

export default {
  id: "k16",
  title: "Lochkamera, Tiefe und Brennweite",
  kurz: "Aus dem Durchmesser wird ein Abstand",
  aufgabe: "B3 (a), (b)",
  steps: [lochkamera, projektion, durchmesser, codeTiefe, schraeg, brennweite, zweiPositionen, zusammenfassung],
};
