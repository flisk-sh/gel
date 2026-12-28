import { test } from "node:test";
import assert from "node:assert/strict";
import { finishedOf } from "../lib/site-health.mjs";

test("finished can be a page, and it must be a path of the site itself that says more than the start", () => {
  assert.deepEqual(finishedOf({ what: "Played a game", page: ["/play/*"] }), { what: "Played a game", event: [], click: [], page: ["/play/*"] });
  for (const p of ["/", "/*", "/**", "play/*", "*", "/a'b", "/play/%", "/Play/*", "https://x.example/", 5]) assert.equal(finishedOf({ page: [p] }), null, String(p));
  assert.deepEqual(finishedOf({ page: ["/@*"] }).page, ["/@*"], "the pages people published");
  assert.equal("page" in finishedOf({ event: ["copy_*"] }), false);
  assert.equal(finishedOf({ click: ["/play/*"] }), null, "a path is no address of another site");
});
