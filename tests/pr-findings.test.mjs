import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addedLines, behind, guardsFailed, leftAlone, mine, plan } from "../lib/pr-findings.mjs";
import { fixOne, gitWith, guardFix, rescan } from "../scripts/pr-findings.mjs";

const RULE = "js/incomplete-sanitization";
const BAD = `export const q = (s) => s.replace(/"/g, "\\\\$&");`;
const alert = (number, path, line, sha, rule = RULE) => ({ number, rule: { id: rule }, most_recent_instance: { commit_sha: sha, location: { path, start_line: line } } });
const patchOf = (n) => `@@ -0,0 +1,${n} @@\n${Array(n).fill("+x").join("\n")}`;

test("addedLines counts only what the patch adds", () => {
  assert.deepEqual([...addedLines("@@ -1,3 +1,4 @@\n a\n-b\n+c\n+d\n e")], [2, 3]);
  assert.deepEqual([...addedLines(undefined)], []);
});

test("plan refuses test files, sign-in and production files, unknown rules and lines the pull request did not add", () => {
  const files = ["src/a.js", "test/a.test.js", "src/auth.js", "wrangler.toml", ".github/workflows/deploy.yml", "src/a.py"];
  const changed = files.map((filename) => ({ filename, patch: patchOf(2) }));
  const alerts = [
    ...files.map((f, i) => alert(i, f, 1, "s")),
    alert(10, "src/a.js", 2, "s", "jssecurity:S8476"),
    alert(11, "src/a.js", 9, "s"),
    alert(12, "src/other.js", 1, "s"),
  ];
  const { todo, left } = plan(alerts, changed);
  assert.deepEqual(todo.map((t) => t.number), [0]);
  assert.deepEqual(left.map((l) => l.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 10]);
  assert.equal(leftAlone("src/session-store.ts"), "its path names sign-in or secrets");
  assert.equal(leftAlone("src/app.ts"), null);
});

test("only open claude/* branches of the repository itself, not held or draft", () => {
  const pr = { draft: false, labels: [], head: { ref: "claude/x", repo: { full_name: "o/r" } }, base: { repo: { full_name: "o/r" } } };
  assert.ok(mine(pr));
  for (const bad of [{ draft: true }, { labels: [{ name: "hold" }] }, { head: { ref: "feature", repo: { full_name: "o/r" } } }, { head: { ref: "claude/x", repo: { full_name: "fork/r" } } }]) assert.ok(!mine({ ...pr, ...bad }));
});

// a bare "remote" with a pull request ref, and an api that answers for it
function world({ source = `${BAD}\n`, commits = [] } = {}) {
  const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const top = mkdtempSync(join(tmpdir(), "gel-findings-"));
  const remote = join(top, "remote.git"), work = join(top, "work");
  git(top, "init", "-q", "--bare", "-b", "main", remote);
  git(top, "clone", "-q", remote, work);
  git(work, "config", "user.name", "t"); git(work, "config", "user.email", "t@t");
  git(work, "commit", "-qm", "main", "--allow-empty"); git(work, "push", "-q", "origin", "main");
  git(work, "checkout", "-q", "-b", "claude/x");
  mkdirSync(join(work, "src"));
  writeFileSync(join(work, "src/a.js"), source);
  git(work, "add", "-A"); git(work, "commit", "-qm", "pr");
  const sha = git(work, "rev-parse", "HEAD");
  git(work, "push", "-q", "origin", "claude/x", "claude/x:refs/pull/1/head");
  const api = (path) => {
    if (path.includes("code-scanning")) return [alert(7, "src/a.js", 1, sha)];
    if (path.includes("/files")) return [{ filename: "src/a.js", patch: patchOf(1) }];
    return commits;
  };
  const io = { api, git: gitWith(""), remote: () => remote, repo: "o/r" }, pr = { number: 1, head: { sha, ref: "claude/x" } };
  const run = (push) => fixOne({ ...io, pr, push });
  return { run, io, pr, base: git(work, "rev-parse", "main"), head: () => git(remote, "log", "-1", "--format=%B", "claude/x"), file: () => git(remote, "show", "claude/x:src/a.js"), sha };
}

