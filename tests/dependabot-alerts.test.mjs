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
  assert.match(blocker(alert({ dependency: { manifest_path: "bun.lock" } }), lock("7.8.5")), /not an npm package.json or package-lock.json/);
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

import { manifestBlocker, raiseRange, rewriteManifest, sameLine } from "../lib/dependabot-alerts.mjs";

const pjAlert = (name, patched, path = "app/package.json") => alert({ dependency: { manifest_path: path }, security_vulnerability: { package: { name }, first_patched_version: { identifier: patched } } });

test("a package.json range is raised to the patched version, keeping ^ or ~", () => {
  assert.equal(raiseRange("^5.0.0", "5.4.21"), "^5.4.21");
  assert.equal(raiseRange("~1.2", "1.6.1"), "~1.6.1");
  assert.equal(raiseRange("3.0.0", "3.0.2"), "3.0.2");
  assert.equal(raiseRange("^5.4.21", "5.4.21"), null);
});

test("0.x and majors: the same release line only", () => {
  assert.equal(sameLine("5.0.0", "5.4.21"), true);
  assert.equal(sameLine("5.0.0", "6.0.0"), false);
  assert.equal(sameLine("0.3.1", "0.4.0"), false);
  assert.equal(sameLine("0.3.1", "0.3.9"), true);
});

test("a direct dependency in a package.json with no lockfile can be fixed", () => {
  assert.equal(manifestBlocker(pjAlert("vite", "5.4.21"), { devDependencies: { vite: "^5.0.0" } }), null);
});

test("it refuses a new major, an odd range, a transitive package and a lockfile next to it", () => {
  assert.match(manifestBlocker(pjAlert("vite", "6.1.0"), { dependencies: { vite: "^5.0.0" } }), /new major/);
  assert.match(manifestBlocker(pjAlert("vite", "5.4.21"), { dependencies: { vite: ">=5 <7" } }), /not a plain/);
  assert.match(manifestBlocker(pjAlert("esbuild", "0.25.0"), { dependencies: { vite: "^5.0.0" } }), /not a direct dependency/);
  assert.match(manifestBlocker(pjAlert("vite", "5.4.21"), { dependencies: { vite: "^5.0.0" } }, "bun.lock"), /bun\.lock sits next to/);
});

test("rewriteManifest changes only the range strings", () => {
  const text = `{\n  "name": "web",\n  "dependencies": {\n    "vite": "^5.0.0",\n    "react": "^18.2.0"\n  },\n  "devDependencies": { "vitest": "~1.2.0" }\n}\n`;
  const out = rewriteManifest(text, new Map([["vite", "5.4.21"], ["vitest", "1.6.1"]]));
  assert.equal(out, text.replace('"^5.0.0"', '"^5.4.21"').replace('"~1.2.0"', '"~1.6.1"'));
});

test("plan sends package.json alerts down the manifest path and asks about a lockfile next to it", () => {
  const seen = [];
  const { fixable, blocked } = plan([pjAlert("vite", "5.4.21")], () => ({ dependencies: { vite: "^5.0.0" } }), (repo, dir) => { seen.push(dir); return null; });
  assert.equal(fixable[0].kind, "manifest");
  assert.deepEqual(seen, ["app"]);
  assert.deepEqual(blocked, []);
});
