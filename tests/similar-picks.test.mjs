import { test } from "node:test";
import assert from "node:assert/strict";
import { isList, run } from "../house/flisk/similar-picks/index.mjs";

const AWESOME = "# Awesome Tools\n\nTools.\n";
const check = (extra, cfg = {}) => {
  const all = { "README.md": AWESOME, "wrangler.toml": "name = 'x'\n", ...extra };
  return run({ files: Object.keys(all), read: (f) => all[f], cfg }).pass;
};

test("a README headed Awesome, or one that starts 'A list of', is a list", () => {
  assert.equal(isList(AWESOME), true);
  assert.equal(isList("# Websites\n\nA list of live sites.\n"), true);
  assert.equal(isList("# A CLI\n\nIt prints a list of things.\n"), false);
});

test("code that no visitor gets offers nothing", () => {
  for (const file of ["docs/a.js", "dist/a.js", "test/a.test.js", "public/a.min.js"]) assert.equal(check({ [file]: "similar(entries)" }), false, file);
  assert.equal(check({ "site.mjs": "similar(entries)" }), true);
});

test("an archived list is left alone", () => {
  assert.equal(check({}), false);
  assert.equal(check({}, { status: "archived" }), true);
});
