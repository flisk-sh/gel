import { test } from "node:test";
import assert from "node:assert/strict";
import { gateVerdict, nextVersion, parseTag } from "../lib/auto-release.mjs";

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
