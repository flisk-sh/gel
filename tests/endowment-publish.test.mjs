// The scheduled endowment workflow publishes each measurement to the endowment branch, so nobody measures or commits by
// hand: the guard and `gel grade` must judge the newest number, committed or published.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { GUARD_NAMES } from "../lib/guards.mjs";

const made = []; // temp folders, removed when the file is done
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "endow-")); made.push(dir); return dir; };
const gel = join(import.meta.dirname, "..", "bin", "gel.mjs");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", env });
const gelRun = (...args) => spawnSync(process.execPath, [gel, ...args], { encoding: "utf8", env });

// a repo with a bare origin that opted in and has no committed measurement
function repo(endowment = { owned: "a list of their own", given_at: "first run, before signup" }) {
  const root = temp();
  const origin = join(root, "origin.git"), d = join(root, "work");
  execFileSync("git", ["init", "-q", "--bare", origin]);
  execFileSync("git", ["clone", "-q", origin, d], { stdio: "ignore" });
  mkdirSync(join(d, "docs"), { recursive: true });
  writeFileSync(join(d, "docs", "gel.json"), JSON.stringify({ mode: "block", guards: { ...Object.fromEntries(GUARD_NAMES.map((g) => [g, "off"])), endowment: "block" }, endowment }));
  writeFileSync(join(root, "answer.json"), JSON.stringify({ event: "owned", days: 30, visitors: 100, endowed: 50 }));
  git(d, "add", "-A"); git(d, "commit", "-qm", "init"); git(d, "push", "-q", "origin", "HEAD");
  return { d, answer: join(root, "answer.json") };
}

test("--publish pushes to the endowment branch, and gel run and gel grade read it there", () => {
  const { d, answer } = repo();
  assert.equal(gelRun("run", "--root", d).status, 1, "no measurement yet");
  const first = gelRun("endowment", "--root", d, "--file", answer, "--owned-aged", "40", "--kept", "30", "--merge", "--publish");
  assert.equal(first.status, 0, first.stderr);
  // a fresh checkout, as the workflow and CI have: only the branch carries the result
  git(d, "clean", "-qfd");
  assert.equal(gelRun("run", "--root", d).status, 0);
  assert.equal(JSON.parse(gelRun("grade", "--root", d, "--json").stdout).endowment.grade, "super high");
  // the next run keeps what the branch already holds
  writeFileSync(answer, JSON.stringify({ event: "second", days: 30, visitors: 100, endowed: 50 }));
  assert.equal(gelRun("endowment", "--root", d, "--file", answer, "--merge", "--publish").status, 0);
  const r = JSON.parse(git(d, "show", "origin/endowment:docs/endowment.json"));
  assert.deepEqual(r.entries.map((e) => e.event), ["owned", "second"]);
  assert.equal(git(d, "show", "origin/endowment:history.jsonl").trim().split("\n").length, 2);
});

test("an empty or valueless count is refused and nothing is published", () => {
  const { d, answer } = repo();
  for (const flags of [["--owned-aged", "", "--kept", ""], ["--owned-aged", " ", "--kept", "1"], ["--kept", "1", "--owned-aged"]]) {
    const r = gelRun("endowment", "--root", d, "--file", answer, "--publish", ...flags);
    assert.equal(r.status, 1, flags.join("|"));
    assert.match(r.stderr, /must be a number/);
  }
  assert.equal(git(d, "ls-remote", "--heads", "origin", "endowment"), "");
});

test("--publish needs the endowment key", () => {
  const { d, answer } = repo(null);
  assert.equal(gelRun("endowment", "--root", d, "--file", answer, "--publish").status, 2);
});

