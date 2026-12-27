import { test } from "node:test";
import assert from "node:assert/strict";
import { addDay, daysAgo, findingsNow, markdown, rows, undoneBy, KEEP_DAYS } from "../lib/fix-report.mjs";
import { changeRows } from "../lib/status.mjs";
import { CHANGES } from "../lib/jobs.mjs";

const pr = (fixer, state, title = "t", repo = "o/secret-repo") => ({ repo, title, state, headRefName: `gel/fix-${fixer}`, objections: 0, rebuilds: 0, commits: [{ merge: false, authors: ["GEL autofix", "flisk-gel"] }] });
const gel = (guard, findings) => ({ gel: { guards: [{ guard, findings }] } });

test("counts each fixer's pull requests by how they ended", () => {
  const [a, b] = rows({
    fixers: ["workflow-timeouts", "frozen-install"], now: { "workflow-timeouts": { repos: 2, findings: 5 }, "frozen-install": { repos: 0, findings: 0 } }, before: { "workflow-timeouts": 9 },
    prs: [pr("workflow-timeouts", "MERGED", "ci: limit"), pr("workflow-timeouts", "MERGED", "ci: limit", "o/b"), pr("workflow-timeouts", "CLOSED"), pr("workflow-timeouts", "OPEN"), pr("workflow-timeouts-x", "MERGED")],
    reverts: [{ repo: "o/b", title: 'Revert "ci: limit"' }, { repo: "o/c", title: 'Revert "ci: limit"' }],
    stuck: ["GEL autofix stuck: workflow-timeouts in o/z"],
  });
  assert.deepEqual(a, { fixer: "workflow-timeouts", repos: 2, findings: 5, change: -4, proposed: 4, merged: 2, firstTry: 1, open: 1, turnedDown: 1, reverted: 1, stuck: 1 });
  assert.equal(b.change, null, "no earlier number is not zero change");
});

test("a revert written by hand is found by the number it names, in its own repository only", () => {
  const fix = { ...pr("html-sanitization", "MERGED", "fix(security): 8 fixes (GEL)", "o/a"), number: 303 };
  const by = (title, repo = "o/a") => undoneBy(fix, [{ repo, title }]);
  assert.equal(by("revert: 8 CodeQL sanitization fixes (#303), main is red"), true);
  assert.equal(by("revert: something else (#3030)"), false);
  assert.equal(by("fix: open the revert issue again (#303)"), false);
  assert.equal(by("revert: 8 fixes (#303)", "o/b"), false);
  const [row] = rows({ fixers: ["html-sanitization"], prs: [fix], reverts: [{ repo: "o/a", title: "revert: 8 fixes (#303)" }], stuck: [], now: null, before: null });
  assert.deepEqual([row.merged, row.firstTry, row.reverted], [1, 0, 1]);
});

test("findings that could not be read are unknown, not zero", () => {
  assert.equal(findingsNow(null, ["x"]), null);
  assert.equal(rows({ fixers: ["x"], prs: [], reverts: [], stuck: [], now: null, before: null })[0].findings, null);
  assert.deepEqual(findingsNow({ repos: [gel("x", 3), gel("x", 0), { ...gel("x", 9), archived: true }] }, ["x"]), { x: { repos: 1, findings: 3 } });
  assert.deepEqual(addDay([{ day: "2026-12-01", findings: { x: 1 } }], "2026-12-02", null), [{ day: "2026-12-01", findings: { x: 1 } }]);
});

test("a planted defect in the sandbox is not work that is left, the same defect elsewhere is", () => {
  const pinned = CHANGES.filter((c) => c.name === "pinned-actions");
  const row = (repos) => {
    const now = findingsNow({ repos }, ["pinned-actions"])["pinned-actions"];
    return { ...now, state: changeRows({ changes: pinned, prs: [], findings: { "pinned-actions": now.findings }, workflows: {}, at: "2026-12-24T00:00:00Z" })[0].state };
  };
  const planted = { name: "gel-e2e", ...gel("pinned-actions", 1) };
  assert.deepEqual(row([planted]), { repos: 0, findings: 0, state: "nothing to do" });
  assert.deepEqual(row([planted, { name: "web", ...gel("pinned-actions", 2) }]), { repos: 1, findings: 2, state: "delivers nothing" });
});

test("history keeps one entry a day and finds the number of a week ago", () => {
  let h = addDay([], "2026-12-01", { x: { findings: 4 } });
  h = addDay(h, "2026-12-08", { x: { findings: 3 } });
  h = addDay(h, "2026-12-08", { x: { findings: 2 } });
  assert.deepEqual(h.map((d) => d.findings.x), [4, 2]);
  assert.deepEqual(daysAgo(h, "2026-12-08", 7), { x: 4 });
  assert.equal(daysAgo(h, "2026-12-07", 7), null);
  for (let i = 0; i < 100; i++) h = addDay(h, new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), { x: { findings: 1 } });
  assert.equal(h.length, KEEP_DAYS);
});

test("the report names regressions and never a repository", () => {
  const list = rows({ fixers: ["x", "y"], prs: [pr("x", "MERGED")], reverts: [{ repo: "o/secret-repo", title: 'Revert "t"' }], stuck: ["GEL autofix stuck: x in o/secret-repo"], now: { x: { repos: 1, findings: 2 }, y: { repos: 1, findings: 1 } }, before: { x: 2, y: 0 } });
  const md = markdown(list, { at: "2026-12-23T00:00:00Z", days: 30 });
  assert.match(md, /1 of 1 fixes merged \(100%\)/);
  assert.match(md, /0 of the 1 finished ones were right the first time \(0%\)/, "an undone fix was not right");
  assert.match(md, /Look at: `x` \(1 reverted\); `y` \(1 more findings than 7 days ago\)/);
  assert.match(markdown(rows({ fixers: ["x"], prs: [], reverts: [], stuck: [], now: null, before: null }), { at: "", days: 30 }), /needs a week of history/);
  assert.doesNotMatch(md + JSON.stringify(list), /secret-repo/);
});
