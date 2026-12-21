import { test } from "node:test";
import assert from "node:assert/strict";
import { customDomains } from "../lib/fix-mcp.mjs";

// flisk-sh/gel#412 (connectors: a TOML [[routes]] table) and flisk-sh/gel#386 (pages: zone routes on /mcp*) found 0 hosts
test("customDomains reads TOML [[routes]] tables and zone routes that cover /mcp", () => {
  const toml = 'name = "c"\n\n[vars]\nA = "1"\n\n[[routes]]\npattern = "connectors.example"\ncustom_domain = true\n\n[[routes]]\npattern = "*.wild.example/*"\nzone_name = "wild.example"\n';
  assert.deepEqual(customDomains("worker/src/http.js", [{ file: "worker/wrangler.toml", text: toml }]), ["connectors.example"]);
  const zone = 'routes = [\n  { pattern = "pages.example/mcp*", zone_name = "example" },\n  { pattern = "pages.example/api/*", zone_name = "example" },\n  { pattern = "other.example/blog/*", zone_name = "example" },\n]\n';
  assert.deepEqual(customDomains("workers/mcp/src/index.js", [{ file: "workers/mcp/wrangler.toml", text: zone }]), ["pages.example"]);
  const both = '{"routes":[{"pattern":"api.example/*","zone_id":"z"},{"pattern":"mcp.example","custom_domain":true}]}';
  assert.deepEqual(customDomains("src/x.js", [{ file: "wrangler.jsonc", text: both }]), ["mcp.example", "api.example"]);
});
