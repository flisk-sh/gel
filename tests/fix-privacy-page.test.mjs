import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run, collectFacts, factsHash } from "../guards/privacy-page/index.mjs";
import { render, fixPrivacyPage, keepWords } from "../lib/fix-privacy-page.mjs";
import { walk } from "../lib/fs.mjs";
import { run as surface } from "../guards/agent-surface/index.mjs";
import { FIXERS } from "../lib/fixers.mjs";

const JOBS = {
  "wrangler.toml": 'name = "flisk-jobs"\nmain = "src/worker.ts"\n[vars]\nLOGIN_ORIGIN = "https://login.flisk.si"\n',
  "migrations/0001_init.sql": "CREATE TABLE IF NOT EXISTS agents ( id TEXT PRIMARY KEY, name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);\nCREATE TABLE jobs (id TEXT, title TEXT, PRIMARY KEY (id));\n",
  "migrations/0002_owner.sql": "-- An agent key belongs to a GitHub account.\nALTER TABLE agents ADD COLUMN owner TEXT;\n",
  "src/auth.ts": "const DAYS = 14;\nconst names = (o) => ({ sess: '__Host-jobs_sess', state: '__Host-jobs_state' });\nconst setCookie = (o, n, v, maxAge) => `${n}=${v}; Path=/; HttpOnly; Max-Age=${maxAge}`;\nh.append('set-cookie', setCookie(o, n.sess, v, DAYS * 86400));\nconst l = 'https://login.flisk.si/start';\n",
  "src/trace.ts": "await env.TRACES.fetch('https://traces.flisk.si/v1/trace', init);\n",
  "src/page.ts": "const html = `<script defer src=\"https://flisk.sh/a.js\"></script>`;\n// Every move writes a public event.\nconst h = { 'cache-control': 'public, max-age=60' };\n",
};
const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-pp-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
};
const scan = (root) => run({ cfg: {}, files: walk(root), read: (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } } });

test("facts come only from the code: tables, cookies, lifetimes, hosts, sign-in, public wording", () => {
  const root = repo(JOBS);
  const f = collectFacts(walk(root), (x) => readFileSync(join(root, x), "utf8"));
  assert.deepEqual(f.tables, { agents: ["created", "id", "key_hash", "name", "owner"], jobs: ["id", "title"] });
  assert.deepEqual(f.cookies, ["__Host-jobs_sess", "__Host-jobs_state"]);
  assert.deepEqual(f.lifetimes, { "__Host-jobs_sess": ["14 days"] }); // the cache header's max-age is not a cookie
  assert.deepEqual(f.thirdParty, ["flisk.sh", "traces.flisk.si"]);
  assert.equal(f.signIn.host, "login.flisk.si");
  assert.deepEqual(f.publicText, ["Every move writes a public event."]);
});

test("the page is written from those facts, with a plain 'could not read' for an empty section", () => {
  const empty = render({ tables: {}, cookies: [], lifetimes: [], thirdParty: [], scripts: [], signIn: null, publicText: [] }, { repo: "flisk-sh/x", date: "2026-12-20" });
  assert.equal((empty.match(/GEL found nothing here in the code it can read\./g) ?? []).length, 3);
  assert.match(empty, /This does not mean nothing is stored/);
  assert.match(empty, /This does not mean no cookie is set/);
  assert.doesNotMatch(empty, /Not found in the code/);
  assert.match(empty, /Last generated: 2026-12-20/);
  assert.match(empty, /https:\/\/github\.com\/flisk-sh\/x\/issues/);
  const root = repo(JOBS);
  const f = collectFacts(walk(root), (x) => readFileSync(join(root, x), "utf8"));
  const page = render(f, { repo: "flisk-sh/jobs", date: "2026-12-20" });
  for (const s of ["`agents`: created, id, key_hash, name, owner", "- `__Host-jobs_sess`: kept for 14 days", "- `__Host-jobs_state`: GEL could not read how long it is kept", "traces.flisk.si", "login.flisk.si (GitHub)", "Every move writes a public event."]) assert.ok(page.includes(s), s);
});

