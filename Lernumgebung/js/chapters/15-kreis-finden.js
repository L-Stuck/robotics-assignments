// Chapter 15: finding the circle (task B2 of Assignment 3). Preprocessing, Hough transform,
// plausibility check, low-pass filter, "no circle, no command" and the feature frame.
// The steps live in 15-schritte-*.js, the image processing in 15-bild.js and 15-hough.js.
import { STEPS_A } from "./15-schritte-a.js";
import { STEPS_B } from "./15-schritte-b.js";

export default {
  id: "k15",
  title: "Den Kreis finden",
  kurz: "Hough-Transformation und Prüfung des Kreises",
  aufgabe: "B2",
  steps: [...STEPS_A, ...STEPS_B],
};
