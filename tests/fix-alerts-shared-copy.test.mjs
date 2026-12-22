import { test } from "node:test";
import assert from "node:assert/strict";
import { fixable, sharedSource } from "../lib/fix-alerts.mjs";

const alert = (repo, path) => ({ number: 1, tool: { name: "CodeQL" }, rule: { id: "js/x" }, repository: { full_name: `flisk-sh/${repo}` }, most_recent_instance: { location: { path } } });

test("a site's copy of a shared file is not fixed in the site", () => {
  const copies = [alert("fleet", "src/flisk-session.js"), alert("jobs", "counter.js")];
  assert.deepEqual(copies.map(sharedSource), ["flisk-session/flisk-session.js", "mcp-count/counter.js"]);
  assert.deepEqual(fixable(copies), []);
});

test("the source in gel and a site's other files still are", () => {
  const source = alert("gel", "templates/shared/flisk-session/flisk-session.js");
  const other = alert("fleet", "src/my-flisk-session.js");
  assert.deepEqual(fixable([source, other]), [source, other]);
});
