// The first rollout merged a PR with a failing check into flisk-sh/pin-check and its deploys stopped. These fail without the fix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { land, stuck, repin } from "../lib/safe-deploy-land.mjs";
import { findDeploy } from "../lib/safe-deploy.mjs";

const fake = ({ mergeError } = {}) => {
  const calls = [];
  const gh = (...a) => {
    calls.push(a.join(" "));
    if (a[1] === "view") return JSON.stringify({ headRefOid: "h", mergeStateStatus: "UNSTABLE" });
    if (a.includes("--squash") && mergeError) throw Object.assign(new Error("x"), { stderr: `${mergeError}\nmore` });
    return "";
  };
  return { calls, gh, api: () => ({ check_runs: [{ name: "action", conclusion: "failure" }] }) };
};

test("a PR with any failing check is not merged, and armed auto-merge is turned off", () => {
  const f = fake();
  const green = (runs) => runs.every((r) => r.conclusion === "success");
  assert.equal(land({ gh: f.gh, api: f.api, green, repo: "o/r", prUrl: "u" }).state, "waiting");
  assert.ok(f.calls.includes("pr merge u --disable-auto"));
  assert.ok(!f.calls.some((c) => c.includes("--squash")));
});

test("a green PR is merged, and a branch rule that refuses it is reported, not thrown", () => {
  const ok = fake();
  assert.equal(land({ gh: ok.gh, api: ok.api, green: () => true, repo: "o/r", prUrl: "u" }).state, "merged");
  const no = fake({ mergeError: "policy prohibits the merge" });
  assert.deepEqual(land({ gh: no.gh, api: no.api, green: () => true, repo: "o/r", prUrl: "u" }), { state: "held", why: "policy prohibits the merge" });
});

test("a green PR with a change request waits for its reviewer", () => {
  const f = fake();
  const gh = (...a) => (a[1] === "view" ? JSON.stringify({ headRefOid: "h", mergeStateStatus: "CLEAN", reviewDecision: "CHANGES_REQUESTED" }) : f.gh(...a));
  assert.equal(land({ gh, api: f.api, green: (_runs, _state, review) => review !== "CHANGES_REQUESTED", repo: "o/r", prUrl: "u" }).state, "waiting");
});

test("a failed deploy, or one skipped by a red default branch, counts as stuck", () => {
  assert.match(stuck({ conclusion: "failure", html_url: "u" }, []), /failed: u/);
  assert.match(stuck({ conclusion: "skipped" }, ["action"]), /action/);
  assert.equal(stuck({ conclusion: "skipped" }, []), "");
  assert.equal(stuck({ conclusion: "success" }, ["SonarCloud"]), "");
  assert.equal(stuck(undefined, ["x"]), "");
});

test("a workflow still on the branch name is moved to a commit, which a repo's own pin check accepts", () => {
  assert.match(repin("      - uses: flisk-sh/.github/actions/safe-deploy@main\n", "b".repeat(40)), /safe-deploy@b{40} # main\n/);
});

const SHA = "a".repeat(40);

test("a fresh rewrite comes out pinned, with the comment naming the branch", () => {
  const before = "on:\n  push:\njobs:\n  d:\n    steps:\n      - run: npx wrangler deploy\n";
  assert.match(repin(findDeploy(before).apply("https://x.flisk.si"), SHA), new RegExp(`safe-deploy@${SHA} # main\\n`));
});

test("a current pin stays, and a cut wrangler line is completed", () => {
  const old = "      - uses: flisk-sh/.github/actions/safe-deploy@main\n        with:\n          wrangler: wrangler@4.1.0\n          deploy: |\n            npx --yes --ignore-scripts wrangler@4.1.0 deploy\n";
  const out = repin(old, SHA);
  assert.match(out, /wrangler: npx --yes --ignore-scripts wrangler@4\.1\.0\n/);
  assert.equal(repin(out, SHA), null);
  assert.equal(repin("      - run: npx wrangler deploy\n", SHA), null);
});

test("a failed run of the workflow from before the rollout does not count", () => {
  const run = { conclusion: "failure", html_url: "u" };
  assert.equal(stuck(run, [], "      - run: npx wrangler deploy\n"), "");
  assert.match(stuck(run, [], `      - uses: flisk-sh/.github/actions/safe-deploy@${"a".repeat(40)}\n`), /failed: u/);
});
