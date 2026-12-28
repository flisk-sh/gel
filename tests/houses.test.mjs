// ADR 0082, part 1, and ADR 0087: Core for everyone, a house for its organisation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARDS, GUARD_NAMES, guardDir } from "../lib/guards.mjs";
import { HOUSES, houseFor, houseOf, repoName } from "../lib/houses.mjs";
import { CONFIG_KEYS, loadConfig, STARTER } from "../lib/config.mjs";

const OURS = { GITHUB_REPOSITORY: "flisk-sh/orders" }, THEIRS = { GITHUB_REPOSITORY: "acme/shop" };
const repo = (cfg) => {
  const root = mkdtempSync(join(tmpdir(), "gel-house-"));
  if (cfg) { mkdirSync(join(root, "docs")); writeFileSync(join(root, "docs/gel.json"), JSON.stringify(cfg)); }
  return root;
};
const house = GUARD_NAMES.filter((g) => houseOf(g));

test("a check is in the folder its card says, and every folder is a check GEL runs", () => {
  for (const [n, card] of Object.entries(CARDS)) assert.equal(card.set, houseOf(n) ?? "core", n);
  const dirs = [...readdirSync(new URL("../guards/", import.meta.url)), ...Object.values(HOUSES).flatMap((h) => h.checks)];
  assert.deepEqual(dirs.sort(), [...GUARD_NAMES].sort());
  for (const h of Object.values(HOUSES)) {
    for (const g of h.block) assert.ok(GUARD_NAMES.includes(g), g);
    for (const k of Object.keys(h.settings)) assert.ok(CONFIG_KEYS.includes(k), k);
  }
});

// The reason for the split. Comments may say where a rule comes from; what a stranger reads or gets may not.
test("nothing in guards/ names a Flisk host or repository outside a comment", () => {
  const found = [];
  for (const g of GUARD_NAMES.filter((n) => !houseOf(n))) for (const f of readdirSync(guardDir(g)).filter((x) => x.endsWith(".mjs"))) {
    readFileSync(join(guardDir(g), f), "utf8").split("\n").forEach((l, i) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(l)) return;
      if (/flisk\\?\.(?:si|sh)|flisk-sh\b|\bsh\.flisk\b/i.test(l.replace(/\s\/\/ .*$/, ""))) found.push(`${g}:${i + 1}`);
    });
  }
  // GEL's own action may be used by tag
  assert.deepEqual(found.map((x) => x.split(":")[0]), ["pinned-actions"], found.join(", "));
});

test("in our repositories every level is what it was before the split", () => {
  const block = ["secret-scan", "conflict-markers", "public-env-secrets", "pinned-actions", "workflow-permissions", "legal-pages", "shared-ci", "site-chrome"];
  const bare = loadConfig(repo(), OURS).guards;
  for (const g of GUARD_NAMES) assert.equal(bare[g], block.includes(g) ? "block" : "report", g);
  const strict = loadConfig(repo({ mode: "block" }), OURS).guards;
  for (const g of GUARD_NAMES) assert.equal(strict[g], CARDS[g].level === "report" ? "report" : "block", g);
  const listed = loadConfig(repo({ guards: { "secret-scan": "block" } }), { ...OURS, GEL_CONFIG: '{"guards":{"legal-pages":"block"}}' }).guards;
  assert.equal(listed["legal-pages"], "block");
});

test("a stranger gets Core, and none of our values", () => {
  const cfg = loadConfig(repo(), THEIRS);
  assert.equal(cfg.house, null);
  for (const g of house) assert.equal(cfg.guards[g], "off", g);
  assert.equal(cfg.preset, "starter");
  assert.equal(cfg.guards["legal-pages"], "off", "a matter of taste or process waits to be chosen");
  assert.equal(cfg.guards["pinned-actions"], "off");
  const every = loadConfig(repo({ preset: "all" }), THEIRS).guards;
  assert.deepEqual([every["legal-pages"], every["pinned-actions"], every["shared-ci"]], ["report", "report", "off"]);
  assert.equal(cfg.guards["secret-scan"], "block");
  assert.equal(cfg.own_hosts, undefined);
  assert.equal(loadConfig(repo({ mode: "block" }), THEIRS).guards["shared-ci"], "off");
});

test("a stranger can borrow one check by its name, or take the house", () => {
  const one = loadConfig(repo({ mode: "block", guards: { "ice-score": "block", "north-star": "report" } }), THEIRS).guards;
  assert.deepEqual([one["ice-score"], one["north-star"], one["product-brief"]], ["block", "report", "off"]);
  assert.equal(loadConfig(repo({ mode: "report", enforce: ["ice-score"] }), THEIRS).guards["ice-score"], "block");
  assert.equal(loadConfig(repo(), { ...THEIRS, GEL_BLOCK: "ice-score" }).guards["ice-score"], "block");
  const all = loadConfig(repo({ house: "flisk" }), THEIRS);
  assert.equal(all.guards["shared-ci"], "block");
  assert.deepEqual(all.own_hosts, ["flisk.si", "flisk.sh"]);
});

test("a stranger turns a house's default block back on with one line", () => {
  assert.equal(loadConfig(repo({ enforce: ["pinned-actions"] }), THEIRS).guards["pinned-actions"], "block");
  assert.equal(loadConfig(repo(), { ...THEIRS, GEL_CONFIG: '{"guards":{"pinned-actions":"block"}}' }).guards["pinned-actions"], "block");
});

test("the repository's own settings win over the values of the house, and a house can be refused", () => {
  assert.deepEqual(loadConfig(repo({ own_hosts: ["a.example"] }), OURS).own_hosts, ["a.example"]);
  assert.equal(loadConfig(repo({ house: "none" }), OURS).guards["shared-ci"], "off");
  assert.throws(() => loadConfig(repo({ house: "flsik" }), OURS), /unknown house "flsik"/);
  assert.equal(houseFor(undefined, "Flisk-SH/x")?.name, "flisk");
  assert.equal(houseFor(undefined, "flisk-sh-fan/x"), null);
});

test("on a computer the owner comes from the origin of the checkout itself", () => {
  const root = repo();
  assert.equal(repoName(root, {}), "");
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["remote", "add", "origin", "git@github.com:flisk-sh/orders.git"], { cwd: root });
  assert.equal(repoName(root, {}), "flisk-sh/orders");
  mkdirSync(join(root, "packages"));
  assert.equal(repoName(join(root, "packages"), {}), "");
  assert.equal(repoName(root, THEIRS), "acme/shop");
});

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
