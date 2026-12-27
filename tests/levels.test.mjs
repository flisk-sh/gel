// A guard's name stands for its checks (ADR 0089).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../lib/config.mjs";
import { CARDS, GUARD_NAMES } from "../lib/guards.mjs";
import { FAMILY_CHECKS, expandLevels } from "../lib/levels.mjs";
import { FAMILIES } from "../lib/families.mjs";

const OURS = { GITHUB_REPOSITORY: "flisk-sh/orders" }, THEIRS = { GITHUB_REPOSITORY: "acme/shop" };
const repo = (cfg) => {
  const root = mkdtempSync(join(tmpdir(), "gel-levels-"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/gel.json"), JSON.stringify(cfg));
  return root;
};

test("no guard has the name of a check, and every guard of a card is known", () => {
  for (const f of Object.keys(FAMILY_CHECKS)) assert.equal(GUARD_NAMES.includes(f), false, f);
  assert.deepEqual(Object.keys(FAMILY_CHECKS).sort(), Object.keys(FAMILIES).sort());
});

test("a guard sets its checks, and a check named next to it wins, in any order", () => {
  for (const map of [{ "workflow-safety": "block", "workflow-timeouts": "off" }, { "workflow-timeouts": "off", "workflow-safety": "block" }]) {
    const g = loadConfig(repo({ mode: "block", guards: map }), THEIRS).guards;
    assert.equal(g["pinned-actions"], "block");
    assert.equal(g["workflow-timeouts"], "off");
  }
  const off = loadConfig(repo({ mode: "block", guards: { docker: "off" } }), THEIRS).guards;
  for (const c of FAMILY_CHECKS.docker) assert.equal(off[c], "off", c);
});

test("a guard never turns a newer check to block: it has to be named", () => {
  assert.equal(CARDS["api-key"].level, "report");
  assert.deepEqual(expandLevels({ api: "block" }), { "api-contract": "block" });
  assert.equal(loadConfig(repo({ mode: "block", guards: { api: "block" } }), THEIRS).guards["api-key"], "report");
  assert.equal(loadConfig(repo({ mode: "block", guards: { api: "block", "api-key": "block" } }), THEIRS).guards["api-key"], "block");
  assert.equal(loadConfig(repo({ mode: "report", enforce: ["api"] }), THEIRS).guards["api-key"], "report");
  assert.equal(loadConfig(repo({ guards: { api: "off" } }), THEIRS).guards["api-key"], "off");
});

test("a guard works in the CI inputs, and a later layer's guard wins over an earlier check", () => {
  const root = repo({ mode: "block", guards: { "docker-hardening": "off" } });
  assert.equal(loadConfig(root, { ...THEIRS, GEL_CONFIG: '{"guards":{"docker":"report"}}' }).guards["docker-hardening"], "report");
  const g = loadConfig(root, { ...THEIRS, GEL_REPORT: "workflow-safety", GEL_BLOCK: "pinned-actions" }).guards;
  assert.deepEqual([g["pinned-actions"], g["workflow-permissions"]], ["block", "report"]);
  assert.throws(() => loadConfig(root, { ...THEIRS, GEL_OFF: "workflows" }), /unknown guard "workflows"/);
});

test("a guard of a house, named outside it, runs there", () => {
  const g = loadConfig(repo({ guards: { "flisk-product": "report" } }), THEIRS).guards;
  for (const c of FAMILY_CHECKS["flisk-product"]) assert.equal(g[c], "report", c);
  assert.equal(g["shared-ci"], "off");
  assert.equal(loadConfig(repo({ mode: "report", enforce: ["flisk-delivery"] }), OURS).guards["shared-ci"], "block");
});
