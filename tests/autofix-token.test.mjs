import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f) => readFileSync(new URL(`../scripts/${f}`, import.meta.url), "utf8");

test("promote pushes with the GH_TOKEN, not the checkout's read-only token (403 on 2026-11-30)", () => {
  const s = src("promote-pr.mjs");
  const setup = s.indexOf('"auth", "setup-git"');
  const push = s.indexOf('"push", "-q", "origin", BRANCH');
  assert.ok(setup > 0 && push > setup, "gh auth setup-git runs before the push");
  assert.match(s.slice(setup, push + 80), /http\.https:\/\/github\.com\/\.extraheader=/);
});

test("autofix merges its PRs once every check is green, so open PRs cannot fill the --wip cap", () => {
  const s = src("autofix.mjs");
  const created = s.indexOf('"pr", "create"');
  const merge = s.indexOf("mergeWhenGreen(url)", created);
  assert.ok(created > 0 && merge > created, "mergeWhenGreen runs right after gh pr create");
  // only for a fixer the merge job does not land: waiting for one slow check held back every other repository (2026-12-23)
  assert.match(s, /LANDED_FIXERS\.includes\(FIXER\) \? [^\n]*: mergeWhenGreen\(url\)/);
  // GitHub auto-merge waits for required checks only: citable#126 merged with its lint job red
  assert.doesNotMatch(s, /"--auto"/);
  assert.match(s, /merged = !sh[^\n]*mergeGreen\(existing\)/, "a later run merges a PR that turned green");
});

test("autofix overwrites a leftover branch of a merged PR instead of failing the push (flisk-cli, 2026-12-02)", () => {
  const s = src("autofix.mjs");
  assert.match(s, /"push", "-q", "--force", "origin", BRANCH/);
  assert.ok(s.indexOf("openPr(r)") > 0 && s.indexOf('"--force"') > s.indexOf("const waiting"), "the existing-PR check comes first");
});
