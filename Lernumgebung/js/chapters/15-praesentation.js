// Chapter 15: likely questions in the presentation, German and English.
export const PRESENTATION = [
  {
    q: { de: "Wie findet ihr den Kreis im Bild?", en: "How do you find the circle in the image?" },
    a: {
      de: "<code>cv_main.cpp</code> macht aus dem Kamerabild ein Graubild <code>backproject</code> (Rückprojektion der gewählten Farbe, Schwelle, Closing, Gauß-Filter). Darauf suchen wir mit <code>HoughCircles</code> den Kreis mit den meisten Stimmen und prüfen ihn danach mit <code>isPlausibleCircle</code>. Zum Schluss glätten wir Mittelpunkt und Radius über die Zeit.",
      en: "<code>cv_main.cpp</code> turns the camera image into a grey image <code>backproject</code> (back projection of the selected colour, threshold, closing, Gaussian blur). On it we use <code>HoughCircles</code> to find the circle with the most votes, and then we check it with <code>isPlausibleCircle</code>. Finally centre and radius are low-pass filtered over time.",
    },
  },
  {
    q: { de: "Wie funktioniert die Hough-Transformation für Kreise?", en: "How does the Hough transform for circles work?" },
    a: {
      de: "Jeder Kantenpunkt stimmt für alle möglichen Mittelpunkte, die den Abstand $r$ von ihm haben. Beim richtigen Radius treffen sich die Stimmen der Kantenpunkte eines Kreises in einem Punkt: Dort ist der Mittelpunkt. OpenCV stimmt dabei nur entlang der Gradientenrichtung ab (<code>HOUGH_GRADIENT</code>).",
      en: "Every edge point votes for all possible centres at distance $r$ from it. For the right radius the votes of the edge points of a circle meet in one point: that is the centre. OpenCV only votes along the gradient direction (<code>HOUGH_GRADIENT</code>).",
    },
  },
  {
    q: { de: "Warum ist der Mindestabstand 2000 px?", en: "Why is the minimum distance 2000 px?" },
    a: {
      de: "Er ist größer als das Bild (320 × 240). Deshalb gibt <code>HoughCircles</code> nur den Kreis mit den meisten Stimmen zurück; kleine falsche Kreise daneben fallen weg.",
      en: "It is larger than the image (320 × 240). So <code>HoughCircles</code> only returns the circle with the most votes, and small wrong circles next to it are ignored.",
    },
  },
  {
    q: { de: "Was prüft isPlausibleCircle, und warum?", en: "What does isPlausibleCircle check, and why?" },
    a: {
      de: "Hough sieht nur Kanten und findet auch „Kreise“ in Ecken anderer Formen. Ein echter Kreis ist gefüllt und endet am Rand. In 72 Richtungen testen wir einen Punkt bei $0.7\\,r$ (mindestens 60 % mit Farbe) und einen bei $1.3\\,r$ (mindestens 65 % ohne Farbe). Richtungen außerhalb des Bildes zählen nicht, mindestens 30 % müssen sichtbar sein.",
      en: "Hough only looks at edges and can find “circles” in corners of other shapes. A real circle is filled and ends at its border. In 72 directions we test a point at $0.7\\,r$ (at least 60 % with colour) and a point at $1.3\\,r$ (at least 65 % without colour). Directions outside the image are skipped, at least 30 % must be visible.",
    },
  },
  {
    q: { de: "Was passiert, wenn eine Hand den Kreis teilweise verdeckt oder kein Kreis da ist?", en: "What happens if a hand covers part of the circle, or if there is no circle?" },
    a: {
      de: "Teilweise verdeckt: Wir verlangen nur 60 % der Innenpunkte, der Kreis bleibt gültig. Kein gültiger Kreis: <code>findCircleFeature</code> gibt <code>false</code> zurück, es gibt keinen neuen Befehl, und der Roboter bleibt stehen. Nach mehr als 5 Bildern ohne Kreis startet der Tiefpass neu.",
      en: "Partly hidden: we only ask for 60 % of the inner points, so the circle stays valid. No valid circle: <code>findCircleFeature</code> returns <code>false</code>, no new command is sent, and the robot stays where it is. After more than 5 images without a circle the low-pass filter starts again.",
    },
  },
  {
    q: { de: "Wie rechnet ihr vom OpenCV-Frame in den Feature-Frame?", en: "How do you go from the OpenCV frame to the feature frame?" },
    a: {
      de: "Die Achsen zeigen in dieselbe Richtung, nur der Ursprung wandert von oben links in die Bildmitte: $u_{ff} = u_{cv} - w/2$, $v_{ff} = v_{cv} - h/2$. Der Durchmesser ist eine Länge und bleibt gleich.",
      en: "The axes point in the same directions, only the origin moves from the upper left corner to the image centre: $u_{ff} = u_{cv} - w/2$, $v_{ff} = v_{cv} - h/2$. The diameter is a length and does not change.",
    },
  },
];
