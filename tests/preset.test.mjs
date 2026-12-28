// What runs outside a house when nobody chose (ADR 0122).
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, STARTER } from "../lib/config.mjs";

const THEIRS = { GITHUB_REPOSITORY: "acme/shop" };
const repo = (cfg) => {
  const root = mkdtempSync(join(tmpdir(), "gel-preset-"));
  if (cfg) { mkdirSync(join(root, "docs")); writeFileSync(join(root, "docs/gel.json"), JSON.stringify(cfg)); }
  return root;
};

test("outside a house only objective problems run, and naming a check or writing its settings turns it on", () => {
  const on = (file) => Object.entries(loadConfig(repo(file), THEIRS).guards).filter(([, v]) => v !== "off").map(([g]) => g);
  assert.deepEqual(on(undefined).sort(), [...STARTER].sort());
  assert.ok(on({ guards: { "repo-health": "report" } }).includes("repo-health"));
  assert.ok(on({ enforce: ["pinned-actions"] }).includes("pinned-actions"));
  assert.ok(on({ perf_budget: {} }).includes("perf-budget"));
  assert.ok(!on({ mode: "block" }).includes("repo-health"), "block mode alone chooses nothing more");
  assert.throws(() => loadConfig(repo({ preset: "most" }), THEIRS), /"preset" must be/);
});

test("a check an input chose, on or off, is no longer counted as one nobody chose", () => {
  const cfg = loadConfig(repo(), { ...THEIRS, GEL_BLOCK: "repo-health", GEL_OFF: "dead-links" });
  assert.equal(cfg.guards["repo-health"], "block");
  assert.ok(!cfg.unchosen.includes("repo-health") && !cfg.unchosen.includes("dead-links"));
  assert.ok(cfg.unchosen.includes("pinned-actions"));
});
