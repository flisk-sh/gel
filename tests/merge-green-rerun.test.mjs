// The merge job starts the checks again, once, on a pull request that is red only because a download broke off (docs/adr/0056).
// Most of these are pull requests it must leave alone.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mayRerun, RERUN, RETRY } from "../lib/merge-green.mjs";
import { handMade } from "../lib/org-pr.mjs";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));
const URL1 = "https://github.com/o/app/pull/1";
const at = new Date(Date.now() - 3_600_000).toISOString();
const stamp = (lines) => lines.map((l) => `2026-12-27T01:34:00.1234567Z ${l}`).join("\n");
const DOWNLOAD = stamp(["##[group]Run curl", "\u001b[36;1mcurl -fsSL -o tool.tgz https://github.com/a/b/releases/download/v1/tool.tgz\u001b[0m", "shell: /usr/bin/bash -e {0}", "##[endgroup]", "curl: (22) The requested URL returned error: 503", "##[error]Process completed with exit code 22."]);
const REAL = stamp(["##[group]Run npm test", "\u001b[36;1mnpm test\u001b[0m", "shell: /usr/bin/bash -e {0}", "##[endgroup]", "not ok 1 - adds", "##[error]Process completed with exit code 1."]);
const commit = (messageHeadline) => ({ messageHeadline, committedDate: at, authors: [{ login: "odykyi", name: "odykyi" }] });

