// grow#294, library#58 and ranker#188: drafts for the owner to approve that said nothing new (ADR 0088).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixPrivacyPage, render, keepWords } from "../lib/fix-privacy-page.mjs";
import { run } from "../house/flisk/privacy-page/index.mjs";

const facts = { tables: {}, browserStorage: { localStorage: [], sessionStorage: [], indexedDB: [] }, cookies: ["a", "c"], lifetimes: { a: ["10 minutes"] }, thirdParty: ["flisk.si", "trendshift.io"], scripts: [], signIn: null, publicText: [] };
const worker = { "wrangler.toml": 'name = "x"\n', "src/index.js": 'export const c = `sid_state=${v}; HttpOnly; Max-Age=600`; fetch("https://api.github.com/x");\n' };

function repo(page) {
  const root = mkdtempSync(join(tmpdir(), "privacy-"));
  mkdirSync(join(root, "src"));
  for (const [f, text] of Object.entries({ ...worker, "PRIVACY.md": page })) writeFileSync(join(root, f), text);
  const files = [...Object.keys(worker), "PRIVACY.md"];
  const read = (f) => readFileSync(join(root, f), "utf8");
  return { root, read, findings: () => run({ files, read }).findings };
}
// a generated page whose marker names older facts
const older = (page) => page.replace(/facts=[0-9a-f]{8}/, "facts=00000000");

function written() {
  const r = repo("<!-- gel:privacy facts=00000000 -->\n");
  fixPrivacyPage(r.root, r.findings(), { repo: "o/r", date: "2026-12-01" });
  return r.read("PRIVACY.md");
}

test("older facts with the same words are not stale, and write nothing", () => {
  const page = older(written()).replace("kept for 10 minutes", "kept for 600 seconds").replace("Last generated: 2026-12-01", "Last generated: 2020-01-01");
  const r = repo(page);
  assert.deepEqual(r.findings(), []);
  assert.deepEqual(fixPrivacyPage(r.root, [{ file: "PRIVACY.md", message: "stale" }], { repo: "o/r" }).files, []);
  assert.equal(r.read("PRIVACY.md"), page);
});

test("a fact that is new to the page is still stale", () => {
  const r = repo(older(written()).replace("- api.github.com\n", ""));
  assert.equal(r.findings().length, 1);
  assert.deepEqual(fixPrivacyPage(r.root, r.findings(), { repo: "o/r" }).files, ["PRIVACY.md"]);
  assert.match(r.read("PRIVACY.md"), /- api\.github\.com\n/);
});

test("a person's list line stays where it stood", () => {
  for (const [after, host] of [["The code calls or loads these hosts:\n\n", "ads.flisk.si"], ["- flisk.si\n", "m.flisk.si"]]) {
    const hand = `- ${host} (one card)`;
    const had = render(facts, { date: "2026-12-01" }).replace(after, `${after}${hand}\n`);
    assert.ok(keepWords(had, render(facts, { date: "2026-12-02" })).includes(`${after}${hand}\n`), host);
  }
});
