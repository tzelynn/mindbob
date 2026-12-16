import test from "node:test";
import assert from "node:assert/strict";

import { MODES, isMode, resolveMode, nextMode, resolveSwipe } from "../js/modes.js";

test("MODES lists the four modes in display order", () => {
  assert.deepEqual(MODES, ["dump", "checklist", "mood", "doodle"]);
});

test("isMode accepts known modes and rejects everything else", () => {
  for (const m of MODES) assert.equal(isMode(m), true);
  assert.equal(isMode("gallery"), false);
  assert.equal(isMode(""), false);
  assert.equal(isMode(undefined), false);
});

test("nextMode steps through the order", () => {
  assert.equal(nextMode("dump", 1), "checklist");
  assert.equal(nextMode("checklist", 1), "mood");
  assert.equal(nextMode("mood", -1), "checklist");
  assert.equal(nextMode("doodle", 1), "dump");
});

test("nextMode wraps around at both ends", () => {
  assert.equal(nextMode("doodle", 1), "dump");
  assert.equal(nextMode("dump", -1), "doodle");
});

test("nextMode cycles through every mode and returns home", () => {
  let m = MODES[0];
  for (let i = 0; i < MODES.length; i += 1) m = nextMode(m, 1);
  assert.equal(m, MODES[0]);
});

test("nextMode returns null for unknown modes", () => {
  assert.equal(nextMode("bogus", 1), null);
  assert.equal(nextMode(undefined, -1), null);
});

test("resolveSwipe requires a long enough horizontal move", () => {
  assert.equal(resolveSwipe(-47, 0), 0); // just under minDx
  assert.equal(resolveSwipe(-48, 0), 1);
  assert.equal(resolveSwipe(48, 0), -1);
  assert.equal(resolveSwipe(0, 0), 0);
});

test("resolveSwipe rejects diagonal/vertical gestures", () => {
  // |dx| must exceed ratio * |dy| (default 1.4)
  assert.equal(resolveSwipe(60, 50), 0);
  assert.equal(resolveSwipe(-60, 50), 0);
  assert.equal(resolveSwipe(80, 50), -1); // 80 > 1.4*50
});

test("resolveSwipe direction: swipe left advances, swipe right goes back", () => {
  assert.equal(resolveSwipe(-100, 5), 1);
  assert.equal(resolveSwipe(100, 5), -1);
});

test("resolveSwipe honours custom thresholds", () => {
  assert.equal(resolveSwipe(-30, 0, { minDx: 24 }), 1);
  assert.equal(resolveSwipe(-60, 50, { ratio: 1 }), 1);
});

test("resolveMode maps old names and falls back to the landing mode", () => {
  assert.equal(resolveMode("mood"), "mood");
  assert.equal(resolveMode("brain"), "checklist");
  assert.equal(resolveMode("nuggets"), "dump");
  for (const m of ["", undefined, "bogus", "constructor"]) assert.equal(resolveMode(m), "dump");
});
