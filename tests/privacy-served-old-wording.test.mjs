// A generated page from before ADR 0021 says "Not found in the code." for stores it never looked at. It must not be published.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planServe } from "../lib/privacy-served.mjs";

const plan = (md) => planServe((f) => ({ "PRIVACY.md": md, "wrangler.toml": 'name = "x"\n' })[f] ?? null, ["PRIVACY.md", "wrangler.toml"]);

test("a generated page with the old wording is not served until it is written again", () => {
  assert.match(plan("# Privacy\n<!-- gel:privacy facts=abcdef01 -->\n## What is stored\nNot found in the code.\n").skip, /old wording/);
  assert.ok(plan("# Privacy\n<!-- gel:privacy facts=abcdef01 -->\n## What is stored\n- `users`: id\n").files.length);
  assert.ok(plan("# Privacy\nA person wrote: Not found in the code.\n").files.length);
});
