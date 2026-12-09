// Colours of ARCHITEKTUR.md ("Farben und Bezeichnungen"). The same values are CSS variables in css/base.css.
// COLORS always holds the light values; they also serve as keys for the dark variants (see themed()).
export const COLORS = {
  joint: ["#2a78d6", "#eb6834", "#1f9d55"], // joint 1, 2, 3 (q1, q2, q3, J1, J2, J3)
  desired: "#7a7a7a",                      // desired value, draw dashed
  actual: "#2a78d6",                       // actual value
  axisX: "#d9363e",
  axisY: "#2e9e4f",
  axisZ: "#2f6fd0",
  force: "#8e44ad",                        // force F at the end effector
  warn: "#c0392b",                         // warning, limit
  text: "#1f2933",
  muted: "#6b7785",
  ee: "#34495e",                           // end effector
};

// Short helper: colour of joint i (1, 2, 3)
export function jointColor(i) {
  return COLORS.joint[i - 1];
}

// ---------------------------------------------------------------------------
// theme (light / dark)
// ---------------------------------------------------------------------------

// Designed dark variants of the meaningful colours (same meaning, lighter so they stand out on a dark background).
const DARK_VARIANTS = {
  "#2a78d6": "#5b9cf0", // joint 1, actual, accent
  "#eb6834": "#f2814f", // joint 2
  "#1f9d55": "#3cbf73", // joint 3, ok
  "#7a7a7a": "#a3a9b0", // desired
  "#d9363e": "#f26b72", // axis x
  "#2e9e4f": "#4cc471", // axis y
  "#2f6fd0": "#6a9ff0", // axis z
  "#8e44ad": "#c084e0", // force
  "#c0392b": "#f0705f", // warning, limit
  "#1f2933": "#e4e9ee", // text
  "#6b7785": "#9ba6b2", // muted
  "#34495e": "#c3ced9", // end effector
};

// Neutral colours for canvas and 3D drawings, per theme
const SURFACES = {
  light: {
    bg: "#f4f6f8", panel: "#ffffff", grid: "#e6e9ed", zero: "#c9ced5", frame: "#b8c0c9",
    hover: "rgba(31,41,51,0.18)", halo: "#ffffff", grid3dMajor: "#c3cad2", grid3dMinor: "#dde2e7",
    metal: "#aab3bd", metalDark: "#8c96a1", ground: "#e3e7eb",
  },
  dark: {
    bg: "#14171b", panel: "#1b1f24", grid: "#2b3139", zero: "#46505b", frame: "#56616d",
    hover: "rgba(228,233,238,0.22)", halo: "#1b1f24", grid3dMajor: "#3d4650", grid3dMinor: "#2a3038",
    metal: "#6c7681", metalDark: "#55606b", ground: "#252b32",
  },
};

const DARK_REF = [0x1b, 0x1f, 0x24]; // dark panel, reference for the contrast checks

// "light" | "dark": the theme shown right now (set by js/core/theme.js on <html data-theme>)
export function currentTheme() {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

// Colours of the current theme: the meaningful colours (same keys as COLORS) plus neutral surfaces
// { joint[3], desired, actual, axisX/Y/Z, force, warn, text, muted, ee, bg, panel, grid, zero, frame, hover, halo, ... }
const paletteCache = {};
export function themeColors(theme = currentTheme()) {
  const key = currentStyle() + "|" + theme;
  if (paletteCache[key]) return paletteCache[key];
  const out = Object.assign({}, SURFACES[theme], theme === currentTheme() ? styleSurfaces(theme) : null);
  for (const [k, v] of Object.entries(COLORS)) out[k] = Array.isArray(v) ? v.map((c) => themed(c, "fg", theme)) : themed(v, "fg", theme);
  paletteCache[key] = Object.freeze(out);
  return out;
}

// Design ("klassisch", "skript", ...) shown right now, set by js/core/theme.js on <html data-style>.
// A design changes surfaces, fonts and shapes; the meaningful colours stay the same in every design.
export function currentStyle() {
  return (typeof document !== "undefined" && document.documentElement.dataset.style) || "klassisch";
}

// Neutral canvas and 3D colours of a design, mixed from its CSS tokens (--bg, --panel, --text in css/themes.css).
// The classic design keeps the hand-picked values of SURFACES.
function styleSurfaces(theme) {
  if (currentStyle() === "klassisch" || typeof getComputedStyle !== "function") return null;
  const css = getComputedStyle(document.documentElement);
  const read = (name) => parseColor(css.getPropertyValue(name).trim());
  const bg = read("--bg"), panel = read("--panel"), text = read("--text");
  if (!bg || !panel || !text) return null;
  const mix = (a, b, t) => toCss([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t).concat(1));
  const dark = theme === "dark";
  return {
    bg: toCss(bg),
    panel: toCss(panel),
    grid: mix(panel, text, dark ? 0.1 : 0.09),
    zero: mix(panel, text, dark ? 0.24 : 0.22),
    frame: mix(panel, text, dark ? 0.32 : 0.3),
    hover: `rgba(${text[0]}, ${text[1]}, ${text[2]}, ${dark ? 0.22 : 0.18})`,
    halo: toCss(dark ? bg : panel),
    grid3dMajor: mix(bg, text, dark ? 0.2 : 0.22),
    grid3dMinor: mix(bg, text, dark ? 0.09 : 0.1),
    metal: mix(bg, text, dark ? 0.42 : 0.34),
    metalDark: mix(bg, text, dark ? 0.3 : 0.48),
    ground: mix(bg, text, 0.08),
  };
}

// Canvas font of the current design (CSS token --font), e.g. font(12) -> '12px "Segoe UI", sans-serif'
export function canvasFont(px = 12, weight = "") {
  let family = '"Segoe UI", system-ui, sans-serif';
  if (typeof getComputedStyle === "function") family = getComputedStyle(document.documentElement).getPropertyValue("--font").trim() || family;
  return (weight ? weight + " " : "") + px + "px " + family;
}

// cb(theme) after every theme switch. Returns a function that removes the listener.
// The same moment is announced as the DOM event "themechange" on window (event.detail.theme).
export function onThemeChange(cb) {
  const fn = (e) => cb(e.detail && e.detail.theme ? e.detail.theme : currentTheme());
  window.addEventListener("themechange", fn);
  return () => window.removeEventListener("themechange", fn);
}

// --- colour parsing --------------------------------------------------------

const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };

