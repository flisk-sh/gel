import { test } from "node:test";
import assert from "node:assert/strict";
import { lower, blocker, plan, stillVulnerable, stillVulnerableGems, gemVersions, parentsHolding, prText, BRANCH, raiseRange, floorOf, rewriteManifest, inWorkspace, lockfilesFor, lockBlocker } from "../lib/dependabot-alerts.mjs";
import { ORG_JOBS } from "../lib/merge-green.mjs";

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
  assert.match(blocker(alert({ dependency: { manifest_path: "worker/Worker.csproj" } }), lock("7.8.5")), /is not a package-lock\.json, package\.json, pnpm-lock\.yaml, Gemfile\.lock or requirements/);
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

// 2026-12-21 dry run 50828829523: 119 of 133 alerts were on bare package.json files of bun workspaces (vite, vitest, mongodb)
const manifestAlert = (name, patched, path = "services/web/app/package.json") => alert({ dependency: { manifest_path: path }, security_vulnerability: { package: { name }, severity: "moderate", first_patched_version: { identifier: patched } } });
const pkg = (devDependencies, dependencies = {}) => ({ dependencies, devDependencies });

test("a range is raised to the patched version, keeping its operator", () => {
  assert.equal(raiseRange("^5.0.0", "6.4.6"), "^6.4.6");
  assert.equal(raiseRange("~5.4.11", "6.4.6"), "~6.4.6");
  assert.equal(raiseRange("5.4.11", "6.4.6"), "6.4.6");
  assert.equal(raiseRange(">=5", "6.4.6"), ">=6.4.6");
  assert.equal(raiseRange("^5 || ^6", "6.4.6"), null);
  assert.equal(floorOf("^1.6.0"), "1.6.0");
  assert.equal(floorOf("latest"), null);
});

test("an alert on a bare package.json is fixable when the package has a plain range there", () => {
  assert.equal(blocker(manifestAlert("vite", "6.4.6"), pkg({ vite: "^5.0.0" })), null);
  assert.match(blocker(manifestAlert("vite", "6.4.6"), pkg({})), /not a dependency, devDependency or optionalDependency/);
  assert.match(blocker(manifestAlert("vite", "6.4.6"), pkg({ vite: "workspace:*" })), /not a plain/);
  assert.match(blocker(manifestAlert("vite", "6.4.6"), null), /package\.json could not be read/);
});

test("plan raises each manifest range once, to the highest patched version, and marks a major move", () => {
  const a = [manifestAlert("nodemailer", "7.0.7"), manifestAlert("nodemailer", "10.1.4"), manifestAlert("vitest", "3.2.6"), manifestAlert("mongodb", "7.9.0")];
  const { fixable, blocked } = plan(a, () => pkg({ vitest: "^3.2.6" }, { nodemailer: "^6.9.16", mongodb: "^6.21.0" }));
  assert.deepEqual(blocked, []);
  assert.equal(fixable.length, 1);
  const [g] = fixable;
  assert.equal(g.kind, "manifest");
  assert.deepEqual(g.ranges.get("nodemailer"), { from: "^6.9.16", to: "^10.1.4", major: true });
  assert.equal(g.ranges.get("mongodb").to, "^7.9.0");
  assert.equal(g.packages.has("vitest"), false, "a range that already starts at the patched version is left for the next scan");
});

test("rewriteManifest changes only the range, in every section, and keeps the formatting", () => {
  const text = '{\n  "devDependencies": {\n    "vite": "^5.0.0",\n    "vitest": "^1.6.0"\n  },\n  "peerDependencies": { "vite": "^5.0.0" }\n}\n';
  const out = rewriteManifest(text, new Map([["vite", { from: "^5.0.0", to: "^6.4.6" }]]));
  assert.equal(out, text.replaceAll('"vite": "^5.0.0"', '"vite": "^6.4.6"'));
});

