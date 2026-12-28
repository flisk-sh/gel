// gel/batch after someone else pushed to it: it merges by itself only when GEL has replaced everything they pushed (docs/adr/0014).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CARRIES_OVER, ORG_JOBS, UNPROVEN, readReplaced, requiredOnly, verdict } from "../lib/merge-green.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import { madeBy } from "../lib/batch/plan.mjs";

const at = "2027-01-01T00:00:00Z";
const GEL = "flisk-gel[bot]";
const push = (login, after, activity_type = "push") => ({ activity_type, after, actor: { login } });
const commit = (sha, parent, over = {}) => ({
  sha, parents: [{ sha: parent }], author: { login: GEL }, committer: { login: "web-flow" },
  commit: { message: "docs(agents): point to the Flisk principles\n\nbody", verification: { verified: true, reason: "valid" } }, ...over,
});
const said = (message) => ({ commit: { message, verification: { verified: true } } });
// GEL made it, someone pushed "theirs", GEL replaced the branch with two commits on main
const pushes = [push(GEL, "two", "force_push"), push("someone", "theirs"), push(GEL, "first", "branch_creation")];
const replaced = { total: 2, commits: [commit("one", "main1"), commit("two", "one")], from: "main1", shared: { theirs: "main0" } };
const pr = {
  headRefOid: "two", createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/batch", baseRefName: "main",
  reviewDecision: "", mergeable: "MERGEABLE", author: { login: "app/flisk-gel" }, title: "t", files: [{ path: "AGENTS.md" }],
  commits: [{ committedDate: at, messageHeadline: "docs(agents): point to the Flisk principles", authors: [{ login: GEL }] }], pushes, replaced,
};
const ask = (over = {}, repo = "chat") => verdict({ pr: { ...pr, ...over }, repo, base: "main", runs: [{ name: "test", conclusion: "success", status: "completed", started_at: at }], now: Date.parse("2027-01-02T12:00:00Z") });
const held = (v, what) => { assert.equal(v.verdict, "skip", what); assert.equal(v.why, UNPROVEN, what); };
const having = (over) => ({ replaced: { ...replaced, ...over } });

test("a batch that GEL replaced after someone else's push merges once every check passed", () => {
  assert.equal(ask().verdict, "merge");
  assert.equal(ask({ pushes: [push(GEL, "two"), push(GEL, "one", "force_push"), ...pushes.slice(1)] }).verdict, "merge", "GEL added a commit to its own rebuild");
});

test("the push record must show the replacement", () => {
  for (const [what, record] of Object.entries({
    "someone pushed after GEL": [push("someone", "two"), ...pushes],
    "someone pushed again and GEL only added to it": [push(GEL, "two"), push("someone", "x"), ...pushes.slice(1)],
    "GEL never replaced the branch": [push(GEL, "two"), ...pushes.slice(1)],
    "a workflow's own token replaced it": [push("github-actions[bot]", "two", "force_push"), ...pushes.slice(1)],
    "a push landed after the pull request was read": [push(GEL, "later", "force_push"), ...pushes],
    "the record does not reach the creation": pushes.slice(0, 2),
    "someone else made the branch": [...pushes.slice(0, 2), push("someone", "first", "branch_creation")],
    "a push without an account after GEL replaced it": [push(GEL, "two"), { activity_type: "push", after: "x", actor: null }, ...pushes],
    "no record": undefined,
  })) held(ask({ pushes: record, ...having({ shared: { theirs: "main0", first: "main0", x: "main0", later: "main0" } }) }), what);
});

test("a commit that only looks like GEL's is refused", () => {
  const last = (over) => having({ commits: [replaced.commits[0], commit("two", "one", over)] });
  for (const [what, over] of Object.entries({
    "git with GEL's name and email, not signed": last({ committer: { login: GEL }, commit: { message: "x", verification: { verified: false, reason: "unsigned" } } }),
    "signed by a person's own key": last({ committer: { login: "someone" } }),
    "GitHub's committer without its signature": last({ commit: { message: "x", verification: { verified: false } } }),
    "a person's commit made on github.com": last({ author: { login: "someone" } }),
    "an email that belongs to no account": last({ author: null }),
    "a squash merge into a branch of their own, signed and in GEL's name, that they pushed here": having({ shared: { theirs: "one" } }),
    "the head itself was theirs": having({ shared: { theirs: "two" } }),
  })) held(ask(over), what);
});

test("commits that do not form one complete line from the default branch are refused", () => {
  for (const [what, over] of Object.entries({
    "nothing was read": { replaced: undefined },
    "a merge that brings in another line": having({ commits: [replaced.commits[0], commit("two", "one", { parents: [{ sha: "one" }, { sha: "theirs" }] })] }),
    "the list is cut short": having({ total: 300 }),
    "it was read for another head": having({ commits: [commit("one", "main1"), commit("older", "one")] }),
    "it does not start on the default branch": having({ from: "elsewhere" }),
    "no common commit with the default branch": having({ from: undefined }),
    "no commit": having({ total: 0, commits: [] }),
    "one of their pushes was not compared": { pushes: [...pushes.slice(0, 2), push("other", "more"), pushes[2]] },
    "their push shares no commit that GitHub names": having({ shared: { theirs: undefined } }),
  })) held(ask(over), what);
});

