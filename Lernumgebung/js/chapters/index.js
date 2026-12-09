// List of chapters (ARCHITEKTUR.md "Kapitelplan"). Only the core changes this file.
// title/kurz/aufgabe here are fallbacks for the sidebar; the chapter file's own values win.
// gruppe: heading in the sidebar (a new heading starts where the value changes). label: shown instead of nr.
// The order in this list is the order in the sidebar and for "Weiter"; the ids never change.
export const chapters = [
  { nr: 0, id: "k0", file: "00-start.js", title: "Start und Lernpfad", aufgabe: "–", kurz: "Wie die Lernumgebung funktioniert" },
  { nr: 1, gruppe: "Assignment 2", id: "k1", file: "01-frames.js", title: "Frames und homogene Transfor­mationen", aufgabe: "Basis A", kurz: "Koordinatensysteme, Drehung und Verschiebung" },
  { nr: 2, gruppe: "Assignment 2", id: "k2", file: "02-dh.js", title: "DH-Parameter", aufgabe: "A1", kurz: "Die DH-Tabelle aus Fig. 1 ablesen" },
  { nr: 3, gruppe: "Assignment 2", id: "k3", file: "03-vorwaertskinematik.js", title: "Vorwärtskinematik", aufgabe: "A2, A3", kurz: "Von den Gelenkwinkeln zur Position der Hand" },
  { nr: 4, gruppe: "Assignment 2", id: "k4", file: "04-jacobi.js", title: "Jacobi-Matrix und Singularitäten", aufgabe: "A4, A5", kurz: "Geschwindigkeiten und gestreckte Arme" },
  { nr: 5, gruppe: "Assignment 2", id: "k5", file: "05-splines.js", title: "Kubische Splines und Via-Punkt", aufgabe: "B1", kurz: "Glatte Bahnen durch drei Punkte" },
  { nr: 6, gruppe: "Assignment 2", id: "k6", file: "06-gelenkraum.js", title: "Trajektorie im Gelenkraum", aufgabe: "B2", kurz: "t_f, Spline und PD-Regler (proj1)" },
  { nr: 7, gruppe: "Assignment 2", id: "k7", file: "07-arbeitsraum.js", title: "Regelung im Arbeitsraum (Kreis)", aufgabe: "C1, C2, C3", kurz: "Kreisbahn, τ = Jᵀ F + G und die Gains (proj2)" },
  { nr: 8, gruppe: "Assignment 2", id: "k8", file: "08-blends.js", title: "Parabolic Blends", aufgabe: "C4", kurz: "Sanft anfahren und bremsen (proj3)" },
  { nr: 9, gruppe: "Assignment 2", id: "k9", file: "09-bonus.js", title: "Bonus: Bahnen und Störungen", aufgabe: "C5", kurz: "Linie, Quadrat, Rauschen, 80 % von G" },
  { nr: 11, gruppe: "Assignment 3", id: "k11", file: "11-a3-ueberblick.js", title: "Assignment 3 im Überblick", aufgabe: "–", kurz: "Kamera an der Hand, ein Kreis als Ziel" },
  { nr: 12, gruppe: "Assignment 3", id: "k12", file: "12-schwingung.js", title: "Feder, Masse, Dämpfer", aufgabe: "A (a)", kurz: "Eigenfrequenz, Dämpfung und drei Arten zu schwingen" },
  { nr: 13, gruppe: "Assignment 3", id: "k13", file: "13-regler.js", title: "PD-Regler und Partitionierung", aufgabe: "A (b)–(d)", kurz: "Steifigkeit wählen, Reibung ausgleichen, Störung" },
  { nr: 14, gruppe: "Assignment 3", id: "k14", file: "14-merkmale.js", title: "Bildmerkmale", aufgabe: "B1", kurz: "Punkt, Dreieck, Quadrat: was man damit regeln kann" },
  { nr: 15, gruppe: "Assignment 3", id: "k15", file: "15-kreis-finden.js", title: "Den Kreis finden", aufgabe: "B2", kurz: "Hough-Transformation und Prüfung des Kreises" },
  { nr: 16, gruppe: "Assignment 3", id: "k16", file: "16-kamera-tiefe.js", title: "Lochkamera, Tiefe und Brennweite", aufgabe: "B3 (a), (b)", kurz: "Aus dem Durchmesser wird ein Abstand" },
  { nr: 17, gruppe: "Assignment 3", id: "k17", file: "17-bild-jacobi.js", title: "Bild-Jacobi-Matrix", aufgabe: "B3 (c)", kurz: "Wie sich der Kreis im Bild bewegt, wenn sich die Kamera bewegt" },
  { nr: 18, gruppe: "Assignment 3", id: "k18", file: "18-transformationen.js", title: "Von der Kamera zur Basis", aufgabe: "B4", kurz: "Geschwindigkeit durch drei Frames drehen" },
  { nr: 19, gruppe: "Assignment 3", id: "k19", file: "19-regelkreis.js", title: "Regelkreis und Arbeitsraumgrenze", aufgabe: "B5", kurz: "Alles zusammen, die 0,85-m-Kugel und die Aufnahme" },
  { nr: 10, id: "k10", label: "T", gruppe: "Üben", file: "10-trainer.js", title: "Präsentationstrainer", aufgabe: "alle", kurz: "Fragen zu beiden Assignments üben" },
];

// Not in the sidebar, reachable at #/demo: every building block once (example for chapter authors)
export const demo = { nr: null, id: "demo", file: "_demo.js", title: "Baukasten-Demo", aufgabe: "–", kurz: "Alle Bausteine auf einer Seite" };
