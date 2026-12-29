// Every product chases its next stage (docs/adr/0114). Before, the stages were drawn from a list somebody typed, and nothing in a pull request said what comes next.
import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../house/flisk/chase-next/index.mjs";
import { loadConfig } from "../lib/config.mjs";
import { chase, CLIMB, climb, NO_NEXT, STAGES, sitesOf, UNFINISHED } from "../lib/stages.mjs";
import { counted, inTurn } from "../lib/red-defaults.mjs";
import { siteHealth } from "../lib/site-health.mjs";

const at = "2026-12-28T06:00:00Z", now = Date.parse(at) + 3_600_000;
const fine = { repo: "flisk-sh/maps", holds: true, why: [], finished: { what: "Found a place", event: ["route"], click: [] }, next: { what: "Share the route", event: ["share"], click: [] }, lacks: [] };

test("there are five stages, and none asks for less than the one before it", () => {
  assert.deepEqual(STAGES.map((r) => r.key), ["discovery", "validation", "introduction", "traction", "fit"]);
  assert.deepEqual(STAGES[0].needs, {}); // so every product stands somewhere
  let last = {};
  for (const { needs } of STAGES) {
    const all = { ...last, ...needs };
    for (const [k, v] of Object.entries(last)) assert.ok(all[k] >= v, k);
    last = all;
  }
  assert.ok(STAGES.every((r) => r.name && r.means));
  assert.equal(STAGES.at(-1).needs.returning, 20); // without people who come back it is no product-market fit (docs/adr/0115)
});

test("what is in the way is named, and nothing about visitors", () => {
  assert.deepEqual(chase(fine), []);
  assert.deepEqual(chase({ ...fine, holds: false, why: ["the default branch is red"], finished: null, lacks: ["og:image"] }), ["the default branch is red", UNFINISHED, "its front page lacks og:image"]);
  assert.deepEqual(chase({ ...fine, holds: null }), ["nothing says yet if it holds up"]);
});

test("a product that says what finished is also names the next step", () => {
  assert.deepEqual(chase({ ...fine, next: null }), [NO_NEXT]);
  assert.deepEqual(chase({ ...fine, finished: null, next: null }), [UNFINISHED]); // one thing at a time
  const config = () => ({ finished: fine.finished, next: { what: "Launch it", click: ["voto.flisk.si/claim*"] } });
  const file = siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [] }], repoOf: () => "flisk-sh/maps", repos: [{ name: "maps", red: 0, delivery: { changeFailureRate: 0 } }], at, config });
  assert.deepEqual(file.sites["maps.flisk.si"].next.click, ["voto.flisk.si/claim*"]);
  assert.deepEqual(file.sites["maps.flisk.si"].chase, []);
  const stages = [{ site: "maps.flisk.si", chase: [NO_NEXT] }];
  assert.equal(run({ cfg: {}, ctx: { stages } }).pass, false);
  assert.equal(run({ cfg: { next: config().next }, ctx: { stages } }).pass, true);
});

test("site-health.json carries the stages and what each site chases", () => {
  const file = siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [] }], repoOf: () => "flisk-sh/maps", repos: [{ name: "maps", red: 0, delivery: { changeFailureRate: 0 } }], at });
  assert.deepEqual(file.stages, STAGES);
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
  const stages = [{ site: "maps.flisk.si", chase: [UNFINISHED, "its front page lacks og:image"] }];
  assert.match(run({ cfg: {}, ctx: { stages } }).findings[0].message, /^maps\.flisk\.si chases its next stage\. Still in the way: it does not say .*; its front page lacks og:image$/);
  assert.match(run({ cfg: { finished: fine.finished }, ctx: { stages } }).findings[0].message, /in the way: its front page lacks og:image$/);
  assert.equal(run({ cfg: {}, ctx: {} }).pass, true);
});

test("only Flisk's own repositories ask for the file", () => {
  assert.equal(loadConfig("tests", { GITHUB_REPOSITORY: "flisk-sh/maps" }).stages, "https://raw.githubusercontent.com/flisk-sh/gel/site-watch/site-health.json");
  assert.equal(loadConfig("tests", { GITHUB_REPOSITORY: "somebody/else" }).stages, undefined);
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
