// Chapter 18: from the camera frame to the base frame (Assignment 3, task B4).
// The steps live in 18-teil-a.js and 18-teil-b.js, the 3D sketch in 18-szene.js.
import { stepWarum, stepFrei, stepKameraEE, stepQuaternion } from "./18-teil-a.js";
import { stepMatrix, stepEEBasis, stepKette, stepPraesentation18 } from "./18-teil-b.js";

export default {
  id: "k18",
  title: "Von der Kamera zur Basis",
  kurz: "Geschwindigkeit durch drei Frames drehen",
  aufgabe: "B4",
  steps: [stepWarum, stepFrei, stepKameraEE, stepQuaternion, stepMatrix, stepEEBasis, stepKette, stepPraesentation18],
};
