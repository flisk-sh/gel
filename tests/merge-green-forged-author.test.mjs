// The merge job end to end, with a gh that answers for one pull request of the autofix (flisk-sh/gel#600) or of an org job, or for an agent's: its commit names an account
// we trust, and only GitHub's push record tells whether that is so.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));

const fakeGh = (pusher, branch) => `#!${process.execPath}
const a = process.argv.slice(2);
const at = "2026-12-21T00:00:00Z";
const out = (v) => console.log(JSON.stringify(v));
if (a[0] === "search") out(a.includes(${JSON.stringify(branch.startsWith("claude/") ? "odykyi" : "--head")}) ? [{ url: "https://github.com/o/app/pull/1", repository: { name: "app" } }] : []);
else if (a[0] === "pr") out({ url: a[2], createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: ${JSON.stringify(branch)}, headRefOid: "abc", baseRefName: "main", reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: at, authors: [{ login: "", name: "GEL autofix" }] }], state: "OPEN", author: { login: ${JSON.stringify(branch.startsWith("claude/") ? "odykyi" : "app/flisk-gel")} }, title: "t", body: "", files: [{ path: "package.json" }] });
else if (a[1] === "repos/o/app/activity?ref=refs%2Fheads%2F${encodeURIComponent(branch)}&per_page=100") out([
  { activity_type: "push", after: "abc", actor: { login: ${JSON.stringify(pusher)} } },
  { activity_type: "branch_creation", after: "old", actor: { login: "flisk-gel[bot]" } },
]);
else if (a[1].includes("check-runs")) out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion: "success", started_at: at }] });
else if (a[1].includes("/status")) out({ statuses: [] });
else if (a[1].includes("/actions/runs")) out({ workflow_runs: [] });
else out({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } }, search: { pageInfo: { hasNextPage: false }, nodes: [] } }, default_branch: "main", private: false, login: "gel", id: 1 });
`;

const runWith = (pusher, branch) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-green-forged-"));
  try {
    const gh = join(dir, "gh.cjs");
    writeFileSync(gh, fakeGh(pusher, branch));
    chmodSync(gh, 0o755);
    return execFileSync(process.execPath, [script, "--org", "o", "--only", "app"], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "" } });
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test("the same commit merges when GEL pushed it and is skipped when someone else did", () => {
  for (const branch of ["gel/fix-package-metadata", "gel/batch", "gel/codeowners"]) {
    assert.match(runWith("flisk-gel[bot]", branch), /merge https:\/\/github\.com\/o\/app\/pull\/1 /, branch);
    assert.match(runWith("someone", branch), /skip {2}https:\/\/github\.com\/o\/app\/pull\/1 GitHub's push record/, branch);
  }
});

test("an agent's pull request merges when the owner's account or GEL pushed it and is skipped when someone else did", () => {
  for (const pusher of ["odykyi", "flisk-gel[bot]"]) assert.match(runWith(pusher, "claude/x"), /merge https:\/\/github\.com\/o\/app\/pull\/1 /, pusher);
  assert.match(runWith("someone", "claude/x"), /skip {2}https:\/\/github\.com\/o\/app\/pull\/1 GitHub's push record/);
});
