// program-access: the address is found however the route is written, and many empty lines stay cheap.
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../house/flisk/program-access/index.mjs";

const check = (files, cfg) => run({ files: Object.keys(files), read: (f) => files[f] ?? null, cfg });
const ROUTE = '[[routes]]\ncustom_domain = true\npattern = "ads.flisk.si"\n';

test("a site with no description is reported, and a written reason ends it", () => {
  assert.equal(check({ "wrangler.toml": ROUTE }).pass, false);
  assert.equal(check({ "wrangler.toml": ROUTE }, { api: { none: "Runs only in your browser." } }).pass, true);
  assert.equal(check({ "wrangler.toml": ROUTE, "public/openapi.json": '{"openapi":"3.1.0"}' }).pass, true);
});

test("a config with very many empty lines is read quickly", () => {
  const started = Date.now();
  assert.equal(check({ "wrangler.toml": "\n".repeat(100_000) + ROUTE }).pass, false);
  assert.ok(Date.now() - started < 1000);
});
