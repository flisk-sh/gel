// endowment lib: one answer of Flisk Analytics (plus the product's own counts) becomes one entry of docs/endowment.json.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toEntry, measure, mergeInto, authHeaders } from "../lib/endowment.mjs";

const made = []; // temp folders, removed when the file is done
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "endow-")); made.push(dir); return dir; };
// the shape /api/endowment answers with
const ANSWER = { site: "flisk.sh", event: "owned", since: "2026-11-22", days: 30, visitors: 480, endowed: 120 };
const URL30 = "https://analytics.flisk.si/api/endowment?site=flisk.sh&event=owned&days=30";
const file = (j) => { const p = join(temp(), "answer.json"); writeFileSync(p, typeof j === "string" ? j : JSON.stringify(j)); return p; };

test("toEntry keeps the counts and reads the days from the link, then from since", () => {
  const e = toEntry(ANSWER, URL30);
  assert.deepEqual(e, { event: "owned", days: 30, visitors: 480, endowed: 120, source: URL30 });
  assert.equal(toEntry({ ...ANSWER, days: undefined }, "saved.json", Date.parse("2026-12-21T12:00:00Z")).days, 30);
  assert.equal(toEntry({ visitors: 5, endowed: 1 }, "saved.json").days, null);
  assert.equal(toEntry({ visitors: 5, endowed: 1 }, "saved.json").event, "owned");
  assert.equal(toEntry({ visitors: 5, endowed: 1 }, "https://x.example/api/endowment?event=saved&days=7").event, "saved");
});

test("toEntry carries owned_aged and kept only when both are there", () => {
  const e = toEntry({ ...ANSWER, owned_aged: 40, kept: 22 }, "saved.json");
  assert.deepEqual([e.owned_aged, e.kept, Object.keys(e).at(-1)], [40, 22, "source"]);
  assert.equal("owned_aged" in toEntry(ANSWER, "saved.json"), false);
  assert.throws(() => toEntry({ ...ANSWER, owned_aged: 40 }, "saved.json"), /come together/);
  assert.throws(() => toEntry({ ...ANSWER, kept: 4 }, "saved.json"), /come together/);
});

test("toEntry refuses what is not an endowment answer or cannot be true", () => {
  for (const bad of [null, "x", [], { error: "nope" }, { visitors: 5 }, { endowed: 5 }, { visitors: "5", endowed: 1 }, { visitors: NaN, endowed: 1 }, { clicks: 3, targets: [] }]) {
    assert.throws(() => toEntry(bad, "saved.json"), /did not answer with an endowment answer/);
  }
  assert.throws(() => toEntry({ visitors: -1, endowed: 0 }, "saved.json"), /numbers of 0 or more/);
  assert.throws(() => toEntry({ visitors: 5, endowed: -1 }, "saved.json"), /numbers of 0 or more/);
  assert.throws(() => toEntry({ visitors: 5, endowed: 6 }, "saved.json"), /endowed \(6\) is more than visitors \(5\)/);
  assert.throws(() => toEntry({ ...ANSWER, owned_aged: 10, kept: 11 }, "saved.json"), /kept \(11\) is more than owned_aged \(10\)/);
  assert.throws(() => toEntry({ ...ANSWER, owned_aged: -1, kept: 0 }, "saved.json"), /numbers of 0 or more/);
  assert.throws(() => toEntry({ ...ANSWER, owned_aged: "10", kept: 1 }, "saved.json"), /numbers of 0 or more/);
});

test("toEntry cleans the event name from the server to a-z 0-9 . _ - and 40 characters", () => {
  const odd = toEntry({ ...ANSWER, event: "Owned\n::error::fake\u001b[31m" }, "saved.json");
  assert.match(odd.event, /^[a-z0-9._-]+$/);
  assert.equal(odd.event, "owned-error-fake-31m");
  assert.equal(toEntry({ ...ANSWER, event: "a".repeat(100) }, "saved.json").event.length, 40);
  assert.equal(toEntry({ ...ANSWER, event: "Plan_Saved.v2" }, "saved.json").event, "plan_saved.v2");
  assert.equal(toEntry({ ...ANSWER, event: "\u0416\u0416" }, "saved.json").event, "owned"); // nothing usable left: the default
  assert.equal(toEntry({ ...ANSWER, event: { a: 1 } }, "saved.json").event, "object-object"); // not a string: its text, cleaned
});

