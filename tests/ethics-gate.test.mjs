// The ethics gate for pull requests from outside (docs/adr/0120).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addedLinks, judgePull, judgePulls, NOBODY, ownLink, silentRemovals } from "../lib/ethics-gate.mjs";
import { body, sections } from "../lib/needs-you.mjs";
import { isRules, judge, sift } from "../templates/shared/ethics/ethics.js";

const rules = { version: 1, trusted: { domains: ["good.org"], archive: [], github: ["friend"] }, anybody: [], blocked: { domains: ["bad.com"], archive: [], github: ["spammer"] } };
const file = (patch, x = {}) => ({ filename: "list.json", status: "modified", additions: 1, deletions: 0, changes: 1, patch, ...x });
const pull = (x = {}) => ({ repo: "o/a", author: "acmecorp", title: "Add Acme", body: "", files: [file("@@ -1 +1 @@\n+see https://good.org/a")], changed: 1, ...x });

test("the author and the links decide, and a block wins over trust", () => {
  assert.equal(judgePull(pull({ author: "Friend" }), rules).answer, "trusted");
  assert.equal(judgePull(pull({ author: "Spammer" }), rules).answer, "blocked");
  assert.equal(judgePull(pull({ author: "friend", files: [file("+https://www.bad.com/x")] }), rules).answer, "blocked");
  assert.deepEqual(judgePull(pull(), rules), { answer: "unknown", why: ["nobody has looked at its author yet"] });
  assert.equal(judgePull(pull({ author: "friend" }), NOBODY).answer, "unknown");
  assert.equal(judgePull(pull({ author: "" }), rules).answer, "unknown", "a deleted account");
});

test("a sign explains an unknown and never blocks", () => {
  const why = (x, twins) => { const r = judgePull(pull(x), rules, twins); assert.equal(r.answer, "unknown"); return r.why.join("; "); };
  assert.match(why({ files: [file('+  "site": "https://board.acmecorp.net",')] }), /its own author: board\.acmecorp\.net/);
  assert.match(why({ files: [file("+https://github.com/other/x")] }), /nobody has looked at: github\.com\/other/);
  assert.match(why({ files: [file("-a", { filename: "src/site.js", deletions: 9, additions: 0 })] }), /does not name: src\/site\.js/);
  assert.match(why({}, 3), /same title went to 3/);
  assert.match(why({ changed: 200 }), /not all of it could be read/);
  assert.match(why({ files: [file(undefined)] }), /not all of it could be read/);
});

test("only links that are new count", () => {
  assert.deepEqual(addedLinks([file("--- a/x\n+++ b/https://no.org\n-old https://moved.org/a.\n+new https://moved.org/a and (https://new.org/b), https://new.org/b\n https://context.org\n+https://example.com/x https://img.shields.io/y")]), ["https://new.org/b"]);
});

test("a link belongs to its author by account or by a name both share", () => {
  for (const [url, who, want] of [["https://github.com/Acme-Corp/x", "acme-corp", true], ["https://github.com/other/acme-corp", "acme-corp", false], ["https://mcp.acmecorp.com", "acmecorp-tech", true], ["https://docs.acmecorp.io", "acmecorp", true], ["https://app.io", "app", false], ["https://unrelated.com", "acmecorp", false]]) assert.equal(ownLink(url, who), want, `${url} ${who}`);
});

test("a removal that the description names is no surprise", () => {
  const files = [file("", { filename: "src/a.js", deletions: 40, additions: 2 }), file("", { filename: "b.js", deletions: 3, additions: 0 }), file("", { filename: "c.md", status: "removed", deletions: 1, additions: 0 })];
  assert.deepEqual(silentRemovals({ title: "x", body: "Removes A.js", files }), ["c.md"]);
});

test("one title in several repositories is seen when all are judged together", () => {
  const all = judgePulls([pull(), pull({ repo: "o/b", title: "add  acme" }), pull({ repo: "o/c", author: "somebody" })], rules);
  assert.deepEqual(all.map((j) => /2 repositories/.test(j.why.join())), [true, true, false]);
});

test("the public morning list has the answers and none of the signs", () => {
  const row = (number) => ({ repo: "o/a", number, url: `https://github.com/o/a/pull/${number}` });
  const text = body(sections({ prs: [], issues: [], home: "o/gel" }), { at: "2026-12-28T05:00:00Z", judged: [{ pr: row(1), answer: "unknown", why: ["secret sign"] }, { pr: row(2), answer: "blocked", why: ["secret sign"] }] });
  assert.match(text, /The ethics gate would say \(2\)[\s\S]*\*\*blocked\*\* \(1\): \[a#2\][\s\S]*\*\*unknown\*\* \(1\): \[a#1\]/);
  assert.doesNotMatch(text, /secret sign/);
  assert.doesNotMatch(body(sections({ prs: [], issues: [], home: "o/gel" }), { at: "2026-12-28T05:00:00Z" }), /ethics/);
});

test("the shared check: a block wins, GitHub is judged by account, web results keep their order", () => {
  assert.ok(isRules(NOBODY));
  assert.deepEqual(["https://github.com/friend/x", "https://github.com/x/y", "https://a.good.org", "https://notgood.org", "https://bad.com"].map((u) => judge(u, rules)), ["trusted", "unknown", "trusted", "unknown", "blocked"]);
  assert.deepEqual(sift([{ url: "https://n.org" }, { url: "https://bad.com" }, { url: "https://good.org" }], rules).map((r) => r.url), ["https://good.org", "https://n.org"]);
});

test("a blocked GitHub account is found in every form of its address", () => {
  const list = { version: 1, anybody: [], trusted: { domains: [], archive: [], github: [] }, blocked: { domains: [], archive: [], github: ["acme"] } };
  const blocked = ["https://github.com/%61cme/x", "https://github.com/orgs/acme/repositories", "https://github.com/sponsors/acme", "https://api.github.com/repos/acme/x", "https://codeload.github.com/acme/x/zip/main", "https://media.githubusercontent.com/media/acme/x/main/a"];
  for (const address of blocked) assert.equal(judge(address, list), "blocked", address);
  for (const address of ["https://github.com/orgs/acme-two", "https://api.github.com/", "https://github.com/%"]) assert.equal(judge(address, list), "unknown", address);
});

test("an archive or file-service copy of a blocked place is blocked, and is never trusted", () => {
  const list = { version: 1, anybody: [], trusted: { domains: ["good.org"], archive: [], github: [] }, blocked: { domains: ["bad.com"], archive: [], github: ["acme"] } };
  for (const address of ["https://web.archive.org/web/2024/https://bad.com/x", "https://cdn.jsdelivr.net/gh/acme/x@1/a.js"]) assert.equal(judge(address, list), "blocked", address);
  assert.equal(judge("https://web.archive.org/web/2024/https://good.org/", list), "unknown");
});
