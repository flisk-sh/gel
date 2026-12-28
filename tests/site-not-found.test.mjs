// The site's own small gaps, the ones Site watch reads on every product: a title that names Flisk, and a way back from a wrong address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../site/${p}`, import.meta.url), "utf8");

test("every page of the site names Flisk in its title", () => {
  for (const page of ["index.html", "score/index.html", "404.html"]) assert.match(read(`public/${page}`), /<title>[^<]*Flisk/, page);
});

test("a wrong address answers with a page that leads back to the front page", () => {
  assert.match(read("wrangler.toml"), /not_found_handling = "404-page"/);
  assert.match(read("public/404.html"), /<a href="\/">/);
});
