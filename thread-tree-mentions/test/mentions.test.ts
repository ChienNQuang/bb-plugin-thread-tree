import test from "node:test";
import assert from "node:assert/strict";
import { messageThreadId, readSlots } from "../lib/mentions.ts";
import { threadSymbols, saveSymbolSlots } from "../sidebar/threadIdentity.ts";

const base = "https://bb.test/projects/abc/threads/thr_here";
test("links to a specific message resolve to the thread in both BB routes", () => {
  for (const href of ["/projects/abc/threads/thr_other#msg=20", "/threads/thr_other#msg=2", "thr_other"]) {
    assert.equal(messageThreadId(href, base), "thr_other");
  }
});
test("foreign links and other BB resources are left alone", () => {
  for (const href of ["https://other.test/threads/thr_other", "/threads/missing", "/files/thr_id", "/threads/thr_id/files", "https://["]) {
    assert.equal(messageThreadId(href, base), null);
  }
});
test("saved sidebar slots survive reordering or renaming and invalid storage falls back safely", () => {
  const rows = ["thr_a", "thr_b"].map((id, i) => ({
    id, createdAt: i, projectId: "proj", parentThreadId: null, isHidden: false, title: "Same",
  }));
  const slots = ["thr_a:4", "thr_b:8"];
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let value = JSON.stringify(slots);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => value } });
  try {
    assert.deepEqual(saveSymbolSlots(threadSymbols(rows.reverse(), readSlots())), slots);
    value = "invalid";
    assert.deepEqual(readSlots(), []);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
