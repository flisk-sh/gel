import { test } from "node:test";
import assert from "node:assert/strict";
import { gateVerdict, nextVersion, parseTag, tagCommit } from "../lib/auto-release.mjs";

const run = (name, conclusion, started_at = "2026-12-20T10:00:00Z", status = "completed") => ({ name, conclusion, status, started_at });

test("a feat since the last release cuts the next minor", () => {
  assert.deepEqual(nextVersion("v1.17.0", ["fix(ci): x", "feat(guards): y"]), { tag: "v1.18.0" });
});

test("only fixes and chores cut the next patch", () => {
  assert.deepEqual(nextVersion("v1.18.0", ["fix(ci): x", "chore: y", "docs: z"]), { tag: "v1.18.1" });
});

test("a breaking change is never released by itself", () => {
  assert.match(nextVersion("v1.17.0", ["feat(api)!: drop x"]).stop, /major/);
  assert.match(nextVersion("v1.17.0", ["fix: x\n\nBREAKING CHANGE: inputs renamed"]).stop, /major/);
});

test("nothing new, or a latest tag that is not vX.Y.Z, releases nothing", () => {
  assert.match(nextVersion("v1.17.0", []).stop, /nothing/);
  assert.match(nextVersion("v1", ["feat: x"]).stop, /not vX.Y.Z/);
  assert.match(nextVersion(undefined, ["feat: x"]).stop, /not vX.Y.Z/);
  assert.equal(parseTag("v1.17.0-rc.1"), null);
});

test("the gate is green only when selftest and the GEL run both passed", () => {
  assert.equal(gateVerdict([run("selftest", "success"), run("gel / GEL guards", "success"), run("SonarCloud", "failure")]), "green");
  assert.equal(gateVerdict([run("selftest", "success"), run("gel / GEL guards", "cancelled")]), "red (gel / GEL guards)");
  assert.equal(gateVerdict([run("selftest", "success")]), "pending");
  assert.equal(gateVerdict([run("selftest", null, undefined, "in_progress"), run("gel / GEL guards", "success")]), "pending");
});

test("a re-run that passed counts over the earlier failure", () => {
  const runs = [run("selftest", "success"), run("gel / GEL guards", "cancelled", "2026-12-20T10:00:00Z"), run("gel / GEL guards", "success", "2026-12-20T10:20:00Z")];
  assert.equal(gateVerdict(runs), "green");
});

test("tagCommit follows an annotated tag to its commit, and a missing tag is null", () => {
  const refs = {
    "repos/o/r/git/ref/tags/v1": { object: { type: "commit", sha: "c1" } },
    "repos/o/r/git/ref/tags/v1.18.0": { object: { type: "tag", sha: "t1" } },
    "repos/o/r/git/tags/t1": { object: { sha: "c1" } },
  };
  const api = (p) => { if (!(p in refs)) throw new Error("HTTP 404"); return refs[p]; };
  assert.equal(tagCommit(api, "o/r", "v1"), "c1");
  assert.equal(tagCommit(api, "o/r", "v1.18.0"), "c1");
  assert.equal(tagCommit(api, "o/r", "v2"), null);
});
