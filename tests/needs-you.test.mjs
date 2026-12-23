import { test } from "node:test";
import assert from "node:assert/strict";
import { body, groupAlarms, isEmpty, sections, TITLE } from "../lib/needs-you.mjs";
import { queue } from "../lib/open-issues.mjs";

const home = "o/gel", at = "2026-12-23T05:00:00.000Z";
const pr = (number, x = {}) => ({ repo: "o/a", number, title: `t${number}`, url: `https://github.com/o/a/pull/${number}`, createdAt: "2026-12-20T00:00:00Z", labels: [], draft: false, fork: false, mergeable: "MERGEABLE", review: null, checks: "SUCCESS", ...x });
const issue = (number, title, x = {}) => ({ repo: home, number, title, url: `https://github.com/${home}/issues/${number}`, createdAt: "2026-12-22T00:00:00Z", labels: [], ...x });
const nums = (l) => l.map((x) => x.number);

test("our drafts and held pull requests are decisions, a contributor's draft is not", () => {
  const s = sections({ home, issues: [issue(9, "x", { repo: "o/b", labels: ["ready-for-human"] })], prs: [pr(1), pr(2, { draft: true }), pr(3, { labels: ["hold"] }), pr(4, { draft: true, fork: true })] });
  assert.deepEqual(nums(s.decide), [2, 3, 9]);
  assert.deepEqual(s.review, []);
});

test("only a green contributor pull request with nothing against it is ready", () => {
  const f = (n, x) => pr(n, { fork: true, ...x });
  const s = sections({ home, issues: [], prs: [f(1), f(2, { checks: "FAILURE" }), f(3, { checks: null }), f(4, { mergeable: "CONFLICTING" }), f(5, { review: "CHANGES_REQUESTED" }), f(6, { mergeable: "UNKNOWN" }), f(7, { labels: ["hold"] }), f(8, { createdAt: "2026-12-01T00:00:00Z" })] });
  assert.deepEqual(nums(s.review), [8, 1]);
});

test("one alarm in many repositories is one line, and other issues are no alarm", () => {
  const list = [issue(1, "GEL workflow startup failure in o/a"), issue(2, "GEL workflow startup failure in o/b"), issue(3, "GEL autofix stuck: privacy-page in o/a"), issue(4, "Find 10 bugs in gel"), issue(5, TITLE), issue(6, "GEL workflow startup failure in o/c", { repo: "o/other" })];
  assert.deepEqual(sections({ home, prs: [], issues: list }).alarms.map((a) => [a.cause, a.list.length]), [["GEL workflow startup failure", 2], ["GEL autofix stuck: privacy-page", 1]]);
  assert.equal(groupAlarms([]).length, 0);
});

test("a title cannot mention, link or break out of its line", () => {
  const text = body(sections({ home, issues: [], prs: [pr(1, { fork: true, title: "`@everyone`\n## [x](http://e.example)" })] }), { at });
  assert.match(text, /- \[a#1\]\(https:\/\/redirect\.github\.com\/o\/a\/pull\/1\) `@everyone ## \[x\]\(http:\/\/e\.example\)`, 3 days old/);
});

test("a long section says how many are left out, and an empty list is empty", () => {
  const s = sections({ home, issues: [], prs: Array.from({ length: 20 }, (_, i) => pr(i + 1, { draft: true })) });
  assert.match(body(s, { at }), /## Your decision \(20\)[\s\S]*- and 5 more/);
  assert.ok(isEmpty(sections({ home, issues: [], prs: [pr(1)] })));
});

test("the issue-closing task never picks up the list", () => {
  assert.deepEqual(queue([{ number: 1, title: TITLE }, { number: 2, title: "a bug" }]).map((i) => i.number), [2]);
});
