// The two guards of ADR 0049, on the texts and the repository they were made for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { admissions, run } from "../guards/said-untested/index.mjs";
import { browserScripts } from "../guards/browser-tests-run/index.mjs";

test("the descriptions of flisk-sh/learn#192, #193 and #194 are read as admissions", () => {
  assert.deepEqual(admissions("## Tested\n\n- [x] `bun test test` (247 pass)\n- [ ] Not tried on a real Fleet computer"), ["Not tried on a real Fleet computer"]);
  assert.deepEqual(admissions("- [ ] Not tried at a real provider: an agent cannot get Fleet access by itself yet").length, 1);
});
test("a long list does not slow the guard down, and a missing description is fine", () => {
  const t0 = Date.now();
  admissions(`${"- [ ] not ".repeat(20000)}\n${"not yet ".repeat(20000)}`);
  assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(admissions(null), []);
});
test("the finding names the line, the file and the ways out", () => {
  const r = run({ ctx: { claim: "x\n- [ ] Not tested" }, cfg: {}, changes: [{ status: "M", file: "src/a.js" }] });
  assert.equal(r.pass, false);
  for (const part of ["Not tested", "src/a.js", "draft", "tracked in #12"]) assert.ok(r.findings[0].message.includes(part), part);
});
test("a push scan has no description to judge", () => assert.equal(run({ ctx: {}, changes: null }).pass, true));
test("scripts that call each other end", () => {
  const read = () => JSON.stringify({ scripts: { a: "npm run b", b: "npm run a", e2e: "playwright test", all: "npm run e2e" } });
  assert.deepEqual(browserScripts(["package.json"], read).sort(), ["all", "e2e"]);
});
