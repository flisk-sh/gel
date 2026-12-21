import { test } from "node:test";
import assert from "node:assert/strict";
import producer, { TITLE_RE } from "../lib/batch/dependabot-alerts.mjs";
import { urgentFirst } from "../lib/batch/plan.mjs";

const lock = (v) => JSON.stringify({ lockfileVersion: 3, packages: { "node_modules/semver": { version: v } } });
const alert = (path, patched) => ({ number: 1, repository: { full_name: "o/secret" }, dependency: { manifest_path: path }, security_vulnerability: { package: { name: "semver" }, severity: "high", first_patched_version: patched ? { identifier: patched } : null } });
const ctx = (alerts, extra = {}) => ({ repo: "o/secret", base: "main", read: () => lock("7.8.5"), clone: () => {}, log: () => {}, state: { alerts: new Map([["o/secret", alerts]]) }, ...extra });

test("setup reads the org's alerts once and groups them by repo", () => {
  const { alerts } = producer.setup({ org: "o", api: () => [[alert("package-lock.json", "7.8.6")]] });
  assert.equal(alerts.get("o/secret").length, 1);
});

test("a private repo's fixable alert becomes one commit on the batch", async () => {
  const fix = (_, groups) => ({ changed: [{ path: "package-lock.json", content: lock("7.8.6") }], fixed: groups });
  const out = await producer.plan(ctx([alert("package-lock.json", "7.8.6")], { isPrivate: true, fix }));
  assert.deepEqual(out.files.map((f) => f.path), ["package-lock.json"]);
  assert.match(out.title, TITLE_RE);
});

test("nothing is cloned when no alert can be fixed, and the reason is logged", async () => {
  const lines = [];
  const out = await producer.plan(ctx([alert("yarn.lock", "1.0.0")], { log: (l) => lines.push(l), clone: () => assert.fail("cloned") }));
  assert.match(out.skip, /no open alert left/);
  assert.match(lines[0], /^block o\/secret #1 semver yarn\.lock: /);
  assert.equal((await producer.plan(ctx([], { state: { alerts: new Map() } }))).skip, "no open alerts");
});

test("an alert whose fix is already on the default branch costs no clone", async () => {
  const out = await producer.plan(ctx([alert("package-lock.json", "7.8.6")], { read: () => lock("7.8.6"), clone: () => assert.fail("cloned") }));
  assert.match(out.skip, /no open alert left/);
});

test("repos with open alerts are taken first, the others keep their order", () => {
  const states = new Map([["dependabot-alerts", producer.setup({ org: "o", api: () => [[alert("package-lock.json", "7.8.6")]] })]]);
  const repos = ["a", "b", "secret", "c"].map((name) => ({ name }));
  assert.deepEqual(urgentFirst(repos, [{ name: "pin" }, producer], states, "o").map((r) => r.name), ["secret", "a", "b", "c"]);
});
