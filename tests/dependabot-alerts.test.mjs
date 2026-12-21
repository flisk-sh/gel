import { test } from "node:test";
import assert from "node:assert/strict";
import { lower, blocker, plan, stillVulnerable, prText, BRANCH } from "../lib/dependabot-alerts.mjs";
import { FLEET } from "../lib/merge-green.mjs";

const alert = (over = {}) => ({
  number: 1, repository: { full_name: "o/r", name: "r" },
  dependency: { manifest_path: "app/package-lock.json" },
  security_vulnerability: { package: { name: "semver" }, severity: "moderate", first_patched_version: { identifier: "7.8.6" } },
  ...over,
});
const lock = (version, extra = {}) => ({ packages: { "": {}, "node_modules/semver": { version, ...extra } } });

test("versions compare numerically", () => {
  assert.equal(lower("7.8.5", "7.8.6"), true);
  assert.equal(lower("7.10.0", "7.9.0"), false);
  assert.equal(lower("7.8.6", "7.8.6"), false);
});

test("a vulnerable, unbundled package in an npm lockfile can be fixed", () => {
  assert.equal(blocker(alert(), lock("7.8.5")), null);
});

test("it refuses what a lockfile update cannot move, with the reason", () => {
  assert.match(blocker(alert(), lock("7.8.5", { inBundle: true })), /bundled/);
  assert.match(blocker(alert({ security_vulnerability: { package: { name: "semver" }, first_patched_version: null } }), lock("7.8.5")), /no patched version/);
  assert.match(blocker(alert({ dependency: { manifest_path: "bun.lock" } }), lock("7.8.5")), /not an npm package-lock/);
  assert.match(blocker(alert(), null), /could not be read/);
});

test("plan groups fixable alerts by manifest and keeps the highest patched version", () => {
  const a = [alert(), alert({ number: 2, security_vulnerability: { package: { name: "semver" }, first_patched_version: { identifier: "7.9.0" } } }), alert({ number: 3, dependency: { manifest_path: "x/package-lock.json" } })];
  const { fixable, blocked } = plan(a, () => lock("7.8.5"));
  assert.equal(fixable.length, 2);
  assert.equal(fixable[0].packages.get("semver"), "7.9.0");
  assert.deepEqual(blocked, []);
});

test("stillVulnerable names the packages the update could not reach", () => {
  assert.deepEqual(stillVulnerable(lock("7.8.5"), new Map([["semver", "7.8.6"]])), ["semver"]);
  assert.deepEqual(stillVulnerable(lock("7.8.6"), new Map([["semver", "7.8.6"]])), []);
});

test("the PR text is a title that matches the hand-commit check and a table of packages", () => {
  const { title, body } = prText([{ lockPath: "a/package-lock.json", packages: new Map([["semver", "7.8.6"]]) }]);
  assert.match(title, /^fix\(deps\): update .* for Dependabot alerts \(GEL\)$/);
  assert.match(body, /\| `semver` \| 7\.8\.6 \| `a\/package-lock\.json` \|/);
});

test("the branch is one the merge job merges", () => assert.ok(FLEET.includes(BRANCH)));
