// A published finding warns and passes: a red scheduled run would turn the repo's default branch red every week.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const gel = join(import.meta.dirname, "..", "bin", "gel.mjs");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };

test("--publish of a finding publishes it, warns and exits 0; without --publish it exits 1", () => {
  const root = mkdtempSync(join(tmpdir(), "endow-"));
  const d = join(root, "work");
  const git = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8", env });
  try {
    execFileSync("git", ["init", "-q", "--bare", join(root, "origin.git")]);
    execFileSync("git", ["clone", "-q", join(root, "origin.git"), d], { stdio: "ignore" });
    mkdirSync(join(d, "docs"));
    writeFileSync(join(d, "docs", "gel.json"), JSON.stringify({ endowment: { unit: "saved chats", count: "node count.mjs" } }));
    writeFileSync(join(d, "count.mjs"), `console.log(JSON.stringify({ made: 0 }));`);
    git("add", "-A"); git("commit", "-qm", "init"); git("push", "-q", "origin", "HEAD");
    const run = (...a) => spawnSync(process.execPath, [gel, "endowment", "--root", d, ...a], { env, encoding: "utf8" });
    assert.equal(run().status, 1);
    const published = run("--publish");
    assert.equal(published.status, 0, published.stderr);
    assert.match(published.stderr, /::warning::endowment: no visitor has made any saved chats yet/);
    assert.match(git("show", "origin/endowment:docs/endowment.json"), /"made": 0/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
