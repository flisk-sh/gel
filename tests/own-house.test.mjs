// A house of somebody else is data (ADR 0091).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../lib/config.mjs";
import { parseHouse } from "../lib/own-house.mjs";

const THEIRS = { GITHUB_REPOSITORY: "acme/shop" };
const git = (root, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: root, encoding: "utf8" });
const repo = (house) => {
  const root = mkdtempSync(join(tmpdir(), "gel-own-"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs/house.json"), house);
  return root;
};

test("a house adds what it blocks and its values, and docs/gel.json wins", () => {
  const root = repo(JSON.stringify({ block: ["house-rules", "docker"], settings: { own_hosts: ["acme.example"] } }));
  const cfg = loadConfig(root, THEIRS);
  assert.deepEqual([cfg.guards["house-rules"], cfg.guards["docker-hardening"], cfg.own_hosts], ["block", "block", ["acme.example"]]);
  writeFileSync(join(root, "docs/gel.json"), JSON.stringify({ guards: { "house-rules": "report" }, own_hosts: ["b.example"] }));
  const own = loadConfig(root, THEIRS);
  assert.deepEqual([own.guards["house-rules"], own.own_hosts], ["report", ["b.example"]]);
});

test("a pull request can't loosen the house it is judged by", () => {
  const root = repo(JSON.stringify({ block: ["house-rules"] }));
  git(root, "init", "-q");
  git(root, "add", "-A");
  git(root, "commit", "-qm", "house");
  const base = git(root, "rev-parse", "HEAD").trim();
  writeFileSync(join(root, "docs/house.json"), "{}");
  git(root, "commit", "-qam", "loosen");
  assert.equal(loadConfig(root, THEIRS, { base }).guards["house-rules"], "block");
  assert.equal(loadConfig(root, THEIRS).guards["house-rules"], "report");
});

test("what is wrong is left out and named, and never stops the run", () => {
  const { house, problems } = parseHouse(JSON.stringify({ rules: [{ exists: "A" }, { mustNot: "x" }, { files: "a", must: "" }], settings: { mode: "report", stale_after_days: 3 }, extra: 1 }));
  assert.equal(house.rules.length, 1);
  assert.deepEqual(house.settings, { stale_after_days: 3 });
  assert.equal(problems.length, 4);
  assert.equal(loadConfig(repo("{"), THEIRS).guards["house-rules"], "report");
});
