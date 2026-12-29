import { test } from "node:test";
import assert from "node:assert/strict";
import { bestGaps } from "../lib/best-sites.mjs";
import { lacks, siteHealth } from "../lib/site-health.mjs";
import { UNFINISHED } from "../lib/stages.mjs";
import { seoGaps } from "../lib/site-watch.mjs";
import { oldAddress } from "../lib/site-health.mjs";

const at = "2026-12-28T06:00:00Z", day = "2026-12-27T06:00:00Z";
const repo = (name, red, changeFailureRate) => ({ name, red, delivery: { changeFailureRate } });
const health = (visit, repos, before) => siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [], ...visit }], repoOf: () => "flisk-sh/maps", repos, before, at }).sites["maps.flisk.si"];

test("a product holds up when its branch is green, few commits were red and its site works", () => {
  assert.deepEqual(health({}, [repo("maps", 0, 10)]), { repo: "flisk-sh/maps", holds: true, why: [], held: at, ends: "2027-02-26", finished: null, next: null, lacks: [], chase: [UNFINISHED] });
  assert.deepEqual(health({}, [repo("maps", 1, 24.2)]).why, ["the default branch is red", "24.2% of the commits in 30 days had a red run"]);
  assert.equal(health({ state: "broken" }, [repo("maps", 0, 0)]).holds, false);
});

test("what was not measured is unknown, neither good nor bad", () => {
  assert.equal(health({}, []).holds, null);
  assert.equal(health({ state: "unknown" }, [repo("maps", 0, 0)]).holds, null);
  assert.equal(health({ state: "skipped" }, [repo("maps", 0, 0)]), undefined);
});

test("an old address of a product is not a product of its own", () => {
  const front = (host, seen) => ({ url: `https://${host}/`, state: "ok", problems: [], seen });
  const visits = [
    front("code.flisk.si", { url: "https://code.flisk.si/", head: { canonical: "https://code.flisk.si/" } }),
    front("getcode.flisk.si", { url: "https://code.flisk.si/" }),
    front("mcp.flisk.sh", { url: "https://mcp.flisk.sh/", head: { canonical: "https://code.flisk.si/" } }),
    front("maps.flisk.si", { url: "https://code.flisk.si/" }), // of another repository: a fault of its own, not an old name
    front("os.flisk.si", { url: "https://os.flisk.si/", head: { canonical: "https://flisk.si/os" } }),
  ];
  const repoOf = (h) => (["maps.flisk.si", "os.flisk.si"].includes(h) ? `flisk-sh/${h.split(".")[0]}` : "flisk-sh/code");
  assert.deepEqual(Object.keys(siteHealth({ visits, repoOf, repos: [], at }).sites), ["code.flisk.si", "maps.flisk.si", "os.flisk.si"]);
});

test("a site behind a bot check says so, when everything else is well", () => {
  const seen = health({ state: "unknown", behind: true }, [repo("maps", 0, 0)]);
  assert.deepEqual([seen.holds, seen.behind], [null, true]);
  assert.equal(health({ state: "unknown", behind: true }, [repo("maps", 1, 0)]).behind, undefined);
  assert.equal(health({ state: "unknown", behind: true }, []).behind, undefined);
  assert.equal(health({ state: "unknown" }, [repo("maps", 0, 0)]).behind, undefined);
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

test("an old address is one that names another front page of the same repository", () => {
  const seen = { url: "https://old.flisk.si/", head: { canonical: "https://new.flisk.si/" } };
  const hosts = new Set(["old.flisk.si", "new.flisk.si"]);
  assert.equal(oldAddress({ url: "https://old.flisk.si/", seen }, hosts, () => "flisk-sh/x"), true);
  assert.equal(oldAddress({ url: "https://old.flisk.si/", seen }, hosts, (h) => `flisk-sh/${h}`), false);
});
