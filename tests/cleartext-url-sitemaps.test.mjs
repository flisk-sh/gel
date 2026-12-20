import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/cleartext-url/index.mjs";

// flisk-sh/host's /sitemap.xml: the sitemap protocol's namespace is an http:// name, not a link, and must stay as it is
test("the sitemap XML namespace is not a clear-text URL", () => {
  const src = "return new Response(`<?xml version=\"1.0\"?>\\n<urlset xmlns=\"" + "http:" + "//www.sitemaps.org/schemas/sitemap/0.9\">`);\n";
  assert.deepEqual(hitsFor("src/index.js", src), []);
  assert.equal(hitsFor("src/index.js", "fetch(\"" + "http:" + "//data.acme.dev/x\");\n").length, 1);
});