test("workspace patterns match member directories", () => {
  assert.equal(inWorkspace("services/*/*", "services/hr/hr-portal-app"), true);
  assert.equal(inWorkspace("services/*/*", "services/hr"), false);
  assert.equal(inWorkspace("packages/**", "packages/a/b"), true);
  assert.equal(inWorkspace("./apps/web/", "apps/web"), true);
  assert.equal(inWorkspace("!services/*/*", "services/hr/x"), false);
});

// the flisk-erp-system layout: a bun workspace root, and some members with a bun.lock of their own that their CI installs frozen
const repoFiles = (files, rootPkg = { workspaces: ["services/*/*"] }) => [(f) => f in files || f === "package.json", (f) => (f === "package.json" ? JSON.stringify(rootPkg) : files[f] ?? "{}")];

test("lockfilesFor gives the workspace root's lockfile and a member's own one, which is regenerated apart", () => {
  const [exists, read] = repoFiles({ "bun.lock": "", "services/hr/app/package.json": "{}", "services/hr/app/bun.lock": "", "services/x/y/package.json": "{}" });
  assert.deepEqual(lockfilesFor("services/hr/app", exists, read), [{ dir: "", file: "bun.lock", tool: "bun", isolated: false }, { dir: "services/hr/app", file: "services/hr/app/bun.lock", tool: "bun", isolated: true }]);
  assert.deepEqual(lockfilesFor("services/x/y", exists, read), [{ dir: "", file: "bun.lock", tool: "bun", isolated: false }]);
});

test("lockfilesFor outside any workspace gives the directory's own lockfile, or none", () => {
  const [exists, read] = repoFiles({ "tools/a/package.json": "{}", "tools/a/package-lock.json": "", "tools/b/package.json": "{}" }, {});
  assert.deepEqual(lockfilesFor("tools/a", exists, read), [{ dir: "tools/a", file: "tools/a/package-lock.json", tool: "npm", isolated: false }]);
  assert.deepEqual(lockfilesFor("tools/b", exists, read), []);
});

test("bun.lock, package-lock.json and pnpm-lock.yaml are regenerated; a yarn lockfile blocks with the reason", () => {
  assert.equal(lockBlocker({ file: "bun.lock", tool: "bun" }), null);
  assert.equal(lockBlocker({ file: "package-lock.json", tool: "npm" }), null);
  assert.equal(lockBlocker({ file: "pnpm-lock.yaml", tool: "pnpm" }), null);
  assert.match(lockBlocker({ file: "yarn.lock", tool: "yarn" }), /yarn lockfile/);
});

test("the PR text lists each range move with its lockfiles and says when a move is major", () => {
  const { title, body } = prText([{ kind: "manifest", lockPath: "a/package.json", packages: new Map([["vite", "6.4.6"]]), ranges: new Map([["vite", { from: "^5.0.0", to: "^6.4.6", major: true }]]), locks: ["bun.lock"] }]);
  assert.match(title, /^fix\(deps\): update vite for Dependabot alerts \(GEL\)$/);
  assert.match(body, /\| `vite` \| `\^5\.0\.0` → `\^6\.4\.6` \*\*major\*\* \| `a\/package\.json` \| `bun\.lock` \|/);
  assert.match(body, /new major needs a code change by hand/);
});

test("the branch is one the merge job merges", () => assert.ok(ORG_JOBS.includes(BRANCH)));

test("parentsHolding names the packages whose own range holds a vulnerable child back", () => {
  const l = { packages: {
    "": { dependencies: { "socket.io": "^4.7.2", express: "^4.18.2" } },
    "node_modules/socket.io": { version: "4.7.2", dependencies: { "engine.io": "~6.5.2" } },
    "node_modules/engine.io": { version: "6.5.2", dependencies: { ws: "~8.11.0", cookie: "~0.4.1" } },
    "node_modules/express": { version: "4.18.2", dependencies: { cookie: "0.5.0" } },
    "node_modules/express/node_modules/cookie": { version: "0.5.0" },
    "node_modules/ws": { version: "8.11.0" },
  } };
  assert.deepEqual(parentsHolding(l, ["engine.io"]), ["socket.io"]);
  assert.deepEqual(parentsHolding(l, ["ws", "cookie"]), ["engine.io", "express"]);
  assert.deepEqual(parentsHolding(l, ["engine.io", "ws"]), ["socket.io"]);
  assert.deepEqual(parentsHolding({}, ["ws"]), []);
});