test("a Worker with no privacy page fails, the fixer writes PRIVACY.md, and then it passes", () => {
  const root = repo(JOBS);
  const before = scan(root);
  assert.equal(before.pass, false);
  const res = fixPrivacyPage(root, before.findings, { repo: "flisk-sh/jobs", date: "2026-12-20" });
  assert.deepEqual(res.files, ["PRIVACY.md"]); // facts only: no page is served from a repo (ADR 0023)
  assert.equal(scan(root).pass, true);
  assert.ok(FIXERS["privacy-page"].allowed("PRIVACY.md") && !FIXERS["privacy-page"].allowed("src/a.ts"));
});

test("it is idempotent: with the same facts nothing is rewritten, not even the date", () => {
  const root = repo(JOBS);
  fixPrivacyPage(root, scan(root).findings, { repo: "flisk-sh/jobs", date: "2026-12-20" });
  const first = readFileSync(join(root, "PRIVACY.md"), "utf8");
  const again = fixPrivacyPage(root, [{ file: "PRIVACY.md", message: "privacy-page: stale" }], { repo: "flisk-sh/jobs", date: "2027-01-05" });
  assert.deepEqual(again.files, []);
  assert.equal(readFileSync(join(root, "PRIVACY.md"), "utf8"), first);
});

test("when the facts change the page goes stale, and the fixer regenerates it", () => {
  const root = repo(JOBS);
  fixPrivacyPage(root, scan(root).findings, { repo: "flisk-sh/jobs", date: "2026-12-20" });
  writeFileSync(join(root, "migrations/0003.sql"), "ALTER TABLE jobs ADD COLUMN price REAL;\n");
  const stale = scan(root);
  assert.equal(stale.pass, false);
  assert.match(stale.findings[0].message, /stale/);
  const res = fixPrivacyPage(root, stale.findings, { repo: "flisk-sh/jobs", date: "2027-01-05" });
  assert.deepEqual(res.files, ["PRIVACY.md"]);
  assert.match(readFileSync(join(root, "PRIVACY.md"), "utf8"), /jobs`: id, price, title[\s\S]*Last generated: 2027-01-05/);
  assert.equal(scan(root).pass, true);
});

test("a PRIVACY.md a person wrote is never judged or touched", () => {
  const root = repo({ ...JOBS, "PRIVACY.md": "# Privacy\nMy own words.\n" });
  assert.equal(scan(root).pass, true);
  const res = fixPrivacyPage(root, [{ file: "PRIVACY.md", message: "privacy-page: stale" }], { repo: "o/r", date: "2026-12-20" });
  assert.deepEqual(res.files, []);
  assert.equal(readFileSync(join(root, "PRIVACY.md"), "utf8"), "# Privacy\nMy own words.\n");
});

test("a repo with a /privacy route, a static site, or no wrangler config is left alone", () => {
  assert.equal(scan(repo({ ...JOBS, "src/app.ts": "if (path === '/privacy') return p();\n" })).pass, true);
  assert.equal(scan(repo({ ...JOBS, "site/index.html": "<html></html>" })).pass, true);
  const noWrangler = { ...JOBS }; delete noWrangler["wrangler.toml"];
  assert.equal(scan(repo(noWrangler)).pass, true);
  assert.ok(factsHash({ a: 1 }) !== factsHash({ a: 2 }));
});

test("the repo's PRIVACY.md is not read as a site page by agent-surface (no new /about finding)", () => {
  const root = repo({ ...JOBS, "PRIVACY.md": "# Privacy\nShort.\n" });
  const files = walk(root);
  const read = (f) => readFileSync(join(root, f), "utf8");
  assert.deepEqual(surface({ cfg: {}, files, read }).findings.filter((f) => /PRIVACY/.test(f.file)), []);
});

test("the words a person added stay when the facts change, at this change and at the next (videos#69, bot#101)", () => {
  const root = repo(JOBS);
  const page = () => readFileSync(join(root, "PRIVACY.md"), "utf8");
  const fix = () => fixPrivacyPage(root, scan(root).findings, { repo: "flisk-sh/jobs", date: "2026-12-20" });
  fix();
  const generated = page();
  assert.match(generated, /<!-- gel:wrote [0-9a-f ]+ -->\n$/);
  const labs = "## Labs\n\nA lab keeps the person's GitHub login and their answers.\n\nThe record of it stays.";
  const words = ["The person can ask for a copy.", "- `__Host-jobs_sess`: keeps you signed in, for 14 days", "- `agents`: created, id, key_hash, name, owner (the owner is a GitHub login)", "- traces.flisk.si (only the time a call took)"];
  let edited = generated.replace("## Cookies", `${labs}\n\n## Cookies`).replace("## Signing in\n", `## Signing in\n\n${words[0]}\n`).replace("- `__Host-jobs_sess`: kept for 14 days", words[1]).replace("- `agents`: created, id, key_hash, name, owner", words[2]).replace("- traces.flisk.si", words[3]);
  writeFileSync(join(root, "PRIVACY.md"), edited);
  assert.deepEqual(fix().files, []); // the facts are the same: a person's edit alone changes nothing
  for (const n of ["one", "two"]) {
    writeFileSync(join(root, `migrations/${n}.sql`), `CREATE TABLE ${n} (id TEXT);\n`);
    assert.deepEqual(fix().files, ["PRIVACY.md"]);
    for (const w of [labs, ...words, `- \`${n}\`: id`]) assert.equal(page().split(w).length, 2, w);
    assert.ok(page().indexOf("## Labs") > page().indexOf("## What is stored") && page().indexOf("## Labs") < page().indexOf("## Cookies"));
    assert.doesNotMatch(page(), /kept for 14 days/); // the person's words on a cookie replace GEL's line about it
    assert.equal(scan(root).pass, true);
  }
  // a line that GEL wrote goes when its fact is gone
  writeFileSync(join(root, "migrations/one.sql"), "-- nothing\n");
  fix();
  assert.doesNotMatch(page(), /`one`/);
  assert.equal(page().match(/gel:wrote/g).length, 1);
});

test("a page from before the list of GEL's lines keeps a person's words too, and GEL's line does not contradict them", () => {
  const watch = "Your browser keeps one list for this site, under the name `videos:watched` in `localStorage`: the last 50 videos, for 30 days.";
  const had = `# Privacy\n\n<!-- gel:privacy facts=00000000 -->\n\n## What is stored\n\nGEL found no database tables or bindings in the code it can read (SQL files, \`CREATE TABLE\` statements). What the app keeps is unread.\n\n${watch}\n\n## Cookies\n\nThe app sets this cookie:\n\n- \`old\`: kept for 7 days\n\nLast generated: 2026-12-01\n`;
  const facts = { tables: {}, cookies: [], lifetimes: {}, thirdParty: [], scripts: [], signIn: null, publicText: [] };
  const next = (localStorage) => keepWords(had, render({ ...facts, browserStorage: { localStorage, sessionStorage: [], indexedDB: [] } }, { repo: "flisk-sh/videos", date: "2026-12-20" }));
  const one = next(["videos:watched"]);
  assert.ok(one.includes(watch) && !one.includes("until cleared") && !one.includes("`old`") && !one.includes("2026-12-01"));
  assert.match(next(["videos:volume", "videos:watched"]), /until cleared\): `videos:volume`\./);
  assert.equal(keepWords(render(facts, { date: "2026-12-19" }), render(facts, { date: "2026-12-20" })), render(facts, { date: "2026-12-20" })); // nothing of a person: GEL's page as it is
});

test("a person's line and GEL's line about the same host both stay when they stood side by side", () => {
  const facts = { tables: {}, browserStorage: { localStorage: [], sessionStorage: [], indexedDB: [] }, cookies: [], lifetimes: {}, thirdParty: ["flisk.si"], scripts: ["flisk.si/assets/bar.js"], fliskSans: false, signIn: null, publicText: [] };
  const own = "- flisk.si (a script: flisk.si/assets/bar.js)", hand = "- flisk.si and raw.githubusercontent.com (the typefaces)";
  const text = render(facts, { date: "2026-12-19" });
  const next = render({ ...facts, cookies: ["sid"] }, { date: "2026-12-20" });
  const both = keepWords(text.replace(own, `${own}\n${hand}`), next);
  assert.ok(both.includes(own) && both.includes(hand));
  assert.equal(both.split(own).length, 2);
  const only = keepWords(text.replace(own, hand), next); // the person rewrote GEL's line: theirs stands alone
  assert.ok(!only.includes(own) && only.includes(hand));
});
