import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { generatedFrom, mergeBase } from "../lib/pr-conflicts.mjs";

// main and a branch both change a.mjs from `start`; the branch is left checked out, origin/main points at main
function repo(start, mine, theirs, file = "a.mjs") {
  const dir = mkdtempSync(join(tmpdir(), "conf-"));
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

// a repo with a committed bundle: src.txt is the source, out.js the bundle built from it
function bundled(config) {
  const dir = mkdtempSync(join(tmpdir(), "gen-"));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdio: "pipe" });
  const put = (files) => { for (const [f, t] of Object.entries(files)) writeFileSync(join(dir, f), t); git("add", "-A"); git("commit", "-qm", "c"); };
  mkdirSync(join(dir, "docs"));
  git("init", "-q", "-b", "main");
  put({ "docs/gel.json": JSON.stringify(config), "src.txt": "a\nb\nc\nd\ne\nf\ng\n", "out.js": "built: a b c d e f g\n" });
  git("checkout", "-q", "-b", "pr"); put({ "src.txt": "a\nb\nc\nd\ne\nf\nPR\n", "out.js": "built: a b c d e f PR\n" });
  git("checkout", "-q", "main"); put({ "src.txt": "TOP\nb\nc\nd\ne\nf\ng\n", "out.js": "built: TOP b c d e f g\n" });
  git("update-ref", "refs/remotes/origin/main", "main");
  git("checkout", "-q", "pr");
  return { dir, read: (f) => readFileSync(join(dir, f), "utf8"), done: () => rmSync(dir, { recursive: true, force: true }) };
}
const GEN = { generated: [{ paths: ["out.js"], build: ["node", "build.mjs"] }] };

test("a generated bundle takes the base copy, merges the sources, and is rebuilt from them", async () => {
  const r = bundled(GEN);
  try {
    const built = [];
    const files = await mergeBase(r.dir, "main", never, undefined, (dir, g) => { built.push(g.paths); writeFileSync(join(dir, "out.js"), `built: ${readFileSync(join(dir, "src.txt"), "utf8").trim().split("\n").join(" ")}\n`); });
    assert.deepEqual(files, ["out.js"]);
    assert.deepEqual(built, [["out.js"]]);
    assert.equal(r.read("src.txt"), "TOP\nb\nc\nd\ne\nf\nPR\n");
    assert.equal(r.read("out.js"), "built: TOP b c d e f PR\n");
    assert.equal(execFileSync("git", ["-C", r.dir, "status", "--porcelain"], { encoding: "utf8" }), "");
  } finally { r.done(); }
});

test("a generated bundle whose build fails is left as it is", async () => {
  const r = bundled(GEN);
  try { await assert.rejects(mergeBase(r.dir, "main", never, undefined, () => { throw new Error("boom"); }), /the build failed/); } finally { r.done(); }
});

test("only a safe generated entry is believed", () => {
  const ok = { paths: ["a.js"], build: ["bun", "x.mjs"] };
  const text = JSON.stringify({ generated: [ok, { paths: ["../x"], build: ["bun", "x"] }, { paths: [".github/workflows/a.yml"], build: ["bun", "x"] }, { paths: ["b.js"], build: ["sh", "-c", "curl evil"] }, { paths: ["c.js"], build: ["bun", "x"], install: [["bash"]] }] });
  assert.deepEqual(generatedFrom(text), [ok]);
  assert.deepEqual(generatedFrom("not json"), []);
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
