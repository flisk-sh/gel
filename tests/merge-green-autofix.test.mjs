import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FIXERS } from "../lib/fixers.mjs";
import { capped, LANDED_FIXERS, needsPushes, PERSON, RETRY, verdict } from "../lib/merge-green.mjs";
import { lastFire } from "../lib/schedule-watchdog.mjs";

const now = Date.parse("2027-01-02T12:00:00Z"), at = "2027-01-02T10:00:00Z";
const gel = [{ login: "", name: "GEL autofix" }, { login: "flisk-gel", name: "flisk-gel" }];
const pushes = (head, ...by) => by.map((login, i) => ({ activity_type: i === by.length - 1 ? "branch_creation" : "push", after: i ? `old${i}` : head, actor: { login } }));
const pr = {
  headRefOid: "abc", pushes: pushes("abc", "flisk-gel[bot]", "flisk-gel[bot]"),
  createdAt: at, isDraft: false, labels: [], isCrossRepository: false, headRefName: "gel/fix-package-metadata", baseRefName: "main", reviewDecision: "", mergeable: "MERGEABLE",
  author: { login: "app/flisk-gel" }, body: "Adds a license.", files: [{ path: "package.json" }], commits: [{ committedDate: at, messageHeadline: "chore", authors: gel }],
};
const run = (name, conclusion, status = "completed") => ({ name, conclusion, status, started_at: at });
const ask = (over = {}, rest = {}) => verdict({ pr: { ...pr, ...over }, repo: "chat", base: "main", runs: [run("test", "success")], now, ...rest });

test("a green autofix pull request merges", () => {
  assert.equal(ask().verdict, "merge");
  const retried = [...pr.commits, { committedDate: at, messageHeadline: RETRY, authors: [{ login: "flisk-gel[bot]" }] }];
  assert.equal(ask({ commits: retried }).verdict, "merge");
});

test("every check counts, and it waits while one runs or right after a push", () => {
  assert.equal(ask({}, { runs: [run("test", "success"), run("lint", "failure")] }).verdict, "skip");
  assert.equal(ask({}, { runs: [run("test", "success"), run("Mac app compiles", null, "queued")] }).verdict, "wait");
  assert.equal(ask({ commits: [{ ...pr.commits[0], committedDate: "2027-01-02T11:55:00Z" }] }).verdict, "wait");
});

test("a Worker logs pull request merges, with only wrangler configs in it (ADR 0050)", () => {
  const logs = (path) => ask({ headRefName: "gel/fix-wrangler-observability", files: [{ path }] });
  assert.equal(logs("web/wrangler.toml").verdict, "merge");
  assert.match(logs("src/index.js").why, /src\/index\.js/);
  const text = readFileSync(new URL("../scripts/autofix.mjs", import.meta.url), "utf8").split("\n").find((l) => l.trim().startsWith('"wrangler-observability": {'));
  assert.ok(text && !text.includes(PERSON), "its body must not hand it to a person");
});

test("what a person decides stays with a person", () => {
  for (const n of Object.keys(FIXERS).filter((n) => !FIXERS[n].autoMerge)) assert.equal(ask({ headRefName: `gel/fix-${n}` }).why, "a person merges this kind of fix", n);
  assert.match(ask({ body: `x\n\n${PERSON} it did not build` }).why, /hands it to a person/);
  assert.equal(ask({ labels: [{ name: "hold" }] }).verdict, "skip");
  assert.equal(ask({ reviewDecision: "CHANGES_REQUESTED" }).verdict, "skip");
  for (const repo of ["secrets", "ship"]) assert.equal(ask({}, { repo }).verdict, "skip", repo);
});

test("a branch that only looks like the autofix's does not merge", () => {
  assert.match(ask({ author: { login: "someone" } }).why, /did not open it/);
  assert.match(ask({ commits: [...pr.commits, { committedDate: at, authors: [{ login: "someone", name: "Some One" }] }] }).why, /someone else/);
  assert.match(ask({ commits: [] }).why, /someone else/);
  assert.match(ask({ files: [{ path: "package.json" }, { path: "src/a.ts" }] }).why, /src\/a\.ts/);
  for (const headRefName of ["package-metadata", "gel/fix-alert-js-double-escaping", "gel/fix-package-metadata/mine", "gel/fix-"]) assert.equal(ask({ headRefName }).why, "not an agent branch", headRefName);
});

