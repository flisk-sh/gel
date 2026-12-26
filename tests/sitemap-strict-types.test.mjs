// business#25, December 26, 2026: tsc with noUncheckedIndexedAccess refused the test that GEL writes, because m[1] may be undefined.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planSitemap } from "../lib/sitemap.mjs";

test("the written TypeScript test holds no value that a strict tsc sees as possibly undefined", () => {
  const files = {
    ".github/workflows/gel.yml": "x", "public/icon.svg": "x", "test/a.test.ts": 'import { test } from "bun:test";',
    "wrangler.toml": 'name = "a"\nroutes = [{ pattern = "a.flisk.si", custom_domain = true }]\n\n[assets]\ndirectory = "./public"\n',
  };
  const out = planSitemap((p) => files[p] ?? null, Object.keys(files), { host: "a.flisk.si", pages: ["https://a.flisk.si/"] });
  const written = out.files.find((f) => f.path === "test/sitemap.test.ts")?.content ?? "";
  assert.match(written, /\(file: string\)/);
  assert.match(written, /\(m\) => String\(m\[1\]\)\)/);
  assert.doesNotMatch(written, /=> m\[1\]/);
  // Code-scanning alert 78: the address stands in one constant, not inside the text of a function.
  assert.match(written, /^const front = "https:\/\/a\.flisk\.si\/";$/m);
  assert.match(written, /filter\(\(p\) => !p\.startsWith\(front\)\)/);
});
