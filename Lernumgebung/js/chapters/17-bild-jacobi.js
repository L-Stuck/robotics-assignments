// Chapter 17: the image Jacobian (Assignment 3, B3 (c)).
import { frage, projektion } from "./17-schritte-a.js";
import { ableitung, kamerabewegung } from "./17-schritte-b.js";
import { matrix } from "./17-schritte-c.js";
import { featureFrame, umkehrung } from "./17-schritte-d.js";
import { gegenprobe, punktJacobi } from "./17-schritte-e.js";

export default {
  id: "k17",
  title: "Bild-Jacobi-Matrix",
  kurz: "Wie sich der Kreis im Bild bewegt, wenn sich die Kamera bewegt",
  aufgabe: "B3 (c)",
  steps: [frage, projektion, ableitung, kamerabewegung, matrix, featureFrame, umkehrung, gegenprobe, punktJacobi],
};
