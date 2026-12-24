// The merge job end to end, with a gh that answers for one autofix pull request (flisk-sh/gel#600): its commit says GEL wrote
// it, and only GitHub's push record tells whether that is so.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));

const fakeGh = (pusher) => `#!${process.execPath}
const a = process.argv.slice(2);
const at = "2026-12-21T00:00:00Z";
const out = (v) => console.log(JSON.stringify(v));
if (a[0] === "search") out(a.includes("--head") ? [{ url: "https://github.com/o/app/pull/1", repository: { name: "app" } }] : []);
else if (a[0] === "pr") out({ url: a[2], createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/fix-package-metadata", headRefOid: "abc", baseRefName: "main", reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: at, authors: [{ login: "", name: "GEL autofix" }] }], state: "OPEN", author: { login: "app/flisk-gel" }, title: "t", body: "", files: [{ path: "package.json" }] });
else if (a[1] === "repos/o/app/activity?ref=refs%2Fheads%2Fgel%2Ffix-package-metadata&per_page=100") out([
  { activity_type: "push", after: "abc", actor: { login: ${JSON.stringify(pusher)} } },
  { activity_type: "branch_creation", after: "old", actor: { login: "flisk-gel[bot]" } },
]);
else if (a[1].includes("check-runs")) out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion: "success", started_at: at }] });
else if (a[1].includes("/status")) out({ statuses: [] });
else if (a[1].includes("/actions/runs")) out({ workflow_runs: [] });
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

const runWith = (pusher) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-green-forged-"));
  try {
    const gh = join(dir, "gh.cjs");
    writeFileSync(gh, fakeGh(pusher));
    chmodSync(gh, 0o755);
    return execFileSync(process.execPath, [script, "--org", "o", "--only", "app"], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "" } });
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test("the same commit merges when GEL pushed it and is skipped when someone else did", () => {
  assert.match(runWith("flisk-gel[bot]"), /merge https:\/\/github\.com\/o\/app\/pull\/1 /);
  assert.match(runWith("someone"), /skip {2}https:\/\/github\.com\/o\/app\/pull\/1 GitHub's push record/);
});
