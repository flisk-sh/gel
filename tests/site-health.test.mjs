import { test } from "node:test";
import assert from "node:assert/strict";
import { bestGaps } from "../lib/best-sites.mjs";
import { endOf, finishedOf, lacks, siteHealth } from "../lib/site-health.mjs";
import { seoGaps } from "../lib/site-watch.mjs";

const at = "2026-12-28T06:00:00Z", day = "2026-12-27T06:00:00Z";
const repo = (name, red, changeFailureRate) => ({ name, red, delivery: { changeFailureRate } });
const health = (visit, repos, before) => siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [], ...visit }], repoOf: () => "flisk-sh/maps", repos, before, at }).sites["maps.flisk.si"];

test("a product holds up when its branch is green, few commits were red and its site works", () => {
  assert.deepEqual(health({}, [repo("maps", 0, 10)]), { repo: "flisk-sh/maps", holds: true, why: [], held: at, ends: "2027-02-26", finished: null, lacks: [] });
  assert.deepEqual(health({}, [repo("maps", 1, 24.2)]).why, ["the default branch is red", "24.2% of the commits in 30 days had a red run"]);
  assert.equal(health({ state: "broken" }, [repo("maps", 0, 0)]).holds, false);
});

test("what was not measured is unknown, neither good nor bad", () => {
  assert.equal(health({}, []).holds, null);
  assert.equal(health({ state: "unknown" }, [repo("maps", 0, 0)]).holds, null);
  assert.equal(health({ state: "skipped" }, [repo("maps", 0, 0)]), undefined);
});

test("the last good day is kept through a bad one", () => {
  const before = { sites: { "maps.flisk.si": { held: day } } };
  assert.equal(health({}, [repo("maps", 1, 0)], before).held, day);
  assert.equal(health({}, [repo("maps", 0, 0)], before).held, at);
  assert.equal(health({}, [repo("maps", 1, 0)]).held, null);
});

test("it names what the front page lacks, in the words of the two checks and without their advice", () => {
  const html = (status, text) => ({ status, text, headers: { "content-type": "text/html" } });
  const [best] = bestGaps({ host: "maps.flisk.si", home: html(200, "<p>few words"), nowhere: html(404, "Not found"), phone: { over: 9, what: "div" } });
  const [seo] = seoGaps({ url: "https://maps.flisk.si/", state: "ok", seen: { url: "https://maps.flisk.si/", title: "Maps by Flisk", head: { canonical: "https://maps.flisk.si/", lang: "en" } } });
  const own = { problems: [best, seo, { host: "flisk.si", text: "of another site" }, { host: "maps.flisk.si", text: "script error: x" }] };
  assert.deepEqual(health(own, []).lacks, ["a way back from a wrong address", "a front page that fits a phone", "text in the HTML the server sends", "a meta description", "og:image"]);
  assert.deepEqual(lacks("the page is empty"), []);
});

test("a try ends after 60 days, the date stays from run to run, and docs/gel.json may set another within 60 days", () => {
  assert.equal(endOf({ at }), "2027-02-26");
  assert.equal(endOf({ at, was: "2027-01-10" }), "2027-01-10");
  assert.equal(endOf({ at, was: "2027-01-10", asked: "2027-02-20" }), "2027-02-20");
  for (const asked of ["2027-02-27", "2030-01-01", "never", "2027-13-40", 5, null]) assert.equal(endOf({ at, was: "2027-01-10", asked }), "2027-01-10", String(asked));
  const before = { sites: { "maps.flisk.si": { ends: "2026-12-01" } } };
  assert.equal(health({}, [], before).ends, "2026-12-01", "a date that passed stays: the question stays too");
});

test("a product says what finished is, and only plain patterns pass", () => {
  const f = { what: "Opened a  product\n", click: ["github.com/*"], event: ["copy_*"] };
  assert.deepEqual(finishedOf(f), { what: "Opened a product", event: ["copy_*"], click: ["github.com/*"] });
  for (const p of ["x' OR 1=1", "a%", "***", "*a*", "Copy", "", 5, null, "a".repeat(81), 'a"b', "a\\b"]) assert.equal(finishedOf({ click: [p] }), null, String(p));
  for (const none of [undefined, null, "copy", {}, { what: "x" }, { event: "copy_*" }]) assert.equal(finishedOf(none), null);
  assert.equal(finishedOf({ event: Array(30).fill("copy_*") }).event.length, 10);
  const { sites } = siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [] }], repoOf: () => "flisk-sh/maps", repos: [], at, config: (r) => (r === "flisk-sh/maps" ? { ends: "2027-01-20", finished: f } : null) });
  assert.equal(sites["maps.flisk.si"].ends, "2027-01-20");
  assert.equal(sites["maps.flisk.si"].finished.what, "Opened a product");
});
