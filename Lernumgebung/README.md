# Lernumgebung

Interactive study notes for Assignment 2 and 3 that run in the browser: short chapters to click through, a 3D arm, live formulas, the recorded simulator runs and a trainer with questions for the presentation.

## Start

Python 3 is the only requirement, there is nothing to install and no internet connection is needed.

- Windows: double-click `start.bat`
- otherwise: `python server.py`, then open <http://localhost:8765>

Opening `index.html` directly does not work, the page has to be served by the small server.

## Contents

| Chapters | Topic |
|---|---|
| 1–9 | Assignment 2: frames, DH, forward kinematics, Jacobian, splines, joint space control, operational space control, parabolic blends, bonus |
| 11–19 | Assignment 3: spring-mass-damper, PD control and partitioning, image features, circle detection, pinhole camera and depth, image Jacobian, camera to base frame, control loop and workspace limit |
| T | Presentation trainer: flash cards, number drill, explain the code, mock exam (questions in German and English) |

The explanations are in German, technical terms are also given in English. The texts were written for my own preparation, so part C of Assignment 2 is marked as "dein Teil".

Progress is stored in the browser (local storage) and can be saved to a file from the sidebar.

The button **Design** at the top chooses one of five looks (Skript, Blaupause, Tafel, Labor, Klassisch), each in light and dark, and switches the animations on or off.

## Folders

- `js/core/` page, 3D arm, plots, camera model; `js/chapters/` one file or more per chapter
- `css/` `base.css` (structure and the classic look), `themes.css` and `shapes.css` (the other looks), `motion.css` (animations)
- `data/` simulator recordings (100 Hz for Assignment 2, 10 Hz for Assignment 3), `code/` copies of the submitted sources for the code view
- `content/` questions of the trainer, `vendor/` local copies of three.js and KaTeX (both MIT licence), `tools/` scripts that create the data and two test scripts
