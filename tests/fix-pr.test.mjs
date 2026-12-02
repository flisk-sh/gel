import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { plan, message, run, MARK } from "../scripts/fix-pr.mjs";

const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (root, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), t); } };
const WIKI = "export const u = (lang) => `https://${lang}.wikipedia.org/w/api.php`;\n";

// A bare "remote", a clone on main with a Worker, and a PR branch that adds the defect. Returns what a test needs.
function repo(prFiles, mainFiles = {}) {
  const top = mkdtempSync(join(tmpdir(), "gel-fixpr-"));
  const remote = join(top, "remote.git"), work = join(top, "work");
  git(top, "init", "-q", "--bare", "-b", "main", remote);
  git(top, "clone", "-q", remote, work);
  git(work, "config", "user.name", "t"); git(work, "config", "user.email", "t@t");
  put(work, { "wrangler.toml": "name = 'x'\n", "src/wiki.js": WIKI, "README.md": "x\n", ...mainFiles });
  git(work, "add", "-A"); git(work, "commit", "-qm", "main"); git(work, "push", "-q", "origin", "main");
  const base = git(work, "rev-parse", "HEAD");
  git(work, "checkout", "-q", "-b", "feature");
  put(work, prFiles);
  git(work, "add", "-A"); git(work, "commit", "-qm", "pr"); git(work, "push", "-q", "origin", "feature");
  return { top, remote, work, base };
}
const inRepo = (work, fn) => { const cwd = process.cwd(); process.chdir(work); try { return fn(); } finally { process.chdir(cwd); } };
const quiet = (fn) => { const l = console.log; console.log = () => {}; try { return fn(); } finally { console.log = l; } };

test("plan keeps only files the pull request changes", () => {
  assert.deepEqual(plan(["a.js", "b.js", "docs/gel.json"], ["a.js", "c.js"]), { keep: ["a.js"], revert: ["b.js", "docs/gel.json"] });
});

test("the commit message names the fixers and carries the mark", () => {
  assert.ok(message(["crawl-trap"]).includes(MARK));
  assert.match(message(["pinned-actions", "crawl-trap"]), /^fix\(gel\): pinned-actions, crawl-trap/);
});

test("a PR that adds Allow: /wiki/ gets the Disallow pushed to its branch", () => {
  const r = repo({ "public/robots.txt": "User-agent: *\nAllow: /wiki/\nDisallow: /api/\n" });
  const res = quiet(() => inRepo(r.work, () => run(["--base", r.base, "--repo", "flisk-sh/x", "--branch", "feature"], {})));
  assert.equal(res.pushed, true);
  assert.deepEqual(res.fixed, ["crawl-trap"]);
  assert.deepEqual(res.keep, ["public/robots.txt"]);
  const clone = join(r.top, "check");
  git(r.top, "clone", "-q", "-b", "feature", r.remote, clone);
  assert.equal(readFileSync(join(clone, "public/robots.txt"), "utf8"), "User-agent: *\nDisallow: /wiki/\nDisallow: /api/\n");
  assert.match(git(clone, "log", "-1", "--format=%s"), /^fix\(gel\): crawl-trap \[gel-fix\]$/);
  assert.equal(git(clone, "rev-list", "--count", `${r.base}..HEAD`), "2");
});

test("running it again on the fixed branch pushes nothing", () => {
  const r = repo({ "public/robots.txt": "User-agent: *\nAllow: /wiki/\n" });
  quiet(() => inRepo(r.work, () => run(["--base", r.base, "--repo", "flisk-sh/x", "--branch", "feature"], {})));
  const again = quiet(() => inRepo(r.work, () => run(["--base", r.base, "--repo", "flisk-sh/x", "--branch", "feature"], {})));
  assert.equal(again.pushed, false);
});

test("a defect in a file the PR does not touch is left alone", () => {
  // main already has the trap in src/robots.js; the PR only edits the README
  const r = repo({ "README.md": "changed\n" }, { "src/robots.js": "export const r = 'User-agent: *\\nAllow: /wiki/\\n';\n" });
  const res = quiet(() => inRepo(r.work, () => run(["--base", r.base, "--repo", "flisk-sh/x", "--branch", "feature"], {})));
  assert.equal(res.pushed, false);
  assert.equal(readFileSync(join(r.work, "src/robots.js"), "utf8").includes("Allow: /wiki/"), true);
  assert.equal(git(r.work, "status", "--porcelain"), "");
});

test("GEL_PAUSE stops it before anything is touched", () => {
  const r = repo({ "public/robots.txt": "User-agent: *\nAllow: /wiki/\n" });
  const res = quiet(() => inRepo(r.work, () => run(["--base", r.base, "--repo", "flisk-sh/x", "--branch", "feature"], { GEL_PAUSE: "1" })));
  assert.equal(res.pushed, false);
  assert.equal(readFileSync(join(r.work, "public/robots.txt"), "utf8").includes("Allow: /wiki/"), true);
});

test("--dry-run commits nothing", () => {
  const r = repo({ "public/robots.txt": "User-agent: *\nAllow: /wiki/\n" });
  const res = quiet(() => inRepo(r.work, () => run(["--base", r.base, "--repo", "flisk-sh/x", "--branch", "feature", "--dry-run"], {})));
  assert.equal(res.pushed, false);
  assert.deepEqual(res.keep, ["public/robots.txt"]);
  assert.equal(git(r.work, "rev-list", "--count", `${r.base}..HEAD`), "1");
});
