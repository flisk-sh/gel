import { test } from "node:test";
import assert from "node:assert/strict";
import { finishedOf, siteHealth } from "../lib/site-health.mjs";

const at = "2026-12-28T06:00:00Z";

test("a product says what finished is, and only plain patterns pass", () => {
  const f = { what: "Opened a  product\n", click: ["github.com/*"], event: ["copy_*"] };
  assert.deepEqual(finishedOf(f), { what: "Opened a product", event: ["copy_*"], click: ["github.com/*"] });
  for (const p of ["x' OR 1=1", "a%", "***", "*a*", "Copy", "", 5, null, "a".repeat(81), 'a"b', "a\\b"]) assert.equal(finishedOf({ click: [p] }), null, String(p));
  for (const none of [undefined, null, "copy", {}, { what: "x" }, { event: "copy_*" }]) assert.equal(finishedOf(none), null);
  assert.equal(finishedOf({ event: Array(30).fill("copy_*") }).event.length, 10);
  const { sites } = siteHealth({ visits: [{ url: "https://maps.flisk.si/", state: "ok", problems: [] }], repoOf: () => "flisk-sh/maps", repos: [], at, config: (r) => (r === "flisk-sh/maps" ? { ends: "2027-01-20", finished: f } : null) });
  assert.equal(sites["maps.flisk.si"].ends, "2027-01-20");
  assert.equal(sites["maps.flisk.si"].finished.what, "Opened a product");
});
