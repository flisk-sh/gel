import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFacts } from "../house/flisk/privacy-page/index.mjs";

test("a host allowed by connect-src is listed: the page can send data there", () => {
  const src = `const csp = "default-src 'none'; connect-src 'self' https://analytics.flisk.si; base-uri 'none'";`;
  const facts = collectFacts(["wrangler.toml", "src/app.ts"], (f) => (f === "src/app.ts" ? src : ""));
  assert.ok(facts.thirdParty.includes("analytics.flisk.si"));
});
