import { test } from "node:test";
import assert from "node:assert/strict";
import { projectColors, treeColor } from "../src/treeColor.ts";
import { saveSymbolSlots, symbols, threadCodes, threadSymbols } from "../src/threadIdentity.ts";
import { searchThreads, type FilterThread } from "../src/statusFilters.ts";
import { foldState } from "../src/tree.ts";
import { statusLook } from "../src/statusLook.ts";

test("new projects take an unused color across collisions and palette exhaustion", () => {
  const ids = Array.from({ length: 100 }, (_, i) => "project-" + i);
  const original = projectColors(ids.slice(0, 14), []);
  const colors = projectColors(ids, [...ids].reverse());
  assert.equal(colors.size, ids.length);
  assert.equal(new Set(colors.values()).size, ids.length);
  assert.equal(colors.get(ids[0]!), treeColor(ids[0]!));
  for (const [id, color] of original) assert.equal(colors.get(id), color);
  assert.deepEqual(projectColors(ids.slice(0, 98), ids.slice(98)), colors);
});

test("short IDs extend only on collisions and ignore hidden or duplicate rows", () => {
  const rows = ["thr_abcde1", "thr_abcde2", "thr_abcdg1", "thr_zzzz11", "thr_zzzz11"].map(id => ({ id, isHidden: false }));
  const codes = threadCodes([...rows, { id: "thr_zzzz12", isHidden: true }]);
  assert.deepEqual([...codes.values()], ["ABCDE1", "ABCDE2", "ABCDG", "ZZZZ"]);
  assert.deepEqual(codes, threadCodes(rows.reverse()));
});

const row: FilterThread = {
  id: "thr_abcde1", projectId: "p", parentThreadId: null, lifecycleOwnerThreadId: null,
  isPinned: false, pinnedAt: null, pinSortKey: null, isHidden: false, isArchived: false, isUnread: false,
  status: "idle", indicator: "none", hasPendingInteraction: false, displayTitle: "Same title",
  activity: { backgroundAgents: 0, backgroundCommands: 0, workflows: 0 },
  createdAt: 0, updatedAt: 1, latestAttentionAt: 1, environment: null, host: { name: "Laptop" },
};

test("search disambiguates same-title threads by prefix, full ID or host", () => {
  const other = { ...row, id: "thr_abcde2", host: { name: "Server" } };
  const search = (query: string) => searchThreads([row, other], query, () => ({ projectName: null, pullRequestNumbers: [] }));
  assert.deepEqual(search("ABCDe1"), [row]);
  assert.deepEqual(search("thr_abcde2"), [other]);
  assert.deepEqual(search("same SERVER"), [other]);
  assert.deepEqual(search("abcd").length, 2);
});

test("waiting, live work, failed turns and requested input outrank completion", () => {
  assert.equal(foldState(row), "done");
  assert.equal(foldState({ ...row, isUnread: true }), "unread");
  assert.equal(foldState({ ...row, status: "pending" }), "waiting");
  assert.equal(foldState({ ...row, status: "active", runtimeStatus: "waiting-for-host" }), "waiting");
  assert.equal(foldState({ ...row, runtimeStatus: "provisioning" }), "running");
  assert.equal(foldState({ ...row, status: "active" }), "running");
  assert.equal(foldState({ ...row, status: "error" }), "error");
  assert.equal(foldState({ ...row, status: "active", hasPendingInteraction: true }), "input");
  assert.equal(new Set(Object.values(statusLook).map(s => s.color)).size, 6);
});

test("symbols ignore activity order, hidden rows and duplicates and vary across siblings", () => {
  const rows = Array.from({ length: symbols.length }, (_, i) => ({ ...row, id: "thr_" + i, createdAt: i }));
  const assigned = threadSymbols(rows);
  assert.equal(new Set(assigned.values()).size, rows.length);
  assert.deepEqual(threadSymbols([...rows].reverse().concat(rows)), assigned);
  assert.deepEqual(threadSymbols([{ ...row, isHidden: true }, ...rows]), assigned);
  const children = rows.map((r, i) => ({ ...r, id: "kid_" + i, parentThreadId: "thr_0", createdAt: 100 + i }));
  const full = threadSymbols([...rows, ...children]);
  assert.equal(new Set(children.map(t => full.get(t.id))).size, children.length);
  for (const [id, symbol] of assigned) assert.equal(full.get(id), symbol);
});

test("archiving a sibling does not change the remaining symbols", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ ...row, id: "thr_" + i, createdAt: i }));
  const assigned = threadSymbols(rows);
  const remaining = rows.slice(7);
  const current = threadSymbols(remaining, [...saveSymbolSlots(assigned), "thr_10:-1", "thr_11:NaN"]);
  for (const thread of remaining) assert.equal(current.get(thread.id), assigned.get(thread.id));
  assert.equal(saveSymbolSlots(current).length, remaining.length);
});
