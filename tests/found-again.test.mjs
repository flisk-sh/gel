// The third real run of found.yml: 3 of 6 answers could not be read, so half of what Ranker found was never judged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { verdictOf, AGAIN, LISTS } from "../lib/found.mjs";

test("an unreadable answer is asked for once more, and no more than once", async () => {
  const asked = [];
  const replies = ["The repository", JSON.stringify({ verdict: "no", why: "Not an agent." })];
  assert.equal((await verdictOf("p", LISTS[0], async (p) => { asked.push(p); return replies.shift(); })).verdict, "no");
  assert.deepEqual(asked, ["p", "p" + AGAIN]);
  let calls = 0;
  await assert.rejects(verdictOf("p", LISTS[0], async () => { calls++; return "no"; }));
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(verdictOf("p", LISTS[0], async () => { calls++; throw new Error("inference returned HTTP 429"); }));
  assert.equal(calls, 1);
});
