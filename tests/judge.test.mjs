import { test } from "node:test";
import assert from "node:assert/strict";
import { dedupe, collapse, runClosed } from "../lib/judge.mjs";

test("dedupe drops a finding repeated on the same file, line and message", () => {
  const f = { file: "a.md", line: 3, message: "dead link" };
  assert.deepEqual(dedupe([f, { ...f }, { ...f, line: 4 }]), [f, { ...f, line: 4 }]);
});

test("collapse keeps three of one message and sums the rest in one line", () => {
  const many = ["a", "b", "c", "d", "e"].map((x) => ({ file: `${x}.yml`, line: 1, message: "no timeout" }));
  const out = collapse([...many, { file: "z.yml", line: 2, message: "other" }]);
  assert.equal(out.length, 5);
  assert.equal(out[3].collapsed, 2);
  assert.match(out[3].message, /same in 2 more place\(s\): d\.yml, e\.yml \(no timeout\)/);
  assert.equal(out[4].message, "other");
});

test("collapse leaves short lists alone", () => {
  const two = [{ file: "a", message: "x" }, { file: "b", message: "x" }];
  assert.deepEqual(collapse(two), two);
});

test("a guard that crashes fails closed instead of passing or killing the run", async () => {
  const res = await runClosed({ run: () => { throw new Error("boom"); } }, {});
  assert.equal(res.pass, false);
  assert.equal(res.crashed, true);
  assert.match(res.findings[0].message, /fails closed: boom/);
});

test("a guard that passes still passes, with its findings deduped", async () => {
  const f = { file: "a", line: 1, message: "m" };
  const res = await runClosed({ run: async () => ({ pass: true, findings: [f, f] }) }, {});
  assert.deepEqual(res, { pass: true, findings: [f] });
});
