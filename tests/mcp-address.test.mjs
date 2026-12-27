import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { customHosts, run } from "../guards/mcp-address/index.mjs";
import { WHOLE_TREE } from "../lib/guards.mjs";

const files = (map) => ({ files: Object.keys(map), read: (f) => map[f] });

test("the Flisk house lists the retired addresses with the ones to publish", () => {
  const cfg = JSON.parse(readFileSync(new URL("../house/flisk/house.json", import.meta.url), "utf8")).settings;
  const res = run({ cfg, ...files({ "README.md": "https://mcp.flisk.sh/mcp\nhttps://helpdock.flisk.sh/mcp\nhttps://build.flisk.si/mcp\n" }) });
  assert.deepEqual(res.findings.map((f) => f.line), [1, 2]);
  assert.match(res.findings[0].message, /publish build\.flisk\.si\/mcp/);
});

test("mcp-address judges the whole repository, not only what a pull request touches", () => {
  assert.equal(WHOLE_TREE.has("mcp-address"), true);
});

test("a wrangler.toml full of empty lines is read in linear time", { timeout: 20_000 }, () => {
  const text = "\n".repeat(200_000) + 'routes = [{ pattern = "a.example.org", custom_domain = true }]\n';
  const start = Date.now();
  assert.deepEqual(customHosts("wrangler.toml", text), ["a.example.org"]);
  assert.ok(Date.now() - start < 5000);
});
