import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ORG_JOBS, ORG_PREFIX } from "../lib/merge-green.mjs";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));

// A gh that knows two open pull requests: an org job's, and an autofix one the merge job must leave alone.
const fakeGh = (log) => `#!${process.execPath}
const a = process.argv.slice(2);
const at = "2026-12-01T00:00:00Z";
const heads = { 1: "gel/bump-pin", 2: "gel/fix-x" };
const out = (v) => console.log(JSON.stringify(v));
if (a[0] === "search") {
  require("node:fs").appendFileSync(${JSON.stringify(log)}, a.join(" ") + "\\n");
  const head = a.includes("--head") ? a[a.indexOf("--head") + 1] : null;
  out(head === null ? [] : Object.entries(heads).filter(([, h]) => h.startsWith(head)).map(([n]) => ({ url: "https://github.com/o/app/pull/" + n, repository: { name: "app" } })));
} else if (a[0] === "pr") out({ url: a[2], createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: heads[a[2].split("/").pop()], headRefOid: "abc", baseRefName: "main", reviewDecision: "", mergeable: "MERGEABLE", commits: [{ committedDate: at }], state: "OPEN", author: { login: "gel" }, title: "t", body: "", files: [] });
else if (a[1].includes("/activity?")) out([{ activity_type: "branch_creation", after: "abc", actor: { login: "flisk-gel[bot]" } }]);
else if (a[1].includes("check-runs")) out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion: "success", started_at: at }] });
else if (a[1].includes("/status")) out({ statuses: [] });
else out({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } }, search: { pageInfo: { hasNextPage: false }, nodes: [] } }, default_branch: "main", private: false, login: "gel", id: 1 });
`;

test("one pass stays far below GitHub's 30 searches a minute, and still finds the org jobs' pull requests", () => {
  const dir = mkdtempSync(join(tmpdir(), "merge-green-"));
  try {
    const log = join(dir, "log");
    const gh = join(dir, "gh.cjs");
    writeFileSync(gh, fakeGh(log));
    chmodSync(gh, 0o755);
    const out = execFileSync(process.execPath, [script, "--org", "o", "--only", "app"], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "" } });
    assert.match(out, /merge https:\/\/github\.com\/o\/app\/pull\/1 /);
    assert.match(out, /skip {2}https:\/\/github\.com\/o\/app\/pull\/2 not an agent branch/);
    const searches = readFileSync(log, "utf8").trim().split("\n").length;
    assert.ok(searches <= 5, `${searches} searches in one pass`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the one search covers every org job's branch", () => {
  for (const b of ORG_JOBS) assert.ok(b.startsWith(ORG_PREFIX), b);
});
