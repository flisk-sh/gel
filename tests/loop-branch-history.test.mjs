import { test } from "node:test";
import assert from "node:assert/strict";
import { run as riskHistory } from "../guards/risk-history/index.mjs";
import { run as repeatFix } from "../guards/repeat-fix/index.mjs";

// flisk-sh/sdd#27: the curl-https-only autofix edited install.sh, a file with 3 fix commits in 4 changes this fortnight
const now = "2026-12-20T21:00:00Z";
const history = { commits: 40, shallow: false, files: { "install.sh": { fixes: 3, reverts: 0, changes: 4, lastAt: "2026-12-19T10:00:00Z" } } };
const changes = [{ file: "install.sh", status: "M" }];
const ctx = (prHead) => ({ now, history, subjects: ["fix(security): keep downloads on https in 1 files (GEL)"], prHead });

test("a person's fix on a file with a fix history still needs its test", () => {
  assert.equal(riskHistory({ changes, ctx: ctx("fix/install"), cfg: {} }).pass, false);
  assert.equal(repeatFix({ changes, ctx: ctx("fix/install"), cfg: {} }).pass, false);
  assert.equal(repeatFix({ changes, ctx: ctx(undefined), cfg: {} }).pass, false);
});

test("the GEL autofix's own gel/fix-* branch is not held on the file's history", () => {
  assert.equal(riskHistory({ changes, ctx: ctx("gel/fix-curl-https-only"), cfg: {} }).pass, true);
  assert.equal(repeatFix({ changes, ctx: ctx("gel/fix-curl-https-only"), cfg: {} }).pass, true);
  // only the loop's exact branch shape: a person's branch that merely starts with gel/ is still checked
  assert.equal(repeatFix({ changes, ctx: ctx("gel/fix-curl-https-only/mine"), cfg: {} }).pass, false);
});
