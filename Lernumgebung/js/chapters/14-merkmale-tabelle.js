// Chapter 14: the feature table of the report (German and English) and the presentation questions.

// small sketches as in the report (frame with dots), drawn in the text colour
const sketch = (pts, closed) => {
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/>`).join("");
  const poly = closed ? `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.2"/>` : "";
  return `<svg width="66" height="44" viewBox="0 0 66 44" style="display:block;margin-top:4px;color:var(--text)"><rect x="1" y="1" width="64" height="42" fill="none" stroke="var(--muted)" stroke-width="1"/>${poly}${dots}</svg>`;
};
const SK_ONE = sketch([[28, 20]], false);
const SK_THREE = sketch([[15, 32], [50, 28], [28, 9]], true);
const SK_FOUR = sketch([[17, 34], [47, 32], [45, 9], [19, 11]], true);

export const TABLE_HEAD = [
  ["Ein Punkt" + SK_ONE, "One point" + SK_ONE],
  ["Drei Punkte" + SK_THREE, "Three points" + SK_THREE],
  ["Vier Punkte" + SK_FOUR, "Four points" + SK_FOUR],
];

export const TABLE_ROWS = [
  {
    label: ["Beispiel", "Example"],
    cells: [
      ["ein kleiner farbiger Punkt oder eine LED", "e.g. a small coloured dot or an LED"],
      ["die Ecken eines Dreiecks oder drei Punkte in verschiedenen Farben", "e.g. the corners of a triangle, or three dots with different colours"],
      ["die Ecken einer quadratischen Markierung", "e.g. the corners of a square marker"],
    ],
  },
  {
    label: ["Parametrisierung", "Parametrization"],
    cells: [
      ["$s = (u, v)$, Lage des Punkts im Bild", "$s = (u, v)$, the position of the point in the image"],
      ["$s = (u_1, v_1, u_2, v_2, u_3, v_3)$", "$s = (u_1, v_1, u_2, v_2, u_3, v_3)$"],
      ["$s = (u_1, v_1, \\dots, u_4, v_4)$", "$s = (u_1, v_1, \\dots, u_4, v_4)$"],
    ],
  },
  {
    label: ["Dimension des Merkmals", "Dimension of the feature"],
    cells: [
      ["2, die Werte sind unabhängig", "2, the parameters are independent"],
      ["6, die Werte sind unabhängig", "6, the parameters are independent"],
      ["8, aber nicht unabhängig: Das Quadrat ist starr und hat 6 DoF, zwei Werte folgen aus den anderen", "8, but not independent: the square is a rigid object with 6 DoF, so two parameters follow from the others"],
    ],
  },
  { label: ["Minimale Parametrisierung", "Minimal parametrization"], cells: [["2", "2"], ["6", "6"], ["6", "6"]] },
  {
    label: ["Aus dem Bild gewinnen", "Extraction from the image"],
    cells: [
      ["Einfach: Schwerpunkt eines Farbflecks.", "Easy: centroid of a colour blob."],
      ["Mittel: drei Punkte finden und in jedem Bild wissen, welcher welcher ist.", "Medium: we have to find three points and know which one is which in every image."],
      ["Schwerer: Ecken erkennen und die vier Ecken richtig ordnen.", "Harder: corner detection, and the four corners must be put in the right order."],
    ],
  },
  {
    label: ["Regelbare DoF", "Controllable DoFs"],
    cells: [["2 (z. B. Bewegung parallel zur Bildebene)", "2 (for example moving parallel to the image plane)"], ["6", "6"], ["6", "6"]],
  },
  {
    label: ["Bild-Jacobi für 6 DoF", "Image Jacobian for 6 DoF"],
    cells: [
      ["$J_I \\in \\mathbb{R}^{2 \\times 6}$", "$J_I \\in \\mathbb{R}^{2 \\times 6}$"],
      ["$J_I \\in \\mathbb{R}^{6 \\times 6}$", "$J_I \\in \\mathbb{R}^{6 \\times 6}$"],
      ["$J_I \\in \\mathbb{R}^{8 \\times 6}$", "$J_I \\in \\mathbb{R}^{8 \\times 6}$"],
    ],
  },
  {
    label: ["$\\dot s = J_I \\dot p_c$", "$\\dot s = J_I \\dot p_c$"],
    cells: [
      ["Unterbestimmt: 2 Gleichungen für 6 Unbekannte.", "Underconstrained: 2 equations for 6 unknowns."],
      ["Wohlgeformt: 6 Gleichungen für 6 Unbekannte.", "Well-formed: 6 equations for 6 unknowns."],
      ["Überbestimmt: 8 Gleichungen für 6 Unbekannte.", "Overconstrained: 8 equations for 6 unknowns."],
    ],
  },
  {
    label: ["Vorteile", "Pros"],
    cells: [
      ["Sehr einfach und schnell.", "Very simple and fast."],
      ["Kleinstes Merkmal, das alle 6 DoF regelt. $J_I$ ist quadratisch und direkt invertierbar.", "Smallest feature that controls all 6 DoF. $J_I$ is square, so it can be inverted directly."],
      ["Mehr Gleichungen als nötig, Rauschen in einem Punkt stört weniger (Pseudoinverse = kleinste Quadrate).", "More equations than needed, so noise in one point matters less (pseudoinverse = least squares)."],
    ],
  },
  {
    label: ["Nachteile", "Cons"],
    cells: [
      ["Abstand und Orientierung nicht regelbar. Die Tiefe in $J_I$ lässt sich an einem Punkt nicht messen.", "Distance and orientation cannot be controlled. The depth in $J_I$ cannot be measured from one point."],
      ["$J_I$ wird in manchen Lagen singulär (z. B. drei Punkte auf einer Linie im Bild). Keine Redundanz, Rauschen geht direkt in die Bewegung.", "$J_I$ becomes singular for some configurations (for example if the three points are on one line in the image). No redundancy, so noise goes directly into the motion."],
      ["Mehr Bildverarbeitung. Meist erfüllt keine Kamerageschwindigkeit alle 8 Gleichungen genau.", "More image processing. There is usually no camera velocity that fulfils all 8 equations exactly."],
    ],
  },
];

