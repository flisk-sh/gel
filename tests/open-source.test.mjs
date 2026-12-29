import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { aboutPlan, firstSentence, isLive, licencePlan, linkPlan, siteOf, topic, topicsFrom } from "../lib/open-source.mjs";

const licence = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
const real = JSON.parse(readFileSync(new URL("../house/flisk/topics.json", import.meta.url), "utf8"));
const known = { all: ["flisk"], repos: { voto: { topics: ["launch"], about: "Launch day." } } };
const plan = (o) => licencePlan({ root: ["package.json"], licence, ...o });

test("a repo that says MIT gets the file and does not wait", () => {
  assert.deepEqual(plan({ pkg: '{ "license": "MIT" }' }), { files: [{ path: "LICENSE", content: licence }], ask: false });
});

test("where nothing names a licence the owner is asked, and package.json gains it", () => {
  const p = plan({ pkg: '{\n  "name": "x"\n}\n' });
  assert.equal(p.ask, true);
  assert.equal(JSON.parse(p.files[1].content).license, "MIT");
  assert.deepEqual(plan({ root: ["README.md"] }).files.map((f) => f.path), ["LICENSE"]);
});

test("another licence, a licence file under any name, and an opt-out are left alone", () => {
  for (const license of ["UNLICENSED", "Apache-2.0"]) assert.match(plan({ pkg: JSON.stringify({ license }) }).skip, /a person adds/);
  for (const f of ["LICENSE", "LICENCE.md", "license.txt", "COPYING", "LICENSE-MIT", "NOTICE"]) assert.equal(plan({ root: [f] }).skip, `has ${f}`);
  assert.ok(plan({ gelJson: '{"repo_health":{"inherit":["LICENSE"]}}' }).skip);
  assert.ok(plan({ gelJson: '{"status":"archived"}' }).skip);
});

test("topics come from the files, and are valid for GitHub", () => {
  assert.deepEqual(topicsFrom({ root: ["wrangler.jsonc", "server.json"], pkg: '{"keywords":["Click Map"],"dependencies":{"react":"1"}}' }), ["click-map", "cloudflare-workers", "mcp-server", "react"]);
  assert.equal(topic("c++"), null);
  assert.equal(topic("Node.js"), "node-js");
});

test("what is written on GitHub is never replaced, and the house list wins over the files", () => {
  const base = { name: "voto", topics: [], description: "", root: ["wrangler.toml"], known };
  assert.deepEqual(aboutPlan(base), { topics: ["flisk", "launch"], description: "Launch day." });
  assert.deepEqual(aboutPlan({ ...base, topics: ["x"], description: "Mine" }), {});
  assert.deepEqual(aboutPlan({ ...base, name: "new" }), { topics: ["flisk", "cloudflare-workers"] });
  assert.deepEqual(aboutPlan({ ...base, name: "new", root: ["README.md"] }), {}, "the organisation's topic alone is no topic");
});

test("the description is the first sentence of prose in the README", () => {
  assert.equal(firstSentence("# X\n\n[![ci](a)](b)\n\n```\nnot this line of code here.\n```\n\n**X** shows [where](u) visitors click. More.\n"), "X shows where visitors click.");
  assert.equal(firstSentence("# X\n\nShort.\n"), null);
  assert.equal(firstSentence("A <b>bold</b> line about nothing much.\nA plain line about the product.\n"), "A plain line about the product.");
});

test("the house list holds only topics and descriptions GitHub takes", () => {
  for (const [name, r] of Object.entries(real.repos)) {
    const all = [...real.all, ...(r.topics ?? [])];
    assert.ok((!r.topics || r.topics.length) && all.length <= 20, name);
    if (r.site) assert.match(r.site, /^https:\/\/[^ ]*[^/ ]$/, name);
    for (const t of all) assert.equal(topic(t), t, `${name}: ${t}`);
    assert.ok((r.about ?? "").length <= 350, name);
  }
});

test("the address: the Website field, then the house list, then the Wrangler config", () => {
  const k = { all: [], repos: { b: { site: "https://b.flisk.si" }, c: { site: "https://c.flisk.si", was: "https://tools.flisk.si" } } };
  const site = (o) => siteOf({ name: "x", homepage: "", known: k, ...o });
  assert.equal(site({ homepage: "https://maps.flisk.si/" }), "https://maps.flisk.si");
  assert.equal(site({ homepage: "https://flisk.sh/docs/examples/" }), "https://flisk.sh/docs/examples", "a template or an example has the page of Flisk");
  assert.equal(site({ name: "b" }), "https://b.flisk.si");
  // the owner set another Website on awesome-mcp-servers by hand on 2026-12-29, and the list would have put the old one back
  assert.equal(site({ name: "b", homepage: "https://new.flisk.si" }), "https://new.flisk.si");
  assert.equal(site({ name: "c", homepage: "https://tools.flisk.si/" }), "https://c.flisk.si");
  assert.equal(site({ wrangler: 'routes = [{ pattern = "videos.flisk.si", custom_domain = true }]\n' }), "https://videos.flisk.si");
  assert.equal(site({ wrangler: 'routes = [{ pattern = "portal-template.flisk.si", custom_domain = true }]\n' }), null, "no site answers there");
  for (const homepage of ["https://github.com/flisk-sh/other", "not a link", ""]) assert.equal(site({ homepage }), null, homepage);
});

