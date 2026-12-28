import { test } from "node:test";
import assert from "node:assert/strict";
import { endOf, siteHealth } from "../lib/site-health.mjs";

const at = "2026-12-28T06:00:00Z";
const health = (visit, repos, before) => siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [], ...visit }], repoOf: () => "flisk-sh/maps", repos, before, at }).sites["maps.flisk.si"];

test("a try ends after 60 days, the date stays from run to run, and docs/gel.json may set another within 60 days", () => {
  assert.equal(endOf({ at }), "2027-02-26");
  assert.equal(endOf({ at, was: "2027-01-10" }), "2027-01-10");
  assert.equal(endOf({ at, was: "2027-01-10", asked: "2027-02-20" }), "2027-02-20");
  for (const asked of ["2027-02-27", "2030-01-01", "never", "2027-13-40", 5, null]) assert.equal(endOf({ at, was: "2027-01-10", asked }), "2027-01-10", String(asked));
  const before = { sites: { "maps.flisk.si": { ends: "2026-12-01" } } };
  assert.equal(health({}, [], before).ends, "2026-12-01", "a date that passed stays: the question stays too");
});
