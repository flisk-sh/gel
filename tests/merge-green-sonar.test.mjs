import { test } from "node:test";
import assert from "node:assert/strict";
import { cannotPass } from "../lib/merge-green.mjs";

const run = (over) => ({ app: { slug: "sonarqubecloud" }, conclusion: "cancelled", ...over });
const none = { isPublic: true, projectStatus: 404 };

test("a SonarCloud run on a public repository with no project cannot pass, so it is not held against the PR", () => {
  assert.equal(cannotPass(run(), none), true);
});

test("everything else still counts", () => {
  assert.equal(cannotPass(run({ conclusion: "failure" }), none), false, "a failed quality gate");
  assert.equal(cannotPass(run({ app: { slug: "github-actions" } }), none), false, "another app's cancelled run");
  assert.equal(cannotPass(run(), { isPublic: true, projectStatus: 200 }), false, "the project exists");
  assert.equal(cannotPass(run(), { isPublic: true, projectStatus: 500 }), false, "SonarCloud did not answer");
  assert.equal(cannotPass(run(), { isPublic: undefined, projectStatus: 404 }), false, "visibility unknown");
});

test("on a private repository a cancelled analysis does not hold the PR, a failed quality gate does", () => {
  assert.equal(cannotPass(run(), { isPublic: false }), true);
  assert.equal(cannotPass(run({ conclusion: "failure" }), { isPublic: false }), false);
});