test("measure in file mode: the product's own counts override the file and are checked", async () => {
  const p = file({ ...ANSWER, owned_aged: 40, kept: 22 });
  assert.deepEqual((await measure({ file: p })).kept, 22);
  const e = await measure({ file: p, ownedAged: 50, kept: "30" });
  assert.deepEqual([e.owned_aged, e.kept], [50, 30]);
  const only = await measure({ file: p, kept: 5 }); // one override keeps the other value of the file
  assert.deepEqual([only.owned_aged, only.kept], [40, 5]);
  const plain = await measure({ file: file(ANSWER), ownedAged: 12, kept: 0 }); // a site with no store of its own gets them from the command
  assert.deepEqual([plain.owned_aged, plain.kept], [12, 0]);
  await assert.rejects(measure({ file: file(ANSWER), ownedAged: 10, kept: 11 }), /kept \(11\) is more than owned_aged \(10\)/);
  await assert.rejects(measure({ file: file(ANSWER), ownedAged: "ten", kept: 1 }), /--owned-aged must be a number of 0 or more/);
  await assert.rejects(measure({ file: file(ANSWER), ownedAged: 10, kept: -2 }), /--kept must be a number of 0 or more/);
  await assert.rejects(measure({ file: file(ANSWER), kept: 3 }), /come together/);
});

test("measure in file mode: junk files and answers", async () => {
  await assert.rejects(measure({ file: file("not json") }), /is not a JSON file/);
  await assert.rejects(measure({ file: join(tmpdir(), "endow-missing-file.json") }), /is not a JSON file/);
  await assert.rejects(measure({ file: file({ error: "GET or POST" }) }), /did not answer with an endowment answer/);
  await assert.rejects(measure({ file: file({ ...ANSWER, endowed: 999 }) }), /more than visitors/);
});

test("measure in url mode with an injected fetch: Bearer key, 401 and 403, non-200, non-JSON", async () => {
  const calls = [];
  const reply = (status, body) => async (url, init) => { calls.push([url, init.headers.authorization ?? null]); return { status, ok: status >= 200 && status < 300, json: async () => { if (body === undefined) throw new SyntaxError("x"); return body; } }; };
  const e = await measure({ url: URL30, token: "fa_test", fetchImpl: reply(200, ANSWER) });
  assert.deepEqual([e.visitors, e.endowed, e.days, e.source], [480, 120, 30, URL30]);
  assert.doesNotMatch(JSON.stringify(e), /fa_test/); // the key never lands in docs/endowment.json
  assert.deepEqual(calls, [[URL30, "Bearer fa_test"]]);
  await assert.rejects(measure({ url: URL30, fetchImpl: reply(401, {}) }), /answered 401: this endpoint needs a key: set GEL_ENDOWMENT_TOKEN .*https:\/\/analytics\.flisk\.si\/tokens/);
  await assert.rejects(measure({ url: URL30, token: "fa_wrong", fetchImpl: reply(403, {}) }), /answered 403: the key in GEL_ENDOWMENT_TOKEN was refused/);
  await assert.rejects(measure({ url: URL30, fetchImpl: reply(500, {}) }), /answered 500$/);
  await assert.rejects(measure({ url: URL30, fetchImpl: reply(200, undefined) }), /did not answer with JSON/);
  await assert.rejects(measure({ url: URL30, fetchImpl: reply(200, { error: "x" }) }), /did not answer with an endowment answer/);
  const withOwn = await measure({ url: URL30, ownedAged: 40, kept: 22, fetchImpl: reply(200, ANSWER) });
  assert.deepEqual([withOwn.owned_aged, withOwn.kept], [40, 22]);
});

