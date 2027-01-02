// flisk-sh/gel#891 and #892: moving the address a section's form posts to left its route unreachable
import { test } from "node:test";
import assert from "node:assert/strict";
import { addressPlan } from "../lib/page-address.mjs";

const site = (gate, method = "post") => new Map([["src/index.js", `if (${gate}) {
  if (path === "/console/keys") return createKey();
}
const form = '<form method="${method}" action="/console/keys">';`]]);
const table = [{ from: "/console/keys", to: "/keys" }];

test("a form that posts under a section's own path is not a page, so it is left where its route is reached", () => {
  assert.deepEqual(addressPlan(table, site('path.startsWith("/console/")')), []);
});

test("with no such gate, or with no post, the address is still the site's to move", () => {
  assert.equal(addressPlan(table, site("signedIn")).length, 1);
  assert.equal(addressPlan(table, site('path.startsWith("/console/")', "get")).length, 1);
});
