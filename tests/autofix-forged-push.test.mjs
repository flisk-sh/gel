// The autofix merges a green pull request it finds open on its branch. Anyone who can push can put a commit there, so it asks
// GitHub's push record first (docs/adr/0014). Run end to end, with a gh that answers for one repository.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/autofix.mjs", import.meta.url));

const fakeGh = (pusher, log, threads) => `#!${process.execPath}
const a = process.argv.slice(2);
const out = (v) => console.log(JSON.stringify(v));
if (a[0] === "pr" && a[1] === "list") console.log("https://github.com/o/app/pull/1");
else if (a[0] === "pr" && a[1] === "view" && a.includes("body")) console.log("a fix");
else if (a[0] === "pr" && a[1] === "view") out({ headRefOid: "abc", mergeStateStatus: "CLEAN", mergeable: "MERGEABLE", reviewDecision: "", reviews: [], latestReviews: [], files: [], commits: [{ authors: [{ name: "GEL autofix" }] }], statusCheckRollup: [{ name: "test", status: "COMPLETED", conclusion: "SUCCESS" }] });
else if (a[0] === "pr" && a[1] === "merge") require("node:fs").appendFileSync(${JSON.stringify(log)}, a.join(" ") + "\\n");
else if (a[0] === "api" && a[1] === "repos/o/app/activity?ref=refs%2Fheads%2Fgel%2Ffix-pinned-actions&per_page=100") out([
  { activity_type: "push", after: "abc", actor: { login: ${JSON.stringify(pusher)} } },
  { activity_type: "branch_creation", after: "old", actor: { login: "flisk-gel[bot]" } },
]);
else if (a[1] === "graphql" && a.join(" ").includes("reviewThreads")) out({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: ${JSON.stringify(threads)} } } } } });
else if (a[0] === "api" && a[1].includes("/actions/runs")) out({ workflow_runs: [] });
else out([]);
`;

const runWith = (pusher, threads = []) => {
  const dir = mkdtempSync(join(tmpdir(), "autofix-forged-"));
  try {
    const log = join(dir, "merges");
    writeFileSync(join(dir, "gh"), fakeGh(pusher, log, threads));
    chmodSync(join(dir, "gh"), 0o755);
    const env = { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, GH_TOKEN: "x", GEL_PAUSE: "", GITHUB_STEP_SUMMARY: "" };
    const out = execFileSync(process.execPath, [script, "--fixer", "pinned-actions", "--repo", "o/app"], { encoding: "utf8", env });
    return { out, merges: existsSync(log) ? readFileSync(log, "utf8") : "" };
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test("a green pull request merges when only GEL pushed to it, and stays open when someone else did", () => {
  assert.match(runWith("flisk-gel[bot]").merges, /--match-head-commit abc/);
  const { out, merges } = runWith("someone");
  assert.equal(merges, "");
  assert.match(out, /not merged: GitHub's push record/);
});

test("a green pull request with an open review comment stays open (docs/adr/0123)", () => {
  const { out, merges } = runWith("flisk-gel[bot]", [{ isResolved: false }]);
  assert.equal(merges, "", out);
  assert.match(out, /a review comment is not resolved/);
});
