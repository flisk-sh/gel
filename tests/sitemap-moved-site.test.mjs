import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSitemap } from "../lib/sitemap.mjs";

const xml = (...urls) => `<urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`;
const answer = (url, text = "", type = "text/html") => ({ status: 200, headers: { "content-type": type }, text, url });
const check = (routes) => checkSitemap({ site: "https://old.flisk.si/", get: async (u) => routes[u] ?? { status: 404, headers: {}, text: "", url: u } });
const map = (url) => answer(url, xml("https://new.flisk.si/", "https://new.flisk.si/a"), "application/xml");

test("a sitemap that redirects to the site's new address is not the old address's fault", async () => {
  const got = await check({ "https://old.flisk.si/sitemap.xml": map("https://new.flisk.si/sitemap.xml") });
  assert.deepEqual(got.problems, []);
});

test("an address whose front page moved is not judged by the sitemap it still serves", async () => {
  const got = await check({ "https://old.flisk.si/sitemap.xml": map("https://old.flisk.si/sitemap.xml"), "https://old.flisk.si/": answer("https://new.flisk.si/") });
  assert.deepEqual(got.problems, []);
});

test("a site that stayed, and one whose front page asks to sign in, still answer for their sitemap", async () => {
  for (const front of ["https://old.flisk.si/", "https://login.flisk.si/"]) {
    const got = await check({ "https://old.flisk.si/sitemap.xml": map("https://old.flisk.si/sitemap.xml"), "https://old.flisk.si/": answer(front) });
    assert.match(got.problems.join(), /lists addresses that are not https:\/\/old\.flisk\.si\//, front);
  }
});
