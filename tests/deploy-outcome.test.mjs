// A deploy workflow often holds other jobs too. flisk-sh/code's run failed because its Mac tests hung, while the site had no change to
// deploy, and GEL said "merged code is not live" (flisk-sh/gel#626). Only the deploy's own job, and the jobs it waits for, count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deployOutcome, stuck } from "../lib/safe-deploy-land.mjs";
import { deployState } from "../lib/deploy-alarm.mjs";

const WF = `name: ci
on:
  push:
    branches: [main]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - run: bun run lint
  test:
    needs: lint
    runs-on: ubuntu-latest
    steps:
      - run: bun test
  mac:
    runs-on: macos-latest
    steps:
      - run: bun test
  deploy-website:
    needs: [test]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - name: Deploy, check the live site and roll back if broken
        uses: flisk-sh/.github/actions/safe-deploy@${"a".repeat(40)} # v1.5.0
        with:
          url: https://code.flisk.si
`;
const jobs = (over) => Object.entries({ lint: "success", test: "success", mac: "success", "deploy-website": "success", ...over }).map(([name, conclusion]) => ({ name, conclusion }));
const failed = { conclusion: "failure", html_url: "u" };
const say = (o) => stuck(failed, [], WF, o);

test("a job the deploy does not wait for failed, and the deploy had nothing to do: no alarm, and no proof either", () => {
  const o = deployOutcome(WF, jobs({ mac: "cancelled", "deploy-website": "skipped" }));
  assert.equal(o, "unknown");
  assert.equal(say(o), "");
  assert.equal(deployState(failed, "", o), "unknown");
});

test("the deploy went through in a run another job turned red: it passed", () => {
  const o = deployOutcome(WF, jobs({ mac: "failure" }));
  assert.equal(o, "passing");
  assert.equal(say(o), "");
  assert.equal(deployState(failed, "", o), "passing");
});

test("the deploy failed, was cancelled, or was skipped behind a red job it waits for, also through another job: stuck", () => {
  for (const over of [{ "deploy-website": "failure" }, { "deploy-website": "cancelled" }, { test: "failure", "deploy-website": "skipped" }, { lint: "failure", test: "skipped", "deploy-website": "skipped" }]) {
    const o = deployOutcome(WF, jobs(over));
    assert.equal(o, "stuck", JSON.stringify(over));
    assert.match(say(o), /the last deploy failed: u/);
  }
});

test("a green run that skipped the deploy does not close an open alarm", () => {
  const green = { conclusion: "success" };
  const o = deployOutcome(WF, jobs({ "deploy-website": "skipped" }));
  assert.equal(deployState(green, stuck(green, [], undefined, o), o), "unknown");
});

test("what cannot be read leaves the word to the run itself", () => {
  assert.equal(deployOutcome("", jobs()), null);
  assert.equal(deployOutcome(WF, []), null);
  assert.equal(deployOutcome(WF, jobs().filter((j) => j.name !== "deploy-website")), null, "a name with an expression, or a matrix");
  assert.match(say(null), /the last deploy failed: u/);
});
