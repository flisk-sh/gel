// GitHub refuses to start a workflow that uses an action the org does not allow, and no check on the pull request says so:
// #458 stopped the batch and the Dependabot job that way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const OWNERS = ["actions", "github", "flisk-sh", "oven-sh", "ruby", "anthropics", "cloudflare", "docker"];
const dir = new URL("../.github/workflows/", import.meta.url);

test("every workflow uses only actions from owners the org allows", () => {
  for (const f of readdirSync(dir)) {
    for (const [, owner] of readFileSync(new URL(f, dir), "utf8").matchAll(/^\s*(?:- )?uses:\s*["']?([\w-]+)\//gm)) assert.ok(OWNERS.includes(owner), `${f} uses an action from ${owner}`);
  }
});