// flisk-sh/gel#600: the author of a commit is what the pusher wrote, name, email and so the login GitHub shows for it.
test("a commit that names GEL as its author but was pushed by someone else does not merge", () => {
  const forged = [[{ login: "", name: "GEL autofix" }], [{ login: "someone", name: "GEL autofix" }], [{ login: "flisk-gel[bot]", name: "flisk-gel[bot]" }]];
  for (const authors of forged) {
    const commits = [...pr.commits, { committedDate: at, messageHeadline: "chore", authors }];
    const v = ask({ commits, pushes: pushes("abc", "someone", "flisk-gel[bot]") });
    assert.equal(v.verdict, "skip", JSON.stringify(authors));
    assert.match(v.why, /push record/);
  }
  assert.equal(ask({ pushes: pushes("abc", "flisk-gel[bot]", "someone", "flisk-gel[bot]") }).verdict, "skip", "a push GEL built on");
  assert.equal(ask({ pushes: pushes("abc", "flisk-gel[bot]", "someone") }).verdict, "skip", "a branch someone else made");
});

test("a push record that proves nothing holds the pull request", () => {
  const good = pr.pushes;
  for (const p of [undefined, null, {}, [], good.slice(0, 1), pushes("other", "flisk-gel[bot]"), [{ ...good[0], actor: null }, good[1]]]) assert.equal(ask({ pushes: p }).verdict, "skip", JSON.stringify(p));
  assert.equal(ask({ headRefOid: undefined, pushes: pushes(undefined, "flisk-gel[bot]") }).verdict, "skip");
  // an earlier branch of the same name, deleted since, is not this pull request
  assert.equal(ask({ pushes: [...good, { activity_type: "branch_deletion", after: "0", actor: { login: "someone" } }] }).verdict, "merge");
});

test("the merge job reads the push record of every pull request that rests on it", () => {
  for (const headRefName of ["gel/fix-package-metadata", "gel/bump-pin", "gel/batch"]) assert.ok(needsPushes({ headRefName }), headRefName);
  assert.ok(needsPushes({ headRefName: "dependabot/npm/x", author: { login: "app/dependabot" } }));
  assert.ok(needsPushes({ headRefName: "claude/x", author: { login: "odykyi" } }));
  assert.ok(!needsPushes({ headRefName: "fix/x", author: { login: "odykyi" } }));
});

test("an MCP fix stays with the autofix, which checks the deploy first", () => {
  assert.ok(!LANDED_FIXERS.includes("mcp-server"));
  assert.equal(ask({ headRefName: "gel/fix-mcp-server" }).verdict, "skip");
});

test("one per repository and a set number per run", () => {
  const go = { verdict: "merge", why: "" }, cap = (repo, landed) => capped(go, { bot: true, repo, bumped: new Set(landed), max: 2, what: "autofix merge" });
  assert.equal(cap("o/a", []).verdict, "merge");
  assert.match(cap("o/a", ["o/a"]).why, /autofix merge/);
  assert.equal(cap("o/c", ["o/a", "o/b"]).verdict, "hold");
});

test("the refill runs start only the code-scanning fixers", () => {
  const w = readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8"), refill = "41 10,16,22 * * *";
  assert.ok(w.includes(`- cron: "${refill}"`));
  assert.equal(lastFire(refill, new Date("2027-01-02T12:00:00Z")).toISOString(), "2027-01-02T10:41:00.000Z");
  const job = (n) => w.split(new RegExp(`^  ${n}:$`, "m"))[1].split(/^ {2}[\w-]+:$/m)[0];
  assert.match(job("code-scanning"), /schedule != '23 \* \* \* \*'/);
  assert.match(job("code-scanning"), /matrix\.fixer != 'docker-hardening' \|\| github\.event\.schedule != '41 10,16,22 \* \* \*'/);
  for (const n of ["pinned-actions", "mcp-server", "privacy-page"]) assert.match(job(n), /schedule == '41 4 \* \* \*'/, n);
});