test("a producer that reads the open branch can copy what someone pushed there, so its commits stay held", () => {
  for (const title of CARRIES_OVER) held(ask(having({ commits: [replaced.commits[0], commit("two", "one", said(title))] })), title);
  for (const p of PRODUCERS) assert.equal(CARRIES_OVER.some((t) => madeBy(p, t)), /[{,]\s*kept\b|\.kept\b/.test(String(p.plan)), p.name);
  for (const t of CARRIES_OVER) assert.ok(PRODUCERS.some((p) => madeBy(p, t)), t);
  // plan.mjs is the only way to the open branch: a producer that names it itself would escape the check above
  const source = (f) => readFileSync(new URL(`../lib/batch/${f}.mjs`, import.meta.url), "utf8");
  for (const p of PRODUCERS) assert.doesNotMatch(source(p.name), /readBranch|ref=gel|heads\/gel/, p.name);
});

test("no other branch, and not the repository that hands out keys", () => {
  for (const headRefName of ORG_JOBS.filter((b) => b !== "gel/batch")) held(ask({ headRefName }), headRefName);
  held(ask({}, "secrets"), "secrets");
  assert.match(ask({ headRefName: "claude/x" }).why, /push record does not show/);
});

test("a replaced batch waits for every check, also when it is only a pin", () => {
  const pin = { files: [{ path: ".github/workflows/gel.yml" }], commits: [{ committedDate: at, messageHeadline: "chore(gel): bump pin to 6fbcb34", authors: [{ login: GEL }] }] };
  assert.equal(requiredOnly({ ...pr, ...pin }), null);
  assert.equal(requiredOnly({ ...pr, ...pin, pushes: [push(GEL, "two", "branch_creation")] }), "GEL-only batch");
});

test("the commits are read by their SHA, and only when there is something to prove", () => {
  const asked = [];
  const api = (path) => { asked.push(path); return { total_commits: 2, commits: replaced.commits, merge_base_commit: { sha: path.includes("/theirs...") ? "main0" : "main1" } }; };
  const read = (over) => readReplaced({ api, repo: "o/app", base: "main", pr: { ...pr, ...over } });
  assert.deepEqual(read({}), replaced);
  assert.deepEqual(asked, ["repos/o/app/compare/main...two", "repos/o/app/compare/theirs...two"]);
  asked.length = 0;
  for (const over of [{ headRefName: "gel/codeowners" }, { pushes: [push(GEL, "two", "branch_creation")] }, { pushes: [push("someone", "two"), ...pushes.slice(1)] }]) assert.equal(read(over), undefined);
  assert.deepEqual(asked, []);
});

// The merge job end to end. A push lands at the moment named by `when`; GitHub refuses a merge whose --match-head-commit is not the head.
const fakeGh = (when, theirs) => `#!${process.execPath}
const fs = require("node:fs"), a = process.argv.slice(2), log = process.env.FAKE_LOG;
const out = (v) => console.log(JSON.stringify(v));
const pushes = ${JSON.stringify(pushes)};
if (a[0] === "search") out(a.includes("--head") ? [{ url: "https://github.com/o/app/pull/1", repository: { name: "app" } }] : []);
else if (a[0] === "pr" && a[1] === "view") out({ ...${JSON.stringify({ ...pr, pushes: undefined, replaced: undefined, state: "OPEN", body: "" })}, url: a[2] });
else if (a[0] === "pr" && a[1] === "merge") {
  const head = ${JSON.stringify(when)} === "before the merge" ? "late" : "two";
  if (a[a.indexOf("--match-head-commit") + 1] !== head) { console.error("Head branch was modified. Review and try the merge again."); process.exit(1); }
  fs.appendFileSync(log, "merged\\n");
}
else if (a[1].includes("/activity?")) out(${JSON.stringify(when)} === "before the record is read" ? [{ activity_type: "push", after: "late", actor: { login: "someone" } }, ...pushes] : pushes);
else if (a[1] === "repos/o/app/compare/main...two") out(${JSON.stringify({ total_commits: 2, commits: replaced.commits, merge_base_commit: { sha: "main1" } })});
else if (a[1] === "repos/o/app/compare/theirs...two") out({ merge_base_commit: { sha: ${JSON.stringify(theirs)} } });
else if (a[1].includes("check-runs")) out({ total_count: 1, check_runs: [{ id: 1, name: "test", status: "completed", conclusion: "success", started_at: ${JSON.stringify(at)} }] });
else if (a[1].includes("/status")) out({ statuses: [] });
else out({ default_branch: "main", private: false, login: "gel", id: 1, data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } }, search: { nodes: [], pageInfo: {} } } });
`;
const job = (when, theirs = "main0") => {
  const dir = mkdtempSync(join(tmpdir(), "merge-green-replaced-"));
  try {
    const gh = join(dir, "gh.cjs"), log = join(dir, "log");
    writeFileSync(gh, fakeGh(when, theirs));
    writeFileSync(log, "");
    chmodSync(gh, 0o755);
    const text = execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url)), "--org", "o", "--only", "app", "--apply"], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, FAKE_LOG: log, GEL_PAUSE: "" } });
    return { text, merged: readFileSync(log, "utf8") === "merged\n" };
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test("the merge job merges a replaced batch, and never one that someone pushes to meanwhile", () => {
  const ok = job("never");
  assert.ok(ok.merged, ok.text);
  const early = job("before the record is read");
  assert.ok(!early.merged);
  assert.match(early.text, /skip {2}\S+ GitHub's push record/);
  const late = job("before the merge");
  assert.ok(!late.merged);
  assert.match(late.text, /fail {2}\S+ Head branch was modified/);
  const kept = job("never", "one");
  assert.ok(!kept.merged);
  assert.match(kept.text, /skip {2}\S+ GitHub's push record/);
});