// "#abc", "#aabbcc", "#aabbcc80", "rgb(1, 2, 3)", "rgba(1,2,3,0.5)", "white", "black" -> [r, g, b, a] or null
export function parseColor(str) {
  if (typeof str !== "string") return null;
  const s = str.trim().toLowerCase();
  if (NAMED[s]) return NAMED[s].slice();
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let hex = m[1];
    if (hex.length === 3 || hex.length === 4) hex = hex.split("").map((c) => c + c).join("");
    if (hex.length !== 6 && hex.length !== 8) return null;
    const n = (i) => parseInt(hex.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    let a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  }
  return null;
}

const hex2 = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
function toCss([r, g, b, a]) {
  return a >= 1 ? "#" + hex2(r) + hex2(g) + hex2(b) : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${+a.toFixed(3)})`;
}

function luminance([r, g, b]) {
  const lin = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(c1, c2) {
  const a = luminance(c1), b = luminance(c2);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb([h, s, l]) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
  return [f(0), f(8), f(4)];
}

// --- mapping a light-theme colour to the current theme -----------------------

// lighter until it reaches `target` contrast against the dark panel
function liftForDark(rgb, target) {
  if (contrast(rgb, DARK_REF) >= target) return rgb;
  const [h, s] = rgbToHsl(rgb);
  let l = rgbToHsl(rgb)[2];
  let out = rgb;
  for (let i = 0; i < 40 && contrast(out, DARK_REF) < target; i++) {
    l = Math.min(1, l + 0.025);
    out = hslToRgb([h, Math.min(s, 0.85), l]);
  }
  return out;
}

// light background tint -> dark tint of the same hue
function darkTint(rgb, base, spread) {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb([h, Math.min(s, 0.45), base + (1 - l) * spread]);
}

const cache = new Map();

// themed(color, kind = "fg"): the colour to use in the current theme.
// Light theme: the colour unchanged. Dark theme:
//   "fg"     text, lines, 3D objects: designed dark variant (DARK_VARIANTS) or lighter until readable
//   "bg"     backgrounds: light tints become dark tints of the same hue, strong colours stay
//   "border" light neutral borders become dark grey, coloured ones are treated like "fg" (lower contrast)
// Unknown strings (e.g. "var(--x)", "transparent") come back unchanged.
export function themed(color, kind = "fg", theme = currentTheme()) {
  if (theme !== "dark" || typeof color !== "string") return color;
  const key = kind + "|" + color;
  if (cache.has(key)) return cache.get(key);
  let out = color;
  const c = parseColor(color);
  if (c) {
    const alpha = c[3];
    const hex = toCss([c[0], c[1], c[2], 1]);
    const hsl = rgbToHsl(c);
    if (kind === "bg") {
      if (alpha >= 0.6 && hsl[2] > 0.6) out = toCss([...darkTint(c, 0.12, 0.42), alpha]);
    } else if (kind === "border") {
      if (hsl[2] > 0.6) out = toCss([...darkTint(c, hsl[1] < 0.25 ? 0.22 : 0.26, 0.6), alpha]);
      else out = toCss([...(DARK_VARIANTS[hex] ? parseColor(DARK_VARIANTS[hex]) : liftForDark(c, 3)).slice(0, 3), alpha]);
    } else {
      if (DARK_VARIANTS[hex]) out = toCss([...parseColor(DARK_VARIANTS[hex]).slice(0, 3), alpha]);
      else out = toCss([...liftForDark(c, 4.5), alpha]);
      if (out === hex && alpha >= 1 && color.startsWith("#")) out = color; // keep the caller's spelling
    }
  }
  cache.set(key, out);
  return out;
}
