// A GEL fix that only a person may merge says so (docs/adr/0067). pages#427 stood open for five hours as "not an agent branch",
// which read like a mistake of the merge job.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pullState } from "../ledger/kinds.mjs";
import { FIXERS } from "../lib/fixers.mjs";
import { verdict } from "../lib/merge-green.mjs";

const ask = (headRefName) => verdict({ pr: { url: "https://github.com/flisk-sh/pages/pull/427", title: "t", body: "", headRefName, baseRefName: "main", createdAt: "2026-12-26T20:34:42Z", author: { login: "app/flisk-gel" }, labels: [], commits: [], files: [] }, repo: "pages", base: "main" });

test("a fix handed to a person says that a person merges it, and the ledger shows it as waiting for the owner", () => {
  const { verdict: v, why } = ask("gel/fix-path-outside");
  assert.deepEqual([v, why, pullState(v, why)], ["skip", "a person merges this kind of fix", "owner"]);
});

test("only the exact branch of such a fixer is called that", () => {
  assert.equal(FIXERS["path-outside"].autoMerge, false);
  for (const b of ["gel/fix-path-outside/mine", "gel/fix-nothing", "path-outside"]) assert.equal(ask(b).why, "not an agent branch", b);
});
