// The fixer repairs only what it may open. Translate's bug waited a day because its site was not on the list (docs/adr/0048, 0077).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { compare, issueBody, LEFT_OUT, REACH, TITLE, watchSites } from "../lib/fixer-sites.mjs";
import { sections } from "../lib/needs-you.mjs";

const lists = { reach: ["a.flisk.si"], leftOut: { "b.flisk.si": "a reason" } };
const live = { "a.flisk.si": "o/a", "b.flisk.si": "o/b" };

test("a new live site is missing until it is allowed or left out", () => {
  assert.deepEqual(compare(live, lists), { missing: [], gone: [] });
  assert.deepEqual(compare({ ...live, "new.flisk.si": "o/new" }, lists).missing, [{ host: "new.flisk.si", repo: "o/new" }]);
  assert.deepEqual(compare({ "a.flisk.si": "o/a" }, lists).gone, ["b.flisk.si"]);
});

test("each host is on one list, once, and each one left out has a reason", () => {
  assert.equal(new Set(REACH).size, REACH.length);
  for (const [host, why] of Object.entries(LEFT_OUT)) {
    assert.ok(!REACH.includes(host), `${host} is on both lists`);
    assert.ok(why.trim().split(/\s+/).length >= 4, `${host} needs a reason a reader understands`);
  }
  for (const host of [...REACH, ...Object.keys(LEFT_OUT)]) assert.match(host, /^([a-z0-9-]+\.)*flisk\.(si|sh)$/);
});

test("the sites the owner allowed on 2027-01-02 are not reported as missing", () => {
  const allowed = { "credits.flisk.si": "flisk-sh/awesome-free-credits", "usage.flisk.si": "flisk-sh/usage" };
  assert.deepEqual(compare(allowed).missing, []);
});

test("an empty list of live sites proves nothing, and closes no issue", () => {
  assert.throws(() => watchSites({ live: {}, home: "o/gel", gh: () => assert.fail("nothing is written"), lists }), /proves nothing/);
});

test("a missing site opens the issue, none closes it, and a report writes nothing", () => {
  const run = (sites, open, write = true) => {
    const calls = [];
    const gh = (a) => { calls.push(a.slice(0, 3).join(" ")); return a[1] === "list" ? JSON.stringify(open) : "u"; };
    return { ...watchSites({ live: sites, home: "o/gel", gh: write ? gh : null, lists }), calls };
  };
  const more = { ...live, "new.flisk.si": "o/new" }, issue = [{ number: 7, title: TITLE, url: "u" }];
  assert.ok(run(more, []).calls.some((c) => c.startsWith("issue create")));
  assert.ok(run(live, issue).calls.includes("issue close 7"));
  assert.deepEqual(run(more, [], false).calls, []);
  assert.equal(run(more, [], false).ok, false);
  assert.match(issueBody([{ host: "new.flisk.si", repo: "o/new" }]), /- new\.flisk\.si \(o\/new\)/);
});

test("its issue shows in the morning list", () => {
  const issue = { repo: "o/gel", number: 1, title: TITLE, url: "https://github.com/o/gel/issues/1", createdAt: new Date().toISOString(), labels: [] };
  assert.equal(sections({ prs: [], issues: [issue], home: "o/gel" }).alarms.length, 1);
});

test("the script fails on a missing site, and in the watch it raises the issue instead", () => {
  const dir = mkdtempSync(join(tmpdir(), "fixer-sites-"));
  try {
    const script = fileURLToPath(new URL("../scripts/fixer-sites.mjs", import.meta.url));
    const file = join(dir, "hosts.json"), gh = join(dir, "gh"), log = join(dir, "log");
    writeFileSync(gh, `#!${process.execPath}\nrequire("node:fs").appendFileSync(${JSON.stringify(log)}, process.argv.slice(2, 4).join(" ") + "\\n");\nconsole.log(process.argv[3] === "list" ? "[]" : "u");\n`);
    chmodSync(gh, 0o755);
    const env = { ...process.env, GH_BIN: gh, GEL_PAUSE: "" };
    writeFileSync(file, JSON.stringify({ hosts: { "flisk.si": "o/flisk.si" } }));
    assert.equal(spawnSync(process.execPath, [script, file], { env }).status, 0);
    writeFileSync(file, JSON.stringify({ hosts: { "flisk.si": "o/flisk.si", "brand-new.flisk.si": "o/new" } }));
    const failed = spawnSync(process.execPath, [script, file], { env, encoding: "utf8" });
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /^missing brand-new\.flisk\.si \(o\/new\)/m);
    execFileSync(process.execPath, [script, file, "--issue"], { env });
    assert.match(readFileSync(log, "utf8"), /^issue create$/m);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the Site watch hands over its sites and may write the issue", () => {
  const yml = readFileSync(new URL("../.github/workflows/site-watch.yml", import.meta.url), "utf8");
  assert.match(yml, /issues: write/);
  assert.match(yml, /site-watch\.mjs [^\n]*--hosts live-hosts\.json/);
  assert.match(yml, /node scripts\/fixer-sites\.mjs live-hosts\.json \$ISSUE/);
});

test("the sites the first comparison found stay open to the fixer", () => {
  const small = ["backtogreen", "badges", "brain", "cmd", "demo", "eol-check", "getcode", "link-preview", "mail-score", "mcps", "pin-check", "practice", "real-package", "roadmap", "template-launch", "trends", "websites"];
  const sites = Object.fromEntries(small.map((s) => [`${s}.flisk.si`, "o/r"]));
  assert.deepEqual(compare(sites, { leftOut: {} }).missing, []);
});

test("a site the owner allowed is not reported as one the fixer cannot open", () => {
  const allowed = { "cogito.flisk.si": "flisk-sh/cogito", "compose.flisk.si": "flisk-sh/compose-index", "partners.flisk.si": "flisk-sh/partners" };
  assert.deepEqual(compare(allowed).missing, []);
});

test("the sites the owner allowed on 30 December are open to the fixer", () => {
  const sites = Object.fromEntries(["agents", "apps", "code-approve", "skill-news", "updates"].map((s) => [`${s}.flisk.si`, "o/r"]));
  assert.deepEqual(compare(sites, { leftOut: {} }).missing, []);
});
