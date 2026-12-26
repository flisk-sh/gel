// The batch producer that keeps every live Flisk site in the sitemaps of flisk.si and flisk.sh (ADR 0066).
import { test } from "node:test";
import assert from "node:assert/strict";
import { locsOf, plainMap } from "../lib/sitemap.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import everySite, { addresses, liveSites } from "../lib/batch/every-site.mjs";

test("the every-site producer writes both lists: a new site at once, a few pages later", () => {
  const G = "https://games.flisk.si/", V = "https://videos.flisk.si/", H = "https://flisk.sh/", F = "https://flisk.si/";
  const now = Date.parse("2026-12-26T12:00:00Z");
  const state = liveSites(JSON.stringify({ at: "2026-12-26T06:00:00Z", sites: [[V, `${V}latest`], [F, `${F}about/`], [G], [H, `${H}docs/`]] }), now);
  assert.deepEqual(liveSites(JSON.stringify({ at: "2026-12-24T06:00:00Z", sites: [[G]] }), now), []);
  const run = (repo, text, s = state) => everySite.plan({ repo: `o/${repo}`, read: () => text, state: s });
  // flisk.si keeps its own pages first, from its own file; then the front pages, then the rest
  assert.deepEqual(locsOf(run("flisk.si", plainMap([F, `${F}new/`, V])).files[0].content), [F, `${F}new/`, H, G, V, `${H}docs/`, `${V}latest`]);
  assert.deepEqual(JSON.parse(run("website", JSON.stringify([G])).files[0].content), [F, G, V, `${F}about/`, `${V}latest`]);
  assert.match(run("website", JSON.stringify([F, G, V, `${F}about/`, `${V}latest`])).skip, /every live site is listed/);
  assert.match(run("website", JSON.stringify([F, G, V, `${V}latest`])).skip, /1 changed pages/);
  assert.match(run("website", JSON.stringify([F, G, V]), [[G]]).skip, /not believed/);
  assert.match(run("website", "[]", []).skip, /no fresh list/);
  assert.match(run("games", "").skip, /does not list/);
  assert.match(run("website", null).skip, /is not there/);
  const text = JSON.stringify({ at: new Date().toISOString(), sites: [[G]] });
  const api = (path) => (path.includes("/blobs/abc") ? { content: Buffer.from(text).toString("base64") } : { content: "", sha: "abc" });
  assert.deepEqual(everySite.setup({ api, org: "o" }), [[G]]);
});

test("it runs in every batch, and no page is listed twice", () => {
  assert.ok(PRODUCERS.includes(everySite) && everySite.due(new Date()));
  const A = "https://a.flisk.si/";
  assert.deepEqual(addresses([[A, `${A}x`, `${A}x`], [A]], "flisk.si"), [A, `${A}x`]);
});
