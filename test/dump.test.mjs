import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  readNotes, addNote, updateNote, removeNote, restoreNote,
  readDraft, writeDraft, dayLabel,
} from "../js/dump.js";

let map;
let full;
globalThis.localStorage = {
  getItem: (k) => map.get(k) ?? null,
  setItem: (k, v) => {
    if (full) throw new Error("QuotaExceededError");
    map.set(k, String(v));
  },
  removeItem: (k) => map.delete(k),
};
beforeEach(() => {
  map = new Map();
  full = false;
});
const texts = () => readNotes().map((n) => n.text);

test("notes are newest first, trimmed, and keep inner line breaks", () => {
  addNote("one", 1);
  addNote("  two\nlines ", 2);
  assert.deepEqual(texts(), ["two\nlines", "one"]);
});

test("blank notes are ignored", () => {
  assert.equal(addNote(" \n "), null);
  assert.deepEqual(readNotes(), []);
});

test("update changes only its note; blank is ignored", () => {
  addNote("a", 1);
  const b = addNote("b", 2);
  assert.equal(updateNote(b.id, "B"), true);
  assert.equal(updateNote(b.id, "  "), false);
  assert.deepEqual(texts(), ["B", "a"]);
});

test("restore undoes a remove in place", () => {
  const [a, b, c] = ["a", "b", "c"].map((t, i) => addNote(t, i + 1));
  for (const note of [a, b, c]) {
    removeNote(note.id);
    assert.equal(readNotes().length, 2);
    restoreNote(note);
    assert.deepEqual(texts(), ["c", "b", "a"]);
  }
});

test("a refused write is reported and leaves existing notes intact", () => {
  const a = addNote("a", 1);
  full = true;
  assert.equal(addNote("b", 2), null);
  assert.equal(removeNote(a.id), false);
  assert.deepEqual(texts(), ["a"]);
});

test("corrupt storage reads as empty", () => {
  for (const raw of ["{not json", "{}", "null", '[null,{"id":1}]']) {
    map.set("mindbob:dump:notes", raw);
    assert.deepEqual(readNotes(), []);
  }
});

test("draft round-trips and clears", () => {
  writeDraft("half a thou");
  assert.equal(readDraft(), "half a thou");
  writeDraft("");
  assert.equal(readDraft(), "");
});

test("dayLabel uses local calendar days", () => {
  const now = new Date(2026, 0, 1, 0, 30);
  assert.equal(dayLabel(new Date(2026, 0, 1, 0, 5).getTime(), now), "today");
  assert.equal(dayLabel(new Date(2025, 11, 31, 23, 59).getTime(), now), "yesterday");
  assert.equal(dayLabel(new Date(2025, 11, 12).getTime(), now), "12 Dec 2025");
  assert.equal(dayLabel(new Date(2026, 0, 3).getTime(), new Date(2026, 5, 1)), "3 Jan");
});
