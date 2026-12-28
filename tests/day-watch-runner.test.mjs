// 2026-12-28: the first look left out 39 repositories as "no test command we know"; Website among them has 35 test files (docs/adr/0113).
import assert from "node:assert/strict";
import { test } from "node:test";
import { command } from "../lib/day-watch.mjs";

const node = (...rest) => ["node", "--import", "c.mjs", "--test", "--test-reporter=tap", ...rest];
const texts = { "scripts/a.test.mjs": 'import { test } from "node:test";', "b.test.mjs": "import test from 'node:test'", "web/c.test.ts": 'import { expect } from "bun:test";', "d.test.ts": 'import { it } from "vitest";' };
const read = (f) => texts[f];

test("without a script the runner is the one that most test files import", () => {
  assert.deepEqual(command(null, "c.mjs", ["README.md", ...Object.keys(texts)], read), node("./scripts/a.test.mjs", "./b.test.mjs"));
  assert.deepEqual(command({ scripts: { test: "playwright test" } }, "c.mjs", ["web/c.test.ts"], read), ["bun", "test", "--preload", "c.mjs", "./web/c.test.ts"]);
});

test("tests of another runner, and paths that could be read as an option, are left out", () => {
  assert.equal(command({ scripts: { test: "vitest run" } }, "c.mjs", ["d.test.ts"], read), null);
  assert.equal(command(null, "c.mjs", ["a b.test.mjs"], () => texts["b.test.mjs"]), null);
  assert.deepEqual(command(null, "c.mjs", ["--x.test.mjs"], () => texts["b.test.mjs"]), node("./--x.test.mjs"));
});

test("a pattern in quotes is passed on without them", () => {
  assert.deepEqual(command({ scripts: { test: 'node --test "test/**/*.test.mjs"' } }, "c.mjs"), node("test/**/*.test.mjs"));
});
