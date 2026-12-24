import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { plan, mcpTools } from "../lib/distribute.mjs";

const contract = {
  service: "demo", origin: "https://demo.example.com", auth: "none",
  capabilities: [{ id: "check", does: "Scores a page.", input: { url: "the page" }, endpoint: "https://demo.example.com/api/check?url={url}" }],
};
const repo = (c, extra = () => {}) => {
  const d = mkdtempSync(join(tmpdir(), "dist-"));
  mkdirSync(join(d, "docs"));
  if (c) writeFileSync(join(d, "docs", "capabilities.json"), typeof c === "string" ? c : JSON.stringify(c));
  extra(d);
  return d;
};

test("no contract means nothing to distribute, and nothing is written", () => {
  const d = repo(null);
  const p = plan(d);
  assert.equal(p.ok, false);
  assert.match(p.error, /capabilities\.json/);
  assert.deepEqual(readdirSync(d), ["docs"]);
});

test("a broken contract says what is missing", () => {
  assert.match(plan(repo({ service: "x", capabilities: [{ id: "a" }] })).error, /origin.*missing does|missing origin/);
  assert.match(plan(repo("{nope")).error, /not valid JSON/);
});

test("a capability becomes an MCP tool, read-only when the method is assumed GET", () => {
  const [t] = mcpTools(contract);
  assert.equal(t.name, "check");
  assert.deepEqual(t.inputSchema.required, ["url"]);
  assert.equal(t.annotations.readOnlyHint, true);
  assert.equal(t.annotations.destructiveHint, false);
  assert.equal(t.methodAssumed, true);
});

test("a DELETE capability is marked destructive and not read-only", () => {
  const [t] = mcpTools({ ...contract, capabilities: [{ ...contract.capabilities[0], method: "delete" }] });
  assert.equal(t.annotations.destructiveHint, true);
  assert.equal(t.annotations.readOnlyHint, false);
});

test("every surface is planned, and a repo with nothing by hand shows each as missing", () => {
  const p = plan(repo(contract));
  assert.deepEqual(p.surfaces.map((s) => s.surface), ["api", "mcp", "cli", "sdk", "action", "listing", "website"]);
  const by = Object.fromEntries(p.surfaces.map((s) => [s.surface, s.status]));
  assert.equal(by.mcp, "missing");
  assert.equal(by.cli, "missing");
  assert.equal(by.action, "missing");
});

test("a hand-built MCP at the same url is reported as the same, a different one as differs", () => {
  const withMcp = (url) => (d) => {
    mkdirSync(join(d, "plugins", "p"), { recursive: true });
    writeFileSync(join(d, "plugins", "p", ".mcp.json"), JSON.stringify({ mcpServers: { s: { type: "http", url } } }));
  };
  const mcp = (d) => plan(d).surfaces.find((s) => s.surface === "mcp").status;
  assert.equal(mcp(repo(contract, withMcp("https://demo.example.com/mcp"))), "same url");
  assert.equal(mcp(repo(contract, withMcp("https://other.example.com/mcp"))), "differs");
});

test("a capability with no endpoint is planned without a tool, not rejected (Grow)", () => {
  const d = repo({ ...contract, capabilities: [{ id: "grow", does: "Finds where to grow." }] });
  const p = plan(d);
  assert.equal(p.ok, true);
  assert.equal(p.tools.length, 0);
  assert.match(p.surfaces.find((s) => s.surface === "api").note, /grow/);
});