export const PRESENTATION = [
  {
    q: { de: "Was ist ein Bildmerkmal, und was macht die Bild-Jacobi-Matrix?", en: "What is an image feature, and what does the image Jacobian do?" },
    a: {
      de: "Ein Merkmal $s$ ist ein Vektor von Zahlen, die man im Bild misst, z. B. die Koordinaten eines Punkts. Die Bild-Jacobi-Matrix verbindet die Kamerageschwindigkeit mit der Merkmalsgeschwindigkeit: $\\dot s = J_I \\dot p_c$, mit $\\dot p_c = (v_x, v_y, v_z, \\omega_x, \\omega_y, \\omega_z)$ für 6 DoF.",
      en: "A feature $s$ is a vector of numbers measured in the image, for example the coordinates of a point. The image Jacobian maps the camera velocity to the feature velocity: $\\dot s = J_I \\dot p_c$, with $\\dot p_c = (v_x, v_y, v_z, \\omega_x, \\omega_y, \\omega_z)$ for 6 DoF.",
    },
  },
  {
    q: { de: "Warum reicht ein Punkt nicht für 6 DoF?", en: "Why is one point not enough for 6 DoF?" },
    a: {
      de: "Ein Punkt gibt nur 2 Gleichungen für 6 Unbekannte, $J_I$ ist $2 \\times 6$: unterbestimmt. Verschieben und Drehen sehen im Bild gleich aus, und die Tiefe kann man an einem Punkt nicht messen. Man regelt damit nur 2 DoF.",
      en: "One point gives only 2 equations for 6 unknowns, $J_I$ is $2 \\times 6$: underconstrained. Translation and rotation look the same in the image, and the depth cannot be measured from one point. It controls only 2 DoF.",
    },
  },
  {
    q: { de: "Drei Punkte geben eine quadratische Matrix. Wo ist das Problem?", en: "Three points give a square matrix. Where is the problem?" },
    a: {
      de: "$J_I$ ($6 \\times 6$) kann singulär werden, z. B. wenn die drei Punkte im Bild auf einer Linie liegen. Es gibt keine Redundanz, Rauschen geht direkt in die Bewegung, und man muss in jedem Bild wissen, welcher Punkt welcher ist.",
      en: "$J_I$ ($6 \\times 6$) can become singular, for example if the three points are on one line in the image. There is no redundancy, noise goes directly into the motion, and we must know which point is which in every image.",
    },
  },
  {
    q: { de: "Was bringen vier Punkte, und was kosten sie?", en: "What do four points give, and what do they cost?" },
    a: {
      de: "8 Gleichungen für 6 Unbekannte, $J_I$ ist $8 \\times 6$: überbestimmt. Mit der Pseudoinverse bekommt man die Lösung der kleinsten Quadrate, Rauschen in einem Punkt stört weniger. Dafür braucht man mehr Bildverarbeitung (Ecken finden und ordnen), und meist erfüllt keine Bewegung alle Gleichungen genau.",
      en: "8 equations for 6 unknowns, $J_I$ is $8 \\times 6$: overconstrained. The pseudoinverse gives the least-squares solution, so noise in one point matters less. It needs more image processing (find and order the corners), and usually no motion fulfils all equations exactly.",
    },
  },
  {
    q: { de: "Warum passt unser Kreis $(u, v, d)$ zur Aufgabe?", en: "Why does our circle $(u, v, d)$ fit the task?" },
    a: {
      de: "Wir regeln nur die Position (3 DoF), die Orientierung bleibt fest. Der Kreis gibt genau 3 Werte, $J_I$ ist $3 \\times 3$ und für jede endliche Tiefe invertierbar. Der Durchmesser $d$ liefert zusätzlich die Tiefe $z = fD/d$.",
      en: "We only control the position (3 DoF), the orientation stays fixed. The circle gives exactly 3 values, $J_I$ is $3 \\times 3$ and invertible for every finite depth. The diameter $d$ also gives the depth $z = fD/d$.",
    },
  },
];
