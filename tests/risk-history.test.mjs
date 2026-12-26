// risk-history: a pure score from git history, browser-safe, deterministic, and silent when it cannot judge.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collectHistory } from "../lib/history.mjs";
import { fileURLToPath } from "node:url";

const m = await import("../guards/risk-history/index.mjs");
const now = "2026-11-23T12:00:00Z";

test("risk-history imports nothing from node", () => {
  const src = readFileSync(new URL("../guards/risk-history/index.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfrom\s+["']node:/);
});

test("scoreFile is deterministic and lists where each point came from", () => {
  const h = { changes: 10, fixes: 4, reverts: 1, lastAt: "2026-11-20T00:00:00Z" };
  const a = m.scoreFile(h, { now: Date.parse(now), hasTest: false });
  assert.deepEqual(a, m.scoreFile(h, { now: Date.parse(now), hasTest: false }));
  assert.equal(a.score, a.parts.fixes + a.parts.recent + a.parts.churn + a.parts.untested);
  assert.equal(a.parts.fixes, 36); // (4 + 2*1) / 10 of 60
});

test("a test in the pull request lowers the score by the untested weight", () => {
  const h = { changes: 10, fixes: 4, reverts: 1, lastAt: "2020-01-01T00:00:00Z" };
  const without = m.scoreFile(h, { now: Date.parse(now), hasTest: false }).score;
  assert.equal(without - m.scoreFile(h, { now: Date.parse(now), hasTest: true }).score, 10);
});

test("a shallow clone, a push scan and a young repo all pass without a finding", () => {
  const files = { "a.ts": { changes: 9, fixes: 9, reverts: 3, lastAt: now } };
  const changes = [{ status: "M", file: "a.ts" }];
  for (const [ch, history] of [[changes, { shallow: true, commits: 0, files }], [null, { shallow: false, commits: 99, files }], [changes, { shallow: false, commits: 3, files }], [changes, undefined]]) {
    assert.deepEqual(m.run({ changes: ch, ctx: { now, history }, cfg: {} }), { pass: true, findings: [] });
  }
});

test("collectHistory counts fixes and reverts from commit subjects, and a shallow clone says so", () => {
  const d = mkdtempSync(join(tmpdir(), "rh-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, stdio: "ignore" });
  git("init", "-q");
  mkdirSync(join(d, "src"));
  for (const [i, subject] of ["feat: add a", "fix: a crashes", "Revert \"fix: a crashes (#2)\""].entries()) {
    writeFileSync(join(d, "src", "a.ts"), `v${i}\n`);
    git("add", "-A");
    git("commit", "-q", "-m", subject);
  }
  const h = collectHistory(d);
  assert.equal(h.shallow, false);
  assert.equal(h.commits, 3);
  assert.deepEqual([h.files["src/a.ts"].changes, h.files["src/a.ts"].fixes, h.files["src/a.ts"].reverts], [3, 1, 1]);
  assert.equal(collectHistory(join(d, "nope")).shallow, true);
});

test("a hot file with a test in the pull request warns, and without one it can block", () => {
  const files = { "a.ts": { changes: 9, fixes: 9, reverts: 3, lastAt: now } };
  const history = { shallow: false, commits: 99, files };
  const run = (changes) => m.run({ changes, ctx: { now, history }, cfg: {} });
  const bare = run([{ status: "M", file: "a.ts" }]);
  assert.equal(bare.pass, false);
  assert.equal(bare.advisory, undefined);
  const tested = run([{ status: "M", file: "a.ts" }, { status: "A", file: "tests/a.test.ts" }]);
  assert.equal(tested.pass, false);
  assert.equal(tested.advisory, true);
  assert.equal(tested.findings.length, 1);
});

test("gel run lets a blocking risk-history through as a warning when the pull request has a test", () => {
  const d = mkdtempSync(join(tmpdir(), "rh-run-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, stdio: "ignore" });
  const put = (file, text) => writeFileSync(join(d, file), text);
  git("init", "-q");
  mkdirSync(join(d, "docs"));
  mkdirSync(join(d, "tests"));
  put("docs/gel.json", JSON.stringify({ enforce: ["risk-history"], risk_history: { min_commits: 3 } }));
  for (let i = 0; i < 8; i++) {
    put("a.js", `export const a = ${i};\n`);
    git("add", "-A");
    git("commit", "-q", "-m", "fix: a");
  }
  const bin = fileURLToPath(new URL("../bin/gel.mjs", import.meta.url));
  const scan = () => {
    git("add", "-A");
    git("commit", "-q", "-m", "change");
    try {
      return { code: 0, out: execFileSync("node", [bin, "run", "--base", "HEAD~1"], { cwd: d, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) };
    } catch (e) { return { code: e.status, out: String(e.stdout) }; }
  };
  put("a.js", "export const a = 100;\n");
  const bare = scan();
  assert.equal(bare.code, 1);
  assert.match(bare.out, /\| risk-history \| block \| 1 finding/);
  put("a.js", "export const a = 101;\n");
  put("tests/a.test.js", "// covers a\n");
  const tested = scan();
  assert.match(tested.out, /\| risk-history \| report \| 1 finding/);
  assert.equal(tested.code, 0);
});

test("a fix that touches a test passes on a hot file, a feature with a test and a fix without one do not", () => {
  const history = { shallow: false, commits: 99, files: { "src/a.ts": { changes: 14, fixes: 8, reverts: 0, lastAt: now } } };
  const src = [{ status: "M", file: "src/a.ts" }];
  const tested = [...src, { status: "M", file: "tests/a.test.mjs" }];
  const passes = (changes, subject) => m.run({ changes, ctx: { now, history, subjects: [subject] }, cfg: {} }).pass;
  assert.equal(passes(tested, "fix(ci): group the regex"), true);
  assert.equal(passes(tested, "feat: group the regex"), false);
  assert.equal(passes(src, "fix(ci): group the regex"), false);
});
