// The first real run of found.yml: two answers were cut off at 1,024 tokens, and one odd answer made the job red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, judgeDown, readVerdict, LISTS, ANSWER_TOKENS } from "../lib/found.mjs";
import { ask } from "../board/inference-agent.mjs";

test("the judge asks for more tokens than the model's thinking takes", async () => {
  const real = globalThis.fetch;
  let body;
  globalThis.fetch = async (_, init) => { body = JSON.parse(init.body); return Response.json({ choices: [{ message: { content: "{}" } }] }); };
  try { await judge("p", { FLISK_INFERENCE_KEY: "k" }, ask); } finally { globalThis.fetch = real; }
  assert.equal(body.max_tokens, ANSWER_TOKENS);
  assert.equal(ANSWER_TOKENS, 2048);
});

test("an unreadable answer is not a service that is down", () => {
  assert.throws(() => readVerdict("", LISTS[0]), (e) => !judgeDown(e));
  for (const message of ["inference returned HTTP 429", "fetch failed", "The operation was aborted due to timeout"]) assert.ok(judgeDown(new Error(message)), message);
  assert.ok(!judgeDown(new Error("the entry is not in the list's shape")));
});