// 2026-12-21 dry run 50841754487: 54 alerts blocked on Gemfile.lock (addressable, Jekyll sites); flisk-labs still had 14 open after
const GEMLOCK = `GEM
  remote: https://rubygems.org/
  specs:
    addressable (2.9.2)
      public_suffix (>= 2.0.2, < 8.0)
    nokogiri (1.18.9-arm64-darwin)
      racc (~> 1.4)
    nokogiri (1.18.9-x86_64-linux-gnu)
      racc (~> 1.4)
    public_suffix (7.0.5)

GIT
  remote: https://github.com/o/fork.git
  specs:
    forked (0.1.0)

PLATFORMS
  ruby

DEPENDENCIES
  jekyll (~> 4.3.0)

BUNDLED WITH
   2.5.22
`;
const gemAlert = (name, patched) => alert({ dependency: { manifest_path: "Gemfile.lock" }, security_vulnerability: { package: { name }, severity: "high", first_patched_version: { identifier: patched } } });

test("a Gemfile.lock lists its rubygems gems with every platform's version, and nothing from a git source", () => {
  const v = gemVersions(GEMLOCK);
  assert.deepEqual(v.get("addressable"), ["2.9.2"]);
  assert.deepEqual(v.get("nokogiri"), ["1.18.9-arm64-darwin", "1.18.9-x86_64-linux-gnu"]);
  assert.equal(v.has("racc"), false); // a requirement line, not a locked gem
  assert.equal(v.has("forked"), false);
});

test("an alert on a Gemfile.lock is fixable, and is grouped as a gem lockfile", () => {
  assert.equal(blocker(gemAlert("addressable", "2.10.0"), GEMLOCK), null);
  assert.match(blocker(gemAlert("forked", "0.2.0"), GEMLOCK), /not a rubygems gem in Gemfile\.lock/);
  assert.match(blocker(gemAlert("addressable", "2.10.0"), null), /the lockfile could not be read/);
  const { fixable, blocked } = plan([gemAlert("addressable", "2.10.0"), gemAlert("addressable", "2.9.3")], () => GEMLOCK);
  assert.deepEqual(blocked, []);
  assert.deepEqual(fixable.map((g) => [g.kind, g.dir, g.lockPath, [...g.packages]]), [["gemlock", "", "Gemfile.lock", [["addressable", "2.10.0"]]]]);
});

test("what bundle lock could not move is named, so it is reported, not dropped", () => {
  const want = new Map([["addressable", "2.10.0"], ["nokogiri", "1.18.9"]]);
  assert.deepEqual(stillVulnerableGems(GEMLOCK, want), ["addressable"]);
  assert.deepEqual(stillVulnerableGems(GEMLOCK.replace("addressable (2.9.2)", "addressable (2.10.0)"), want), []);
});

test("the PR text says how a Gemfile.lock moved", () => {
  const { title, body } = prText([{ kind: "gemlock", lockPath: "Gemfile.lock", packages: new Map([["addressable", "2.10.0"]]) }]);
  assert.match(title, /^fix\(deps\): update addressable for Dependabot alerts \(GEL\)$/);
  assert.match(body, /bundle lock --update <gems> --conservative/);
  assert.match(body, /\| `addressable` \| 2\.10\.0 \| `Gemfile\.lock` \|/);
  assert.doesNotMatch(body, /npm update/);
});
