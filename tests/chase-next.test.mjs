// Every product chases its next level (docs/adr/0114). Before, the levels were drawn from a list somebody typed, and nothing in a pull request said what comes next.
import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../house/flisk/chase-next/index.mjs";
import { loadConfig } from "../lib/config.mjs";
import { chase, CLIMB, climb, LADDER, sitesOf, UNFINISHED } from "../lib/ladder.mjs";
import { counted, inTurn } from "../lib/red-defaults.mjs";
import { siteHealth } from "../lib/site-health.mjs";

const at = "2026-12-28T06:00:00Z", now = Date.parse(at) + 3_600_000;
const fine = { repo: "flisk-sh/maps", holds: true, why: [], finished: { what: "Found a place", event: ["route"], click: [] }, lacks: [] };

test("the ladder has five rungs, and no rung asks for less than the one under it", () => {
  assert.deepEqual(LADDER.map((r) => r.key), ["hypothesis", "experiment", "silver", "candidate", "gold"]);
  assert.deepEqual(LADDER[0].needs, {}); // so every product stands somewhere
  let last = {};
  for (const { needs } of LADDER) {
    const all = { ...last, ...needs };
    for (const [k, v] of Object.entries(last)) assert.ok(all[k] >= v, k);
    last = all;
  }
  assert.ok(LADDER.every((r) => r.name && r.means));
});

test("what is in the way is named, and nothing about visitors", () => {
  assert.deepEqual(chase(fine), []);
  assert.deepEqual(chase({ ...fine, holds: false, why: ["the default branch is red"], finished: null, lacks: ["og:image"] }), ["the default branch is red", UNFINISHED, "its front page lacks og:image"]);
  assert.deepEqual(chase({ ...fine, holds: null }), ["nothing says yet if it holds up"]);
});

test("site-health.json carries the ladder and what each site chases", () => {
  const file = siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [] }], repoOf: () => "flisk-sh/maps", repos: [{ name: "maps", red: 0, delivery: { changeFailureRate: 0 } }], at });
  assert.deepEqual(file.ladder, LADDER);
  assert.deepEqual(sitesOf(file, "flisk-sh/maps", now), [{ site: "maps.flisk.si", chase: [UNFINISHED] }]);
  assert.deepEqual(sitesOf(file, "flisk-sh/chat", now), []);
});

test("an old, missing or odd file says nothing", () => {
  const file = { at, sites: { "maps.flisk.si": { repo: "flisk-sh/maps", chase: [UNFINISHED] }, "a.flisk.si": null, "b.flisk.si": { repo: "flisk-sh/maps" } } };
  assert.equal(sitesOf(file, "flisk-sh/maps", now).length, 1);
  assert.deepEqual(sitesOf(file, "flisk-sh/maps", now + 3 * 86_400_000), []);
  for (const none of [null, {}, { at }, { at, sites: "x" }]) assert.deepEqual(sitesOf(none, "flisk-sh/maps", now), []);
});

test("a pull request reads it, and one that names finished is not asked for it again", () => {
  const levels = [{ site: "maps.flisk.si", chase: [UNFINISHED, "its front page lacks og:image"] }];
  assert.match(run({ cfg: {}, ctx: { levels } }).findings[0].message, /^maps\.flisk\.si chases its next level\. Still in the way: it does not say .*; its front page lacks og:image$/);
  assert.match(run({ cfg: { finished: fine.finished }, ctx: { levels } }).findings[0].message, /in the way: its front page lacks og:image$/);
  assert.equal(run({ cfg: {}, ctx: {} }).pass, true);
});

test("only Flisk's own repositories ask for the file", () => {
  assert.equal(loadConfig("tests", { GITHUB_REPOSITORY: "flisk-sh/maps" }).levels, "https://raw.githubusercontent.com/flisk-sh/gel/site-watch/site-health.json");
  assert.equal(loadConfig("tests", { GITHUB_REPOSITORY: "somebody/else" }).levels, undefined);
});

test("the fixer gets a line for a site that names no finished, after what is broken", () => {
  assert.deepEqual(climb("maps.flisk.si", fine), []);
  const [p] = climb("maps.flisk.si", { ...fine, finished: null });
  assert.ok(p.text.startsWith(CLIMB));
  const line = `Live site https://maps.flisk.si/: ${p.text}`;
  assert.deepEqual(counted([line, "Test"]), ["Test"]);
  const red = [{ repo: "flisk-sh/maps", failing: [line] }, ...["a", "b"].map((r) => ({ repo: `flisk-sh/${r}`, failing: ["Test"] }))];
  assert.deepEqual(inTurn(red, at).red.map((r) => r.repo).at(-1), "flisk-sh/maps");
});
