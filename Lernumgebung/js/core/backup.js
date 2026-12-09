// Progress backup: one JSON file with every localStorage entry of the learning environment
// (ticks, trainer state and prefs, layout, theme). Import checks the file, asks before overwriting
// and then reloads the page. The stored formats are not changed: values are copied as they are.
export const BACKUP_FORMAT = "robotics-a2-fortschritt";
export const BACKUP_VERSION = 1;
export const BACKUP_KEYS = [
  "robotics-a2-lernumgebung-v1", // app progress { done, last }
  "a2trainer.state.v1",          // trainer: cards, counts, exams
  "a2trainer.prefs.v1",          // trainer settings
  "robotics-a2-layout-v1",       // sizes, collapsed sidebar
  "robotics-a2-theme-v1",        // "light" | "dark" | "system" (plain text, not JSON)
  "robotics-a2-design-v1",       // design and animations { style, motion }
];
const PLAIN_TEXT = new Set(["robotics-a2-theme-v1"]);
const FLASH_KEY = "robotics-a2-import-msg";

// true if localStorage can be written in this browser (false e.g. with blocked site data)
export function storageWorks() {
  try {
    const k = "robotics-a2-probe";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return true;
  } catch (_) {
    return false;
  }
}

function readKey(key) {
  try {
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

export function makeBackup() {
  const entries = {};
  for (const k of BACKUP_KEYS) {
    const v = readKey(k);
    if (v !== null) entries[k] = v;
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: new Date().toISOString(), entries };
}

// counts the ticks in the app progress entry (a JSON string); 0 if it cannot be read
export function countDone(appEntry) {
  try {
    const s = JSON.parse(appEntry || "{}");
    let n = 0;
    for (const ch of Object.values((s && s.done) || {})) if (ch && typeof ch === "object") n += Object.values(ch).filter((v) => v === true).length;
    return n;
  } catch (_) {
    return 0;
  }
}

const stepsText = (n) => (n === 1 ? "1 erledigter Schritt" : `${n} erledigte Schritte`);

export function downloadBackup() {
  const data = makeBackup();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  a.href = url;
  a.download = `robotics-a2-fortschritt-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, message: `Gesichert: ${stepsText(countDone(data.entries[BACKUP_KEYS[0]]))}. Die Datei liegt in deinem Download-Ordner.` };
}

// Checks the text of a backup file. Never throws.
// -> { ok: true, entries, done } or { ok: false, error: "Meldung für die Oberfläche" }
export function parseBackup(text) {
  const fail = (error) => ({ ok: false, error });
  let data;
  try {
    data = JSON.parse(String(text).replace(/^﻿/, ""));
  } catch (_) {
    return fail("Die Datei ist keine gültige Sicherung (kein lesbares JSON).");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return fail("Die Datei ist keine Sicherung der Lernumgebung.");
  if (data.format !== BACKUP_FORMAT) return fail("Die Datei ist keine Sicherung dieser Lernumgebung.");
  if (typeof data.version !== "number" || data.version > BACKUP_VERSION) return fail("Die Sicherung stammt aus einer neueren Version und kann hier nicht geladen werden.");
  const raw = data.entries;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail("In der Sicherung fehlen die Daten.");
  const entries = {};
  for (const k of BACKUP_KEYS) {
    if (!(k in raw) || raw[k] === null) continue;
    let v = raw[k];
    if (typeof v === "object" && !PLAIN_TEXT.has(k)) v = JSON.stringify(v);
    if (typeof v !== "string") return fail(`Der Eintrag „${k}“ in der Sicherung ist beschädigt.`);
    if (PLAIN_TEXT.has(k)) {
      if (!["light", "dark", "system"].includes(v)) return fail(`Der Eintrag „${k}“ in der Sicherung ist beschädigt.`);
    } else {
      let parsed;
      try {
        parsed = JSON.parse(v);
      } catch (_) {
        return fail(`Der Eintrag „${k}“ in der Sicherung ist beschädigt.`);
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail(`Der Eintrag „${k}“ in der Sicherung ist beschädigt.`);
      if (k === BACKUP_KEYS[0] && parsed.done !== undefined && (typeof parsed.done !== "object" || Array.isArray(parsed.done))) {
        return fail("Der Fortschritt in der Sicherung ist beschädigt.");
      }
    }
    entries[k] = v;
  }
  if (!Object.keys(entries).length) return fail("Die Sicherung enthält keinen Fortschritt.");
  return { ok: true, entries, done: countDone(entries[BACKUP_KEYS[0]]), exported: typeof data.exported === "string" ? data.exported : "" };
}

// Small modal question. -> Promise<boolean>
export function confirmDialog({ title, text, ok = "OK", cancel = "Abbrechen" }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h2 class="modal-title"></h2><p class="modal-text"></p><div class="modal-actions"></div></div>';
    wrap.querySelector(".modal-title").textContent = title;
    wrap.querySelector(".modal-text").textContent = text;
    const mk = (label, cls, value) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ui-btn " + cls;
      b.textContent = label;
      b.addEventListener("click", () => close(value));
      wrap.querySelector(".modal-actions").appendChild(b);
      return b;
    };
    const cancelBtn = mk(cancel, "ui-btn-secondary", false);
    mk(ok, "ui-btn-primary", true);
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
      e.stopPropagation();
    };
    function close(value) {
      document.removeEventListener("keydown", onKey, true);
      wrap.remove();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(value);
    }
    wrap.addEventListener("click", (e) => {
      if (e.target === wrap) close(false);
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(wrap);
    cancelBtn.focus();
  });
}

function pickFile() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.style.display = "none";
    input.addEventListener("change", () => {
      const f = input.files && input.files[0];
      input.remove();
      resolve(f || null);
    });
    input.addEventListener("cancel", () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}

// Reads a backup file, asks before overwriting, writes it and reloads the page.
// -> Promise<{ ok, message }>; ok: false with a friendly message for broken files. Never rejects.
export async function importBackupFile(file) {
  try {
    if (!file) return { ok: false, message: "" };
    if (file.size > 5 * 1024 * 1024) return { ok: false, message: "Die Datei ist zu groß für eine Sicherung." };
    const text = await file.text();
    const res = parseBackup(text);
    if (!res.ok) return { ok: false, message: res.error };
    const when = res.exported ? new Date(res.exported) : null;
    const whenText = when && !isNaN(when) ? ` vom ${when.toLocaleDateString("de-DE")} ${when.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : "";
    const yes = await confirmDialog({
      title: "Fortschritt laden?",
      text: `Die Sicherung${whenText} enthält ${stepsText(res.done)}. Dein jetziger Fortschritt in diesem Browser (Haken, Trainer, Einstellungen) wird damit überschrieben.`,
      ok: "Überschreiben und laden",
    });
    if (!yes) return { ok: false, message: "Laden abgebrochen, nichts geändert." };
    if (!applyBackup(res.entries)) return { ok: false, message: "Der Browser lässt das Speichern nicht zu (z. B. privates Fenster)." };
    try {
      sessionStorage.setItem(FLASH_KEY, `Fortschritt geladen: ${stepsText(res.done)}.`);
    } catch (_) {
      /* the message after the reload is optional */
    }
    location.reload();
    return { ok: true, message: "Fortschritt geladen." };
  } catch (err) {
    console.error(err);
    return { ok: false, message: "Die Datei konnte nicht gelesen werden." };
  }
}

export async function importBackup() {
  return importBackupFile(await pickFile());
}

// message left by importBackupFile() before the reload (read once)
export function takeFlashMessage() {
  try {
    const m = sessionStorage.getItem(FLASH_KEY);
    if (m) sessionStorage.removeItem(FLASH_KEY);
    return m || "";
  } catch (_) {
    return "";
  }
}

// Writes the entries (keys missing in the backup are removed, so the state equals the backup).
export function applyBackup(entries) {
  try {
    for (const k of BACKUP_KEYS) {
      if (Object.prototype.hasOwnProperty.call(entries, k)) localStorage.setItem(k, entries[k]);
      else localStorage.removeItem(k);
    }
    return true;
  } catch (_) {
    return false;
  }
}
