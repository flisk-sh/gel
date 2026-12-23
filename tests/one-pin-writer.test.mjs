// flisk-sh/chat#1143: two GEL jobs moved one pin line, their pull requests conflicted, and nothing could resolve it (ADR 0036).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { handMade } from "../lib/org-pr.mjs";
import { mergeBase } from "../lib/pr-conflicts.mjs";

const SCRIPTS = new URL("../scripts/", import.meta.url);

// main and a branch both change `file` from `start`; the branch is left checked out, origin/main points at main
function repo(start, mine, theirs, file = "a.mjs") {
  const dir = mkdtempSync(join(tmpdir(), "pin-"));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "pipe" });
  const commit = (text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); git("add", "-A"); git("commit", "-qm", "c"); };
  git("init", "-q", "-b", "main");
  commit(start);
  git("checkout", "-q", "-b", "pr"); commit(mine);
  git("checkout", "-q", "main"); commit(theirs);
  git("update-ref", "refs/remotes/origin/main", "main");
  git("checkout", "-q", "pr");
  return { dir, read: () => readFileSync(join(dir, file), "utf8"), done: () => rmSync(dir, { recursive: true, force: true }) };
}
const never = () => { throw new Error("no model call expected"); };

test("one job moves the GEL pin: no other script writes it (ADR 0036)", () => {
  assert.deepEqual(readdirSync(SCRIPTS).filter((f) => f.endsWith(".mjs") && /\bbumpPin\(/.test(readFileSync(new URL(f, SCRIPTS), "utf8"))), []);
});

test("the conflict job's merge commit is not a hand commit, a person's merge is", () => {
  const title = /^chore\(gel\): bump pin to [0-9a-f]+$/;
  const merge = (name, message) => ({ author: null, commit: { author: { name }, message } });
  const bump = { author: { login: "bot" }, commit: { message: "chore(gel): bump pin to abc1234" } };
  assert.equal(handMade([bump, merge("GEL autofix", "Merge main (GEL)")], "bot", title), false);
  assert.equal(handMade([bump, merge("GEL autofix", "Merge main, resolving a.js, b.js (GEL)")], "bot", title), false);
  assert.equal(handMade([bump, merge("Someone", "Merge main (GEL)")], "bot", title), true);
  assert.equal(handMade([bump, merge("GEL autofix", "fix: something")], "bot", title), true);
});

test("a file both sides added, one with more in it, is not pasted twice (flisk-sh/chat#1143)", async () => {
  const more = `import x from "x";\nimport y from "y";\nx();\ny();\n`, less = `import x from "x";\nx();\n`;
  for (const [mine, theirs] of [[more, less], [less, more]]) {
    const r = repo("", `${mine}`, `${theirs}`);
    try { await mergeBase(r.dir, "main", never); assert.equal(r.read(), more); } finally { r.done(); }
  }
});

const PIN_FILE = ".github/workflows/endowment.yml";
const caller = (sha, note, cron = "41 5 * * 1") => `on:\n  schedule:\n    - cron: "${cron}"\njobs:\n  measure:\n    uses: flisk-sh/gel/.github/workflows/endowment.yml@${sha.repeat(40)} # ${note}\n    with:\n      gel_ref: ${sha.repeat(40)}\n`;

test("two GEL pins on one line take the base branch's file, with no model (flisk-sh/chat#1143)", async () => {
  const main = caller("b", "v1.30.0 (+bbbbbbb)");
  const r = repo(caller("a", "v1.29.0 (+aaaaaaa)"), caller("c", "v1.30.0 (+ccccccc)"), main, PIN_FILE);
  try {
    assert.deepEqual(await mergeBase(r.dir, "main", never), [PIN_FILE]);
    assert.equal(r.read(), main);
  } finally { r.done(); }
});

test("a workflow conflict where the pull request changed more than the pin is still refused", async () => {
  const more = repo(caller("a", "v1"), caller("c", "v2", "1 1 * * 1"), caller("b", "v2"), PIN_FILE);
  const noPin = repo("a: 1\n", "a: 2\n", "a: 3\n", ".github/workflows/ci.yml");
  try {
    await assert.rejects(mergeBase(more.dir, "main", never), /workflows and lock files/);
    await assert.rejects(mergeBase(noPin.dir, "main", never), /workflows and lock files/);
  } finally { more.done(); noPin.done(); }
});
