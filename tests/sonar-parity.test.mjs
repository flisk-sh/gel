import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { caughtBy, loadGuards, report, sonarIssues } from "../scripts/sonar-parity.mjs";

test("an alert is caught when a guard reports the file near the line", async () => {
  const guards = await loadGuards(fileURLToPath(new URL("..", import.meta.url)));
  assert.ok(caughtBy(guards, "Dockerfile", 2, "FROM node\nRUN bun install\n").includes("docker-hardening"));
  assert.deepEqual(caughtBy(guards, "a.md", 1, "hello"), []);
});

test("the report lists only misses, most frequent first", () => {
  const out = report([{ tool: "S", rule: "a", caught: [] }, { tool: "S", rule: "b", caught: [] }, { tool: "S", rule: "b", caught: [] }, { tool: "S", rule: "c", caught: ["x"] }]);
  assert.match(out, /1 of 4/);
  assert.ok(out.indexOf("S b") < out.indexOf("S a"));
  assert.doesNotMatch(out, /S c/);
});

test("the report keeps data-flow rules apart and says what it could not read", () => {
  const out = report([{ tool: "S", rule: "docker:S1", caught: [] }, { tool: "S", rule: "jssecurity:S2", caught: [] }, { tool: "S", rule: "jssecurity:S2", caught: [] }], 7);
  assert.match(out, /could match these \(1\)/);
  assert.match(out, /Left to SonarCloud \(2\)/);
  assert.ok(out.indexOf("docker:S1") < out.indexOf("Left to SonarCloud") && out.indexOf("Left to SonarCloud") < out.indexOf("jssecurity:S2"));
  assert.match(out, /7 more are in files that can't be read/);
  assert.doesNotMatch(report([{ tool: "S", rule: "a", caught: ["x"] }]), /can't be read/);
});

const page = (total, issues) => new Response(JSON.stringify({ total, issues }), { status: 200 });

test("sonarIssues reads every page and splits a project key into repo and path", async () => {
  const urls = [];
  const out = await sonarIssues(async (url) => {
    urls.push(url);
    return page(501, [{ key: "K", component: "flisk-sh_readme-score:src/a.ts", line: 3, rule: "r", message: "m" }]);
  });
  assert.equal(urls.length, 2);
  assert.deepEqual([out[0].repo, out[0].path, out[0].line], ["readme-score", "src/a.ts", 3]);
});

test("sonarIssues fails on an error answer instead of reporting nothing missed", async () => {
  await assert.rejects(sonarIssues(async () => new Response("", { status: 503 })), /503/);
});
