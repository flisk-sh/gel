// The first rollout merged a PR with a failing check into flisk-sh/pin-check and its deploys stopped. These fail without the fix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { land, stuck, repin, actionPin } from "../lib/safe-deploy-land.mjs";
import { findDeploy } from "../lib/safe-deploy.mjs";
import { handMade } from "../lib/org-pr.mjs";

const U = "https://github.com/o/r/pull/1";
const fake = ({ mergeError, pusher = "flisk-gel[bot]", threads = [] } = {}) => {
  const calls = [];
  const gh = (...a) => {
    calls.push(a.join(" "));
    if (a[1] === "view") return JSON.stringify({ headRefName: "gel/safe-deploy", headRefOid: "h", mergeStateStatus: "UNSTABLE" });
    if (a[1] === "graphql") return JSON.stringify({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: threads.map((isResolved) => ({ isResolved })) } } } } });
    if (a.includes("--squash") && mergeError) throw Object.assign(new Error("x"), { stderr: `${mergeError}\nmore` });
    return "";
  };
  return { calls, gh, api: (path) => (path === "repos/o/r/activity?ref=refs%2Fheads%2Fgel%2Fsafe-deploy&per_page=100"
    ? [{ activity_type: "push", after: "h", actor: { login: pusher } }, { activity_type: "branch_creation", after: "old", actor: { login: "flisk-gel[bot]" } }]
    : { check_runs: [{ name: "action", conclusion: "failure" }] }) };
};

test("a PR with any failing check is not merged, and armed auto-merge is turned off", () => {
  const f = fake();
  const green = (runs) => runs.every((r) => r.conclusion === "success");
  assert.equal(land({ gh: f.gh, api: f.api, green, repo: "o/r", prUrl: U }).state, "waiting");
  assert.ok(f.calls.includes(`pr merge ${U} --disable-auto`));
  assert.ok(!f.calls.some((c) => c.includes("--squash")));
});

test("a green PR is merged, and a branch rule that refuses it is reported, not thrown", () => {
  const ok = fake();
  assert.equal(land({ gh: ok.gh, api: ok.api, green: () => true, repo: "o/r", prUrl: U }).state, "merged");
  assert.ok(ok.calls.includes(`pr merge ${U} --squash --delete-branch --match-head-commit h`), "only the commit whose checks were read");
  const no = fake({ mergeError: "policy prohibits the merge" });
  assert.deepEqual(land({ gh: no.gh, api: no.api, green: () => true, repo: "o/r", prUrl: U }), { state: "held", why: "policy prohibits the merge" });
});

test("a green PR somebody else pushed to is left to a person", () => {
  const f = fake({ pusher: "someone" });
  const { state, why } = land({ gh: f.gh, api: f.api, green: () => true, repo: "o/r", prUrl: U });
  assert.equal(state, "held");
  assert.match(why, /push record/);
  assert.ok(!f.calls.some((c) => c.includes("--squash")));
});

test("a green PR with a change request waits for its reviewer", () => {
  const f = fake();
  const gh = (...a) => (a[1] === "view" ? JSON.stringify({ headRefOid: "h", mergeStateStatus: "CLEAN", reviewDecision: "CHANGES_REQUESTED" }) : f.gh(...a));
  assert.equal(land({ gh, api: f.api, green: (_runs, _state, pr) => pr.reviewDecision !== "CHANGES_REQUESTED", repo: "o/r", prUrl: U }).state, "waiting");
});

test("a failed deploy, or one skipped by a red default branch, counts as stuck", () => {
  assert.match(stuck({ conclusion: "failure", html_url: "u" }, []), /failed: u/);
  assert.match(stuck({ conclusion: "skipped" }, ["action"]), /action/);
  assert.equal(stuck({ conclusion: "skipped" }, []), "");
  assert.equal(stuck({ conclusion: "success" }, ["SonarCloud"]), "");
  assert.equal(stuck(undefined, ["x"]), "");
});

test("a workflow still on the branch name is moved to a commit, which a repo's own pin check accepts", () => {
  assert.match(repin("      - uses: flisk-sh/.github/actions/safe-deploy@main\n", actionPin("b".repeat(40), "v1.5.0")), /safe-deploy@b{40} # v1\.5\.0 \(\+b{7}\)\n/);
});

const SHA = "a".repeat(40);
const PIN = actionPin(SHA, "v1.5.0");

test("a fresh rewrite comes out pinned, with the comment naming the release", () => {
  const before = "on:\n  push:\njobs:\n  d:\n    steps:\n      - run: npx wrangler deploy\n";
  assert.match(repin(findDeploy(before).apply("https://x.flisk.si"), PIN), new RegExp(`safe-deploy@${SHA} # v1\\.5\\.0 \\(\\+a{7}\\)\\n`));
});

test("a current pin stays, and a cut wrangler line is completed", () => {
  const old = "      - uses: flisk-sh/.github/actions/safe-deploy@main\n        with:\n          wrangler: wrangler@4.1.0\n          deploy: |\n            npx --yes --ignore-scripts wrangler@4.1.0 deploy\n";
  const out = repin(old, PIN);
  assert.match(out, /wrangler: npx --yes --ignore-scripts wrangler@4\.1\.0\n/);
  assert.equal(repin(out, PIN), null);
  assert.equal(repin("      - run: npx wrangler deploy\n", PIN), null);
});

test("a pin newer than the action's last change stays, an older or unknown one moves", () => {
  const sha = (c) => ({ sha: c.repeat(40) });
  const pin = actionPin(SHA, "v1.5.0", [sha("c"), sha("b"), sha("a"), sha("9")]);
  const uses = (c, comment = " # v1.5.0") => `      - uses: flisk-sh/.github/actions/safe-deploy@${c.repeat(40)}${comment}\n`;
  assert.equal(repin(uses("b"), pin), null);
  assert.equal(repin(uses("c"), pin), null);
  for (const old of ["9", "d"]) assert.match(repin(uses(old), pin), new RegExp(`@${SHA} `), old);
  assert.match(repin(uses("b", ""), pin), new RegExp(`@${SHA} `), "a pin with no version is written whole");
});

test("a branch with a commit the job did not make is not overwritten", () => {
  const commit = (login, message) => ({ author: login && { login }, commit: { message } });
  const own = commit("flisk-gel[bot]", "ci: t\n\nSigned-off-by: x");
  assert.equal(handMade([own], "flisk-gel[bot]", "ci: t"), false);
  assert.equal(handMade([own, commit("someone", "ci: pin it")], "flisk-gel[bot]", "ci: t"), true);
  assert.equal(handMade([own, commit("someone", "Merge branch 'main'")], "flisk-gel[bot]", "ci: t"), true);
  assert.equal(handMade([commit("someone", "ci: other")], "someone", "ci: t"), true, "the fallback token is a person's own");
  assert.equal(handMade([commit(null, "ci: t")], "flisk-gel[bot]", "ci: t"), true);
});

test("a green PR with an open review comment is not merged (docs/adr/0123)", () => {
  const f = fake({ threads: [true, false] });
  assert.deepEqual(land({ gh: f.gh, api: f.api, green: () => true, repo: "o/r", prUrl: U }), { state: "held", why: "a review comment is not resolved" });
  assert.ok(!f.calls.some((c) => c.includes("--squash")));
});
