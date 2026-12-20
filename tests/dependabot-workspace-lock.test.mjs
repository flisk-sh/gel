import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/dependabot-config/index.mjs";

const repo = (cfg, extra = []) => {
  const files = ["package.json", "bun.lock", "services/app/web/package.json", ".github/dependabot.yml", ...extra];
  return run({ files, read: (f) => (f === ".github/dependabot.yml" ? cfg : "{}") });
};
const cfg = (dir) => `version: 2\nupdates:\n  - package-ecosystem: bun\n    directory: ${dir}\n    schedule:\n      interval: weekly\n`;

// flisk-sh/flisk-tools#127 and flisk-sh/readme-score#137: the bump left the root bun.lock behind
test("bun updates in a workspace member with no lockfile of its own fail, naming the line", () => {
  const r = repo(cfg("/services/app/web"));
  assert.equal(r.pass, false);
  assert.equal(r.findings[0].line, 4);
  assert.match(r.findings[0].message, /has no lockfile.*bun\.lock at the root.*directory: \//);
});

test("bun updates at the root, or in a member with its own lockfile, pass", () => {
  assert.equal(repo(cfg("/")).pass, true);
  assert.equal(repo(cfg("/services/app/web"), ["services/app/web/bun.lock"]).pass, true);
});
