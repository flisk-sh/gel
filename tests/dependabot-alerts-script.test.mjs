// The script itself, dry, against stub gh, npm and bundle: every fix path runs end to end. A semantic merge conflict between
// two PRs (#436 and #438) once left `after` out of scope, and every npm lockfile alert crashed with "after is not defined".
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/dependabot-alerts.mjs", import.meta.url));
const npmLock = (v) => JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies: { semver: "^7.0.0" } }, "node_modules/semver": { version: v } } }, null, 2);
const gemLock = (v) => `GEM\n  remote: https://rubygems.org/\n  specs:\n    addressable (${v})\n      public_suffix (>= 2.0.2, < 8.0)\n    public_suffix (7.0.5)\n\nPLATFORMS\n  ruby\n\nDEPENDENCIES\n  addressable\n\nBUNDLED WITH\n   2.5.22\n`;
const alert = (number, repo, path, name, patched) => ({ number, repository: { name: repo, full_name: `o/${repo}` }, dependency: { manifest_path: path }, security_vulnerability: { package: { name }, severity: "high", first_patched_version: { identifier: patched } } });

function run(files) {
  const dir = mkdtempSync(join(tmpdir(), "dep-alerts-"));
  try {
    const stub = (name, body) => { const f = join(dir, name); writeFileSync(f, `#!${process.execPath}\nconst fs = require("node:fs"), path = require("node:path");\nconst args = process.argv.slice(2);\n${body}`); chmodSync(f, 0o755); return f; };
    const b64 = (s) => Buffer.from(s).toString("base64");
    const replies = [
      ["^api user$", { login: "bot", id: 1 }],
      ["^api --paginate --slurp orgs/o/dependabot/alerts", [[alert(1, "web", "package-lock.json", "semver", "7.8.6"), alert(2, "site", "Gemfile.lock", "addressable", "2.10.0")]]],
      ["^repo list o", [{ name: "web" }, { name: "site" }]],
      ["^api repos/o/[a-z]+$", { default_branch: "main" }],
      ["^api repos/o/web/contents/package-lock.json", { content: b64(npmLock("7.8.5")) }],
      ["^api repos/o/site/contents/Gemfile.lock", { content: b64(gemLock("2.9.2")) }],
      ["^pr list", []],
    ];
    const gh = stub("gh", `const a = args.join(" ");
const hit = ${JSON.stringify(replies)}.find(([re]) => new RegExp(re).test(a));
if (!hit) { process.stderr.write("HTTP 404: Not Found " + a + "\\n"); process.exit(1); }
process.stdout.write(JSON.stringify(hit[1]));`);
    // git clone of https://github.com/ reads these repos instead
    const git = (cwd, ...a) => execFileSync("/usr/bin/git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd, stdio: "ignore" });
    for (const [repo, all] of Object.entries(files)) {
      const d = join(dir, "hub", `${repo}.git`);
      mkdirSync(d, { recursive: true });
      for (const [f, t] of Object.entries(all)) writeFileSync(join(d, f), t);
      git(d, "init", "-q", "-b", "main"); git(d, "add", "."); git(d, "commit", "-qm", "x");
    }
    const hub = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `url.file://${join(dir, "hub")}/.insteadOf`, GIT_CONFIG_VALUE_0: "https://github.com/" };
    const npm = stub("npm", `if (args[0] === "update") fs.writeFileSync("package-lock.json", ${JSON.stringify(npmLock("7.8.6"))});`);
    const bundle = stub("bundle", `if (process.env.GH_TOKEN) { process.stderr.write("token leaked to bundle\\n"); process.exit(1); }
if (args[0] === "lock") fs.writeFileSync("Gemfile.lock", fs.readFileSync("Gemfile.lock", "utf8").replace("addressable (2.9.2)", "addressable (2.10.0)"));`);
    return execFileSync(process.execPath, [script, "--org", "o", "--max", "all"], { encoding: "utf8", env: { ...process.env, ...hub, GH_BIN: gh, NPM_BIN: npm, BUNDLE_BIN: bundle, BUN_BIN: npm, GEL_PAUSE: "", GEL_BOT_LOGIN: "", GH_TOKEN: "secret" } });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("a dry run moves an npm lockfile and a Gemfile.lock, and fails nothing", () => {
  const out = run({ "o/web": { "package.json": "{}", "package-lock.json": npmLock("7.8.5") }, "o/site": { Gemfile: "source 'https://rubygems.org'\n", "Gemfile.lock": gemLock("2.9.2") } });
  assert.match(out, /^would o\/web package-lock\.json: semver$/m);
  assert.match(out, /^would o\/site Gemfile\.lock: addressable$/m);
  assert.doesNotMatch(out, /FAIL|block/);
  assert.match(out, /0 failed/);
});
