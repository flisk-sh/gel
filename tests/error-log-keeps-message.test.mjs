import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/error-log-keeps-message/index.mjs";
import { CARDS } from "../lib/guards.mjs";

const check = (files) => run({ files: Object.keys(files).filter((f) => f !== "wrangler.toml"), read: (f) => files[f] ?? null });

test("error-log-keeps-message: names the line of a log that can lose the message", () => {
  const got = check({ "wrangler.toml": "", "src/app.ts": "ok();\nconsole.error('[x] failed:', error);\n" });
  assert.deepEqual(got.findings.map((f) => [f.file, f.line]), [["src/app.ts", 2]]);
});

test("error-log-keeps-message: the message in the first string passes, and so does a repository without a Worker", () => {
  assert.ok(check({ "wrangler.toml": "", "src/app.ts": "console.error(`[x] ${String(error)}`, error?.stack ?? error);\n" }).pass);
  assert.ok(check({ "src/app.ts": "console.error('[x]', error);\n" }).pass);
});

test("error-log-keeps-message: starts by reporting only", () => assert.equal(CARDS["error-log-keeps-message"].level, "report"));