test("the link goes in both places, at the end of a text that stays as it is", () => {
  const site = "https://x.flisk.si";
  assert.deepEqual(linkPlan({ site, homepage: "", description: "Shows x." }), { homepage: site, description: "Shows x. https://x.flisk.si" });
  assert.deepEqual(linkPlan({ site, homepage: site, description: "Live at x.flisk.si." }), { description: "Live at https://x.flisk.si" });
  for (const end of ["https://x.flisk.si/", "https://x.flisk.si.", "https://old.flisk.sh", "(more)https://x.flisk.si"]) assert.deepEqual(linkPlan({ site, homepage: `${site}/`, description: `Shows x. ${end}` }), {}, end);
  // three descriptions had the link in the middle, and the owner wants it at the end of every one
  assert.deepEqual(linkPlan({ site, homepage: site, description: "Put https://x.flisk.si/ in front of any address." }), { description: "Put https://x.flisk.si/ in front of any address. https://x.flisk.si" });
  assert.deepEqual(linkPlan({ site, homepage: "https://old.flisk.si", description: "Shows x. https://x.flisk.si" }), { homepage: site }, "the house list names a new address");
  assert.deepEqual(linkPlan({ site, homepage: site, description: "a".repeat(345) }), {}, "GitHub takes 350 characters");
  assert.deepEqual(linkPlan({ site: null, homepage: "", description: "Shows x." }), {});
});

test("a bot check in front of a site we know is a site, and anywhere else it proves nothing", () => {
  // dry run 52611309680 took 19 live sites for dead ones: Cloudflare gives GitHub's runners a bot check
  const check = { status: 403, mitigated: true };
  assert.equal(isLive("https://videos.flisk.si", check), true);
  assert.equal(isLive("https://nobody-knows.flisk.si", check), false);
  assert.equal(isLive("https://nobody-knows.flisk.si", { status: 200 }), true);
  for (const status of [0, 404, 500, 522]) assert.equal(isLive("https://videos.flisk.si", { status }), false, String(status));
});

/** Runs the job against a gh that keeps a log, and returns that log and what the job printed. */
function job({ pkg, prs = [], apply = true }) {
  const dir = mkdtempSync(join(tmpdir(), "open-source-"));
  try {
    const gh = join(dir, "gh"), log = join(dir, "log");
    writeFileSync(log, "");
    const repos = [{ name: "shop", defaultBranchRef: { name: "main" }, description: "", repositoryTopics: null, licenseInfo: null }];
    writeFileSync(gh, `#!${process.execPath}
const { appendFileSync, readFileSync } = require("node:fs");
const args = process.argv.slice(2), a = args.join(" ");
const out = (v) => process.stdout.write(typeof v === "string" ? v : JSON.stringify(v));
const input = args.includes("--input") ? readFileSync(0, "utf8") : "";
appendFileSync(${JSON.stringify(log)}, a + " " + input + "\\n");
const pkg = ${JSON.stringify(pkg)};
if (a.startsWith("repo list")) out(${JSON.stringify(repos)});
else if (a.startsWith("pr list")) out(${JSON.stringify(prs)});
else if (a.startsWith("pr create")) out("https://github.com/o/shop/pull/7");
else if (a.startsWith("pr ")) out("");
else if (/contents\\/\\?ref/.test(a)) out([{ name: "package.json", type: "file" }, { name: "wrangler.toml", type: "file" }]);
else if (/contents\\/package.json/.test(a)) out({ type: "file", encoding: "base64", content: Buffer.from(pkg).toString("base64"), sha: "b" });
else if (/contents\\//.test(a)) { process.stderr.write("HTTP 404: Not Found"); process.exit(1); }
else out({ login: "bot", id: 1, sha: "s", object: { sha: "s" }, tree: { sha: "t" } });
`);
    chmodSync(gh, 0o755);
    const r = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/open-source.mjs", import.meta.url)), "--org", "o", ...(apply ? ["--apply"] : [])], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "" } });
    return { ...r, log: readFileSync(log, "utf8") };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("a repo that names no licence: topics are written, and the PR is held before it leaves draft", () => {
  const { status, stdout, stderr, log } = job({ pkg: '{ "name": "shop", "description": "A small shop." }' });
  assert.equal(status, 0, stdout + stderr);
  assert.match(log, /repos\/o\/shop\/topics.*"names":\["flisk","cloudflare-workers"\]/);
  assert.match(log, /"description":"A small shop\."/);
  assert.match(log, /pr create.*--draft/s);
  const held = log.indexOf('"labels":["hold"]');
  assert.ok(held > 0 && held < log.indexOf("pr ready"), log);
});

test("a repo that says MIT is not held", () => {
  const { status, log, stdout, stderr } = job({ pkg: '{ "license": "MIT" }' });
  assert.equal(status, 0, stdout + stderr);
  assert.match(log, /pr create/);
  assert.doesNotMatch(log, /--draft|"hold"/);
});

test("a refused licence is not opened again, and a dry run writes nothing", () => {
  const refused = job({ pkg: "{}", prs: [{ url: "https://github.com/o/shop/pull/3", state: "CLOSED" }] });
  assert.match(refused.stdout, /the licence was refused/);
  assert.doesNotMatch(refused.log, /pr create/);
  const dry = job({ pkg: '{\n  "name": "shop"\n}\n', apply: false });
  assert.match(dry.stdout, /would o\/shop LICENSE, package.json \(labelled hold/);
  assert.doesNotMatch(dry.log, /--input|pr create|DELETE/);
});
