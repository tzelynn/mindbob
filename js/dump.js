// Mind-dump storage: free-form notes, newest first, in localStorage (no
// backend). DOM-free so it's unit-testable; rendering is js/dumpDecorate.js.
//
// Unlike the other stores, writes REPORT failure (null / false) instead of
// degrading silently: the UI must not clear the composer unless the note
// really was saved.

const NOTES_KEY = "mindbob:dump:notes";
const DRAFT_KEY = "mindbob:dump:draft";

let counter = 0;
function newId(at) {
  counter += 1;
  return `${at.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function write(notes) {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
}

// [{ id, text, at }] — `at` is epoch ms. Newest first.
export function readNotes() {
  try {
    const stored = JSON.parse(localStorage.getItem(NOTES_KEY));
    return Array.isArray(stored)
      ? stored.filter(
          (n) => n && typeof n.id === "string" && typeof n.text === "string" && Number.isFinite(n.at)
        )
      : [];
  } catch {
    return [];
  }
}

// Returns the saved note, or null when blank / storage refused it.
export function addNote(text, at = Date.now()) {
  const clean = String(text ?? "").trim();
  if (!clean) return null;
  const note = { id: newId(at), text: clean, at };
  return write([note, ...readNotes()]) ? note : null;
}

// Blank text is ignored — emptying a note is not a way to delete it.
export function updateNote(id, text) {
  const clean = String(text ?? "").trim();
  if (!clean) return false;
  return write(readNotes().map((n) => (n.id === id ? { ...n, text: clean } : n)));
}

export function removeNote(id) {
  return write(readNotes().filter((n) => n.id !== id));
}

// Undo of removeNote: puts the note back in its chronological place.
export function restoreNote(note) {
  const others = readNotes().filter((n) => n.id !== note.id);
  const i = others.findIndex((n) => n.at <= note.at);
  others.splice(i < 0 ? others.length : i, 0, note);
  return write(others);
}

// The unsaved composer text, so a half-written thought survives a reload.
export function readDraft() {
  try {
    return localStorage.getItem(DRAFT_KEY) || "";
  } catch {
    return "";
  }
}

export function writeDraft(text) {
  try {
    if (text) localStorage.setItem(DRAFT_KEY, text);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* the text is still in the composer */
  }
}

// Heading for a note's LOCAL calendar day: "today", "yesterday", "12 Dec",
// or "12 Dec 2025" outside the current year.
export function dayLabel(at, now = new Date()) {
  const d = new Date(at);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(d, now)) return "today";
  if (sameDay(d, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) {
    return "yesterday";
  }
  const month = d.toLocaleDateString("en-GB", { month: "short" });
  const year = d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${month}${year}`;
}
