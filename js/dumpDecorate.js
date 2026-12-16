// DUMP mode render: a composer (static in index.html, so it paints before any
// JS runs) above the stream of past notes grouped by day. This is the landing
// mode, so main.js imports it statically, unlike the other render modules.
import {
  readNotes,
  addNote,
  updateNote,
  removeNote,
  restoreNote,
  readDraft,
  writeDraft,
  dayLabel,
} from "./dump.js";

const UNDO_MS = 6000;
const SAVE_FAILED = "couldn't save — browser storage is full or disabled";

let noticeTimer = 0;

export function initDump(refs) {
  const { dumpForm, dumpInput } = refs;

  // Text typed before this module loaded wins over the stored draft.
  if (!dumpInput.value) dumpInput.value = readDraft();
  else writeDraft(dumpInput.value);
  fit(dumpInput);

  dumpInput.addEventListener("input", () => {
    writeDraft(dumpInput.value);
    fit(dumpInput);
  });
  dumpInput.addEventListener("keydown", (e) => {
    if (isSubmitKey(e)) {
      e.preventDefault();
      dumpForm.requestSubmit();
    }
  });
  dumpForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!dumpInput.value.trim()) return;
    if (!addNote(dumpInput.value)) {
      notice(refs, SAVE_FAILED);
      return; // keep the text in the composer
    }
    dumpInput.value = "";
    writeDraft("");
    fit(dumpInput);
    notice(refs, "");
    paint(refs);
    dumpInput.focus();
  });
}

export function renderDump(refs) {
  fit(refs.dumpInput); // may have been measured while hidden
  paint(refs);
  // Ready to type at once — but not on touch, where it would pop the keyboard.
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) refs.dumpInput.focus();
}

function paint(refs) {
  const out = document.createDocumentFragment();
  let label = null;
  let list = null;
  for (const note of readNotes()) {
    const day = dayLabel(note.at);
    if (day !== label) {
      label = day;
      const h = document.createElement("h2");
      h.className = "dump-day";
      h.textContent = day;
      list = document.createElement("ul");
      list.className = "dump-list";
      out.append(h, list);
    }
    list.appendChild(makeNote(refs, note));
  }
  if (!list) {
    const p = document.createElement("p");
    p.className = "dump-empty";
    p.textContent = "nothing here yet. let it out.";
    out.appendChild(p);
  }
  refs.dumpNotes.replaceChildren(out);
}

function makeNote(refs, note) {
  const li = document.createElement("li");
  li.className = "dump-note";

  const text = document.createElement("div");
  text.className = "dump-text";
  text.textContent = note.text;
  text.tabIndex = 0;
  text.title = "edit";
  text.setAttribute("role", "button");
  text.setAttribute("aria-label", `edit: ${note.text}`);
  text.addEventListener("click", () => beginEdit(refs, text, note));
  text.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    beginEdit(refs, text, note);
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "brain-remove";
  remove.textContent = "✕";
  remove.setAttribute("aria-label", "delete note");
  remove.addEventListener("click", () => {
    // Re-read: an edit may have just been committed by the blur.
    const current = readNotes().find((n) => n.id === note.id) || note;
    if (!removeNote(note.id)) return notice(refs, SAVE_FAILED);
    paint(refs);
    notice(refs, "note deleted", () => {
      if (!restoreNote(current)) return notice(refs, SAVE_FAILED);
      notice(refs, "");
      paint(refs);
    });
  });

  li.append(text, remove);
  return li;
}

// Swap the text for a textarea. Edits save as you type, so closing the app
// mid-edit loses nothing; Escape (or leaving it blank) restores the original.
// Finishing swaps just this note back rather than repainting the list, so a
// click that caused the blur still lands on the element it was aimed at.
function beginEdit(refs, textEl, note) {
  const original = note.text;
  const input = document.createElement("textarea");
  input.className = "dump-text dump-edit";
  input.rows = 1;
  input.value = original;
  input.setAttribute("aria-label", "edit note");

  let finished = false;
  const finish = (value) => {
    if (finished) return;
    finished = true;
    const next = value.trim() || original;
    if (updateNote(note.id, next)) note.text = next;
    else notice(refs, SAVE_FAILED);
    textEl.textContent = note.text;
    textEl.setAttribute("aria-label", `edit: ${note.text}`);
    input.replaceWith(textEl);
  };

  input.addEventListener("input", () => {
    updateNote(note.id, input.value);
    fit(input);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || isSubmitKey(e)) {
      e.preventDefault();
      finish(e.key === "Escape" ? original : input.value);
      textEl.focus();
    }
  });
  input.addEventListener("blur", () => finish(input.value));

  textEl.replaceWith(input);
  fit(input);
  input.focus();
  input.setSelectionRange(original.length, original.length);
}

// Plain Enter is a newline; Cmd/Ctrl+Enter saves.
function isSubmitKey(e) {
  return e.key === "Enter" && (e.metaKey || e.ctrlKey);
}

function fit(el) {
  el.style.height = "auto";
  if (el.scrollHeight) el.style.height = `${el.scrollHeight}px`;
}

// One-line message under the composer, with an optional timed undo.
function notice(refs, message, onUndo) {
  clearTimeout(noticeTimer);
  refs.dumpNotice.replaceChildren(message);
  if (!onUndo) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "brain-add-btn";
  b.textContent = "undo";
  b.addEventListener("click", onUndo);
  refs.dumpNotice.append(b);
  noticeTimer = setTimeout(() => refs.dumpNotice.replaceChildren(), UNDO_MS);
}