/** One pass over one pull request with one red check. Returns the job's words and what it wrote to GitHub. */
function run({ pr = {}, log = DOWNLOAD, attempt = 1, statuses = {}, apply = true, oldGh = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "merge-rerun-"));
  try {
    const gh = join(dir, "gh"), wrote = join(dir, "wrote");
    const view = { url: URL1, state: "OPEN", createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "claude/x", headRefOid: "sha1", baseRefName: "main", reviewDecision: "", reviews: [], mergeable: "MERGEABLE", commits: [commit("feat: x")], author: { login: "odykyi" }, title: "feat: x", body: "", files: [{ path: "a.js" }], ...pr };
    const failed = { id: 7, name: "test", status: "completed", conclusion: "failure", started_at: at, app: { slug: "github-actions" } };
    // the first pattern that fits answers; a text is an answer as it stands, null is "not there"
    const answers = [
      ["^search .*--created >=", [{ url: URL1, repository: { name: "app" } }]],
      ["^search ", []],
      ["^pr view", view],
      ["graphql", { data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } }, search: { pageInfo: { hasNextPage: false }, nodes: [] } } }],
      ["/activity\\?", [{ activity_type: "branch_creation", after: "sha1", actor: { login: "odykyi" } }]],
      ["-X (POST|PATCH) ", { sha: "made" }],
      ["commits/sha1/check-runs", { total_count: 1, check_runs: [failed] }],
      ["/annotations", [{ message: "Process completed with exit code 22." }]],
      ["/status\\?", { total_count: 0, statuses: [], ...statuses }],
      ["actions/jobs/7/logs( --allow-escape-sequences)?$", log],
      ["actions/jobs/7$", { conclusion: "failure", run_attempt: attempt, steps: [{ name: "Install the tool", conclusion: "failure" }] }],
      ["git/commits/sha1$", { tree: { sha: "tree1" } }],
      [".", { default_branch: "main", private: false, login: "gel", id: 1 }],
    ];
    writeFileSync(wrote, "");
    writeFileSync(gh, `#!${process.execPath}
const fs = require("node:fs"), line = process.argv.slice(2).join(" ");
if (/-X (POST|PATCH) /.test(line)) fs.appendFileSync(${JSON.stringify(wrote)}, JSON.stringify([line, JSON.parse(fs.readFileSync(0, "utf8"))]) + "\\n");
const [, answer] = ${JSON.stringify(answers)}.find(([re]) => new RegExp(re).test(line));
// the runner's gh refuses colour codes without the flag, and an older gh does not know the flag (flisk-saas-starter#142)
const flag = line.includes(" --allow-escape-sequences");
if (flag && ${oldGh}) { process.stderr.write("unknown flag: --allow-escape-sequences\\n"); process.exit(1); }
if (!flag && !${oldGh} && typeof answer === "string" && answer.includes("\\u001b")) { process.stderr.write("the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway\\n"); process.exit(1); }
if (answer === null) { process.stderr.write("HTTP 410: Gone\\n"); process.exit(1); }
process.stdout.write(typeof answer === "string" ? answer : JSON.stringify(answer));
`);
    chmodSync(gh, 0o755);
    const out = execFileSync(process.execPath, [script, "--org", "o", "--only", "app", ...(apply ? ["--apply"] : [])], { encoding: "utf8", timeout: 60_000, env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_CONTRIBUTORS_PAUSE: "", GEL_BOT_LOGIN: "", STATUS_TOKEN: "" } });
    return { out, wrote: readFileSync(wrote, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("a failed download: one empty commit on the branch, and no force", () => {
  const { out, wrote } = run();
  assert.match(out, /^rerun https:\/\/github\.com\/o\/app\/pull\/1 a download failed/m);
  assert.equal(wrote.length, 2, out);
  const [[, made], [path, moved]] = wrote;
  assert.equal(made.message.split("\n")[0], RERUN);
  assert.deepEqual([made.tree, made.parents], ["tree1", ["sha1"]]);
  assert.match(path, /git\/refs\/heads\/claude\/x/);
  assert.deepEqual(moved, { sha: "made" });
});

test("a gh that does not know the flag for colour codes reads the log too", () => {
  assert.match(run({ oldGh: true }).out, /^rerun /m);
});

test("a dry run says it and writes nothing", () => {
  const { out, wrote } = run({ apply: false });
  assert.match(out, /^rerun /m);
  assert.deepEqual(wrote, []);
});

for (const [why, given] of Object.entries({
  "a real failure": { log: REAL },
  "the same failure after a new try of the job": { attempt: 2 },
  "a commit that only started the checks again": { pr: { commits: [commit("feat: x"), commit(RERUN)] } },
  "a draft": { pr: { isDraft: true } },
  "a held one": { pr: { labels: [{ name: "hold" }] } },
  "one with changes requested": { pr: { reviewDecision: "CHANGES_REQUESTED" } },
  "one from a fork": { pr: { isCrossRepository: true } },
  "a person's branch": { pr: { headRefName: "fix-login" } },
  "a red commit status beside it": { statuses: { total_count: 1, statuses: [{ context: "deploy", state: "failure" }] } },
  "statuses that are not all on the page": { statuses: { total_count: 101 } },
  "a log that is gone": { log: null },
})) test(`left alone: ${why}`, () => {
  const { out, wrote } = run(given);
  assert.deepEqual(wrote, [], out);
  assert.doesNotMatch(out, /^rerun /m);
  assert.match(out, /^skip /m);
});

test("only branches of an agent or of GEL, and never twice in a row", () => {
  const pr = (headRefName, ...headlines) => ({ headRefName, commits: headlines.map(commit) });
  for (const branch of ["claude/x", "gel/batch"]) assert.equal(mayRerun(pr(branch, "feat: x")), true, branch);
  for (const branch of ["dependabot/npm/a", "feature/x", "gel/else"]) assert.equal(mayRerun(pr(branch, "feat: x")), false, branch);
  for (const again of [RERUN, RETRY]) assert.equal(mayRerun(pr("claude/x", "feat: x", again)), false, again);
  assert.equal(mayRerun(pr("claude/x", "feat: x", RERUN, "fix: y")), true);
  assert.equal(mayRerun(pr("claude/x")), false);
});

test("the empty commit is not taken for one a person made", () => {
  const made = (message) => ({ author: { login: "gel" }, commit: { message, author: { name: "gel" } } });
  assert.equal(handMade([made("chore: x"), made(`${RERUN}\n\nSigned-off-by: gel`)], "gel", "chore: x"), false);
  assert.equal(handMade([made("chore: x"), made("fix: by hand")], "gel", "chore: x"), true);
});
