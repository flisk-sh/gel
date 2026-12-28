import { test } from "node:test";
import assert from "node:assert/strict";
import { advice, conflictCauses, issueBody, issueTitle, markdown, stepCauses } from "../lib/pr-causes.mjs";

const f = (job, step, jobStart = 0, jobEnd = 10, seconds = 5) => ({ job, step, jobStart, jobEnd, seconds });
const summary = f("Summary", "add up", 20, 21, 1);

test("a step counts once per pull request, and a job that only passes a failure on is left out", () => {
  const rows = stepCauses([
    { pr: "a:x", failed: [f("lint", "biome"), summary] },
    { pr: "a:x", failed: [f("lint", "biome"), summary] },
    { pr: "b:y", failed: [f("lint", "biome"), f("dco", "sign-off", 0, 10, 1), summary] },
    { pr: "c:z", failed: [] },
  ]);
  assert.deepEqual(rows, [
    { name: "lint > biome", prs: 2, runs: 3, alone: 2, seconds: 5, last: 10 },
    { name: "dco > sign-off", prs: 1, runs: 1, alone: 0, seconds: 1, last: 10 },
  ]);
});

test("a job that started late once, but also failed by itself, is a cause", () => {
  const late = f("dco", "sign-off", 30, 31);
  const rows = stepCauses([{ pr: "a", failed: [f("lint", "biome"), late] }, { pr: "b", failed: [f("dco", "sign-off")] }]);
  assert.equal(rows.find((r) => r.name === "dco > sign-off").runs, 2);
});

test("conflicts are counted per file, with those where it is the only one", () => {
  assert.deepEqual(conflictCauses([{ pr: 1, files: ["C.md"] }, { pr: 2, files: ["C.md", "a.ts", "a.ts"] }, { pr: 3, files: [] }]), [
    { name: "C.md", prs: 2, alone: 1 }, { name: "a.ts", prs: 1, alone: 0 },
  ]);
});

test("advice needs 3 pull requests and a quick step, and never names GEL's own bundle", () => {
  const step = (name, prs, seconds) => ({ name, prs, runs: prs, alone: 0, seconds });
  const list = advice({
    steps: [step("lint > biome", 3, 60), step("lint > rare", 2, 1), step("test > unit", 9, 61), step("gel / GEL guards > Run guards", 9, 1)],
    conflicts: [{ name: "C.md", prs: 3, alone: 3 }, { name: "a.ts", prs: 2, alone: 0 }],
  });
  assert.deepEqual(list.map((a) => a.name), ["C.md", "lint > biome"]);
  assert.match(issueTitle("o/r", list[0]), /^Repeated PR failure in o\/r: C\.md$/);
  assert.match(issueBody(list[1], { days: 14, at: "2026-12-23T00:00:00Z" }), /Do not remove or weaken the CI check/);
});

test("a step that has not failed for a week is fixed: it stays in the table and is no advice (issue 833)", () => {
  const steps = stepCauses([
    { pr: "a", failed: [f("pack", "dist", Date.parse("2026-12-26T08:06:34Z") - 60_000, Date.parse("2026-12-26T08:06:34Z"))] },
    { pr: "b", failed: [f("pack", "dist", Date.parse("2026-12-24T14:31:29Z") - 60_000, Date.parse("2026-12-24T14:31:29Z"))] },
    { pr: "c", failed: [f("pack", "dist", Date.parse("2026-12-23T09:19:58Z") - 60_000, Date.parse("2026-12-23T09:19:58Z"))] },
  ]);
  assert.equal(steps[0].last, Date.parse("2026-12-26T08:06:34Z"), "the end of the failed job");
  assert.equal(advice({ steps }, "2027-01-02T08:06:00Z").length, 1, "its run began a week ago, it failed after that");
  assert.equal(advice({ steps }, "2026-12-28T17:00:00Z").length, 1);
  assert.equal(advice({ steps }, "2027-01-02T08:00:00Z").length, 1, "still within seven days");
  assert.equal(advice({ steps }, "2027-01-04T06:00:00Z").length, 0);
  const md = markdown([{ repo: "o/r", steps, conflicts: [] }], { at: "2027-01-04T06:00:00Z", days: 14 });
  assert.match(md, /pack > dist \| 3/);
  assert.doesNotMatch(md, /Fix at the source/);
});

test("the table leaves out a repo with nothing to say, and says what it could not read", () => {
  const md = markdown([{ repo: "o/quiet", steps: [], conflicts: [] }, { repo: "o/r", steps: [{ name: "a|b > c", prs: 1, runs: 1, alone: 1, seconds: 2 }], conflicts: [] }], { at: "now", days: 14, partial: ["o/big: the newest 100 of 125 failed runs"] });
  assert.doesNotMatch(md, /quiet|Fix at the source/);
  assert.match(md, /a\\\|b > c/);
  assert.match(md, /Not complete: o\/big/);
});
