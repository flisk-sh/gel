// A site that links the shared Flisk Sans stylesheet sends the visitor's address to GitHub: the generated page has to keep saying so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFacts, factsHash } from "../house/flisk/privacy-page/index.mjs";
import { render } from "../lib/fix-privacy-page.mjs";

const facts = (page) => collectFacts(["wrangler.toml", "src/index.js"], (f) => ({ "wrangler.toml": 'name = "x"\n', "src/index.js": page })[f] ?? null);
const LINKED = 'export const head = `<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">`;';

test("the generated page names GitHub for the typeface,", () => {
  const md = render(facts(LINKED), { repo: "o/r", date: "2026-12-23" });
  assert.match(md, /Flisk Sans, loads from GitHub \(raw\.githubusercontent\.com[^)]*\), so GitHub receives your IP address/);
});

test("a site without the stylesheet keeps its facts, hash and no typeface line", () => {
  const f = facts("export const head = ``;");
  assert.equal("fliskSans" in f, false);
  assert.equal(factsHash(f).length, 8);
  const md = render(f, { repo: "o/r", date: "2026-12-23" });
  assert.doesNotMatch(md, /Flisk Sans/);
});
