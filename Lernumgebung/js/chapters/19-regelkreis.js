// Chapter 19: the whole control loop, the workspace limit and the recording (Assignment 3, task B5 and test).
// The steps live in 19-teil-a.js, 19-teil-b.js and 19-teil-c.js; the 3D sketch is shared with chapter 18 (18-szene.js).
import { stepAblauf, stepDrittel, stepGrenzeWarum, stepBegrenzen } from "./19-teil-a.js";
import { stepAnDerGrenze, stepKeinKreis, stepAufnahme } from "./19-teil-b.js";
import { stepGegenprobe, stepPraesentation19 } from "./19-teil-c.js";

export default {
  id: "k19",
  title: "Regelkreis und Arbeitsraumgrenze",
  kurz: "Alles zusammen, die 0,85-m-Kugel und die Aufnahme",
  aufgabe: "B5",
  steps: [stepAblauf, stepDrittel, stepGrenzeWarum, stepBegrenzen, stepAnDerGrenze, stepKeinKreis, stepAufnahme, stepGegenprobe, stepPraesentation19],
};
