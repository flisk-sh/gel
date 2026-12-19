import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_WAIT_SECONDS } from "../lib/ctx-collect.mjs";

test("the wait for other checks ends at least 3 minutes before GitHub kills the GEL job", () => {
  const workflow = readFileSync(new URL("../.github/workflows/gel.yml", import.meta.url), "utf8");
  const minutes = Number(workflow.match(/timeout-minutes: (\d+)/)[1]);
  assert.ok(DEFAULT_WAIT_SECONDS <= minutes * 60 - 180, `${DEFAULT_WAIT_SECONDS}s of waiting in a ${minutes} minute job`);
});
