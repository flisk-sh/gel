// A new check has to find the mistake it was made for (docs/adr/0107). No network here: the files come from the test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARDS } from "../lib/guards.mjs";
import { budget, proven } from "../lib/budget.mjs";
import { fetchFile, replay, replayOne, wrongEntry } from "../lib/replay.mjs";

const A = "a".repeat(40), B = "b".repeat(40);
const entry = { fix: "https://github.com/o/r/pull/1", before: A, after: B, files: ["src/a.js"] };
const guard = { run: ({ files }) => ({ findings: files.filter((f) => f.endsWith("bad.js")) }) };
const code = (at) => async (_repo, sha, file) => (at[sha].includes(file) ? "x" : null);

test("found before and gone after: the check is proven", async () => {
  const e = { ...entry, files: ["src/bad.js", "src/good.js"] };
  assert.deepEqual(await replayOne(guard, e, code({ [A]: ["src/bad.js"], [B]: ["src/good.js"] })), { ok: true, before: 1, after: 0, why: null });
});

test("a check that misses the mistake, still finds it, or has nothing to read is not", async () => {
  const e = { ...entry, files: ["src/bad.js", "src/good.js"] };
  const why = async (before, after) => (await replayOne(guard, e, code({ [A]: before, [B]: after }))).why;
  assert.match(await why(["src/good.js"], ["src/good.js"]), /does not find/);
  assert.match(await why(["src/bad.js"], ["src/bad.js"]), /still finds/);
  assert.match(await why([], ["src/good.js"]), /none of the files/);
});

test("an entry has a fix on GitHub, two full commits and files inside the repository", () => {
  assert.equal(wrongEntry(entry), null);
  for (const more of [{ fix: "https://example.com/o/r/pull/1" }, { before: "abc" }, { after: A }, { files: [] }, { files: ["../x"] }, { files: ["/etc/passwd"] }, { files: ["a/../../x"] }]) assert.ok(wrongEntry({ ...entry, ...more }), JSON.stringify(more));
});

test("a file is read again after a fault, a missing one is null, and a fault that stays is an error", async () => {
  const answers = (...list) => { let i = 0; return { wait: async () => {}, get: async () => { const s = list[Math.min(i++, list.length - 1)]; if (s === 0) throw new Error("no network"); return { status: s, ok: s === 200, text: async () => "code" }; } }; };
  assert.equal(await fetchFile("o/r", A, "a.js", answers(0, 503, 200)), "code");
  assert.equal(await fetchFile("o/r", A, "a.js", answers(404)), null);
  await assert.rejects(fetchFile("o/r", A, "a.js", answers(503)), /answered 503/);
});

test("replay goes over every card that has one", async () => {
  const cards = [{ name: "one", replay: [{ ...entry, files: ["bad.js"] }] }, { name: "two" }];
  const rows = await replay({ cards, load: async () => guard, read: code({ [A]: ["bad.js"], [B]: [] }) });
  assert.deepEqual(rows.map((r) => [r.guard, r.fix, r.ok]), [["one", entry.fix, true]]);
});

test("a new check needs one, except for a risk or a check of the pull request alone", () => {
  const card = { name: "new", set: "core", guard: "secrets", kinds: ["js"], level: "report", because: { seen: ["https://github.com/a/one/pull/1", "https://github.com/a/two/pull/2"] } };
  assert.match(budget([card]).problems.join(), /"replay" on its card/);
  assert.equal(proven({ ...card, replay: [entry] }), null);
  assert.equal(proven({ ...card, kinds: ["pull-request"] }), null);
  assert.equal(proven({ ...card, because: { risk: "key", how: "x" } }), null);
  assert.ok(proven({ ...card, kinds: ["js", "pull-request"] }));
});

test("the entries on our cards are well formed", () => {
  for (const c of Object.values(CARDS)) for (const e of c.replay ?? []) assert.equal(wrongEntry(e), null, c.name);
});