test("the alert's line is rewritten and pushed to the branch, once", () => {
  const w = world();
  assert.deepEqual(w.run(false).files, ["src/a.js"]);
  assert.equal(w.file(), BAD); // a dry run pushes nothing
  assert.deepEqual(w.run(true).fixed, [7]);
  assert.match(w.file(), /\.replace\(\/\\\\\/g, "\\\\\\\\"\)\.replace/);
  assert.match(w.head(), /alert #7 \[gel-findings\]/);
  assert.match(w.head(), /Signed-off-by: /);
});

test("a second commit is never pushed", () => {
  const w = world({ commits: [{ commit: { message: "fix(gel): x [gel-findings]" } }] });
  const r = w.run(true);
  assert.deepEqual(r.files, []);
  assert.match(r.left[0].why, /already pushed once/);
  assert.equal(w.file(), BAD);
});

test("a line the rule cannot prove stays as written", () => {
  const w = world({ source: "export const q = (s) => s;\n" });
  const r = w.run(true);
  assert.deepEqual(r.files, []);
  assert.match(r.left[0].why, /cannot prove/);
});

test("only a failed GEL guards check asks for the guard fixers", () => {
  assert.ok(guardsFailed([{ name: "gel / GEL guards", conclusion: "failure" }]));
  assert.ok(!guardsFailed([{ name: "gel / GEL guards", conclusion: "success" }, { name: "test", conclusion: "failure" }]));
});

// a stand-in for fix-pr.mjs that writes a file and commits, and says which tokens it could see
function fixPr(file) {
  const path = join(mkdtempSync(join(tmpdir(), "gel-fixstub-")), "fix.mjs");
  writeFileSync(path, `import { execFileSync } from "node:child_process"; import { writeFileSync, mkdirSync } from "node:fs";
if (process.env.GH_TOKEN) process.exit(3);
mkdirSync("src", { recursive: true }); writeFileSync("${file}", "fixed\\n");
execFileSync("git", ["add", "-A"]); execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "fix(gel): x [gel-fix]"]);`);
  return path;
}

test("the guard fixers run without a token, and their commit is pushed", () => {
  const w = world();
  process.env.GH_TOKEN = "secret";
  try {
    const r = guardFix({ ...w.io, pr: { ...w.pr, base: { sha: w.base } }, push: true, fixPr: fixPr("src/a.js") });
    assert.deepEqual(r.files, ["src/a.js"]);
    assert.equal(w.file(), "fixed");
  } finally { delete process.env.GH_TOKEN; }
});

test("a guard fix in a sign-in file is not pushed", () => {
  const w = world();
  const r = guardFix({ ...w.io, pr: { ...w.pr, base: { sha: w.base } }, push: true, fixPr: fixPr("src/auth.js") });
  assert.match(r.why, /sign-in/);
  assert.equal(w.file(), BAD);
});

// flisk-sh/learn#166 at dcf41b34: the check failed at 14:17:12 although SonarCloud had closed both issues at 14:16:41
const RUNS = [
  { name: "SonarCloud", conclusion: "failure", app: "github-advanced-security", completed_at: "2026-12-23T14:17:12Z" },
  { name: "SonarCloud Code Analysis", conclusion: "success", app: "sonarqubecloud", completed_at: "2026-12-23T14:17:07Z" },
];
const LATER = Date.parse("2026-12-23T14:40:00Z");

test("a SonarCloud check is behind only when the gate passed and no alert is open", () => {
  assert.ok(behind(RUNS, 0, LATER));
  assert.ok(!behind(RUNS, 1, LATER), "an open alert");
  assert.ok(!behind([RUNS[0], { ...RUNS[1], conclusion: "failure" }], 0, LATER), "the gate failed");
  assert.ok(!behind([RUNS[0]], 0, LATER), "no gate");
  assert.ok(!behind(RUNS, 0, Date.parse("2026-12-23T14:20:00Z")), "too fresh");
});

test("one empty commit, on the same tree and never forced, and never twice", () => {
  const sent = [];
  let commits = [];
  const api = (path) => (path.includes("check-runs") ? { check_runs: RUNS.map((r) => ({ ...r, app: { slug: r.app } })) } : path.includes("alerts") ? [] : path.includes("/git/commits/") ? { tree: { sha: "T" } } : commits);
  const post = (path, body, method = "POST") => { sent.push([method, path, body]); return { sha: "NEW" }; };
  const go = (push) => rescan({ api, post, repo: "o/r", pr: { number: 1, head: { sha: "H", ref: "claude/x" } }, push, now: LATER });
  assert.ok(go(false));
  assert.equal(sent.length, 0);
  assert.ok(go(true));
  assert.deepEqual([sent[0][2].tree, sent[0][2].parents, sent[1][0], sent[1][2]], ["T", ["H"], "PATCH", { sha: "NEW", force: false }]);
  commits = [{ commit: { message: sent[0][2].message } }];
  assert.ok(!go(true));
});
