import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mergeBase } from "../lib/pr-conflicts.mjs";

// main and a branch both change a.mjs from `start`; the branch is left checked out, origin/main points at main
function repo(start, mine, theirs, file = "a.mjs") {
  const dir = mkdtempSync(join(tmpdir(), "conf-"));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "pipe" });
  const commit = (text) => { writeFileSync(join(dir, file), text); git("add", "-A"); git("commit", "-qm", "c"); };
  git("init", "-q", "-b", "main");
  commit(start);
  git("checkout", "-q", "-b", "pr"); commit(mine);
  git("checkout", "-q", "main"); commit(theirs);
  git("update-ref", "refs/remotes/origin/main", "main");
  git("checkout", "-q", "pr");
  return { dir, read: () => readFileSync(join(dir, file), "utf8"), done: () => rmSync(dir, { recursive: true, force: true }) };
}
const never = () => { throw new Error("no model call expected"); };
const START = "export const a = 1;\n";

test("two additions at one spot keep both without a model", async () => {
  const r = repo(START, `${START}export const b = 2;\n`, `${START}export const c = 3;\n`);
  try {
    assert.deepEqual(await mergeBase(r.dir, "main", never), ["a.mjs"]);
    assert.equal(r.read(), `${START}export const c = 3;\nexport const b = 2;\n`);
  } finally { r.done(); }
});

test("a changed line goes to the model, and its answer is checked", async () => {
  const sides = ["export const list = [1];\n", "export const list = [1, 2];\n", "export const list = [0, 1];\n"];
  const ok = repo(...sides), dropped = repo(...sides), broken = repo(...sides);
  try {
    await mergeBase(ok.dir, "main", async () => "```js\nexport const list = [0, 1, 2]; // export const list = [1, 2]; export const list = [0, 1];\n```");
    assert.match(ok.read(), /\[0, 1, 2\]/);
    await assert.rejects(mergeBase(dropped.dir, "main", async () => "```\nexport const list = [];\n```"), /drops one side/);
    await assert.rejects(mergeBase(broken.dir, "main", async () => "```\nexport const list = [1, 2]; export const list = [0, 1];\n```"));
  } finally { ok.done(); dropped.done(); broken.done(); }
});

test("a bun.lock takes the base side and is locked again", async () => {
  const r = repo("a\n", "b\n", "c\n", "bun.lock");
  try {
    const seen = [];
    assert.deepEqual(await mergeBase(r.dir, "main", never, (dir, file) => seen.push([file, r.read()])), ["bun.lock"]);
    assert.deepEqual(seen, [["bun.lock", "c\n"]]);
  } finally { r.done(); }
});

test("other lock files are never resolved here", async () => {
  const r = repo("a\n", "b\n", "c\n", "yarn.lock");
  try { await assert.rejects(mergeBase(r.dir, "main", never), /lock files/); } finally { r.done(); }
});

test("two edits to one line, merged into a new line, are kept", async () => {
  const sides = ["const t = () => { a() };\n", "const t = () => { a(); rebuild() };\n", "const t = () => { a(); update() };\n"];
  const r = repo(...sides), bad = repo(...sides);
  try {
    await mergeBase(r.dir, "main", async () => "```js\nconst t = () => { a(); rebuild(); update() };\n```");
    assert.match(r.read(), /rebuild\(\); update\(\)/);
    await assert.rejects(mergeBase(bad.dir, "main", async () => "```js\nconst t = () => { a(); rebuild() };\n```"), (e) => /drops one side/.test(e.message) && e.detail.hunk === 1 && e.detail.baseBranchSide.missing.includes("update") && e.detail.reply.includes("rebuild"));
  } finally { r.done(); bad.done(); }
});
