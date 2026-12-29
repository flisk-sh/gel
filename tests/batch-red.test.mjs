// The red-twice rule of the batch branch (docs/batch-branch.md): one red producer must not hold the others.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readMarks, writeMarks, redChecks, suspects, noteRed, prBody, OUT_AFTER, pickProducers } from "../lib/batch/plan.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";

const by = (n) => PRODUCERS.find((p) => p.name === n);
const none = { red: {}, out: [] };

test("the marker round-trips through the PR body, and a body without one reads as empty", () => {
  const marks = { red: { abc: ["ci-trim"] }, out: ["safe-deploy"] };
  const body = prBody([{ producer: by("pin"), title: "chore(gel): bump pin to 6fbcb34", label: "pin", body: "b", files: [] }], marks);
  assert.deepEqual(readMarks(body), marks);
  assert.match(body, /`safe-deploy`/);
  assert.deepEqual(readMarks("no marker"), none);
  assert.deepEqual(readMarks(undefined), none);
  assert.deepEqual(readMarks("<!-- gel-batch {broken -->"), none);
  assert.deepEqual(readMarks(writeMarks(marks)), marks);
});

test("only failed checks count as red, not cancelled, skipped or running ones", () => {
  const r = (name, conclusion, status = "completed") => ({ name, conclusion, status });
  assert.deepEqual(redChecks([r("test", "failure"), r("lint", "cancelled"), r("e2e", "skipped"), r("ci", null, "in_progress"), r("t2", "timed_out")]), ["test", "t2"]);
  assert.deepEqual(redChecks([r("test", "success")]), []);
});

test("a red head counts against the producers that are not gelOnly, or all when every one is", () => {
  assert.deepEqual(suspects([by("pin"), by("ci-trim"), by("safe-deploy")]), ["ci-trim", "safe-deploy"]);
  assert.deepEqual(suspects([by("ci-trim")]), ["ci-trim"]);
  // the pin has no branch of its own to leave to (ADR 0036)
  assert.deepEqual(suspects([by("pin")]), []);
  assert.ok(pickProducers(PRODUCERS, { skip: ["pin"] }).some((p) => p.name === "pin"));
  assert.deepEqual(suspects([]), []);
});

test(`a producer leaves after ${OUT_AFTER} different red heads with it, never on the same head twice`, () => {
  let { marks, left } = noteRed(none, "sha1", ["safe-deploy"]);
  assert.deepEqual(left, []);
  ({ marks, left } = noteRed(marks, "sha1", ["safe-deploy"]));
  assert.deepEqual(left, [], "a second run on the same head is not a second red");
  ({ marks, left } = noteRed(marks, "sha2", ["safe-deploy", "ci-trim"]));
  assert.deepEqual(left, ["safe-deploy"]);
  assert.deepEqual(marks.out, ["safe-deploy"]);
  ({ marks, left } = noteRed(marks, "sha3", ["ci-trim"]));
  assert.deepEqual(left, ["ci-trim"]);
  assert.deepEqual(marks.out, ["safe-deploy", "ci-trim"]);
  ({ marks, left } = noteRed(marks, "sha4", ["ci-trim"]));
  assert.deepEqual(left, [], "already out");
});

test("a producer that left is not planned again for that repo, even with its commit still on the branch", () => {
  const picked = pickProducers(PRODUCERS, { now: new Date("2026-12-22T07:00:00Z"), skip: ["safe-deploy"], headlines: ["ci(gel): roll a deploy back by itself when it breaks the site"] });
  assert.deepEqual(picked.map((p) => p.name), ["pin", "ci-trim", "deploy-event", "deploy-workflow", "codeowners", "mcp-probe", "dependabot-alerts", "icons", "shared-pages", "site-chrome", "third-party-hosts", "sitemap", "every-site", "principles", "service-jwt", "template-tags", "install-deps", "sync-retry", "portal-kit", "menu", "game-list", "tool-list"]);
});
