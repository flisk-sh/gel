// Two sessions that write an ADR on the same day take the same number (docs/adr/0040).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";

// taken twice before this test: links point at them, so they keep their names
const OLD = ["0010", "0014", "0019", "0021", "0033", "0036"];

test("an ADR number is used once", () => {
  const files = readdirSync(new URL("../docs/adr/", import.meta.url)).filter((f) => /^\d{4}-.+\.md$/.test(f));
  const twice = files.filter((f, i) => files.some((g, j) => i !== j && g.slice(0, 4) === f.slice(0, 4)) && !OLD.includes(f.slice(0, 4)));
  assert.deepEqual(twice, [], "take the next free number, and mind the open pull requests");
});
