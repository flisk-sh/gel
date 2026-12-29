import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../guards/dependabot-config/index.mjs";
import { fixDependabot, pointAtRoot } from "../lib/fix-dependabot.mjs";
import { dependabotHold, verdict } from "../lib/merge-green.mjs";

const CFG = `version: 2
updates:
  - package-ecosystem: bun
    directories:
      - "/"
      - "/services/a/api"
      - "/services/a/web"
    schedule:
      interval: weekly
`;
const TREE = { "package.json": JSON.stringify({ workspaces: ["services/*/*"] }), "bun.lock": "", "services/a/api/package.json": "{}", "services/a/api/bun.lock": "", "services/a/web/package.json": "{}", ".github/dependabot.yml": CFG };
const guard = (tree) => run({ files: Object.keys(tree), read: (f) => tree[f] ?? null }).findings;

test("a workspace member is a miss with or without a lockfile of its own", () => {
  assert.deepEqual(guard(TREE).map((f) => f.dir), ["/services/a/api", "/services/a/web"]);
});

test("a folder outside the workspaces keeps its own lockfile", () => {
  assert.deepEqual(guard({ ...TREE, "package.json": "{}" }).map((f) => f.dir), ["/services/a/web"]);
});

test("the fixer points the entry at the root and the guard is then satisfied", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-dep-"));
  try {
    for (const [f, text] of Object.entries(TREE)) { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), text); }
    const r = fixDependabot(root, guard(TREE), Object.keys(TREE));
    assert.deepEqual(r.files, [".github/dependabot.yml"]);
    const next = readFileSync(join(root, ".github/dependabot.yml"), "utf8");
    assert.match(next, /    directory: "\/"\n    schedule:/);
    assert.deepEqual(guard({ ...TREE, ".github/dependabot.yml": next }), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("two entries that would both read the root are left to a person", () => {
  const two = "updates:\n  - package-ecosystem: bun\n    directory: /\n  - package-ecosystem: bun\n    directory: /a\n";
  assert.match(pointAtRoot(two, new Set(["/a"])), /^!/);
});

const pr = (over) => ({ title: "chore(deps): bump x from 1.0.0 to 1.0.1", author: { login: "app/dependabot" }, headRefOid: "abc", pushes: [{ activity_type: "branch_creation", after: "abc", actor: { login: "dependabot[bot]" } }], createdAt: "2026-12-22T00:00:00Z", baseRefName: "main", headRefName: "dependabot/x", mergeable: "MERGEABLE", commits: [], files: [{ path: "package.json" }], ...over });
const ran = (name) => ({ name, status: "completed", conclusion: "success", completed_at: "2026-12-23T10:00:00Z", app: { slug: "github-actions" } });
const judge = (over, names) => verdict({ pr: pr(over), repo: "r", base: "main", runs: names.map(ran), now: Date.parse("2026-12-23T12:00:00Z") }).verdict;

test("a digest or a flisk-sh workflow commit is no major version; another action's commit still is not merged", () => {
  const hold = (title) => dependabotHold({ title });
  assert.equal(hold("bump node from `454d0b0` to `5f34ae8`"), null);
  assert.equal(hold(`bump flisk-sh/.github/.github/workflows/x.yml from 34bb${"a".repeat(36)} to 9e0f${"b".repeat(36)}`), null);
  // Dependabot writes "Bump" with a capital where the commit has a prefix
  assert.equal(hold(`chore(deps): Bump flisk-sh/.github/.github/workflows/x.yml from 7c43${"a".repeat(36)} to 531a${"b".repeat(36)}`), null);
  assert.equal(hold("chore(deps): Bump hono from 4.0.0 to 5.0.0"), "a runtime major version");
  assert.equal(hold(`bump other/action from ${"a".repeat(40)} to ${"b".repeat(40)}`), "no version change found");
  assert.equal(hold("bump hono from 4.0.0 to 5.0.0"), "a runtime major version");
});

test("a repository's own job counts as a test whatever its name; scanners alone do not", () => {
  assert.equal(judge({}, ["Web", "gel / GEL guards"]), "merge");
  assert.equal(judge({}, ["gel / GEL guards", "codeql / Analyze (actions)", "SonarCloud"]), "skip");
  assert.equal(judge({ files: [{ path: ".github/workflows/ci.yml" }] }, ["codeql / Analyze (actions)"]), "merge");
});
