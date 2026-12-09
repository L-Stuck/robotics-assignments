// Chapter 10: presentation trainer. Each mode lives in its own module (10-trainer-*.js),
// the questions in content/questions.json (Assignment 2) and content/questions_a3.json (Assignment 3),
// the trainer's progress in localStorage (prefix "a2trainer.", one state for both assignments).
import start from "./10-trainer-start.js";
import karten from "./10-trainer-karten.js";
import zahlen from "./10-trainer-zahlen.js";
import code from "./10-trainer-code.js";
import pruefung from "./10-trainer-pruefung.js";
import auswertung from "./10-trainer-auswertung.js";

export default {
  id: "k10",
  title: "Präsentations­trainer",
  kurz: "Fragen zu Assignment 2 und 3 üben wie in der Präsentation",
  aufgabe: "alle",
  steps: [start, karten, zahlen, code, pruefung, auswertung],
};
