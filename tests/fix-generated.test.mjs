import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { regenerate } from "../lib/fix-generated.mjs";
import { isRebuildable, rebuildChangesNothing } from "../lib/stale-pr.mjs";
import { outsideOf } from "../lib/fixers.mjs";

const SRC = "cli/templates/agent-skills/a/SKILL.md";
const OUT = "plugins/p/skills/a/SKILL.md";

test("rewording reaches the source, the copy is regenerated, and the script sees no token", () => {
  const root = mkdtempSync(join(tmpdir(), "gen-"));
  const put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  put(SRC, "Read `robots.txt`.\n");
  put(OUT, "Read `robots.txt`.\n");
  put("scripts/agent-plugin.mjs", `import { readFileSync, writeFileSync } from "node:fs";
if (process.env.GH_TOKEN) process.exit(1);
writeFileSync("${OUT}", readFileSync("${SRC}", "utf8"));\n`);
  const git = (...a) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...a]);
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "x");
  const before = process.env.GH_TOKEN;
  process.env.GH_TOKEN = "secret";
  try {
    const r = regenerate(root, { files: [], fixed: 0, unresolved: [] });
    assert.deepEqual(r.files.sort((a, b) => a.localeCompare(b)), [SRC, OUT]);
    assert.equal(readFileSync(join(root, OUT), "utf8"), "Read the robots file.\n");
    assert.deepEqual(outsideOf("directory-policy", r.files), []);
  } finally {
    if (before === undefined) delete process.env.GH_TOKEN; else process.env.GH_TOKEN = before;
    rmSync(root, { recursive: true, force: true });
  }
});

test("only a red PR made of the loop's own commits is rebuilt", () => {
  const pr = (conclusion, ...names) => ({ statusCheckRollup: [{ conclusion }], commits: names.map((name) => ({ authors: [{ name }] })) });
  assert.equal(isRebuildable(pr("FAILURE", "GEL autofix")), true);
  assert.equal(isRebuildable(pr("SUCCESS", "GEL autofix")), false);
  assert.equal(isRebuildable(pr("FAILURE", "GEL autofix", "someone")), false);
});

test("a red PR is pushed again once the default branch moved, even with the same files", () => {
  assert.equal(rebuildChangesNothing({ sameFiles: true, oldBase: "a1", newBase: "a1" }), true);
  assert.equal(rebuildChangesNothing({ sameFiles: true, oldBase: "a1", newBase: "b2" }), false);
  assert.equal(rebuildChangesNothing({ sameFiles: false, oldBase: "a1", newBase: "a1" }), false);
});