test("measure sends GEL_ENDOWMENT_TOKEN to a local server and the real fetch", async () => {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req.headers.authorization ?? null);
    if (req.headers.authorization !== "Bearer fa_test") { res.writeHead(401).end("{}"); return; }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(ANSWER));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${server.address().port}/api/endowment?site=flisk.sh&event=owned&days=30`;
  try {
    await assert.rejects(measure({ url }), /answered 401: this endpoint needs a key: set GEL_ENDOWMENT_TOKEN/);
    await assert.rejects(measure({ url, token: "fa_wrong" }), /the key in GEL_ENDOWMENT_TOKEN was refused/);
    assert.deepEqual((await measure({ url, token: "fa_test" })).endowed, 120);
    assert.deepEqual(seen, [null, "Bearer fa_wrong", "Bearer fa_test"]);
  } finally { server.close(); }
});

test("the key is never sent over plain http, except to this computer", async () => {
  assert.throws(() => authHeaders("http://analytics.example/api/endowment", "fa_test"), /not https: GEL_ENDOWMENT_TOKEN is not sent over plain http/);
  assert.throws(() => authHeaders("ftp://analytics.example/api/endowment", "fa_test"), /not https/);
  let called = false;
  await assert.rejects(measure({ url: "http://analytics.example/api/endowment?site=x", token: "fa_test", fetchImpl: async () => { called = true; } }), /not https/);
  assert.equal(called, false); // refused before any request
  assert.deepEqual(authHeaders("https://analytics.flisk.si/api/endowment", "k"), { authorization: "Bearer k" });
  for (const u of ["http://localhost:8787/x", "http://127.0.0.1/x", "http://[::1]/x", "http://app.localhost/x"]) assert.deepEqual(authHeaders(u, "k"), { authorization: "Bearer k" });
  assert.deepEqual(authHeaders("http://analytics.example/x", ""), {}); // no key, nothing to protect
});

test("mergeInto keeps other events, replaces the same event and stamps measuredAt", () => {
  const now = Date.parse("2026-12-21T10:00:00Z");
  const a = toEntry({ ...ANSWER, event: "owned" }, "a.json");
  const b = toEntry({ ...ANSWER, event: "saved", visitors: 50, endowed: 5 }, "b.json");
  const first = mergeInto(undefined, a, now);
  assert.deepEqual(first, { measuredAt: "2026-12-21T10:00:00.000Z", entries: [a] });
  const two = mergeInto(JSON.stringify(first), b, now + 1000);
  assert.deepEqual(two.entries.map((x) => x.event), ["owned", "saved"]);
  assert.equal(two.measuredAt, "2026-12-21T10:00:01.000Z");
  const a2 = { ...a, visitors: 600 };
  const again = mergeInto(JSON.stringify(two), a2, now);
  assert.deepEqual(again.entries.map((x) => [x.event, x.visitors]), [["saved", 50], ["owned", 600]]);
  assert.equal(again.entries.length, 2);
});

test("mergeInto starts fresh from a missing, empty or broken file and drops junk entries", () => {
  const a = toEntry(ANSWER, "a.json");
  for (const old of [undefined, null, "", "not json", "[]", "{}", JSON.stringify({ entries: "x" })]) assert.deepEqual(mergeInto(old, a, 0).entries, [a]);
  const junk = JSON.stringify({ entries: [null, 5, "x", { event: "saved", visitors: 1, endowed: 0 }] });
  assert.deepEqual(mergeInto(junk, a, 0).entries.map((x) => x.event), ["saved", "owned"]);
  assert.equal(mergeInto(undefined, a, new Date("2026-01-02T03:04:05Z")).measuredAt, "2026-01-02T03:04:05.000Z");
});

test("days is the window the answer names, not one counted up to today", () => {
  const j = { days: 30, since: "2026-11-01", visitors: 100, endowed: 40 };
  const now = Date.parse("2026-12-21T12:00:00Z");
  assert.equal(toEntry(j, "answer.json", now).days, 30);
  assert.equal(toEntry(j, "https://a.example/api/endowment?days=7", now).days, 30);
  assert.equal(toEntry({ since: "2099-01-01", visitors: 1, endowed: 1 }, "answer.json", now).days, null);
});
