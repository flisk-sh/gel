import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));

// A gh with two approved fork pull requests in o/app and one in o/gel, all green.
const fakeGh = (log, holdLater, commentLater) => `#!${process.execPath}
// with holdLater, the second read of a pull request finds it labelled hold
const held = () => { const fs = require("node:fs"), seen = ${JSON.stringify(log)} + repo + process.argv.at(-1).split("/").pop(); const again = fs.existsSync(seen); fs.writeFileSync(seen, ""); return ${holdLater} && again ? [{ name: "hold" }] : []; };
const a = process.argv.slice(2);
const at = new Date(Date.now() - 3600000).toISOString();
const out = (v) => console.log(JSON.stringify(v));
const path = a.find((x) => x.startsWith("repos/")) ?? "";
const repo = path.split("/")[2];
const paged = (v) => out(a.includes("--slurp") ? [v] : v);
if (a[0] === "search") out([]);
else if (a[0] === "pr" && a[1] === "view") out({ state: "CLOSED" });
else if (a[0] === "pr") require("node:fs").appendFileSync(${JSON.stringify(log)}, a.join(" ") + "\\n");
else if (a[1] === "graphql" && a.join(" ").includes("reviewThreads")) { const fs = require("node:fs"), seen = ${JSON.stringify(log)} + "threads"; const again = fs.existsSync(seen); fs.writeFileSync(seen, ""); out({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: ${commentLater} && again ? [{ isResolved: false }] : [] } } } } }); }
else if (a[1] === "graphql") out({ data: { search: { pageInfo: { hasNextPage: false }, nodes: [["app", 1], ["app", 2], ["gel", 3]].map(([name, number]) => ({ number, isCrossRepository: true, repository: { name }, reviews: { totalCount: 1 } })) } } });
else if (/\\/pulls\\/\\d+$/.test(path)) out({ state: "open", draft: false, user: { login: "x", type: "User" }, head: { sha: "abc", repo: { full_name: "x/" + repo } }, base: { ref: "main", repo: { full_name: "o/" + repo } }, changed_files: 1, mergeable: true, mergeable_state: "clean", labels: held() });
else if (path.includes("/reviews")) paged([{ state: "APPROVED", commit_id: "abc", submitted_at: at, user: { login: "AK-Lmn", type: "User" } }]);
else if (path.includes("/permission")) out({ permission: "write" });
else if (path.includes("/files")) paged([{ filename: "a.js" }]);
else if (path.includes("/timeline")) paged([]);
else if (path.includes("/actions/runs")) out({ total_count: 0, workflow_runs: [] });
else if (path.includes("check-runs")) out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion: "success", started_at: at, completed_at: at }] });
else if (path.includes("/status")) out({ statuses: [] });
else if (path.includes("/rules/")) out([{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "test" }] } }]);
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

const run = (args, env = {}, holdLater = false, commentLater = false) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-contributor-"));
  try {
    const gh = join(dir, "gh");
    const log = join(dir, "log");
    writeFileSync(gh, fakeGh(log, holdLater, commentLater));
    writeFileSync(log, "");
    chmodSync(gh, 0o755);
    const out = execFileSync(process.execPath, [script, "--org", "o", ...args], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_CONTRIBUTORS_PAUSE: "", GEL_BOT_LOGIN: "", ...env } });
    return { out, merges: readFileSync(log, "utf8").split("\n").filter(Boolean) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("one contributor merge per repository, as a merge commit of the approved head, and none in gel", () => {
  const { out, merges } = run(["--apply"]);
  assert.deepEqual(merges, ["pr merge https://github.com/o/app/pull/1 --merge --match-head-commit abc"], out);
  assert.match(out, /hold .*pull\/2 contributor/);
});

test("a dry run or GEL_CONTRIBUTORS_PAUSE merges nothing", () => {
  assert.deepEqual(run([]).merges, []);
  assert.deepEqual(run(["--apply"], { GEL_CONTRIBUTORS_PAUSE: "1" }).merges, []);
});

test("a hold label added while the pull request was read stops the merge", () => {
  const { out, merges } = run(["--apply"], {}, true);
  assert.deepEqual(merges, [], out);
  assert.match(out, /changed while it was read: labelled hold/);
});

test("a review comment left while the pull request was read stops the merge (docs/adr/0123)", () => {
  const { out, merges } = run(["--apply", "--only", "app"], {}, false, true);
  assert.deepEqual(merges, [], out);
  assert.match(out, /changed while it was read: 1 review comment is not resolved/);
});
