import { test } from "node:test";
import assert from "node:assert/strict";
import { mergePackageText, merge3 } from "../lib/merge-package.mjs";
import { isTemporary } from "../lib/pr-conflicts.mjs";

const pkg = (deps) => JSON.stringify({ name: "a", devDependencies: deps }, null, 2);

test("two dependency bumps keep both, and the higher version of the same one", () => {
  const out = mergePackageText(pkg({ vite: "^4.0.0", vitest: "^1.6.1", old: "1.0.0" }), pkg({ vite: "^5.0.0", vitest: "^5.1.2", old: "1.0.0" }), pkg({ vite: "^6.1.0", vitest: "^1.6.1" }));
  assert.deepEqual(JSON.parse(out).devDependencies, { vite: "^6.1.0", vitest: "^5.1.2" });
});

test("a change that is not a version is left to someone else", () => {
  assert.throws(() => merge3({ scripts: { t: "a" } }, { scripts: { t: "b" } }, { scripts: { t: "c" } }), /scripts\.t/);
});

test("a rate limit is temporary, a refused resolution is not", () => {
  assert.equal(isTemporary(new Error("inference returned HTTP 429")), true);
  assert.equal(isTemporary(new Error("a.mjs: the model's resolution drops one side's lines")), false);
});
